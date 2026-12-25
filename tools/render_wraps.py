"""Renders the wrapping paper of the bouquet studio: public/maps/{style}-{back,front,skirt}.webp, each also in small (-s)

Nothing here is drawn with waves. Every bouquet is wrapped in separate flat sheets, as a florist does it:
  1. a flat sheet (straight cut edges, square corners) is laid round the tie; its surplus width is gathered into irregular pleats
  2. the sheet is relaxed like real paper: it cannot stretch, it springs back when bent, it remembers pressed folds,
     it rests on the stems and flowers inside (projective dynamics, numpy + scipy)
  3. creases, crumples, folded-over lips, cut edges, trim lines, weave and fibres are added
  4. tools/softbox lights it with a large window from the upper left (soft shadows between the sheets, light through thin ones)
The browser colours the result (paintPaper in lib/engine/paper.ts).

Atlas: panels of 1400 x 1400 px side by side, all with the same alpha. 1000 x 1000 units, the tie at (500, 700).
  panel 1  light on the sheet, stored as sqrt(light / 1.5); a sheet facing the viewer has light 1
  panel 2  gloss, stored as sqrt(gloss)
  panel 3  only some styles: classic = the satin trim line, clear = how dense the film is, fabric and layered = light shining through
Usage: python tools/render_wraps.py [style ...] [--out=dir] [--preview=dir] [--draft]
Simulated sheets are kept in the temp folder, so a second run only renders. Everything takes about ten minutes.
"""
import sys, os, time, hashlib, tempfile
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')                          # many small sheets side by side: one thread each saves a lot of memory
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy import sparse as sp
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, zoom
from scipy.sparse.linalg import splu
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, 'softbox'))
from softbox import grid, render, studio

CX, TIE = 500., 700.
CACHE = os.path.join(tempfile.gettempdir(), 'wrap-sheets'); os.makedirs(CACHE, exist_ok=True)
D2R = np.pi / 180
nodes = lambda u, pts: np.interp(u, *np.array(pts, float).T)
def smooth01(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)
def normals(P): return unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)))

# =================================================================== 1. a flat sheet, gathered round the tie
# Sheet space: x right, height above the tie, z to the viewer. Flat layout: a along the string, b away from it (b < 0 is the skirt).
NU, NV, JT = 168, 148, 42                         # grid of a sheet, and the row that lies under the string

def flat(S, k=1):
    """Flat position of every grid point. The sheet's cut edges are the polylines hi (above the tie) and lo (below)."""
    nu, nv, jt = (NU - 1) * k + 1, (NV - 1) * k + 1, JT * k; u = np.linspace(0, 1, nu); hi, lo = nodes(u, S['hi']), nodes(u, S['lo'])
    if S.get('rough'): r = np.random.default_rng(S['seed'] + 5); e = lambda: gaussian_filter1d(r.normal(size=nu), .8 * k) * S['rough'] * 1.7; hi = hi + (e() if k > 1 else 0); lo = lo + (e() if k > 1 else 0)
    t = np.arange(nv)[None]; B = np.where(t <= jt, lo[:, None] * (1 - t / jt), hi[:, None] * (t - jt) / (nv - 1 - jt)); return np.stack([np.repeat((u * S['W'])[:, None], nv, 1), B], -1)

def index(S, k, a, b):
    """Flat position -> grid index of the sheet refined k times."""
    ia = np.clip(a / S['W'], 0, 1); hi, lo = nodes(ia, S['hi']), nodes(ia, S['lo']); jb = np.where(b < 0, (1 - b / lo) * JT, JT + b / hi * (NV - 1 - JT)); return [ia * (NU - 1) * k, np.clip(jb, 0, NV - 1) * k]
def at(F, S, k, a, b): return np.stack([map_coordinates(F[..., q], index(S, k, a, b), order=1, mode='nearest') for q in range(F.shape[-1])], -1)

def lean(a, wid, seed, sharp, knife):
    """Which way each strip of paper between two folds leans, -1..1: an irregular zigzag. Knife pleats fold back under themselves."""
    r = np.random.default_rng(seed); x = [a[0] - wid]; v = []; s = 1
    while x[-1] < a[-1] + wid:
        if r.random() < knife: p = r.uniform(1.1, 1.7); x += [x[-1] + wid * p, x[-1] + wid * (p + r.uniform(.35, .5))]; v += [.72 * s, -1.22 * s]
        else: x.append(x[-1] + wid * r.uniform(.5, 1.4)); v.append(s * r.uniform(.7, 1.05)); s = -s
    w = np.array(v)[np.clip(np.searchsorted(x, a) - 1, 0, len(v) - 1)]; return gaussian_filter1d(w, sharp / (a[1] - a[0]), mode='nearest')

def gather(S):
    """The sheet on a flaring cone round the tie. Pleats swallow exactly the surplus width, so no part of the paper is stretched."""
    F = flat(S); W = S['W']; b = np.linspace(F[..., 1].min() - 5, F[..., 1].max() + 5, 240); b[np.argmin(abs(b))] = 0; b.sort(); db = np.gradient(b); i0 = int(np.argmin(abs(b)))
    phi = np.linspace(*S['phi'], 700) * D2R; al = lambda q: np.interp(b, *q)[:, None] * D2R; sd = np.sin(phi)[None] ** 2; ang = al(S['side']) * sd + al(S['face']) * (1 - sd)
    run = lambda f: np.cumsum(f * db[:, None], 0) - np.cumsum(f * db[:, None], 0)[i0]; R, H = np.abs(run(np.sin(ang))), run(np.cos(ang)); rx, rz = S['ring']; C = np.stack([(rx + R) * np.sin(phi)[None], H, (rz + R) * np.cos(phi)[None]], -1)
    a = np.linspace(0, W, 2600); fine, wide, sharp = S['pleat']; w1, w2 = lean(a, fine, S['seed'], sharp, S['knife']), lean(a, wide, S['seed'] + 7, sharp * 2, S['knife'] * .4)
    r = np.random.default_rng(S['seed'] + 70); up = np.interp(a, np.linspace(0, W, 15), r.uniform(*S['merge'], 15)); dn = np.interp(a, np.linspace(0, W, 12), r.uniform(120, 600, 12))   # each gather dies out at its own height
    P = np.zeros((len(a), len(b), 3)); o = 1 if phi[1] > phi[0] else -1
    for m in range(len(b)):
        c = C[m]; s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; k = np.exp(-(abs(b[m]) / (up if b[m] > 0 else dn)) ** 1.5); w = (w1 * k + w2 * (1 - k)) * (1 - S['calm'] * smooth01((b[m] + 60) / 60) * smooth01((a / W - .70) / .16) - .6 * (1 - smooth01(a / W / .07))); lo, hi = 0., 1.62
        for _ in range(26):                                                  # how far must the strips lean to fit this circumference? (the overlapping end lies flat: calm)
            q = (lo + hi) / 2; lo, hi = (q, hi) if np.cos(q * w).mean() > s[-1] / W else (lo, q)
        p = np.cumsum(np.cos(lo * w)); p = (p - p[0]) / (p[-1] - p[0]) * s[-1]; n = np.cumsum(np.sin(lo * w)) * a[1]; n -= np.linspace(n[0], n[-1], len(n)); n -= gaussian_filter1d(n, wide * 1.6 / a[1]); n -= max(0, np.percentile(n, 93) - 9) * np.exp(-(b[m] / 80) ** 2)   # at the string the folds go inwards
        ph = np.interp(p, s, phi); N = unit(np.cross(np.gradient(c, axis=0), C[min(m + 1, len(b) - 1)] - C[max(m - 1, 0)])); N *= np.sign(N[:, 0] * np.sin(phi) + N[:, 2] * np.cos(phi))[:, None]
        for d in range(3): P[:, m, d] = np.interp(ph, phi[::o], c[::o, d]) + n * np.interp(ph, phi[::o], N[::o, d])
    q = [F[..., 0] / W * (len(a) - 1), np.interp(F[..., 1], b, np.arange(len(b)))]; return np.stack([map_coordinates(P[..., d], q, order=1, mode='nearest') for d in range(3)], -1), F

