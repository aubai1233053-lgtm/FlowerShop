"""Composes the still-life pictures (hero, story, social card) from the shop's own flower photos, lit like an old Dutch flower painting.
Usage: python tools/compose_hero.py [preview_dir] [hero.webp ...]      (HALF=1 with a preview_dir makes quick half-size previews only)"""
import json, os, sys
import numpy as np, cv2
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); R = os.path.join(P, 'public'); OUT = os.path.join(R, 'img'); os.makedirs(OUT, exist_ok=True)
A = json.load(open(os.path.join(P, 'lib', 'assets.json'), encoding='utf8'))
LX, LY = -.62, -.78                                                        # one large window, up and to the left
def lin(v): return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
def srgb(v): v = np.clip(v, 0, None); return np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055)
def get(name):
    """'rose-red/rose-pink-b': the colour of the shop, and which photo of it."""
    key, _, photo = name.partition('/'); L = A[key]; a = next((x for x in L if x.get('key') == photo), L[0])
    if photo and a.get('key') != photo: print(f'{name}: no longer in lib/assets.json, {a["key"]} is used instead')
    im = np.asarray(Image.open(R + a['src']).convert('RGBA')).astype(np.float32) / 255; im = im.copy(); im[..., :3] = lin(im[..., :3]) * im[..., 3:]; return im
