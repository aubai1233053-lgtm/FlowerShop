"""Turns the cut-out photos ("masters") into every flower colour the shop offers: web images, lib/assets.json and lib/credits.json.
Usage: python tools/build_flowers.py [flower ...]
Real colours are used as photographed, brought a little closer together; missing ones are recoloured (tools/pigment.py).
tools/masters holds <flower>-<colour>-<letter>.webp (or .png) and a .json with
  view      front, quarter, side, bud, or sprig for greenery: turned blooms go towards the rim of a bouquet
  color     the colour of the bloom in the photo
tools/photos.json says about each of them (places are shares of the picture, from its left and upper edge)
  quality   7 is usable, 10 perfect                      photos    who took it: names in tools/photo-credits.json
  recolour  good, fair or no: takes another colour       skip      true: not used at all
  also      colours it passes for as it is               never     colours it must not be given
  first     colours whose first picture it is: the one in the flower list, a fresh, typical, open bloom
  what is no petal and keeps its own colour:
  green     false if nothing on it is green              odd       false if it has no stamens or markings of another colour
  stem      false if no stem shows below the bloom       stalk     [left, right, top] of more stems
  sepals    height from which the calyx begins           core      [x, y, half width, half height] of a sunflower's disc
  beard     [x, y, half width, half height] of the yellow beard of an iris: it fades out towards the edge, the green throat takes the new colour
  dark      lightness (0-100) up to which the heart is stamens
  flecks    true for crimson marks on white petals: blush and peach smooth them away, deeper colours keep them as dark gaps
  finish:
  eye       [x, y, radius] of the heart that stays yellow-green in a white bloom
  calm      0-1, evens out petals of two colours         tone      leaves: [lightness, colourfulness, hue shift in degrees]
  stub      [left, right, start, end] of stems cut off straight: they fade out there"""
import sys, os, json, re, glob, hashlib, tempfile
import numpy as np, cv2
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pigment import blur, closer, lab, petals, recolour, smooth, unlab
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); PUB = os.path.join(ROOT, 'public')
BIG, SMALL = 960, 440
CACHE = os.path.join(tempfile.gettempdir(), 'flower-build'); os.makedirs(CACHE, exist_ok=True)      # unchanged images are not made twice
HERE = os.path.dirname(os.path.abspath(__file__)); RECIPE = hashlib.md5(b''.join(open(os.path.join(HERE, f), 'rb').read() for f in ('build_flowers.py', 'pigment.py'))).hexdigest()
COLORS = {'rose': 'red blush white pink peach yellow orange lavender cream blue', 'peony': 'blush pink white burgundy peach', 'tulip': 'red white pink yellow purple orange', 'ranunculus': 'peach orange yellow white pink red',
  'sunflower': 'yellow orange', 'lily': 'pink white yellow orange', 'orchid': 'white pink purple yellow', 'hydrangea': 'blue white pink purple green', 'anemone': 'white red purple blue pink', 'gerbera': 'orange red pink yellow white',
  'carnation': 'burgundy red pink white peach', 'chrysanthemum': 'purple white yellow burgundy pink', 'iris': 'purple blue yellow white', 'daisy': 'white yellow pink', 'gypsophila': 'white pink'}
DECOR = ['greenery', 'leaves', 'gypsophila', 'filler', 'pearls', 'butterflies']
HOW_MANY = {'rose': 6, 'peony': 5, 'tulip': 5}                 # photos per colour (4 for the others)
# Neighbouring colours recolour most naturally.
NEAR = {'red': 'red burgundy pink orange', 'burgundy': 'burgundy red purple pink', 'pink': 'pink blush lavender peach red', 'blush': 'blush pink white cream peach', 'peach': 'peach cream yellow blush orange', 'orange': 'orange peach yellow red', 'yellow': 'yellow cream orange peach white',
  'cream': 'cream white yellow blush peach', 'white': 'white cream blush', 'lavender': 'lavender pink blush white', 'purple': 'purple lavender pink red burgundy', 'blue': 'blue lavender purple white pink', 'green': 'green white cream yellow'}