# =================================================================== 2. letting the paper settle
def relax(X, F, kb, steps, pull, pull_w, hold, soft_crease, memory, curl, gravity, growth, damp=.9, inertia=.01):
    """Projective dynamics on the grid X [nu, nv, 3]: edges keep their length, bending costs energy, pressed folds are remembered."""
    nu, nv = X.shape[:2]; n = nu * nv; q = np.arange(n).reshape(nu, nv); f = F.reshape(-1, 2)
    E = np.concatenate([np.stack([p.ravel(), r.ravel()], 1) for p, r in ((q[:-1], q[1:]), (q[:, :-1], q[:, 1:]), (q[:-1, :-1], q[1:, 1:]), (q[1:, :-1], q[:-1, 1:]))]); e = f[E[:, 0]] - f[E[:, 1]]
    if growth is not None: g = growth.ravel()[E].mean(1); e = e * np.stack([1 + g, 0 * g + 1], 1)                       # a stretched rim ruffles
    L0 = np.linalg.norm(e, axis=1); m = len(E); G = sp.csr_matrix((np.r_[np.ones(m), -np.ones(m)], (np.r_[np.arange(m), np.arange(m)], np.r_[E[:, 0], E[:, 1]])), (m, n))
    # The squared cotangent Laplacian of the flat sheet is the bending energy of a sheet that cannot stretch.
    a, b, c, d = (r.ravel() for r in (q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:])); T = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); I, J, V = [], [], []; area = np.zeros(n)
    for k in range(3):
        o, p, r = T[:, k], T[:, (k + 1) % 3], T[:, (k + 2) % 3]; e1, e2 = f[p] - f[o], f[r] - f[o]; cr = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) + 1e-6; w = np.clip((e1 * e2).sum(1) / cr, -.5, 8) * .5
        I += [p, r, p, r]; J += [r, p, p, r]; V += [w, w, -w, -w]; np.add.at(area, o, cr / 6)
    Lp = sp.csr_matrix((np.concatenate(V), (np.concatenate(I), np.concatenate(J))), (n, n)); stiff = np.zeros((nu, nv)); stiff[1:-1, 1:-1] = 1; stiff *= soft_crease; Lb = sp.diags(np.sqrt(stiff.ravel() / area)) @ Lp
    def rim(i): k = len(i) - 2; j = np.arange(k); return sp.csr_matrix((np.r_[np.ones(k), -2 * np.ones(k), np.ones(k)], (np.r_[j, j, j], np.r_[i[:-2], i[1:-1], i[2:]])), (k, n))
    Rm = sp.vstack([rim(q[0]), rim(q[-1]), rim(q[:, 0]), rim(q[:, -1])]) * (.35 / np.sqrt(np.median(L0))); pw = pull_w.ravel(); pt = pull.reshape(-1, 3)
    lu = splu((sp.diags(inertia + pw) + G.T @ G + kb * (Lb.T @ Lb + Rm.T @ Rm)).tocsc(), permc_spec='MMD_AT_PLUS_A', options=dict(SymmetricMode=True)); GT = G.T.tocsr(); A = area.reshape(nu, nv)
    h0 = (np.clip(((Lp @ X.reshape(-1, 3)).reshape(nu, nv, 3) * normals(X)).sum(-1) / A, -.14, .14) * memory + curl) * np.sqrt(A * stiff)
    x = X.reshape(-1, 3).copy(); xp = x.copy(); g = np.array(gravity) * area[:, None]
    for s in range(steps):
        y = x + damp * (x - xp) * (.5 if s % 40 == 0 else 1); xp = x; z = y
        for _ in range(2):
            v = G @ z; p = v * (L0 / (np.linalg.norm(v, axis=1) + 1e-9))[:, None]; z = lu.solve(inertia * y + g + pw[:, None] * pt + GT @ p + kb * (Lb.T @ (h0[..., None] * normals(z.reshape(nu, nv, 3))).reshape(-1, 3)))
        x = hold(z.reshape(nu, nv, 3)).reshape(-1, 3)
    return x.reshape(nu, nv, 3)