def scene(W, H, items, light, floor, wall, radius=.62, amb=.035, grain=.006, soft=1.):
    """items: (name, x, y, width, turn, blur, exposure[, mirror]) as shares of W and H, back to front."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); u, v = xx / W, yy / H
    fall = np.exp(-(((u - light[0]) * W / H) ** 2 + (v - light[1]) ** 2) / radius ** 2)
    glow = np.exp(-(((u - light[0] + .10) * W / H) ** 2 + (v - light[1] + .05) ** 2) / (radius * 1.25) ** 2)
    c = lin(np.array(floor, np.float32) / 255) + (lin(np.array(wall, np.float32) / 255) - lin(np.array(floor, np.float32) / 255)) * glow[..., None]
    def place(it):
        n, x, y, w, rot, blur, ex, *m = it; a = get(n); a = a[:, ::-1].copy() if m and m[0] else a; h0, w0 = a.shape[:2]; s = w * W / w0
        if s < .6: a = cv2.GaussianBlur(a, (0, 0), .42 / s)
        M = cv2.getRotationMatrix2D((w0 / 2, h0 / 2), rot, s); M[:, 2] += (x * W - w0 / 2, y * H - h0 / 2); t = cv2.warpAffine(a, M, (W, H), flags=cv2.INTER_CUBIC, borderValue=(0, 0, 0, 0)); t[..., 3] = t[..., 3].clip(0, 1); t[..., :3] = t[..., :3].clip(0, None)
        if blur: t = cv2.GaussianBlur(t, (0, 0), blur * H / 1300)
        return it, t, max(h0, w0) * s
    with ThreadPoolExecutor(6) as ex: T = list(ex.map(place, items))
    small = lambda q: cv2.resize(q, (W // 4, H // 4), interpolation=cv2.INTER_AREA); big = lambda q: cv2.resize(q, (W, H), interpolation=cv2.INTER_CUBIC)
    for (n, x, y, w, rot, blur, ex, *m), t, size in T:
        al = t[..., 3]; q = small(al)
        for r, d, k in ((.15, .10, .55), (.07, .07, .62), (.02, .02, .6)):    # wide soft shade, then the dark line of contact
            sh = cv2.GaussianBlur(q, (0, 0), size * r / 4 + .1); sh = cv2.warpAffine(sh, np.float32([[1, 0, -LX * size * d / 4], [0, 1, -LY * size * d / 4]]), (W // 4, H // 4), borderMode=cv2.BORDER_REPLICATE); c *= (1 - k * soft * big(sh).clip(0, 1))[..., None]
        dx, dy = (xx - x * W) / (size / 2), (yy - y * H) / (size / 2); turn = np.clip(.98 + .58 * (dx * LX + dy * LY) * soft, .22, 1.5)               # each bloom turns towards or away from the window
        e = (amb + (1 - amb) * fall) * turn * ex; c = c * (1 - al[..., None]) + t[..., :3] * e[..., None] * np.float32([1.03, .985, .93])
    c = c * 1.12; c = np.where(c > .55, .55 + .42 * (1 - np.exp(-(c - .55) / .42)), c); c = srgb(c); l = c.mean(-1, keepdims=True); c = l + (c - l) * 1.04
    n = cv2.GaussianBlur(np.random.default_rng(1).normal(0, 1, (H, W)).astype(np.float32), (0, 0), .6); return (c + n[..., None] * grain * 1.8).clip(0, 1)
def save(c, n, q=84):
    im = Image.fromarray((c * 255).astype(np.uint8)); im.save(os.path.join(OUT, n), quality=q, **({'method': 6} if n.endswith('webp') else {})); return im
NIGHT = dict(floor=(15, 14, 16), wall=(42, 27, 30)); WINE = dict(floor=(52, 12, 23), wall=(104, 30, 48)); BLUSH = dict(floor=(221, 178, 173), wall=(243, 219, 213))
wide = [
  ('decor-leaves/leaves-b', .50, .19, .15, 62, 4, .5), ('decor-greenery/greenery-a', .555, .04, .13, 30, 4, .6), ('decor-leaves/leaves-c', .462, .60, .13, 84, 3.4, .55), ('decor-greenery/greenery-b', .455, .845, .085, 70, 3, .7), ('decor-leaves/leaves-c', .965, .93, .17, -120, 4, .5), ('decor-leaves/leaves-b', .70, -.02, .15, 8, 5, .5), ('decor-leaves/leaves-c', .60, .36, .15, 40, 3, .4), ('decor-leaves/leaves-c', .83, .72, .16, 200, 2, .4),
  ('hydrangea-blue', .955, .16, .25, 0, 3, .62), ('chrysanthemum-burgundy/chrysanthemum-burgundy-a', .615, .085, .165, 0, 3, .75), ('rose-red/rose-orange-a', .523, .375, .105, 30, 2.2, .8), ('peony-burgundy/peony-pink-b', .975, .60, .25, 0, 2, .95), ('tulip-purple/tulip-purple-b', .545, .90, .125, 58, 2, .8), ('carnation-burgundy/carnation-pink-a', .665, .985, .165, 10, 2, .85), ('rose-red/rose-pink-a', .79, .06, .15, 0, 2, .75), ('carnation-burgundy/carnation-pink-a', .955, .885, .16, -20, 1.6, .85),
  ('peony-burgundy/peony-white-a', .695, .235, .235, 20, .8, 1.1), ('rose-cream/rose-cream-b', .862, .10, .13, -8, .8, .8), ('rose-pink/rose-pink-d', .965, .385, .175, -30, .8, .62), ('rose-red/rose-red-b', .578, .69, .15, 12, .5, 1.15), ('tulip-red/tulip-red-a', .508, .555, .078, 66, .8, 1.0),
  ('rose-red/rose-red-a', .79, .80, .175, 0, .3, 1.0), ('ranunculus-peach/ranunculus-peach-a', .895, .715, .165, -10, .2, .74), ('rose-white/rose-white-a', .828, .345, .20, 0, 0, .8), ('anemone-white/anemone-purple-a', .597, .475, .125, 24, 0, .86), ('peony-blush/peony-white-b', .715, .56, .245, -14, 0, .98),
  ('ranunculus-pink/ranunculus-pink-c', .843, .565, .115, 6, 0, .72), ('tulip-purple/tulip-purple-c', .915, .265, .105, -16, 0, 1.0), ('ranunculus-white/ranunculus-white-a', .672, .835, .12, 0, 0, .8), ('daisy-white/daisy-white-c', .548, .275, .056, 0, .3, .8), ('daisy-white/daisy-white-d', .872, .90, .062, -14, .3, .7), ('rose-blush/rose-blush-a', .605, .845, .055, 38, .3, .85),
  ('decor-butterflies/butterflies-a', .752, .41, .068, 28, 0, 1.0), ('peony-burgundy/peony-pink-c', 1.02, 1.04, .25, 0, 8, .6)]
tall = [
  ('decor-leaves/leaves-b', .13, .035, .36, 40, 4, .5), ('decor-greenery/greenery-a', .30, .02, .26, 14, 4, .6), ('decor-leaves/leaves-c', .03, .40, .30, 84, 3.4, .55), ('decor-greenery/greenery-b', .07, .60, .20, 120, 3, .6), ('decor-leaves/leaves-c', .93, .60, .34, -130, 4, .45), ('decor-leaves/leaves-c', .62, .44, .36, 160, 2, .4),
  ('hydrangea-blue', .93, .10, .50, 0, 3, .6), ('chrysanthemum-burgundy/chrysanthemum-burgundy-a', .34, .05, .36, 0, 3, .75), ('rose-red/rose-orange-a', .08, .19, .24, 30, 2, .8), ('peony-burgundy/peony-pink-b', .97, .41, .52, 0, 2, .9), ('tulip-purple/tulip-purple-b', .14, .565, .26, 60, 2, .75), ('carnation-burgundy/carnation-pink-a', .84, .555, .34, -10, 1.6, .8),
  ('peony-burgundy/peony-white-a', .32, .165, .50, 20, .8, 1.1), ('rose-cream/rose-cream-b', .69, .06, .29, -8, .8, .78), ('rose-pink/rose-pink-d', .95, .265, .38, -30, .8, .6), ('rose-red/rose-red-b', .16, .455, .34, 12, .5, 1.1), ('rose-red/rose-red-a', .60, .53, .38, 0, .3, .95), ('ranunculus-peach/ranunculus-peach-a', .87, .475, .35, -10, .2, .7),
  ('rose-white/rose-white-a', .695, .21, .44, 0, 0, .8), ('anemone-white/anemone-purple-a', .15, .315, .28, 24, 0, .86), ('peony-blush/peony-white-b', .45, .365, .55, -14, 0, .98), ('ranunculus-pink/ranunculus-pink-c', .78, .365, .27, 6, 0, .72), ('ranunculus-white/ranunculus-white-a', .35, .545, .27, 0, 0, .78), ('daisy-white/daisy-white-c', .05, .115, .12, 0, .3, .8), ('decor-butterflies/butterflies-a', .53, .255, .15, 28, 0, 1.0)]
table = [                                                                    # the flowers chosen, laid out before they are bound
  ('decor-leaves/leaves-b', .13, .13, .30, 40, 0, .95), ('decor-greenery/greenery-a', .92, .47, .27, 150, 0, .95), ('decor-leaves/leaves-c', .88, .90, .27, -140, 0, .95), ('decor-greenery/greenery-b', .09, .60, .17, 168, 0, .95), ('gypsophila-white', .80, .10, .30, 62, 0, .92),
  ('peony-blush/peony-white-b', .37, .24, .42, -8, 0, .92), ('rose-red/rose-red-b', .74, .285, .27, 8, 0, 1.05), ('anemone-white/anemone-purple-a', .22, .475, .235, 20, 0, .84), ('ranunculus-peach/ranunculus-peach-a', .55, .505, .25, -8, 0, .86), ('peony-burgundy/peony-white-a', .80, .625, .32, 0, 0, 1.15),
  ('tulip-white/tulip-orange-b', .47, .70, .15, -30, 0, .82), ('hydrangea-blue/hydrangea-blue-a', .245, .815, .34, 0, 0, .84), ('daisy-white/daisy-white-c', .60, .90, .125, 0, 0, .82), ('daisy-white/daisy-white-d', .53, .055, .095, -14, 0, .82), ('rose-blush/rose-blush-a', .56, .37, .075, 38, 0, .9), ('ranunculus-white/ranunculus-white-a', .72, .815, .14, 0, 0, .82)]
JOBS = {
  'step-1.webp': (900, 1125, table, (.38, .34), dict(BLUSH, radius=1.5, amb=.5, soft=.5)),
  'hero.webp': (2200, 1300, wide, (.70, .34), dict(NIGHT, radius=.60)), 'hero-tall.webp': (1200, 1800, tall, (.44, .24), dict(NIGHT, radius=.40)),
  'story-rose.webp': (1200, 1500, [('decor-leaves/leaves-c', .80, .74, .36, -52, 3.5, .6), ('decor-leaves/leaves-b', .17, .77, .40, 50, 3.5, .55), ('rose-white/rose-white-a', .48, .47, .70, 0, 0, .98)], (.40, .36), dict(NIGHT, radius=.60)),
  'story-peony.webp': (1100, 1100, [('decor-leaves/leaves-b', .15, .22, .40, 60, 3, .7), ('decor-leaves/leaves-c', .90, .78, .36, -120, 3, .6), ('peony-blush/peony-white-b', .52, .51, .76, 0, 0, 1.0)], (.42, .36), dict(WINE, radius=.80, amb=.15))}
if __name__ == '__main__':
    HALF = bool(os.environ.get('HALF')); only = [a for a in sys.argv[1:] if a in JOBS]; prev = [a for a in sys.argv[1:] if a not in JOBS]; I = {}
    if any(a.endswith(('.webp', '.jpg')) for a in prev) or HALF and not prev: sys.exit(__doc__ + '\nPictures: ' + ', '.join(JOBS))
    if prev: os.makedirs(prev[0], exist_ok=True)
    for n, (w, h, items, light, o) in JOBS.items():
        if only and n not in only: continue
        if HALF: I[n] = Image.fromarray((scene(w // 2, h // 2, items, light, **o) * 255).astype(np.uint8)); continue
        I[n] = save(scene(w, h, items, light, **o), n)
    if 'hero.webp' in I and not HALF: I['hero.webp'].crop((420, 60, 2200, 995)).resize((1200, 630), Image.LANCZOS).save(os.path.join(OUT, 'og.jpg'), quality=88)
    for n, im in I.items():
        if prev: im.save(os.path.join(prev[0], n.replace('.webp', '.jpg')), quality=90)