def read(path):
    im = cv2.imdecode(np.fromfile(path, np.uint8), -1); return cv2.cvtColor(im, cv2.COLOR_BGRA2RGBA)
def resize(im, big):
    """Smaller, with Pillow: OpenCV's area averaging leaves a faint grid on smooth petals when a picture shrinks only a little."""
    k = big / max(im.shape[:2])
    if k >= 1: return im
    q = im.astype(np.float32); q[..., :3] *= q[..., 3:] / 255; size = round(im.shape[1] * k), round(im.shape[0] * k); q = np.dstack([Image.fromarray(q[..., c]).resize(size, Image.BICUBIC) for c in range(4)]); q[..., :3] /= np.maximum(q[..., 3:] / 255, 1e-3); return q.clip(0, 255).astype(np.uint8)
def light_of(im):
    """Direction and strength of the photo's own light, from the way brightness changes across the bloom."""
    a = im[..., 3] > 235; L = lab(im[..., :3] / 255.)[..., 0]; h, w = a.shape; yy, xx = np.mgrid[:h, :w].astype(np.float32); x = xx[a] / w - .5; y = yy[a] / h - .5; v = L[a]; lo, hi = np.percentile(v, (12, 96)); q = (v > lo) & (v < hi)
    c, *_ = np.linalg.lstsq(np.stack([x[q], y[q], np.ones(q.sum())], 1), v[q], rcond=None); return float(np.arctan2(c[1], c[0])), float(np.hypot(c[0], c[1])), c
def even(im, share):
    """Takes part of the one-sided light out of a photo, so every bloom can receive the bouquet's own light."""
    ang, size, c = light_of(im); h, w = im.shape[:2]; yy, xx = np.mgrid[:h, :w].astype(np.float32); slope = (xx / w - .5) * c[0] + (yy / h - .5) * c[1]; L = lab(im[..., :3] / 255.); L[..., 0] = np.clip(L[..., 0] - slope * share * min(1, 40 / max(size, 1)), 0, 100); return np.dstack([(unlab(L) * 255).astype(np.uint8), im[..., 3]]), ang, float(np.clip(size * (1 - share) / 45, 0, 1))
def finish(im):
    """Fresh, not harsh: opens the deepest shadows a little, protects highlights, adds a touch of local depth."""
    L = lab(im[..., :3] / 255.); l = L[..., 0]; m = im[..., 3].astype(np.float32) / 255; r = max(im.shape[:2]) * .02; soft = blur(l * m, r) / np.maximum(blur(m, r), 1e-3); l = l + (l - soft) * .16; l = np.where(l < 22, l + (22 - l) * .22, l); L[..., 0] = np.where(l > 94, 94 + 5 * np.tanh((l - 94) / 8), l)
    return np.dstack([(unlab(L) * 255).astype(np.uint8), im[..., 3]])
def foliage(im, tone):
    """Brings leaves from different photos into one family of greens. tone: [lightness, colourfulness, hue shift in degrees]."""
    L = lab(im[..., :3] / 255.); hue = np.degrees(np.arctan2(L[..., 2], L[..., 1])); ch = np.hypot(L[..., 1], L[..., 2]); w = smooth(hue, 78, 100) * (1 - smooth(hue, 190, 215)); k, c, h = tone; new = np.radians(hue + h * w); c2 = ch * (1 + (c - 1) * w)
    L[..., 0] = np.clip(L[..., 0] * (1 + (k - 1) * w), 0, 100); L[..., 1] = c2 * np.cos(new); L[..., 2] = c2 * np.sin(new); return np.dstack([(unlab(L) * 255).astype(np.uint8), im[..., 3]])