# What the paper is wrapped round: cut stems, stems, then the dome of flowers (height above the tie, radius).
DOME = ([-260, -215, -110, -30, 0, 120, 270, 380, 460, 560, 650, 705, 740], [270, 226, 122, 38, 22, 92, 195, 252, 266, 240, 170, 60, 0])
DOME_H = np.arange(-260., 741., 2.); DOME_R = gaussian_filter1d(PchipInterpolator(*DOME)(DOME_H), 12, mode='nearest'); DOME_R[-1] = 0
def dome_radius(h): return np.interp(h, DOME_H, DOME_R)                      # a round outline: every corner in it would press a crease into the sheets
def settle(S):
    """Simulates one sheet. Sheets do not push each other: section 6 draws them in wrapping order, so they never show through,
    and a sheet that rests on the edge of another one gets lumps that no florist would leave in."""
    src = open(__file__, encoding='utf8').read(); src = src[src.index('# ====') : src.index('# ====', src.index('def settle'))]
    key = hashlib.md5((repr(sorted(S.items())) + src).encode()).hexdigest(); f = os.path.join(CACHE, key + '.npy')
    if os.path.exists(f): return np.load(f)
    X, F = gather(S); nu, nv = X.shape[:2]; B = F[..., 1]; ii, jj = np.mgrid[0:nu, 0:nv]; t0, t1, t2, t3 = S['tie']
    w = np.maximum(t0 * np.exp(-(B / t1) ** 2) + t2, np.where(B < 0, t3, 0)); w[:, JT - 1:JT + 2] = 50; tgt = X.copy()      # the string holds the gathers, further out the sheet is free
    for u, where, p, k in S['hold']:                                                                           # the florist's hand: a corner is led to a place
        i, j = int(round(u * (nu - 1))), nv - 1 if where == 'top' else 0; g = np.exp(-((ii - i) ** 2 + (jj - j) ** 2) / 8.); m = g > .1; w[m] = np.maximum(w[m], k * g[m]); tgt[m] = X[m] + np.array(p, float) - X[i, j]
    def hold(x):
        r = dome_radius(x[..., 1]) * S['dome'] + S['off']; q = np.hypot(x[..., 0], x[..., 2] / .72); f = 1 + .4 * (np.where((q < r) & (r > 1), r / np.maximum(q, 1), 1) - 1); return x * np.stack([f, 1 + 0 * f, f], -1)
    cr = np.ones((nu, nv))
    for u0, v0, u1, v1, k in S['press']:                                                                       # folds pressed into the flat sheet bend easily
        p = np.array([u0 * nu, v0 * nv]); d = np.array([u1 * nu, v1 * nv]) - p; t = np.clip(((ii - p[0]) * d[0] + (jj - p[1]) * d[1]) / (d @ d), 0, 1); cr = np.where(np.hypot(ii - p[0] - t * d[0], jj - p[1] - t * d[1]) < .75, np.minimum(cr, k), cr)
    curl = np.zeros((nu, nv))
    for u, where, c, rad in S['curl']: curl += c * np.exp(-(np.linalg.norm(F - F[int(round(u * (nu - 1))), nv - 1 if where == 'top' else 0], axis=-1) / rad) ** 2)
    if S['roll']: curl += S['roll'] * np.exp(-((nodes(np.linspace(0, 1, nu), S['hi'])[:, None] - B) / 26) ** 2)        # the cut edge rolls outwards a little
    mem = S['memory'] * np.where(B > 0, np.exp(-(B / 280) ** 2), .9); gr = S['growth'] * smooth01((B - (nodes(np.linspace(0, 1, nu), S['hi'])[:, None] - 110)) / 110) if S['growth'] else None
    Y = relax(X, F, S['kb'], S['steps'], tgt, w, hold, cr, mem, curl * -np.sign(S['phi'][0]), S['gravity'], gr); np.save(f, Y); return Y

# =================================================================== 3. making it a real sheet
def refine(P, k): return np.stack([zoom(P[..., d], [((n - 1) * k + 1) / n for n in P.shape[:2]], order=3, mode='nearest') for d in range(3)], -1)

