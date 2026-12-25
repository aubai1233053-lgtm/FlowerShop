"""Pearl sprays on fine wire, lit by one large window. Writes tools/masters/pearls-<letter>.webp + .json; run tools/build_flowers.py pearls afterwards.
Usage: python tools/render_pearls.py [preview.jpg]"""
import os, sys, json
import numpy as np, cv2
T = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'masters'); W, H, S = 760, 1100, 2
def norm(v): return v / np.linalg.norm(v, axis=-1, keepdims=True)
KEY = norm(np.array([-.52, -.62, .60]))
def pearl(im, x, y, r, rng, shade):
    x, y, r = x * S, y * S, r * S; x0, x1, y0, y1 = int(x - r - 2), int(x + r + 3), int(y - r - 2), int(y + r + 3); yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32); u, v = (xx - x) / r, (yy - y) / r; d = np.hypot(u, v); a = np.clip((1 - d) * r + .5, 0, 1); z = np.sqrt(np.clip(1 - d * d, 0, 1)); N = np.dstack([u, v, z])
    wrap = np.clip((N @ KEY + .45) / 1.45, 0, 1) ** 1.25; R = 2 * z[..., None] * N - np.array([0, 0, 1.]); w = R @ KEY                                        # light sinks into the nacre, so shade is soft and warm
    bar = 1 - .45 * np.exp(-((R[..., 0] - KEY[0]) / .035) ** 2); window = 1 / (1 + np.exp(-(w - .925) * 120)) * bar; halo = np.clip(w, 0, 1) ** 16             # the window itself, with its frame, and the glow around it
    table = np.clip(R[..., 1] * .9 - .1, 0, 1) * (1 - z) ** .8; rim = (1 - z) ** 3; tint = np.array([.94, .875, .80]) + rng.normal(0, .012, 3)
    c = tint * (.20 + .72 * wrap)[..., None] + np.array([1, .99, .97]) * (.70 * window + .13 * halo)[..., None] + np.array([.62, .40, .36]) * (.42 * table)[..., None] + np.array([.10, .05, .12]) * (rim * np.clip(-u, 0, 1))[..., None] + np.array([.03, .10, .08]) * (rim * np.clip(u, 0, 1))[..., None]
    c = np.clip(c * shade, 0, None); c = np.where(c > .7, .7 + .3 * (1 - np.exp(-(c - .7) / .3)), c); c = 1.055 * c ** (1 / 2.4) - .055; c = np.clip(c, 0, 1); b = im[y0:y1, x0:x1]; b[:] = np.dstack([c, np.ones_like(d)]) * a[..., None] + b * (1 - a[..., None])
def shadow(im, x, y, r):
    x, y, r = x * S, y * S, r * S; o = r * .30; x0, x1, y0, y1 = max(0, int(x - r * 1.6)), int(x + r * 2.2), max(0, int(y - r * 1.6)), int(y + r * 2.2); yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32); d = np.hypot(xx - x - o, yy - y - o * 1.2) / r; b = im[y0:y1, x0:x1]; k = .55 * np.clip(1.35 - d, 0, 1) ** 1.3; b[..., :3] *= (1 - k[:b.shape[0], :b.shape[1]])[..., None]
def wire(im, P, w):
    x0, y0 = np.maximum(np.floor(P.min(0) * S - 12).astype(int), 0); x1, y1 = np.ceil(P.max(0) * S + 12).astype(int); b = im[y0:y1, x0:x1]                       # only the part the wire crosses
    for ww, c in ((w * 1.0, (.36, .26, .20)), (w * .66, (.74, .60, .47)), (w * .26, (1., .95, .86))):
        m = np.zeros(b.shape[:2], np.uint8); off = -(w - ww) * .22 * S; cv2.polylines(m, [np.round((P * S + off - (x0, y0)) * 16).astype(np.int32)], False, 255, max(1, int(round(ww * S))), cv2.LINE_AA, 4); a = (m / 255.).astype(np.float32)[..., None]; b[:] = np.float32([*c, 1.]) * a + b * (1 - a)
def curve(p, q, bend, n=40):
    t = np.linspace(0, 1, n)[:, None]; m = (p + q) / 2 + np.array([-(q - p)[1], (q - p)[0]]) * bend; return (1 - t) ** 2 * p + 2 * t * (1 - t) * m + t * t * q
def spray(seed, count, spread):
    rng = np.random.default_rng(seed); im = np.zeros((H * S, W * S, 4), np.float32); root = np.array([W / 2, H - 6.]); fork = np.array([W / 2 + rng.uniform(-14, 14), H * .60]); tips = []
    while len(tips) < count:                                                                                                                                      # tips fill a rounded crown without touching
        a = rng.uniform(-1, 1) * spread; d = rng.uniform(.36, 1.0) ** .7 * H * .50; p = fork + np.array([np.sin(a) * d * .98, -np.cos(a) * d]); r = rng.choice([19, 26, 34, 41], p=[.30, .32, .24, .14]) * rng.uniform(.92, 1.08) * (1.1 - .25 * abs(a) / spread)
        if all(np.hypot(*(p - q[0])) > (r + q[1]) * 1.12 for q in tips) and r + 8 < p[0] < W - r - 8 and p[1] > r + 8: tips.append((p, r, a))
        elif rng.random() < .002: break
    wire(im, curve(root, fork, rng.uniform(-.03, .03)), 5.4); order = rng.permutation(len(tips))
    for i in order: p, r, a = tips[i]; wire(im, curve(fork + np.array([rng.normal(0, 2), rng.uniform(-90, 46)]), p, np.sign(a) * rng.uniform(.03, .15)), 2.4)
    for i in sorted(order, key=lambda i: tips[i][1]): p, r, _ = tips[i]; shadow(im, p[0], p[1], r); pearl(im, p[0], p[1], r, rng, rng.uniform(.93, 1.04))
    im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA); al = im[..., 3:].clip(0, 1); rgb = (im[..., :3] / np.maximum(al, 1e-3)).clip(0, 1); out = (np.dstack([rgb, al]) * 255).astype(np.uint8); ys, xs = np.where(out[..., 3] > 4); return out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
if __name__ == '__main__':
    P = [spray(4, 26, .92), spray(9, 19, .70), spray(23, 32, 1.08)]
    for k, im in zip('abc', P):
        cv2.imencode('.webp', cv2.cvtColor(im, cv2.COLOR_RGBA2BGRA), [cv2.IMWRITE_WEBP_QUALITY, 93])[1].tofile(os.path.join(T, f'pearls-{k}.webp')); json.dump(dict(view='sprig', color='pearl'), open(os.path.join(T, f'pearls-{k}.json'), 'w', newline='\n'))
    if len(sys.argv) > 1:
        c = np.zeros((H, W * 3, 3), np.float32); c[:, :W + W // 2] = (200, 170, 160); c[:, W + W // 2:] = (52, 12, 24)
        for n, im in enumerate(P): h, w = im.shape[:2]; x = n * W + (W - w) // 2; a = im[..., 3:] / 255.; c[H - h:, x:x + w] = im[..., :3] * a + c[H - h:, x:x + w] * (1 - a)
        cv2.imwrite(sys.argv[1], c[..., ::-1].astype(np.uint8), [1, 90])
