"""Cut flower stems, lit by the shop's large window up and to the left. Writes public/maps/stems.webp: eight stems side by side, then their soft shadows.
Usage: python tools/render_stems.py [preview.jpg]"""
import os, sys
import numpy as np, cv2
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'maps'); CW, CH, S = 72, 1080, 3
def norm(v): return v / np.linalg.norm(v)
def lin(c): c = np.asarray(c, np.float32) / 255; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def srgb(v): v = np.clip(v, 0, 1); return np.where(v <= .0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - .055)
def mix(a, b, t): return a + (b - a) * t
def step(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
KEY = norm(np.array([-.55, -.62, .60])); HALF = norm(KEY + np.array([0, 0, 1.]))
def wave(rng, n, s):
    """Smooth random line of n values, s apart, with a spread of 1."""
    v = np.interp(np.arange(n) / s, np.arange(int(n / s) + 4), rng.normal(0, 1, int(n / s) + 4)); return cv2.GaussianBlur(v.astype(np.float32)[:, None], (1, 0), sigmaX=1e-3, sigmaY=max(1., s * .45)).ravel()
def grain(rng, h, w, sy, sx):
    v = cv2.GaussianBlur(rng.normal(0, 1, (h, w)).astype(np.float32), (0, 0), sigmaX=sx, sigmaY=sy); return v / v.std()
def stem(seed, base, tinge=None, red=0., width=1., nodes=(), scars=0, wax=0., tilt=45., turn=0., end=.93, pith=(214, 219, 176)):
    """turn: where the slanted cut looks, 0 = at us, 180 = away from us."""
    rng = np.random.default_rng(seed); h, w = CH * S, CW * S; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); yy += .5; xx += .5; r0 = 17 * S * width; Y = np.arange(h, dtype=np.float32)
    xc = w / 2 + S * (1.5 * wave(rng, h, 330 * S) + .3 * wave(rng, h, 70 * S)); r = r0 * (.95 + .08 * Y / h + .03 * wave(rng, h, 160 * S) + .008 * wave(rng, h, 18 * S)); side = [rng.choice([-1, 1]) for _ in nodes]
    for p, sd in zip(nodes, side): d = (Y - p * h) / r0; r = r * (1 + .08 * np.exp(-(d / .75) ** 2)); xc = xc + sd * r0 * .06 * np.exp(-(d / .9) ** 2)
    u = (xx - xc[:, None]) / r[:, None]; nz = np.sqrt(np.clip(1 - u * u, 0, 1)); th = np.arcsin(np.clip(u, -1, 1)) / np.pi + .5
    fibre = .62 * grain(rng, h, 72, 70 * S, 1.6) + .5 * grain(rng, h, 72, 26 * S, .7) + .3 * grain(rng, h, 72, 9 * S, .5); on = lambda t: cv2.remap(t.astype(np.float32), (th * 71).astype(np.float32), yy - .5, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    f = on(fibre); spots = on(grain(rng, h, 72, 3.2 * S, 1.1)); patch = on(grain(rng, h, 72, 60 * S, 9))
    a = lin(base) * (1 + .065 * f + .045 * spots)[..., None]; a = mix(a, lin(base) * np.float32([1.35, 1.2, .8]), (.42 * step(.1, 1.8, patch))[..., None])
    if tinge is not None: a = mix(a, lin(tinge) * (1 + .1 * f)[..., None], (red * step(-.5, .9, u * .8 + .5 * patch + .2 * wave(rng, h, 120 * S)[:, None]))[..., None])
    for p, sd in zip(nodes, side):                                                                 # a joint: a fine ring, and the scar of the leaf that was taken off, with its little bud
        q = (yy - p * h) / r0 - .16 * nz - .10 * u * sd; ring = np.exp(-(q / .06) ** 2) * .34 + np.exp(-((q - .12) / .12) ** 2) * -.14; a = a * (1 - ring * step(-1.2, .2, u * sd))[..., None]
        e = ((u - sd * .62) / .26) ** 2 + ((yy - p * h) / r0 + .30) ** 2 / .05; a = mix(a, lin((138, 126, 82)) * (1 + .1 * spots)[..., None], (.6 * step(1.35, .4, e))[..., None]); a = a * (1 - .26 * np.exp(-((e - 1.05) / .3) ** 2))[..., None]
    for _ in range(scars):                                                                         # where thorns were taken off
        p, c = rng.uniform(.06, .90) * h, rng.uniform(-.7, .7); e = ((u - c) / (.10 + .07 * nz)) ** 2 + ((yy - p) / r0 / rng.uniform(.22, .36)) ** 2; a = mix(a, lin((132, 116, 78)) * (1 + .12 * spots)[..., None], (.62 * step(1.4, .3, e))[..., None]); a = a * (1 - .24 * np.exp(-((e - 1.2) / .4) ** 2) * (yy > p))[..., None]
    slope = np.gradient(r)[:, None]; bump = np.gradient(cv2.GaussianBlur(f, (0, 0), S * .8), axis=1) * r0 * .03; N = np.dstack([u - bump, -np.broadcast_to(slope, u.shape) * .8, nz + .05]); N /= np.linalg.norm(N, axis=-1, keepdims=True)
    lam = np.clip((N @ KEY + .10) / 1.02, 0, 1) ** 1.15; hl = np.clip(N @ HALF, 0, 1); rim = (1 - nz) ** 2.2
    c = a * (.10 + .10 * nz + 1.16 * lam)[..., None] + (np.float32([1, .97, .90]) * ((.13 + .06 * wax) * hl ** 34 + .055 * hl ** 8)[..., None] * (1 + .30 * f)[..., None]) + a * (.20 * rim * step(0, 1, u))[..., None]; c = c * (1 - .42 * rim ** 1.6)[..., None]
    if wax: g = c.mean(-1, keepdims=True); c = mix(c, g * np.float32([.98, 1.02, .98]) + .015, .22 * wax)
    # the slanted cut
    t, z = np.radians(tilt), np.radians(turn); m = np.array([np.sin(t) * np.sin(z), np.cos(t), np.sin(t) * np.cos(z)]); ye = end * h + rng.uniform(-6, 6) * S; rr = r[:, None]; front = ye - rr * (m[0] * u + m[2] * nz) / m[1]; skin = np.abs(u) < 1
    al = (skin & (yy < front)).astype(np.float32)
    if m[2] > .02:
        Z = -((yy - ye) * m[1] + m[0] * u * rr) / m[2] / rr; ro = np.sqrt(u * u + Z * Z); face = (ro < 1) & (yy >= front); wob = ro + .02 * grain(rng, h, w, 2.4 * S, 2.4 * S); ang = np.arctan2(Z, u)
        p0, p1, p2 = lin(pith), lin(pith) * lin((208, 216, 164)) / lin((235, 235, 235)), lin(base) * 1.05; k = mix(p0, p1, step(.25, .78, wob)[..., None]); k = mix(k, p2, step(.88, 1.0, wob)[..., None])
        k = k * (1 - .20 * np.exp(-((wob - .74) / .045) ** 2) * (.6 + .4 * np.sin(ang * 13 + seed)) - .10 * np.exp(-(wob / .16) ** 2))[..., None] * (1 + .045 * grain(rng, h, w, .8 * S, .8 * S))[..., None]
        light = .56 + .13 * (Z * -.6 - u * .5) + .06 * np.clip(-m[0], 0, 1); k = k * light[..., None]; lip = np.exp(-((ro - .965) / .03) ** 2) * step(0, -.6, Z); k = k + lin((220, 226, 190)) * (.10 * lip)[..., None]
        c = np.where(face[..., None], k, c); al = np.maximum(al, face)
    near = np.clip((yy - front) / r0 + .5, 0, 1); c = np.where((al > 0)[..., None] & (yy < front)[..., None], c * (1 - .18 * near)[..., None], c)   # the skin dries a little where it was cut
    pm = np.dstack([c * al[..., None], al]).astype(np.float32); pm = cv2.resize(pm, (CW, CH), interpolation=cv2.INTER_AREA); A = pm[..., 3:]; return np.dstack([srgb(pm[..., :3] / np.maximum(A, 1e-4)), A[..., 0]])
STEMS = [dict(seed=3, base=(98, 124, 62), tinge=(124, 74, 56), red=.42, nodes=(.34, .78), scars=2, tilt=48, turn=24),
         dict(seed=8, base=(74, 103, 54), nodes=(.52,), scars=3, tilt=40, turn=-38, width=1.08),
         dict(seed=12, base=(126, 151, 82), width=.92, tilt=52, turn=8, wax=.4, pith=(222, 228, 186)),
         dict(seed=21, base=(112, 114, 66), tinge=(118, 68, 50), red=.55, nodes=(.16, .66), scars=3, tilt=44, turn=150, width=1.04),
         dict(seed=27, base=(118, 143, 112), nodes=(.30, .81), width=.84, wax=1., tilt=36, turn=30),
         dict(seed=33, base=(88, 118, 58), width=1.12, tilt=50, turn=-20, wax=.3, pith=(206, 214, 164)),
         dict(seed=40, base=(80, 104, 56), tinge=(110, 60, 48), red=.3, nodes=(.45, .88), scars=2, tilt=46, turn=-120),
         dict(seed=52, base=(106, 134, 70), nodes=(.70,), width=.96, scars=1, tilt=42, turn=52, pith=(210, 214, 170))]
if __name__ == '__main__':
    T = [stem(**q) for q in STEMS]; col = np.hstack(T); sh = np.hstack([np.dstack([np.full((CH, CW, 3), .05, np.float32), cv2.GaussianBlur(t[..., 3], (0, 0), 5.5)]) for t in T])
    A = (np.hstack([col, sh]) * 255 + .5).clip(0, 255).astype(np.uint8); out = os.environ.get('OUT', P); f = os.path.join(out, 'stems.webp')
    from PIL import Image; Image.fromarray(A).save(f, quality=88, alpha_quality=92, method=6); print(A.shape, os.path.getsize(f) >> 10, 'KB')
    if len(sys.argv) > 1:
        bg = np.float32([.86, .79, .71]); v = col[..., :3] * col[..., 3:] + bg * (1 - col[..., 3:]); low = cv2.resize(v[-420:], None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC); cv2.imwrite(sys.argv[1], (np.vstack([low, cv2.resize(v[:560], (low.shape[1], 1120), interpolation=cv2.INTER_CUBIC)]) * 255).clip(0, 255).astype(np.uint8)[..., ::-1], [1, 92])