def write(im, name, folder):
    out = os.path.join(PUB, folder); os.makedirs(out, exist_ok=True)
    for big, suffix, q in ((BIG, '', 86), (SMALL, '-s', 84)):
        r = resize(im, big); r = r.copy(); r[r[..., 3] == 0] = 0; ok, b = cv2.imencode('.webp', cv2.cvtColor(r, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, q]); b.tofile(os.path.join(out, name + suffix + '.webp'))
        if not suffix: size = r.shape[1], r.shape[0]
    return dict(src=f'/{folder}/{name}.webp', w=size[0], h=size[1])

def masters(folder):
    M = {}; extra = json.load(open(os.path.join(HERE, 'photos.json'), encoding='utf8'))       # quality of each photo and which colours suit it
    for f in sorted(glob.glob(os.path.join(folder, '*.json'))):
        k = os.path.basename(f)[:-5]; j = json.load(open(f, encoding='utf8')) | extra.get(k, {}); p = next((q for q in (f[:-5] + '.png', f[:-5] + '.webp') if os.path.exists(q)), None)
        if p and not j.get('skip'): M[k] = j | dict(path=p, flower=k.split('-')[0], key=k)
    return M
def choose(M, flower, color):
    """Best photos for one colour. One that really has the colour counts for more, then the nearest colour that takes a new pigment well; a clearly better photo can still come first. Different views, few repeats."""
    C = [m for m in M.values() if m['flower'] == flower]; near = NEAR.get(color, color).split(); pick = []; want = HOW_MANY.get(flower, 4)
    def score(m):
        real = m.get('color') == color or color in m.get('also', []); fit = dict(good=1.0, fair=.45, no=-9).get(m.get('recolour', 'fair'), .3)
        s = (m.get('quality', 7) - 6) * .5 + (2.2 if real else fit + .5 - .13 * (near.index(m['color']) if m.get('color') in near else 6))
        views = [q.get('view', 'front') for q in pick]; v = m.get('view', 'front'); s -= 0 if v == 'sprig' else .95 * views.count(v) * (.6 if v == 'front' else 1.15); return s - (0 if v == 'front' or views.count('front') else 1.5) + 9 * (not pick and color in m.get('first', []))
    C = [m for m in C if m.get('color') == color or color in m.get('also', []) or m.get('recolour', 'fair') != 'no' and color not in m.get('never', [])]
    while C and len(pick) < want:
        m = max(C, key=score)
        if len(pick) >= 2 and score(m) < -.6: break
        pick.append(m); C.remove(m)
    return pick
def natural_keep(im, m, color):
    """Parts that never take the new colour: the green stem of side views, dark stamens in the heart, the disc of a sunflower."""
    a = im[..., 3] > 128; L = lab(im[..., :3] / 255.); h, wd = a.shape; k = np.zeros(a.shape, np.float32)
    if m.get('stem', True) and m.get('view') in ('side', 'bud', 'quarter'):
        w = a.sum(1).astype(np.float32); y = h - 1
        while y > h * .55 and w[y] < w.max() * .3: y -= 1
        if y < h - 3: hue = np.degrees(np.arctan2(L[y:, :, 2], L[y:, :, 1])); k[y:] = smooth(hue, 98, 110) * (hue < 215) * smooth(np.hypot(L[y:, :, 1], L[y:, :, 2]), 3, 9)
    if m.get('dark'):
        yy, xx = np.mgrid[:h, :wd].astype(np.float32); r = np.hypot(xx / wd - .5, yy / h - .5); k = np.maximum(k, (1 - smooth(L[..., 0], m['dark'] - 8, m['dark'] + 6)) * (1 - smooth(r, .17, .24)))
    if m.get('core'):          # the disc of a sunflower stays as photographed: what is darker than the petals in there, so that no ring of old petal colour is left round it
        yy, xx = np.mgrid[:h, :wd].astype(np.float32); x, y, a1, a2 = m['core']; r = np.hypot((xx / wd - x) / a1, (yy / h - y) / a2); l = blur(L[..., 0], h / 130); disc, leaf = np.median(l[r < .8]), np.median(l[(r > 1.2) & a])
        k = np.maximum(k, (1 - smooth(r, 1.05, 1.16)) * np.maximum(1 - smooth((l - disc) / max(leaf - disc, 1), .35, .7), 1 - smooth(r, .86, .96)))
    if m.get('beard') and color != 'yellow':          # of an iris, only the golden hairs stay; the green throat round them takes the new colour
        yy, xx = np.mgrid[:h, :wd].astype(np.float32); x, y, a1, a2 = m['beard']; k = np.maximum(k, (1 - smooth(np.hypot((xx / wd - x) / a1, (yy / h - y) / a2), .45, 1.1)) * smooth(L[..., 2], 16, 44) * smooth(L[..., 1], -24, -10))
    for x0, x1, y0 in m.get('stalk', []): k[int(y0 * h):, int(x0 * wd):int(x1 * wd)] = 1
    return cv2.GaussianBlur(k, (0, 0), max(1, h / 420)) if k.any() else None