def crease(U, S, F, n, length, amp, width, aligned=.4, seed=0):
    """Presses n random creases into the surface: sharp ridges and valleys that fade out sideways and at their ends."""
    r = np.random.default_rng(S['seed'] * 13 + seed); h = np.zeros(U.shape[:2]); lo, hi = F[..., 1].min(), F[..., 1].max()
    for _ in range(n):
        c = np.array([r.uniform(0, S['W']), r.uniform(lo, hi)]); L = r.uniform(*length) / 2; w = r.uniform(*width); t = r.uniform(0, np.pi) if r.random() > aligned else np.arctan2(c[1] + 120 * np.sign(c[1] + .1), (c[0] - S['W'] / 2) * .8) + r.normal() * .2
        i = index(S, REF, np.clip(c[0] + np.array([-1, 1]) * (L + 3 * w), 0, S['W']), np.zeros(2))[0]; i0, i1 = int(i[0]), int(i[1]) + 1; f = F[i0:i1]; j = np.where((np.abs(f[len(f) // 2, :, 1] - c[1]) < L + 3 * w + 40))[0]
        if len(j) < 4: continue
        s = slice(j[0], j[-1] + 1); d = f[:, s] - c; x = d @ [np.cos(t), np.sin(t)]; y = d @ [-np.sin(t), np.cos(t)] + 7 * np.sin(x / L * 2 + c[0]) * (L / 90); e = np.clip(1 - (x / L) ** 2, 0, 1) ** 1.5
        h[i0:i1, s] += r.choice([-1, 1]) * r.uniform(.35, 1) * amp * w * np.exp(-np.sqrt(y * y + .3) / w) * e
    return h

def facets(F, S, gap, height, seed):
    """Crumpled paper: flat faces that meet in sharp ridges. gap = size of the faces."""
    from scipy.interpolate import LinearNDInterpolator
    r = np.random.default_rng(S['seed'] * 7 + seed); lo, hi = F[..., 1].min() - 2 * gap, F[..., 1].max() + 2 * gap; a, b = np.meshgrid(np.arange(-2 * gap, S['W'] + 2 * gap, gap), np.arange(lo, hi, gap * 1.25), indexing='ij'); p = np.stack([a, b], -1).reshape(-1, 2); p += r.uniform(-.48, .48, p.shape) * gap * [1, 1.25]
    f = LinearNDInterpolator(p, r.normal(size=len(p)) * height * r.choice([.25, 1, 1.5], len(p)))(F[::2, ::2].reshape(-1, 2)).reshape(F[::2, ::2].shape[:2]); return gaussian_filter(zoom(f, [n / m for n, m in zip(F.shape[:2], f.shape)], order=1), .7)

def fold_over(U, S, line, rho, lift):
    """Everything beyond a straight line of the flat sheet is folded back over the outside, with a soft roll instead of a sharp edge.
    line = ((u, distance below the cut edge), (u, distance))."""
    F = flat(S, REF); p0, p1 = (np.array([u * S['W'], nodes(u, S['hi']) - d]) for u, d in line); d = unit(p1 - p0); m = np.array([-d[1], d[0]]) * np.sign(d[0]); s = (F - p0) @ m; N = normals(U)
    N = unit(np.stack([gaussian_filter(N[..., q], 6) for q in range(3)], -1)); N *= np.sign((N[..., 0] * U[..., 0] + N[..., 2] * U[..., 2])[:, U.shape[1] // 2 :].mean())
    f = (s > 0) & (F[..., 1] > 0); sf = s[f]; p = F[f] - m * sf[:, None]; th = np.clip(sf / rho, 0, np.pi); back = np.maximum(sf - np.pi * rho, 0); q = p - m * back[:, None]
    fw = unit(at(U, S, REF, *p.T) - at(U, S, REF, *(p - m * 4).T)); V = U.copy(); V[f] = at(U, S, REF, *q.T) + at(N, S, REF, *q.T) * (rho * (1 - np.cos(th)) + lift * (back / 60) ** 1.6)[:, None] + fw * (rho * np.sin(th))[:, None]; return V

def world(P): return np.stack([CX + P[..., 0], TIE - P[..., 1], P[..., 2]], -1)
def tube(P, r):
    """A thin round thread along a line: the cut edge of the paper, which always catches a little light."""
    t = unit(np.gradient(P, axis=0)); n = unit(np.cross(t, [.3, .2, .93])); b = np.cross(t, n); a = np.linspace(0, 2 * np.pi, 7); return P[:, None] + r * (np.cos(a)[None, :, None] * n[:, None] + np.sin(a)[None, :, None] * b[:, None])

REF = 5                                            # the simulated grid is refined this many times
def pieces(S, U, M):
    """Meshes of one finished sheet, above and below the tie. Both contain the strip under the string, so no gap can show.
    'high' is the sheet well above the tie, to cast shadows: at the string all sheets run through each other."""
    F = flat(S, REF); jt = JT * REF; o = {k: M[k] for k in ('trans', 'rough', 'aniso', 'wrap') if k in M}; uv = np.stack(np.meshgrid(np.linspace(0, 1, U.shape[0]), np.linspace(0, 1, U.shape[1]), indexing='ij'), -1); tx = M['tex'](S) if M.get('tex') else None; out = {}
    for part, a, b in (('top', jt, U.shape[1]), ('bot', 0, jt + 2 * REF)):
        g = grid(world(U[:, a:b])); g['uv'] = (F[:, a:b] / M['tile'] if tx is None else uv[:, a:b][..., ::-1]).reshape(-1, 2); q = dict(mesh=g, **o)
        if M.get('bump'): q['bump'] = dict(map=M['bump'][0]() , scale=M['bump'][1]) if tx is None else dict(map=tx[1], scale=M['bump'][1])
        if tx is not None: q['tex'] = tx[0]
        out[part] = [q]
        if M.get('edge'):
            e = [U[0, a:b], U[-1, a:b], U[:, -1] if part == 'top' else U[:, 0]]; out[part] += [dict(mesh=grid(world(tube(p, M['edge']))), trans=.3, rough=.7) for p in e]
    a = jt + (U.shape[1] - jt) // 4; out['high'] = [dict(mesh=grid(world(U[:, a:])), **o)]; return out

def trim(S, U, dist, width):
    """A satin line woven into the paper, parallel to its cut edges, on both faces."""
    out = {'top': [], 'bot': []}; W = S['W']; N = normals(U)
    for part, key, sg in (('top', 'hi', -1), ('bot', 'lo', 1)):
        p = np.array(S[key], float); p[:, 0] *= W; k = max(int(np.ptp(p[:, 0]) / 1.2), 9); seg = [(p[i], p[i + 1]) for i in range(len(p) - 1)]; lines = []
        for (q0, q1) in seg:
            d = unit(q1 - q0); m = np.array([-d[1], d[0]]) * sg; lines.append((q0 + m * dist, d))
        pts = []                                                              # mitred corners, like a printed border
        for i in range(len(seg) + 1):
            if i == 0: q, d = lines[0]; pts.append(q + d * ((dist - q[0]) / d[0]))
            elif i == len(seg): q, d = lines[-1]; pts.append(q + d * ((W - dist - q[0]) / d[0]))
            else: (q, d), (r, e) = lines[i - 1], lines[i]; t = np.linalg.solve(np.stack([d, -e], 1), r - q); pts.append(q + d * t[0])
        pts = [np.array([dist, 0.])] + pts + [np.array([W - dist, 0.])]
        for q0, q1 in zip(pts[:-1], pts[1:]):
            L = np.linalg.norm(q1 - q0); t = np.linspace(0, 1, max(int(L / 1.2), 3))[:, None, None]; d = unit(q1 - q0); m = np.array([-d[1], d[0]]); c = q0 + (q1 - q0) * t + m * (np.linspace(-.5, .5, 5)[None, :, None] * width); P, n = at(U, S, REF, c[..., 0], c[..., 1]), at(N, S, REF, c[..., 0], c[..., 1])
            for s in (-.45, .45): out[part].append(dict(mesh=grid(world(P + n * s)), rough=.38, aniso=.6))
    return out

# =================================================================== 4. materials
def noise(n, sig, seed): r = np.random.default_rng(seed); f = gaussian_filter(r.normal(size=(n, n)), sig, mode='wrap'); return f / f.std()
def grain(): return .5 * noise(512, .8, 1) + .5 * noise(512, 2.2, 2)
def film_grain(): return noise(512, (9, 3), 3)
TEX = 2600
def flat_of_texel(S):
    j = np.linspace(0, NV - 1, TEX); u = np.linspace(0, 1, TEX); hi, lo = nodes(u, S['hi']), nodes(u, S['lo']); B = np.where(j[None] <= JT, lo[:, None] * (1 - j[None] / JT), hi[:, None] * (j[None] - JT) / (NV - 1 - JT)); return np.repeat((u * S['W'])[:, None], TEX, 1).astype(np.float32), B.astype(np.float32), hi, lo
def kraft_tex(S):
    """Natural kraft: long pale and dark fibres, a cloudy pulp, faint ribs from the paper machine."""
    a, b, _, _ = flat_of_texel(S); r = np.random.default_rng(S['seed']); n = 1024; img = np.zeros((n, n), np.float32)
    import cv2
    for _ in range(5200):
        p = r.uniform(0, n, 2); t = r.normal() * .9 + np.pi / 2; L = r.uniform(10, 46); k = np.linspace(-1, 1, 7)[:, None]; q = p + k * L / 2 * [np.cos(t), np.sin(t)] + (k ** 2) * r.normal() * 5 * np.array([-np.sin(t), np.cos(t)]); cv2.polylines(img, [np.round(q * 16).astype(np.int32)], False, float(r.choice([-1.2, -.5, .8, 1.])), 1, cv2.LINE_AA, 4)
    f = gaussian_filter(img, .6, mode='wrap'); cl = noise(n, 14, 5); q = [(a * 1.15) % n, (b * 1.15) % n]; s = lambda m: map_coordinates(m, q, order=1, mode='wrap')
    fi, c, g = s(f), s(cl), s(noise(n, .7, 6)); tone = .82 + .115 * fi + .035 * c + .035 * g + .016 * np.sin(a * 1.05); im = np.stack([np.clip(tone, 0, 1), np.ones_like(tone), .8 + 0 * tone, 1 + 0 * tone], -1); return (im.transpose(0, 1, 2) * 255).astype(np.uint8), (fi * .5 + g * .35)
def linen_tex(S):
    """Plain weave with slubs, threads of uneven thickness and a raw, fraying edge."""
    a, b, hi, lo = flat_of_texel(S); r = np.random.default_rng(S['seed']); T = S.get('thread', 3.4); n = 700
    wa, wb = (gaussian_filter1d(r.normal(size=(n, 256)), 12, axis=1) * 3.2 + r.normal(size=(n, 1)) * .55 for _ in range(2)); ph = noise(512, 40, S['seed']) * 1.4; dr = map_coordinates(ph, [a % 512, b % 512], order=1, mode='wrap')
    x, y = (a + dr) / T, (b + 300 + dr * .8) / T; i, j = np.floor(x).astype(int) % n, np.floor(y).astype(int) % n; fx, fy = x % 1 - .5, y % 1 - .5; th = lambda w, k, q: 1 + .16 * w[k, ((q * .55).astype(int)) % 256]
    ta, tb = .43 * th(wa, i, b), .43 * th(wb, j, a); up = ((i + j) % 2) * 2 - 1; ha = np.sqrt(np.clip(1 - (fx / ta) ** 2, 0, 1)) + .35 * up; hb = np.sqrt(np.clip(1 - (fy / tb) ** 2, 0, 1)) - .35 * up; ina, inb = np.abs(fx) < ta, np.abs(fy) < tb
    h = np.maximum(np.where(ina, ha, -.6), np.where(inb, hb, -.6)); tone = np.where(ina & (ha >= hb), .92 + .035 * wa[i, (b.astype(int) // 2) % 256], np.where(inb, .92 + .035 * wb[j, (a.astype(int) // 2) % 256], .55)); alpha = np.ones_like(a)
    for lim, sg in ((hi[:, None], 1), (lo[:, None], -1)):                    # at the raw edge the cross threads are gone and loose ends stick out
        d = (lim - b) * sg; fr = S.get('fray', 3.2) * (.7 + .35 * np.abs(wa[i, 7]) + .15 * noise(512, 9, 8)[(a.astype(int)) % 512, 0]); alpha = np.where((d < fr) & (~ina) & (d < 400), 0, alpha); alpha = np.where((d < (np.abs(wa[i, 40]) * 1.2 % 1) * 2.6), 0, alpha)
    for d, w in ((a, 0), (S['W'] - a, 0)): alpha = np.where((d < 3.2 + .8 * np.sin(b * .21) + .7 * np.sin(b * .083)) & (~inb), 0, alpha)
    im = np.stack([np.clip(tone, 0, 1), np.where(ina | inb, .8, 1.), .5 + 0 * a, alpha], -1); return (np.clip(im, 0, 1) * 255).astype(np.uint8), h

MAT = {
    'classic': dict(trans=.10, rough=.42, tile=280., bump=(grain, .035), edge=.55, crease=[(26, (80, 260), .085, (9, 22), .75)]),
    'matte': dict(trans=.10, rough=.75, tile=280., bump=(grain, .085), edge=.7, crumple=((95, 1.5),), crease=[(50, (70, 300), .17, (5, 20), .65), (40, (30, 90), .12, (2.5, 6), .3)]),
    'kraft': dict(trans=.06, rough=.62, tile=100., tex=kraft_tex, bump=(None, .10), edge=.8, crumple=((46, 3.6), (19, 1.05)), crease=[(150, (50, 240), .42, (5, 15), .4), (260, (14, 60), .34, (2.5, 6), .15)]),
    'clear': dict(trans=.9, rough=.16, tile=240., bump=(film_grain, .02), edge=.6, crumple=((58, 2.6), (24, .8)), crease=[(110, (60, 280), .26, (5, 16), .7), (160, (14, 80), .22, (2.5, 7), .4)]),
    'fabric': dict(trans=.38, rough=.95, tile=100., tex=linen_tex, bump=(None, .34), crease=[(70, (30, 140), .07, (7, 18), .3)]),
    'tissue': dict(trans=.85, rough=.6, tile=120., bump=(grain, .05), edge=.4, crumple=((30, .9),), crease=[(150, (30, 170), .16, (4, 12), .5)]),
}

# =================================================================== 5. the bouquets: which sheets, cut and folded how
SIDE = ([-230, -40, 0, 40, 120, 500], [65, 50, 6, 30, 41, 50]); FACE = ([-230, -40, 0, 40, 500], [46, 28, 5, 20, 34])
BSIDE = ([-230, -40, 0, 40, 120, 640], [67, 52, 6, 28, 36, 39]); BFACE = ([-230, -40, 0, 40, 640], [46, 28, 4, 14, 24])
BASE = dict(ring=(46, 38), pleat=(40, 150, .7), knife=.4, merge=(160, 520), kb=16., steps=180, memory=1.05, tie=(3., 60, .004, .05), hold=(), press=(), curl=(), gravity=(0, 0, 0), growth=0, dome=1., off=2, calm=0, roll=0)

def front(side, W, hi, lo, corner, **k):
    """A front sheet: starts far out on its own side (side = -1 left, 1 right), crosses the middle and ends on the other side."""
    k = {**BASE, 'side': SIDE, 'face': FACE, 'calm': .85, 'roll': .010, **k}; span = k.pop('span', (112, -46)); u = max(hi, key=lambda q: q[1])[0]
    return dict(k, W=W, phi=(span[0] * side, span[1] * side), hi=tuple(hi), lo=tuple(lo), hold=((u, 'top', (corner[0] * side, corner[1], corner[2]), .5),) + tuple(k['hold']))
def back(side, W, hi, lo, corner, **k):
    """A back sheet: from its own side round behind the flowers; its first corner stands up as a point."""
    k = {**BASE, 'side': BSIDE, 'face': BFACE, **k}; span = k.pop('span', (78, 216)); u = corner[3]
    return dict(k, W=W, phi=(span[0] * side, span[1] * side), hi=tuple(hi), lo=tuple(lo), hold=((u, 'top', (corner[0] * side, corner[1], corner[2]), .4),) + tuple(k['hold']), press=((u, .3, u, 1, .02),) + tuple(k['press']))

def layout(style):
    """Per style: back sheets from the rear forwards, front sheets from the lowest to the top one. Each is (sheet, material, finishing)."""
    lo1, lo2, lo3 = ((0, -200), (.42, -226), (1, -206)), ((0, -214), (.5, -204), (1, -224)), ((0, -190), (.3, -228), (.75, -200), (1, -218))
    if style == 'matte':                                                     # heavy Korean paper: three back sheets, a lined front, one wide lip
        m = dict(dome=.93)
        return dict(back=[(back(-1, 780, [(0, 470), (.36, 700), (.7, 640), (1, 560)], lo1, (262, 652, -120, .36), seed=31, off=20), 'matte', {}),
                          (back(-1, 820, [(0, 470), (.24, 705), (.5, 585), (.78, 650), (1, 540)], lo1, (398, 590, -40, .24), seed=12, curl=((.24, 'top', -.010, 90),)), 'matte', {}),
                          (back(1, 820, [(0, 480), (.26, 740), (.6, 580), (.86, 670), (1, 560)], lo2, (384, 645, -50, .26), seed=15, off=12, curl=((.26, 'top', -.010, 90),)), 'matte', {})],
                    front=[(front(1, 760, [(0, 500), (.13, 600), (1, 215)], lo3, (392, 440, 10), seed=21, off=0, span=(112, -30), **m), 'matte', {}),
                           (front(-1, 760, [(0, 470), (.1, 520), (1, 172)], lo2, (398, 378, 40), seed=9, off=3, span=(112, -36), **m, curl=((.1, 'top', .012, 80),)), 'matte', {}),
                           (front(1, 800, [(0, 500), (.09, 570), (1, 160)], lo1, (418, 408, 45), seed=4, off=7, span=(112, -60), **m), 'matte', dict(fold=((.09, 70), (.74, 0))))])
    if style == 'classic':                                                   # smooth florist's paper with a satin line, left over right
        m = dict(kb=22., pleat=(46, 170, .9), memory=.9, dome=.93)
        return dict(back=[(back(1, 800, [(0, 460), (.3, 676), (.66, 590), (1, 610)], lo2, (372, 560, -60, .3), seed=42, off=14, **m), 'classic', dict(trim=1)),
                          (back(-1, 820, [(0, 480), (.27, 745), (.62, 590), (.9, 668), (1, 600)], lo1, (396, 652, -45, .27), seed=47, **m), 'classic', dict(trim=1))],
                    front=[(front(1, 760, [(0, 470), (.1, 520), (1, 178)], lo2, (386, 372, 40), seed=52, off=1, span=(112, -34), **m), 'classic', dict(trim=1)),
                           (front(-1, 800, [(0, 490), (.09, 548), (1, 148)], lo1, (412, 398, 45), seed=57, off=6, span=(112, -62), **m, curl=((.09, 'top', .012, 90),)), 'classic', dict(trim=1))])
    if style == 'kraft':                                                     # stiff brown paper, crumpled by hand
        m = dict(kb=18., pleat=(44, 150, .6), knife=.3, memory=1.1, rough=.5, dome=.94)
        return dict(back=[(back(-1, 800, [(0, 450), (.3, 700), (.66, 610), (.85, 660), (1, 560)], lo3, (352, 648, -60, .3), seed=62, off=14, **m), 'kraft', {}),
                          (back(1, 800, [(0, 460), (.24, 668), (.58, 596), (.82, 690), (1, 560)], lo1, (402, 540, -40, .24), seed=66, **m), 'kraft', {})],
                    front=[(front(1, 760, [(0, 470), (.1, 520), (1, 176)], lo2, (398, 372, 40), seed=74, off=1, span=(112, -34), **m), 'kraft', {}),
                           (front(-1, 800, [(0, 500), (.1, 566), (1, 162)], lo1, (406, 402, 45), seed=84, off=6, span=(112, -60), **m), 'kraft', dict(fold=((.1, 60), (.72, 0)), rho=3.2, lift=9))])
    if style == 'fabric':                                                    # washed linen: hangs, folds softly, frays
        m = dict(kb=4., pleat=(30, 62, 3.), knife=.1, memory=.6, merge=(330, 900), gravity=(0, -.0002, 0), tie=(3., 60, .003, .03)); c = dict(calm=.4)
        return dict(back=[(back(1, 900, [(0, 470), (.26, 640), (.6, 600), (.85, 640), (1, 570)], lo2, (360, 610, -50, .26), seed=82, off=14, **m), 'fabric', {}),
                          (back(-1, 900, [(0, 480), (.24, 665), (.6, 590), (.86, 650), (1, 560)], lo1, (396, 540, -40, .24), seed=86, **m), 'fabric', {})],
                    front=[(front(-1, 860, [(0, 480), (.1, 520), (1, 190)], lo2, (394, 366, 40), seed=93, off=1, span=(112, -36), **m, **c), 'fabric', {}),
                           (front(1, 860, [(0, 490), (.1, 545), (1, 168)], lo1, (404, 384, 45), seed=97, off=6, span=(112, -58), **m, **c), 'fabric', {})])
    if style == 'clear':                                                     # crisp film
        m = dict(kb=14., pleat=(44, 130, .5), knife=.35, memory=1.1, dome=.95)
        return dict(back=[(back(1, 780, [(0, 480), (.3, 720), (.66, 610), (1, 640)], lo2, (366, 642, -60, .3), seed=102, off=14, **m), 'clear', {}),
                          (back(-1, 800, [(0, 470), (.25, 684), (.6, 596), (.84, 700), (1, 600)], lo1, (400, 556, -45, .25), seed=106, **m), 'clear', {})],
                    front=[(front(-1, 760, [(0, 480), (.1, 530), (1, 176)], lo2, (398, 384, 40), seed=113, off=1, span=(112, -36), **m), 'clear', {}),
                           (front(1, 800, [(0, 500), (.09, 556), (1, 152)], lo3, (412, 402, 45), seed=117, off=6, span=(112, -60), **m), 'clear', {})])
    m = dict(dome=.93, kb=20., knife=.12); t = dict(kb=.8, pleat=(30, 84, 2.), knife=.2, memory=.5, growth=.32, merge=(140, 500), tie=(3., 60, .003, .03))   # layered: matte paper over ruffled tissue
    return dict(back=[(back(1, 860, [(0, 520), (.27, 770), (.62, 660), (.86, 740), (1, 650)], lo3, (396, 672, -70, .27), seed=122, off=22, **t), 'tissue', dict(opacity=.48)),
                      (back(-1, 860, [(0, 520), (.25, 750), (.58, 650), (.82, 725), (1, 640)], lo2, (408, 640, -70, .25), seed=126, off=18, **t), 'tissue', dict(opacity=.48)),
                      (back(1, 800, [(0, 460), (.27, 690), (.62, 570), (.86, 640), (1, 560)], lo2, (366, 600, -50, .27), seed=131, off=10, **m), 'matte', {}),
                      (back(-1, 800, [(0, 460), (.25, 670), (.6, 570), (.84, 630), (1, 540)], lo1, (372, 566, -45, .25), seed=135, **m), 'matte', {})],
                front=[(front(-1, 840, [(0, 520), (.1, 574), (1, 210)], lo3, (412, 420, 25), seed=142, off=0, **t), 'tissue', dict(opacity=.48)),
                       (front(1, 840, [(0, 530), (.1, 590), (1, 200)], lo2, (424, 436, 30), seed=146, off=3, **t), 'tissue', dict(opacity=.48)),
                       (front(-1, 760, [(0, 450), (.1, 492), (1, 158)], lo2, (384, 356, 45), seed=151, off=5, span=(112, -34), **m), 'matte', {}),
                       (front(1, 800, [(0, 470), (.09, 520), (1, 146)], lo1, (398, 372, 50), seed=160, off=9, span=(112, -60), **m), 'matte', {})])

# =================================================================== 6. light, layers and files
def finish(S, X, mat, fx):
    U = refine(X, REF); F = flat(S, REF); M = MAT[mat]; far = .12 + .88 * smooth01((np.abs(F[..., 1]) - 25) / 110)       # tight gathers leave no room for crumples
    N = normals(U); k = np.linalg.norm(np.gradient(N, axis=0), axis=-1) + np.linalg.norm(np.gradient(N, axis=1), axis=-1); far = far / (1 + (gaussian_filter(k, 3) / .055) ** 2)
    for q, (n, length, amp, width, al) in enumerate(M['crease']): U = U + normals(U) * crease(U, S, F, int(n * fx.get('creases', 1)), length, amp, width, al, q)[..., None] * far[..., None]
    for q, (gap, h) in enumerate(M.get('crumple', ())): U = U + normals(U) * facets(F, S, gap, h, q)[..., None] * far[..., None]
    if fx.get('fold'): U = fold_over(U, S, fx['fold'], fx.get('rho', 2.4), fx.get('lift', 5))
    p = pieces(S, U, M); p['trim'] = trim(S, U, 14, 3.4) if fx.get('trim') else dict(top=[], bot=[]); return p

def shop_light(n, w=.24):
    """The studio window plus what a pale table throws back up on to the front of the wrap."""
    k = int(n * .16); r = np.random.default_rng(3); i = np.arange(k); rad = np.sqrt((i + .5) / k) * .75; a = i * 2.39996; d = unit(np.array([-.12, .52, .84])); t = unit(np.cross(d, [1, 0, 0])); b = np.cross(d, t); v = unit(d + rad[:, None] * (np.cos(a)[:, None] * t + np.sin(a)[:, None] * b)); o = np.concatenate([studio(n - k), np.c_[v, np.full(k, w / k)]]); return o[r.permutation(len(o))]

def blossom_dome(k=.93, low=-40):
    h = np.linspace(low, 735, 90); a = np.linspace(0, 2 * np.pi, 121); r = dome_radius(h) * k; return dict(mesh=grid(world(np.stack([r * np.sin(a)[:, None], np.repeat(h[None], 121, 0), .72 * r * np.cos(a)[:, None]], -1))))

class Shot:
    """Accumulates layers: light, light through, gloss (all times alpha), alpha, plus the third panel."""
    def __init__(s, size): s.c = np.zeros((size, size, 3)); s.a = np.zeros((size, size))
    def add(s, c, a): s.c = s.c * (1 - a[..., None]) + c * a[..., None]; s.a = s.a * (1 - a) + a

def join(front, skirt):
    """Above and below the string is one and the same paper. The skirt atlas starts a little above the string: there it takes over the
    light of the front, drifts into its own further down, and the front fades out over it."""
    H = len(front.a); y0, y1 = int((TIE - 8) / 1000 * H), int((TIE - 2) / 1000 * H); r = slice(y0, y1); y = np.arange(H); f = lambda S: (S.c[r].sum(0) + 1e-4) / (S.a[r].sum(0) + 1e-4)[:, None]
    ok = (front.a[r].min(0) > .9) & (skirt.a[r].min(0) > .9); k = gaussian_filter1d(np.clip(np.where(ok[:, None], f(front) / f(skirt), 1), .4, 1.7), 1.2, axis=0); w = np.exp(-(np.maximum(y - y1, 0) / (.035 * H)) ** 1.5)
    skirt.c *= 1 + (k[None] - 1) * w[:, None, None]; e = np.where(skirt.a[r].min(0) > .9, 1 - smooth01((y[:, None] - y0) / (y1 - y0)), 1); front.c *= e[..., None]; front.a *= e

def build(style, sims, size, lights, shadow):
    Y = layout(style); kw = dict(size=(size, size), lights=shop_light(lights), shadow=shadow); out = {}; P = {g: [(finish(S, X, m, fx), m, fx) for (S, m, fx), X in zip(Y[g], sims[g])] for g in ('back', 'front')}
    ghost = lambda ms: [dict(m, holdout='hidden') for m in ms]; solid = lambda g: [m for p, mat, _ in P[g] if mat not in ('tissue', 'clear') for m in p['high']]
    def shoot(vis, hid=()):
        L, N = render([*vis, *ghost(hid)], **kw); a = np.clip(L[..., 3], 0, 1); c = np.maximum(a, 1e-3)[..., None]; nz = np.abs(N[..., 2] / c[..., 0] * 2 - 1); return L[..., :3] / c, a, np.clip(nz, .05, 1)
    def group(todo, part, hid):
        """Sheets are drawn one by one in the order they were wrapped, so a lower one can never poke through. Each is shaded by those above it."""
        S = Shot(size); mask = np.zeros((size, size))
        for i, (p, mat, fx) in enumerate(todo):
            tr = p['trim'][part]; above = [m for q, k, _ in todo[i + 1:] if k != 'tissue' for m in q[part]]; c, a, nz = shoot(p[part] + tr, [*hid, *above])
            if mat == 'tissue': a = a * (1 - (1 - fx.get('opacity', .5)) ** (nz ** -.75))
            t = np.clip(render([*[dict(m, holdout=True) for m in p[part]], *tr], size=(size, size), lights=studio(24), shadow=256)[0][..., 3] / np.maximum(a, 1e-3), 0, 1) if tr else 0; S.add(c, a); mask = mask * (1 - a) + t * a
        return S, mask / np.maximum(S.a, 1e-3)

    if style == 'clear':                                                     # film: every sheet adds a little haze, its creases and cut edges add light
        def film(todo, part):
            cov = np.zeros((size, size)); den = cov.copy(); li = cov.copy(); gl = cov.copy()
            for p, _, _ in todo:
                sheet, edge = p[part][:1], [dict(m, trans=0) for m in p[part][1:]]; c, a, nz = shoot([dict(m, casts=False) for m in sheet]); e = render(edge, size=(size, size), lights=studio(24), shadow=256)[0][..., 3]
                d = a * (1 - (1 - .105) ** (nz ** -1.15)); d = 1 - (1 - d) * (1 - .5 * np.clip(e, 0, 1)); l = (c[..., 0] + c[..., 1]) / .69; li = li * (1 - d) + l * d; den = den * (1 - d) + d; gl = gl * (1 - .25 * a) + c[..., 2] * a; cov = np.maximum(cov, np.maximum(a, e))
            q = np.maximum(den, 1e-3); S = Shot(size); S.a = cov; S.c = np.stack([li / q * .69, 0 * li, gl / np.maximum(cov, 1e-3)], -1) * cov[..., None]; return S, den / np.maximum(cov, 1e-3)
        out = {'back': film(P['back'], 'top'), 'front': film(P['front'], 'top'), 'skirt': film(P['back'] + P['front'], 'bot')}; join(out['front'][0], out['skirt'][0])
    else:
        order = P['back'] + P['front']; dome = [blossom_dome()]
        b0, m0 = group(P['back'], 'top', solid('front')); b1, _ = group(P['back'], 'top', solid('front') + dome); b0.c = .45 * b0.c + .55 * b1.c   # part of the flowers' shadow: their number is not known here
        f, m1 = group(P['front'], 'top', solid('back')); s, m2 = group(order, 'bot', solid('front') + [blossom_dome(low=90)]); join(f, s); out = {'back': (b0, m0), 'front': (f, m1), 'skirt': (s, m2)}
    return out

def write(style, part, S, third, out, H):
    a = np.clip(S.a, 0, 1); c = S.c / np.maximum(a, 1e-3)[..., None]; W3 = {'classic': third, 'clear': third, 'fabric': c[..., 1], 'layered': c[..., 1]}.get(style)
    light = .03 + c[..., 0] + (c[..., 1] if style not in ('fabric', 'layered', 'clear') else 0); p = [np.sqrt(np.clip(light / .69 / 1.5, 0, 1)), np.sqrt(np.clip(c[..., 2], 0, 1))]
    if W3 is not None: p.append(np.sqrt(np.clip(W3 / .69 / 1.5, 0, 1)) if style in ('fabric', 'layered') else np.clip(W3, 0, 1))
    m = a > .02; w = gaussian_filter(m.astype(float), 6) + 1e-6; im = np.zeros((H, H * len(p), 4), np.uint8)
    for i, q in enumerate(p): im[:, i * H:(i + 1) * H, :3] = (np.where(m, q, gaussian_filter(np.where(m, q, 0), 6) / w) * 255 + .5).astype(np.uint8)[..., None]; im[:, i * H:(i + 1) * H, 3] = (a * 255 + .5).astype(np.uint8)
    f = os.path.join(out, f'{style}-{part}.webp'); Image.fromarray(im).save(f, quality=90, alpha_quality=95, method=5); thumb(f); return im

def thumb(f, n=240):
    """The same atlas in small, for the buttons of the wrapping panel."""
    im = Image.open(f); im.resize((n * round(im.width / im.height), n), Image.BOX).save(f.replace('.webp', '-s.webp'), quality=88, alpha_quality=90, method=6)

# =================================================================== 7. preview, coloured like paintPaper
HEX = dict(burgundy='#651A2C', black='#26242A', ivory='#EFE6DC', white='#F8F7F6', blush='#E3B9B4', champagne='#D7B99A', beige='#C9AF92')
def paint(im, hexc, style):
    """The same sums as paintPaper, in linear light."""
    H = im.shape[0]; q = im[..., 0].astype(float) / 255; l, g = q[:, :H] ** 2 * 1.5, q[:, H:2 * H] ** 2; t = q[:, 2 * H:] if im.shape[1] > 2 * H else None; a = im[:, :H, 3] / 255.
    base = (np.array([int(hexc[i:i + 2], 16) for i in (1, 3, 5)]) / 255.) ** 2.2; hue = base / base.max(); s = np.clip(1 - l, 0, 1)[..., None]; pale = base.max() * hue.min(); deep = (.14 + 2.4 * hue.min() ** 3 + np.array([0, .03, .085]) * 2.2 * pale / np.maximum(-np.log(hue), 1e-3))
    if style == 'clear':                                                      # tinted film: visible where it is dense or catches the light
        body = hue ** .5 * base.max() ** .35 * (.35 + .65 * np.minimum(l, 1.2))[..., None]; w = .76 * np.tanh(g * 1.9); al = t + w * (1 - t); c = (body * (t * (1 - w))[..., None] + w[..., None]) / np.maximum(al, 1e-3)[..., None]; return np.concatenate([np.clip(c, 0, 1) ** (1 / 2.2), (a * al)[..., None]], -1)
    c = base * hue ** (deep * s) * l[..., None] + base ** 2 * hue ** .5 * .32 * s + g[..., None] * (.07 if style == 'classic' else .05) * (.35 + .65 * hue)
    if style == 'classic': k = (t * .8)[..., None]; r = np.array([.62, .43, .27]) if base.max() < .4 else base * np.array([.74, .60, .46]); c = c * (1 - k) + k * r * (l + g * .5)[..., None]
    elif t is not None: c = c + base * hue ** .6 * (t ** 2 * 1.5)[..., None]                       # light through the sheet
    c = np.where(c > .72, .72 + .28 * np.tanh((c - .72) / .28), c); return np.concatenate([np.clip(c, 0, 1) ** (1 / 2.2), a[..., None]], -1)
def lay(bg, im): return im[..., :3] * im[..., 3:] + bg * (1 - im[..., 3:])
def mock(ims, hexc, style, bg, flowers=None):
    """The wrap round a rough bunch of flowers, only to judge it."""
    H = ims['back'].shape[0]; c = np.ones((H, H, 3)) * bg; c = lay(c, paint(ims['back'], hexc, style))
    if flowers is not None: f = np.asarray(flowers.resize((H, H))).astype(float) / 255; c = lay(c, f)
    return lay(lay(c, paint(ims['skirt'], hexc, style)), paint(ims['front'], hexc, style))

def simulate_all(styles, pool):
    jobs = {s: {g: [pool.submit(settle, S) for S, _, _ in layout(s)[g]] for g in ('back', 'front')} for s in styles}; return {s: {g: [j.result() for j in q] for g, q in d.items()} for s, d in jobs.items()}

if __name__ == '__main__':
    arg = {a.split('=')[0]: a.split('=', 1)[-1] for a in sys.argv[1:] if a.startswith('--')}; styles = [a for a in sys.argv[1:] if not a.startswith('--')] or ['classic', 'matte', 'clear', 'kraft', 'fabric', 'layered']
    draft = '--draft' in arg; out = arg.get('--out', os.path.join(HERE, '..', 'public', 'maps')); os.makedirs(out, exist_ok=True); H, n, sh = (1000, 128, 2048) if draft else (1400, 384, 4096); t = time.time()
    with ProcessPoolExecutor(int(arg.get('--jobs', 4))) as pool: sims = simulate_all(styles, pool)
    print('sheets settled', round(time.time() - t), 's', flush=True)
    for s in styles:
        t = time.time(); ims = {p: write(s, p, S, m, out, H) for p, (S, m) in build(s, sims[s], H, n, sh).items()}; print(s, round(time.time() - t), 's', [os.path.getsize(os.path.join(out, f'{s}-{p}.webp')) >> 10 for p in ims], 'KB', flush=True)
        if '--preview' in arg:
            fl = Image.open(os.path.join(HERE, 'mock-flowers.png')) if os.path.exists(os.path.join(HERE, 'mock-flowers.png')) else None
            im = np.concatenate([mock(ims, HEX[c], s, b, fl) for c, b in (('ivory', (.86, .78, .74)), ('burgundy', (.93, .89, .85)))], 1); Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(os.path.join(arg['--preview'], f'wrap-{s}.png'))
