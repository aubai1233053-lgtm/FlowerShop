"""Soft studio lighting for thin surfaces (paper, fabric, ribbon, leaves). See softbox.mjs for the shader.

World: x right, y down, z towards the viewer; the camera looks straight at the x/y plane (orthographic).
    from softbox import grid, studio, render
    light, geo = render([dict(mesh=grid(P), trans=.35, rough=.6)], view=(0, 0, 1000, 1000), size=(2000, 2000))
light[..., 0] diffuse light, [..., 1] light coming THROUGH the sheet, [..., 2] gloss, [..., 3] coverage (all premultiplied by coverage)
geo[..., :3] normal * .5 + .5, geo[..., 3] mesh number / 255 (premultiplied by coverage)
Mesh options: trans 0..1 translucency, rough .1..1 gloss roughness, aniso 0..1 satin sheen across the tangent (first grid axis),
wrap 0..1 softens the light edge, casts=False casts no shadow, holdout='hidden' only casts shadows, holdout=True also masks what is behind it,
bump=dict(map=2D array tiled over uv, scale=strength); tex=[h, w, 4] uint8 over uv: R tones the light, G the light coming through, B the gloss, A cuts holes. uv comes from grid(); pass uv_scale to tile."""
import json, os, shutil, subprocess, tempfile
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))

def grid(P, uv_scale=(1, 1), keep=None):
    """P[nu, nv, 3] -> mesh. keep: optional [nu-1, nv-1] mask of the quads to keep."""
    P = np.asarray(P, np.float32); n, m = P.shape[:2]; i = np.arange(n * m, dtype=np.uint32).reshape(n, m); a, b, c, d = i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]
    q = np.stack([a, b, c, a, c, d], -1); q = q[keep] if keep is not None else q.reshape(-1, 6)
    du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1); nor = np.cross(du, dv); nor /= np.linalg.norm(nor, axis=-1, keepdims=True) + 1e-9; tan = du / (np.linalg.norm(du, axis=-1, keepdims=True) + 1e-9)
    u, v = np.meshgrid(np.linspace(0, uv_scale[0], n), np.linspace(0, uv_scale[1], m), indexing='ij')
    return dict(pos=P.reshape(-1, 3), idx=q.reshape(-1), nor=nor.reshape(-1, 3), tan=tan.reshape(-1, 3), uv=np.stack([u, v], -1).reshape(-1, 2))

def studio(n=384, key=(-.55, -.70, .62), key_size=.42, key_w=.62, fill=(.85, -.1, .5), fill_w=.13, dome_w=.42, seed=1):
    """The shop's light: one large window up and to the left, a weak fill from the right, soft light from everywhere in front and above.
    Returns [x, y, z, weight]; a flat sheet facing the viewer receives about 0.75."""
    r = np.random.default_rng(seed); u = lambda v: np.asarray(v, float) / np.linalg.norm(v); out = []
    nk, nf = int(n * .42), int(n * .12); nd = n - nk - nf
    def cap(d, size, k):
        d = u(d); t = u(np.cross(d, [.3, .9, .1])); b = np.cross(d, t); i = np.arange(k); rad = np.sqrt((i + .5) / k) * size; a = i * 2.39996 + r.random() * 6; v = d + rad[:, None] * (np.cos(a)[:, None] * t + np.sin(a)[:, None] * b); return v / np.linalg.norm(v, axis=1, keepdims=True)
    for v in cap(key, key_size, nk): out.append([*v, key_w / nk])
    for v in cap(fill, .6, nf): out.append([*v, fill_w / nf])
    i = np.arange(nd); z = 1 - (i + .5) / nd * 1.25; a = i * 2.39996; s = np.sqrt(np.clip(1 - z * z, 0, 1)); v = np.stack([np.cos(a) * s, np.sin(a) * s, z], 1); w = np.clip(.72 - .45 * v[:, 1], .1, None); w = w / w.sum() * dome_w * 1.6
    out += [[*q, k] for q, k in zip(v, w)]; o = np.array(out); return o[r.permutation(len(o))]

def render(meshes, view=(0, 0, 1000, 1000), size=(2000, 2000), lights=None, shadow=3072, bias=None):
    lights = studio() if lights is None else np.asarray(lights); d = tempfile.mkdtemp(prefix='softbox-'); S = dict(size=list(size), view=list(view), lights=np.round(lights, 6).tolist(), shadow=shadow, meshes=[])
    if bias is not None: S['bias'] = bias
    try:
        for k, m in enumerate(meshes):
            q = {a: b for a, b in m.items() if a not in ('mesh', 'bump', 'tex')}; g = m['mesh']
            for a, t in (('pos', np.float32), ('idx', np.uint32), ('nor', np.float32), ('tan', np.float32), ('uv', np.float32)):
                if g.get(a) is not None: f = f'{k}-{a}.bin'; np.ascontiguousarray(g[a], t).tofile(os.path.join(d, f)); q[a] = f
            if m.get('bump'): b = np.ascontiguousarray(m['bump']['map'], np.float32); b.tofile(os.path.join(d, f'{k}-bump.bin')); q['bump'] = dict(file=f'{k}-bump.bin', w=b.shape[1], h=b.shape[0], scale=m['bump'].get('scale', 1))
            if m.get('tex') is not None: t = np.ascontiguousarray(m['tex'], np.uint8); t.tofile(os.path.join(d, f'{k}-tex.bin')); q['tex'] = dict(file=f'{k}-tex.bin', w=t.shape[1], h=t.shape[0])
            S['meshes'].append(q)
        json.dump(S, open(os.path.join(d, 'scene.json'), 'w')); r = subprocess.run(['node', os.path.join(HERE, 'softbox.mjs'), os.path.join(d, 'scene.json')], capture_output=True, text=True, timeout=140)
        if r.returncode: raise RuntimeError(r.stderr or r.stdout)
        return tuple(np.fromfile(os.path.join(d, n + '.f32'), np.float32).reshape(size[1], size[0], 4) for n in ('light', 'geo'))
    finally: shutil.rmtree(d, ignore_errors=True)