def eye(im, x, y, r, a=-7, b=32, share=.8):
    """The heart of a white flower stays yellow-green, fading out over the short petals round it; the white petals that reach in there stay white. x, y, r: its place and radius as shares of the picture."""
    h, w = im.shape[:2]; yy, xx = np.mgrid[:h, :w].astype(np.float32); d = np.hypot((xx / w - x), (yy / h - y) * h / w); L = lab(im[..., :3] / 255.); k = (share * (1 - smooth(d, r * .3, r)) * (1 - .75 * smooth(blur(L[..., 0], w / 160), 80, 92) * smooth(d, r * .35, r * .75)))[..., None]; L[..., 1:] = L[..., 1:] * (1 - k) + np.float32([a, b]) * k * (.35 + .65 * np.clip(L[..., :1] / 70, 0, 1)); return np.dstack([(unlab(L) * 255).astype(np.uint8), im[..., 3]])
def soften(im, m):
    """Cut ends of stems fade out, so they seem to go down between the other flowers instead of stopping in mid-air. stub: [left, right, start, end] as shares of the picture."""
    h, w = im.shape[:2]; yy, xx = np.mgrid[:h, :w].astype(np.float32); a = im[..., 3].astype(np.float32)
    for x0, x1, y0, y1 in m.get('stub', []) + ([[-1, 2, .84, .985]] if m.get('view') == 'sprig' else []):
        a *= 1 - smooth(yy / h, y0, y1) * smooth(xx / w, x0 - .012, x0 + .004) * (1 - smooth(xx / w, x1 - .004, x1 + .012))
    return np.dstack([im[..., :3], (a + .5).astype(np.uint8)])
def sizes(src): return [os.path.getsize(f) if os.path.exists(f) else 0 for f in (PUB + src, PUB + src.replace('.webp', '-s.webp'))]
def one(job):
    cv2.setNumThreads(1); m, color, name = job; folder = 'decor' if color is None else 'flowers'
    sig = hashlib.md5((RECIPE + name + str(color) + json.dumps({k: v for k, v in m.items() if k != 'path'}, sort_keys=True)).encode() + open(m['path'], 'rb').read()).hexdigest(); note = os.path.join(CACHE, name + '.json')
    if os.path.exists(note):
        r = json.load(open(note))
        if r.pop('sig') == sig and r.pop('bytes', 0) == sizes(r['src']): return r
    im = resize(read(m['path']), 1100); real = m.get('color') == color or color in m.get('also', []) or color is None
    if color is not None:
        w = petals(im.astype(np.float32), natural_keep(im, m, color), m.get('green', True), m.get('odd', True), m.get('sepals', 0))
        if m.get('dark') and not real: L = lab(im[..., :3] / 255.); q = 1 - .72 * (1 - smooth(L[..., :1], m['dark'] - 6, m['dark'] + 14)); L[..., 1:] *= q; im = np.dstack([(unlab(L) * 255).astype(np.uint8), im[..., 3]])     # stamens turn neutral, without the old petals' tint
        if not real: im = recolour(im, color, w, m.get('flecks', False))
        if m.get('view') != 'sprig': im = closer(im, w, m['flower'], color, calm=m.get('calm', 0))
        if m.get('eye') and color == 'white': im = eye(im, *m['eye'])
    sprig = m.get('view') == 'sprig'
    if sprig: ang, size = light_of(im)[:2]; strength = 0.
    else: im, ang, strength = even(im, .45)
    if color is None and m.get('tone'): im = foliage(im, m['tone'])
    r = write(soften(finish(im) if not sprig else im, m), name, folder); r['view'] = m.get('view', 'front')
    if strength > .12: r['light'] = [round(ang, 2), round(strength, 2)]
    json.dump(r | dict(sig=sig, bytes=sizes(r['src'])), open(note, 'w')); return r
