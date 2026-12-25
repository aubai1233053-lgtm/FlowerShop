"""Gives a photographed bloom another natural colour, and brings all photos of one colour close together.
The photo's light, folds and veins stay; only the petal's colour changes. How a petal's colour runs from a deep fold to full light was measured on real blooms of each colour: folds are not just darker, light bounces between the petals there and turns warmer and richer."""
import numpy as np, cv2
def blur(v, r):
    """Gaussian blur; wide ones are made on a smaller copy, which looks the same and is far quicker."""
    v = v.astype(np.float32); f = max(1, int(r / 4))
    if f == 1: return cv2.GaussianBlur(v, (0, 0), r)
    h, w = v.shape[:2]; q = cv2.GaussianBlur(cv2.resize(v, (max(1, w // f), max(1, h // f)), interpolation=cv2.INTER_AREA), (0, 0), r / f); return cv2.resize(q, (w, h), interpolation=cv2.INTER_LINEAR)
def lin(v): v = np.asarray(v, np.float32); return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
def lab(rgb01): return cv2.cvtColor(rgb01.astype(np.float32), cv2.COLOR_RGB2LAB)
def unlab(l): return np.clip(cv2.cvtColor(l.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1)
def hexlab(h): return lab(np.float32([[[int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]]]))[0, 0]
smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
# For each colour: outer petals and heart, each from deep fold to full light (at the shares of light in STEPS). mid: how brightly lit the average petal is. vary: share of the photo's own colour variation to keep. deep: how much light a fold loses compared with a pale petal. pale: so faint a colour that the photo's own tints show through, and that light shines through the petals: folds glow pink or apricot, never brown.
STEPS = (.04, .18, .33, .52, .74, 1.0)
RAMP = {
 'red':      dict(outer='#3E040B #640914 #8C1020 #B31A2C #D22F3F #EE5C62', heart='#36030A #590711 #7E0D1B #A31526 #C42434 #E2464E', mid=.55, vary=.35, deep=1.12),
 'burgundy': dict(outer='#2E050F #4A0A1B #691229 #872039 #A2374F #BE5C70', heart='#26040D #400817 #5C0E22 #781830 #922B44 #AE4C61', mid=.47, vary=.35, deep=1.0),
 'pink':     dict(outer='#8A1C46 #B5386A #D45C8C #EA8DB0 #F5B6CE #FDE0EA', heart='#8C1238 #BC2A58 #DC4E80 #EE7BA4 #F6A6C2 #FCD0DF', mid=.56, vary=.55, deep=1.0),
 'blush':    dict(outer='#B24F60 #D87F88 #EFA2A3 #F6C2BD #FADBD4 #FEF0EB', heart='#B44C50 #DC827E #F1AC9F #F8CCBC #FCE2D4 #FEF3E8', mid=.66, vary=.9, deep=.95, pale=True),
 'peach':    dict(outer='#A84222 #D06438 #E98A5C #F6AF86 #FBD0AE #FEEBD6', heart='#B63A18 #DC562C #F07A4E #F99E74 #FCC198 #FEE0C2', mid=.60, vary=.8, deep=.95, pale=True),
 'orange':   dict(outer='#7E2006 #B03A08 #D65610 #EE7820 #FA9A3C #FFC378', heart='#821606 #B62A08 #DC440C #F16218 #FB842E #FFAC58', mid=.60, vary=.5, deep=1.0),
 'yellow':   dict(outer='#94560A #BC7C12 #DDA120 #F2C23A #FBDB62 #FFF0A2', heart='#9A4A08 #C66C0C #E69218 #F6B22A #FCCE4A #FFE684', mid=.64, vary=.5, deep=.95),
 'cream':    dict(outer='#97703E #B9935C #D4B585 #E9D3AE #F5E8D0 #FDF8EE', heart='#A2662A #C58D48 #E0B376 #F1D1A2 #F8E5C6 #FDF5E5', mid=.68, vary=.4, deep=.9),
 'white':    dict(outer='#8A8470 #A8A38F #C5C1B0 #DEDBCF #F0EEE6 #FCFBF7', heart='#8C8452 #ABA574 #C8C39B #E0DDC2 #F1EFDF #FCFAF1', mid=.74, vary=.3, deep=.85),
 'lavender': dict(outer='#553070 #7A5098 #9D78B8 #BC9FD0 #D7C2E4 #EEE3F5', heart='#522868 #784890 #9A6DB0 #B78FC8 #D0B2DE #E8D6F1', mid=.58, vary=.4, deep=1.0),
 'purple':   dict(outer='#2E0C42 #4A1C60 #6A3084 #8B4CA4 #AB74C2 #CEA6DE', heart='#28083A #421456 #60267A #804098 #9F62B6 #C292D4', mid=.54, vary=.4, deep=1.0),
 'blue':     dict(outer='#22327A #36509A #5470BC #7994D8 #A2B8EC #D0DDF9', heart='#1E2A6E #304490 #4C64B0 #6E88CC #96AEE4 #C2D2F5', mid=.56, vary=.4, deep=1.0),
 'green':    dict(outer='#46561E #687C36 #8CA252 #AEC27A #CEDDA4 #EBF3D0', heart='#465A14 #6A8028 #8EA642 #AEC468 #CADC94 #E6F0C2', mid=.60, vary=.45, deep=.95),
}
# The average petal of each flower and colour the shop offers. Photos that stray from it are brought closer; natural differences stay.
TRUE = {
 'rose': dict(red='#A81C2E', blush='#E4BFBA', white='#EBE8DF', pink='#DD88A8', peach='#F3AF8D', yellow='#EDC65F', orange='#E8743A', lavender='#B690C8', cream='#F1E1C8', blue='#7C98D8'),
 'peony': dict(blush='#EAC6C2', pink='#DD7FA3', white='#EAE6DE', burgundy='#641930', peach='#F4B89B'),
 'tulip': dict(red='#B4202E', white='#EBE8DD', pink='#E48FB1', yellow='#F0CA40', purple='#6E3480', orange='#EE7A32'),
 'ranunculus': dict(peach='#F6B08A', orange='#E86A24', yellow='#F2CB4C', white='#ECE9DF', pink='#E892B4', red='#AE1E2E'),
 'sunflower': dict(yellow='#E2A812', orange='#E07F20'), 'lily': dict(pink='#DE78A8', white='#EDEAE1', yellow='#E8C632', orange='#EE7438'),
 'orchid': dict(white='#E2E0D9', pink='#D274B4', purple='#A83CA2', yellow='#E2C24E'), 'hydrangea': dict(blue='#7F98DA', white='#E2E4D9', pink='#D084B0', purple='#A97AC6', green='#BBCA8C'),
 'anemone': dict(white='#E8E5E0', red='#AA1D2F', purple='#9C58C0', blue='#6E88D0', pink='#D97F9F'), 'gerbera': dict(orange='#DE5818', red='#B41C2A', pink='#E27490', yellow='#ECB62C', white='#EDEADF'),
 'carnation': dict(burgundy='#661932', red='#B01E30', pink='#E596AC', white='#ECE8E2', peach='#F4B395'), 'chrysanthemum': dict(purple='#90509E', white='#E2E1D5', yellow='#E8BE42', burgundy='#741A32', pink='#D892AE'),
 'iris': dict(purple='#8A68C8', blue='#6E8CD2', yellow='#E6C140', white='#E0E3DF'), 'daisy': dict(white='#E4E3DF', yellow='#F0CA32', pink='#E190B0'),
}
def petals(im, keep=None, green=True, odd=True, sepals=0):
    """Weight 0..1 of what is petal: everything whose colour belongs to the bloom's main colours. Stamens, green sepals and dark centres stay as photographed."""
    a = im[..., 3].astype(np.float32) / 255; L = lab(im[..., :3] / 255.); q = a > .9; ab = L[..., 1:]; med = np.median(ab[q], 0); C = np.hypot(*med)
    hue = np.degrees(np.arctan2(ab[..., 1], ab[..., 0])); ch = np.hypot(ab[..., 0], ab[..., 1]); mh = np.degrees(np.arctan2(med[1], med[0])); dh = np.abs((hue - mh + 180) % 360 - 180)
    leaf = smooth(hue, 101, 113) * (1 - smooth(hue, 185, 205)) * smooth(ch, 12, 24) * bool(green)     # leaves and sepals
    if sepals: leaf = np.maximum(leaf, smooth(hue, 55, 72) * (1 - smooth(hue, 200, 230)) * smooth(np.mgrid[:im.shape[0], :im.shape[1]][0].astype(np.float32) / im.shape[0], sepals - .03, sepals + .03))   # calyx of buds, whatever its green
    if C > 16: strange = smooth(dh, 52, 82) * smooth(ch, 14, 26)
    else: strange = smooth(ch, 26, 44)                                                       # pale bloom: strongly coloured parts are stamens or markings
    k = np.maximum(leaf, strange * bool(odd))
    if keep is not None: k = np.maximum(k, keep)
    return 1 - cv2.GaussianBlur(k.astype(np.float32), (0, 0), max(im.shape[:2]) / 420)
def shade_of(im, w, flecks=False):
    """Relative light on the petals (1 = fully lit), with the photo's highlights rolled off softly. flecks: crimson marks on white petals are pigment, not shade."""
    v = lin(im[..., :3] / 255.); q = (im[..., 3] > 230) & (w > .7); alb = np.array([np.percentile(v[..., k][q], 97) for k in range(3)]); wt = np.array([.25, .6, .15]) * np.clip(alb / alb.max(), .05, 1); wt /= wt.sum()
    y = (v * wt).sum(-1); s = y / max((alb * wt).sum(), 1e-4)
    if flecks: s = s + np.maximum((v / alb).max(-1) - s, 0) * smooth(lab(im[..., :3] / 255.)[..., 1], 2, 12) * .7
    return np.where(s > .96, .96 + .16 * np.tanh((s - .96) / .16), s), alb
def run(hexes):
    """Colour for every amount of light from 0 to 1, as a table in Lab."""
    P = np.float32([hexlab(h) for h in hexes.split()]); x = np.linspace(0, 1, 512); T = np.stack([np.interp(x, STEPS, P[:, k]) for k in range(3)], 1).astype(np.float32); T = np.pad(T, ((60, 60), (0, 0)), 'reflect', reflect_type='odd'); k61 = np.hanning(61) / np.hanning(61).sum(); return np.stack([np.convolve(T[:, k], k61, 'same') for k in range(3)], 1)[60:-60]
def shine(rel, m, q):
    """Pale petals let light through, so a hard sun shadow on them is bright. Its edge stays as sharp as it was, only the step in brightness gets smaller."""
    h, w = rel.shape; k = max(1, max(h, w) // 360); small = lambda v: cv2.resize(v, (w // k, h // k), interpolation=cv2.INTER_AREA); mid = float(np.median(np.log(rel[q])))
    b = np.where(small(m) > .5, small(np.log(rel)), mid).astype(np.float32); return np.exp(np.maximum(mid - cv2.resize(cv2.bilateralFilter(b, 0, .3, 10), (w, h), interpolation=cv2.INTER_LINEAR), 0) * .25)
def calm_marks(o, im, m, size):
    """Crimson marks of a white peony would lie on a blush one like crumpled foil. They and the slivers of white between them come close to the soft colour round them, with a trace of their drawing left."""
    disc = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * round(size * r) + 1,) * 2)
    k = smooth(lab(im[..., :3] / 255.)[..., 1], 10, 24) * m; k = cv2.dilate(cv2.morphologyEx(k.astype(np.float32), cv2.MORPH_CLOSE, disc(.018)), disc(.008)); k = blur(k, size * .004); free = (m * (1 - k))[..., None]
    return o + (blur(o * free, size * .022) / np.maximum(blur(free[..., 0], size * .022), 1e-3)[..., None] - o) * k[..., None] * .75
def recolour(im, target, w, flecks=False):
    """w: weight of the petals (see above). flecks: the photo has crimson marks on white petals; only pale colours smooth them away, deeper ones need them as dark gaps between the petals."""
    P = RAMP[target]; flecks = flecks and P.get('pale', False); im = im.astype(np.float32); m = im[..., 3] / 255; h, w0 = im.shape[:2]; size = max(h, w0); s, alb = shade_of(im, w, flecks); q = (m > .9) & (w > .7)
    wide = lambda v, r: blur(v * m, r) / np.maximum(blur(m, r), 1e-3); full = float(lin(unlab(hexlab(P['outer'].split()[-2]).reshape(1, 1, 3))).max() + lin(unlab(hexlab(P['outer'].split()[-2]).reshape(1, 1, 3))).mean()) / 2; own = float(alb.max() + alb.mean()) / 2
    # Pale petals fill their own folds with light; a darker colour would not, so that depth is given back.
    depth = float(np.clip((own - full) * 1.1, .10 if target not in ('white', 'cream') else 0, .8)); rel = np.clip(s, 1e-3, None)
    fold = np.clip(rel / np.maximum(wide(rel, size * .045), 1e-3), .3, 1.5) ** (1.4 * depth) * np.clip(wide(rel, size * .012) / np.maximum(wide(rel, size * .13), 1e-3), .4, 1.3) ** (1.0 * depth)
    far = np.clip(wide(rel, size * .10) / max(float(np.median(rel[q])), .05), .05, 1); rel = rel * far ** -.35                      # hard sun shadows of the photo open up a little
    if P.get('pale'): rel = rel * shine(rel, m, q)
    s2 = np.clip(rel, 1e-4, None) ** P['deep'] * fold; s2 = s2 / max(float(np.percentile(s2[q], 97.5)), .05); mid = float(np.median(s2[q]))
    s2 = np.clip(s2, 1e-4, None) ** float(np.clip(np.log(P['mid']) / np.log(np.clip(mid, .05, .95)), .42, 1.7)); s2 = np.where(s2 > .92, .92 + .08 * np.tanh((s2 - .92) / .10), s2); s2 = .05 + .95 * s2
    yy, xx = np.mgrid[:h, :w0].astype(np.float32); cx, cy = (xx * m).sum() / m.sum(), (yy * m).sum() / m.sum(); r = np.hypot((xx - cx) / w0, (yy - cy) / h) * 2; hw = np.exp(-(r / .52) ** 2)[..., None]
    n = np.clip(s2 * 511, 0, 510.99); i = n.astype(int); f = (n - i)[..., None]; pick = lambda T: T[i] * (1 - f) + T[i + 1] * f; o = pick(run(P['outer'])) * (1 - hw) + pick(run(P['heart'])) * hw
    # The photo's own variation: veins, tips and blushes, measured around its average colour at the same brightness.
    L = lab(im[..., :3] / 255.); bins = np.clip((L[..., 0] / 4).astype(int), 0, 25); res = np.zeros_like(L[..., 1:])
    for ch in range(2):
        cnt = np.bincount(bins[q], minlength=26).astype(np.float32); tot = np.bincount(bins[q], L[..., 1 + ch][q], 26); mean = np.convolve(tot, [1, 2, 1], 'same') / np.maximum(np.convolve(cnt, [1, 2, 1], 'same'), 1); res[..., ch] = L[..., 1 + ch] - mean[bins]
    rich = np.hypot(o[..., 1], o[..., 2])[..., None]
    if P.get('pale'):          # as strong as in the photo, fainter only if its petals were deeper in colour; but no green, and no blue of the sky
        res = res * np.clip(rich / max(12., float(np.median(np.hypot(L[..., 1], L[..., 2])[q]))), .12, 1); res = 14 * np.tanh(np.where(res < 0, res * np.float32([.6, .15]), res) / 14); res -= res[q].mean(0)
    else: res = np.clip(res, -16, 16) * np.clip(rich / 60, .12, 1)
    o[..., 1:] += res * P['vary']
    if flecks: o = calm_marks(o, im, m, size)
    new = unlab(o); w3 = w[..., None]; return np.dstack([((im[..., :3] / 255 * (1 - w3) + new * w3) * 255).clip(0, 255), im[..., 3]]).astype(np.uint8)
def closer(im, w, flower, color, calm=0., share=.85):
    """Moves a bloom's average petal towards the colour the shop shows for it, as far as it strays further than flowers naturally do. calm: takes part of a two-tone petal's contrast in colour out."""
    ref = TRUE.get(flower, {}).get(color)
    if not ref: return im
    ref = hexlab(ref); L = lab(im[..., :3] / 255.); o = L.copy(); q = (im[..., 3] > 235) & (w > .7); med = np.median(L[q], 0); over = lambda d, free: np.sign(d) * max(0., abs(d) - free) * share
    if calm: o[..., 1:] = med[1:] + (o[..., 1:] - med[1:]) * (1 - calm)
    want = float(np.clip(med[0] + over(ref[0] - med[0], 1 if color == 'white' else 3.5), 3, 97)); o[..., 0] = 100 * (np.clip(L[..., 0], 0, 100) / 100) ** float(np.clip(np.log(want / 100) / np.log(min(med[0], 97.5) / 100), .35, 2.4))
    c0, c1 = np.hypot(*med[1:]), np.hypot(*ref[1:])
    if min(c0, c1) > 14:
        turn = np.radians(over((np.degrees(np.arctan2(ref[2], ref[1]) - np.arctan2(med[2], med[1])) + 180) % 360 - 180, 2 if color == 'yellow' else 5)); k = np.clip((c0 + over(c1 - c0, 5)) / c0, .5, 1.8); c, s = np.cos(turn) * k, np.sin(turn) * k; o[..., 1:] = np.stack([o[..., 1] * c - o[..., 2] * s, o[..., 1] * s + o[..., 2] * c], -1)
    else:
        d = ref[1:] - med[1:]; n = np.hypot(*d); o[..., 1:] += d * max(0., n - 1.5) / max(n, 1e-3) * share * np.clip(1.25 - np.abs(o[..., :1] / 100 - .6) * 1.4, .3, 1)
    if color in ('white', 'cream'):          # half shades of white petals are warm, not grey, and the sky's blue is no colour of the petal
        faint = 1 - smooth(np.hypot(o[..., 1], o[..., 2]), 10, 20); cool = np.clip(ref[2] - o[..., 2], 0, None) * faint; o[..., 2] += cool * .8; o[..., 1] -= (o[..., 1] - ref[1]) * .6 * faint
        t = (1 - smooth(o[..., 0], 45, 93))[..., None]; o[..., 1:] = o[..., 1:] * (1 - .3 * t) + np.float32([-.3, 9]) * .6 * t
    elif RAMP[color].get('pale'):            # in shade a pale petal glows and is deeper in colour, never grey
        t = 1 - smooth(o[..., 0], 40, 88); full = min(c1, 18) * (1 + t); g = t ** .5 * (1 - smooth(np.hypot(o[..., 1], o[..., 2]) / full, .4, 1)) * .85; o[..., 1:] += (ref[1:] / c1 * full[..., None] - o[..., 1:]) * g[..., None]; o[..., 0] += 12 * t * g
    w3 = w[..., None]; return np.dstack([((im[..., :3] / 255. * (1 - w3) + unlab(o) * w3) * 255).clip(0, 255), im[..., 3]]).astype(np.uint8)