if __name__ == '__main__':
    only = sys.argv[1:]; M = masters(os.environ.get('MASTERS') or os.path.join(HERE, 'masters')); W = json.load(open(os.path.join(HERE, 'photo-credits.json'), encoding='utf8')); path = os.path.join(ROOT, 'lib', 'assets.json'); A = json.load(open(path, encoding='utf8')); jobs = []
    for f, cs in COLORS.items():
        if only and f not in only or not any(m['flower'] == f for m in M.values()): continue
        for c in cs.split():
            P = choose(M, f, c)
            if P: A[f'{f}-{c}'] = []
            for n, m in enumerate(P): jobs.append((f'{f}-{c}', (m, c, f'{f}-{c}-{n + 1}')))
    for d in DECOR:
        if only and d not in only: continue
        P = [m for m in M.values() if m['flower'] == d]
        if P: A[f'decor-{d}'] = []
        for n, m in enumerate(P): jobs.append((f'decor-{d}', (m, None, f'{d}-{n + 1}')))
    C = {}                                                                                                # no picture without the name of who took it
    for k in sorted({m['key'] for _, (m, *_) in jobs} | {x['key'] for v in A.values() for x in v}):
        names = M.get(k, {}).get('photos', [])
        if not names and not k.startswith('pearls'): sys.exit(f'{k}: tools/photos.json names no photo')   # pearls are rendered
        for n in names:
            p = W.get(n, {})
            if not (p.get('title') and p.get('by') and p.get('lic')): sys.exit(f'{k}: tools/photo-credits.json needs title, by and lic for "{n}"')
            C[p.get('page') or n] = dict(title=re.sub(r'\.\w{3,4}$', '', p['title']), by=p['by'], license='CC ' + p['lic'] if p['lic'].startswith('BY') else p['lic'], licenseUrl=p.get('licurl', ''), page=p.get('page', ''))
    with ProcessPoolExecutor(12) as ex:
        for (k, (m, c, _)), r in zip(jobs, ex.map(one, [j for _, j in jobs], chunksize=2)): A[k].append(r | dict(key=m['key']))
    json.dump(A, open(path, 'w', encoding='utf8', newline='\n'), separators=(',', ':'))
    keep = {x['src'] for v in A.values() for x in v}                                                      # remove images no design can use any more
    for d in ('flowers', 'decor'):
        for f in glob.glob(os.path.join(PUB, d, '*.webp')):
            if '/' + d + '/' + os.path.basename(f).replace('-s.webp', '.webp') not in keep: os.remove(f)
    json.dump(sorted(C.values(), key=lambda c: c['title'].lower()), open(os.path.join(ROOT, 'lib', 'credits.json'), 'w', encoding='utf8', newline='\n'), ensure_ascii=False, indent=0)
    print(len(jobs), 'images,', sum(os.path.getsize(f) for d in ('flowers', 'decor') for f in glob.glob(os.path.join(PUB, d, '*.webp'))) >> 20, 'MB,', len(C), 'photo credits')
