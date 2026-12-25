"""Florist's bows for the bouquet studio: public/maps/bow-{classic,double,trailing,band}.webp and bow-strap.webp

    python tools/render_bows.py [style ...] [--out=DIR] [--preview=DIR]        about 30 s a style, all side by side

Every bow is a handful of ribbon strips (band round the stems, tails, loops, knot). The band is a picture of its own (strap): the browser
stretches it to the waist of the paper, whatever the size of the bow. A strip is designed as a centre line, the turn of the
ribbon about that line, and folds across it that keep the width of the cloth; the loops and the knot are then settled as cloth
(position-based dynamics: no stretch, little shear, bending, weight, contact) so that they take real gathers and never cut through each
other. The strips are lit by softbox_ribbon.mjs (a copy of tools/softbox/softbox.mjs that also writes velvet, grosgrain and organza).

Map space: 600 x 600 units, x right, y down, z to the viewer, the knot at (300, 250), 2 px per unit.
Atlas: 3 x 2 panels with one shared alpha, grey g = 255 * sqrt(value / TOP). Each panel holds the part of the map that bows use, units
x 104-520, y 96-600 (832 x 1008 px), which saves the browser 40 % of the decoding:
    light (soft light) | gloss (satin sheen) | pile (velvet sheen)
    ribs (light on grosgrain) | veil (organza: opacity of all layers) | glow (organza: light in them)
and below them, at the left, one opaque 300 px panel for the whole map: the share of light the bow keeps from the paper (its soft contact shadow).
The strap has the same six panels, 4 px per unit, for x 246-354 and y 222-282 only, and no contact shadow.
lib/engine/ribbon.ts (paintRibbon) turns this into a coloured bow; colour() below does the same sums, for the previews."""
import json, os, shutil, subprocess, sys, tempfile, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy.interpolate import CubicSpline
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d as gf
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__))
SOFTBOX = os.path.join(HERE, 'softbox')
SHADER = os.path.join(SOFTBOX, 'softbox_ribbon.mjs')
sys.path.insert(0, SOFTBOX)
from softbox import grid, studio
OUT = os.path.join(HERE, '..', 'public', 'maps')
F = np.float32; K = np.array([300., 250., 0.]); pi = np.pi

# ------------------------------------------------------------------------------------------------ small tools
def meander(s, th):
    """Cross-section of a gathered ribbon. s [nv]: position across, th [nu, nv]: how far the sheet leans out of its plane there (radians).
    Returns X (across) and Z (out of plane); the width measured along the cloth is kept exactly."""
    ds = s[1] - s[0]; mid = (th[:, 1:] + th[:, :-1]) / 2; z = np.zeros((len(th), 1))
    X = np.concatenate([z, np.cumsum(np.cos(mid), 1) * ds], 1); Z = np.concatenate([z, np.cumsum(np.sin(mid), 1) * ds], 1)
    Z -= Z.mean(1, keepdims=True); X -= (X[:, :1] + X[:, -1:]) / 2
    return X, Z

def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)

def smooth(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def wander(r,n,scale,amp=1.):
    """smooth random curve of n samples"""
    q=gf(r.normal(size=n+8*int(scale)),scale)[4*int(scale):][:n]; return q/(q.std()+1e-9)*amp
def noise2(r,n,m,a,b):
    q=gaussian_filter(r.normal(size=(n+int(8*a),m+int(8*b))),(a,b))[int(4*a):,int(4*b):][:n,:m]; return q/(q.std()+1e-9)
def refine(P, nu, nv, order=3):
    """Smooth resampling of a strip to nu x nv points (cubic splines along both axes)."""
    a = CubicSpline(np.linspace(0, 1, P.shape[0]), P, axis=0)(np.linspace(0, 1, nu)); return CubicSpline(np.linspace(0, 1, P.shape[1]), a, axis=1)(np.linspace(0, 1, nv))

# ------------------------------------------------------------------------------------------------ cloth
class Cloth:
    """Pieces are stacked along u; 'piece' ids cut the links between them."""
    def __init__(s, pieces, h_scale=1):
        s.nv = pieces[0]['P'].shape[1]; s.P = np.concatenate([p['P'] for p in pieces]).astype(F); s.n = len(s.P)
        s.piece = np.concatenate([np.full(len(p['P']), i) for i, p in enumerate(pieces)])
        s.du = np.concatenate([np.full(len(p['P']), p['du']) for p in pieces]).astype(F)
        s.dv = np.concatenate([np.full(len(p['P']), p['dv']) for p in pieces]).astype(F)
        s.w = np.concatenate([p['w'] for p in pieces]).astype(F)              # inverse mass per point
        s.T = np.concatenate([p['P'] for p in pieces]).astype(F)              # designed shape
        s.kt = np.concatenate([p['kt'] for p in pieces]).astype(F)            # pull towards it
        s.g = np.concatenate([np.full(len(p['P']), p.get('g', 1.)) for p in pieces]).astype(F)[:, None, None]
        s.kb = np.concatenate([np.broadcast_to(p.get('kb', 1.), len(p['P'])) for p in pieces]).astype(F)[:, None, None]
        s.V = np.zeros_like(s.P); s.pairs = None; s.soft = .25
        s.same = {k: (s.piece[k:] == s.piece[:-k]).astype(F)[:, None, None] for k in (1, 2, 4, 8)}

    def dist(s, a, b, wa, wb, rest, k):
        d = b - a; l = np.sqrt(np.einsum('ijk,ijk->ij', d, d)) + 1e-9
        e = l - rest; e = np.where(e < 0, e * s.soft, e)                      # cloth gives way when pushed together
        q = (k * e / (l * (wa + wb + 1e-9)))[..., None] * d
        a += wa[..., None] * q; b -= wb[..., None] * q

    def links(s, shear=.35):
        P, w = s.P, s.w; ok = s.same[1][..., 0]; du = s.du[:-1, None]; dg = np.sqrt(s.du[:-1, None] ** 2 + s.dv[:-1, None] ** 2)
        for o in (0, 1):
            a = slice(o, s.n - 1, 2); b = slice(o + 1, s.n, 2)
            s.dist(P[a], P[b], w[a], w[b], du[a], ok[a])
            c = slice(o, s.nv - 1, 2); d = slice(o + 1, s.nv, 2); s.dist(P[:, c], P[:, d], w[:, c], w[:, d], s.dv[:, None], 1.)
            s.dist(P[a, :-1], P[b, 1:], w[a, :-1], w[b, 1:], dg[a], shear * ok[a]); s.dist(P[a, 1:], P[b, :-1], w[a, 1:], w[b, :-1], dg[a], shear * ok[a])

    def bend(s, k, strides=(1, 2, 4)):
        """Linear bending force (fourth difference) at several scales, in both directions."""
        f = np.zeros_like(s.P); P = s.P
        for q in strides:
            m = s.same[2 * q] if 2 * q in s.same else 1
            c = (P[:-2 * q] - 2 * P[q:-q] + P[2 * q:]) * m; f[:-2 * q] -= c; f[q:-q] += 2 * c; f[2 * q:] -= c
            if 2 * q < s.nv - 1: c = P[:, :-2 * q] - 2 * P[:, q:-q] + P[:, 2 * q:]; f[:, :-2 * q] -= c; f[:, q:-q] += 2 * c; f[:, 2 * q:] -= c
        return f * (k * s.kb)

    def find(s, r):
        """Pairs of points that are close in space but far apart in the ribbon."""
        X = s.P.reshape(-1, 3); q = cKDTree(X).query_pairs(r * 1.35, output_type='ndarray')
        a, b = q[:, 0], q[:, 1]; ia, ja = a // s.nv, a % s.nv; ib, jb = b // s.nv, b % s.nv
        near = (s.piece[ia] == s.piece[ib]) & (np.hypot((ia - ib) * s.du[ia], (ja - jb) * s.dv[ia]) < 2.6 * r)
        W = s.w.reshape(-1); k = ~near & (W[a] + W[b] > 0); s.pairs = (a[k], b[k])

    def collide(s, r):
        if s.pairs is None or not len(s.pairs[0]): return
        a, b = s.pairs; X = s.P.reshape(-1, 3); W = s.w.reshape(-1); d = X[b] - X[a]; l = np.sqrt((d * d).sum(1)) + 1e-9; k = l < r
        if not k.any(): return
        a, b, d, l = a[k], b[k], d[k], l[k]; q = ((r - l) / l / (W[a] + W[b]))[:, None] * d; n = len(X)
        cnt = np.bincount(a, minlength=n) + np.bincount(b, minlength=n); out = np.empty_like(X)
        for c in range(3): out[:, c] = np.bincount(b, q[:, c] * W[b], n) - np.bincount(a, q[:, c] * W[a], n)
        X += (out / np.maximum(cnt, 1)[:, None] * 1.3).astype(F)

    def run(s, steps, g=.002, bend=.012, damp=.97, r=1.8, collider=None, links=2, shear=.35, strides=(1, 2, 4), every=12, wind=None, anneal=True):
        G = np.array([0, g, 0], F); free = (s.w > 0)[..., None]
        for i in range(steps):
            a = G * s.g + s.bend(bend, strides) + (s.T - s.P) * s.kt[..., None]
            if wind is not None: a = a + wind(s, i / steps)
            s.V = (s.V + a) * (damp if not anneal or i < steps * .7 else damp - .12) * free; old = s.P.copy(); s.P += np.clip(s.V, -.6, .6)
            if r and i % every == 0: s.find(r)
            for _ in range(links): s.links(shear)
            if r: s.collide(r)
            if collider is not None: collider(s)
            s.V = s.P - old
        return s

    def split(s): return [s.P[s.piece == i].copy() for i in range(s.piece.max() + 1)]

def body(s):
    """the tied paper behind the bow: a waist that flares upwards and downwards; nothing sinks into it"""
    P=s.P; R=50+np.abs(P[...,1]-250)*.33; x=np.clip(np.abs(P[...,0]-300)/R,0,1); z=np.sqrt(1-x*x)*R-50; low=(P[...,2]<z)&(s.w>0); P[...,2]=np.where(low,z,P[...,2])
# ------------------------------------------------------------------------------------------------ strips
def strip(pts, wdir, width, folds, h=1.6, nv=41, seed=0, pin=(3,3), kt=.0, g=1., kb=1., dent=.10, arch=0., wavy=1.2, cup=None):
    """folds(a, L, r) -> list of (amplitude [n] in radians, pleats across the ribbon, phase [n])"""
    r=np.random.default_rng(seed); pts=np.asarray(pts,float); k=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]); k/=k[-1]
    cs=CubicSpline(k,pts); t=np.linspace(0,1,2000); q=cs(t); L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(q,axis=0),axis=1))]); n=int(round(L[-1]/h))+1
    tt=np.interp(np.linspace(0,L[-1],n),L,t); C=cs(tt); T=unit(np.gradient(C,axis=0))
    wd=np.asarray(wdir,float); W=CubicSpline(k if len(wd)==len(k) else np.linspace(0,1,len(wd)),wd)(tt)
    W=unit(W-T*(W*T).sum(1,keepdims=True)); N=np.cross(T,W); a=np.linspace(0,L[-1],n)
    x=np.linspace(0,1,nv); s=(x-.5)*width; th=np.zeros((n,nv))
    for amp,m,ph in folds(a,L[-1],r):
        warp=x+sum(r.normal()*.10/j*np.sin(np.pi*j*x) for j in (1,2,3)); q=2*np.pi*m*warp[None]+np.asarray(ph)[:,None]; th+=np.asarray(amp)[:,None]*np.sin(q+.45*np.sin(q))
    th+=dent*noise2(r,n,nv,34/h,nv*.22)+(arch if cup is None else cup(a,L[-1])[:,None])*(2*x[None]-1)
    C=C+N*(wavy*wander(r,n,26/h))[:,None]
    X,Z=meander(s,th); P=C[:,None]+W[:,None]*X[...,None]+N[:,None]*Z[...,None]; w=np.ones((n,nv))
    if pin[0]: w[:pin[0]]=0
    if pin[1]: w[-pin[1]:]=0
    kk=kt(a,L[-1]) if callable(kt) else np.full(n,kt)
    return dict(P=P,w=w,du=L[-1]/(n-1),dv=width/(nv-1),kt=np.repeat(kk[:,None],nv,1),g=g,kb=kb,L=L[-1])
def loop(ang, L, phi, phi1=None, z=.25, open=1., width=62, seed=0, sag=0., off=(0,0,10), gl=100, m=3.4, fold=1., kt0=.0008, kt1=.02, ktl=150, arc=.24, **k):
    d=unit(np.array([np.cos(ang),-np.sin(ang),z])); up=np.array([0,-1.,0]); up=unit(up-d*(up@d)); phi1=phi if phi1 is None else phi1; nn=np.cross(up,d); nn=nn if nn[2]>0 else -nn
    prof=np.array([(.02,.07),(.17,.21),(.45,.36),(.74,.42),(.94,.26),(1.,-.02),(.92,-.28),(.70,-.40),(.40,-.30),(.17,-.19),(.02,-.07)])
    P=[];Wd=[]
    for i,(a,b) in enumerate(prof):
        f=phi+(phi1-phi)*i/(len(prof)-1); W=up*np.cos(f)+nn*np.sin(f); N=nn*np.cos(f)-up*np.sin(f)
        P.append(K+np.array(off)+d*a*L+N*b*82*open+np.array([0,sag*a*a,0])); Wd.append(W)
    def folds(a,T,r):
        e=np.minimum(a,T-a); n=len(a); side=np.where(a<T/2,0.,2.)
        f=lambda q,p: (1-smooth(e/q))**p
        return [(1.95*f(gl*.70,1.),m,r.random()*6+side+wander(r,n,14,.25)),(1.1*f(gl*1.2,.85)*fold,m*.55,r.random()*6+side*1.3+wander(r,n,16,.4)),(.42*fold*(.35+.65*f(gl*1.7,.7))*(1-smooth(e/(T*.44))),.95,r.random()*6+side+wander(r,n,18,.5))]
    ktf=lambda a,T: kt0+(kt1-kt0)*(1-smooth(np.minimum(a,T-a)/ktl))
    return strip(P,Wd,width,folds,seed=seed,kt=ktf,cup=lambda a,T: arc*smooth(np.minimum(a,T-a)/90),**k)
def tail(pts, alpha, width=60, seed=0, top=70, fold=1., m=2.6, amp=1.55, kt0=.002, kt1=.02, pin=(3,0), **k):
    """pts: centreline from the knot downwards, relative to the knot; alpha: turn of the ribbon about its length at each point (0 faces the viewer)."""
    P=K+np.asarray(pts,float); al=np.asarray(alpha,float); Wd=np.stack([np.cos(al),0*al,np.sin(al)],1)
    def folds(a,T,r):
        n=len(a); f=lambda q,p: (1-smooth(a/q))**p
        return [(amp*f(top,1.),m,r.random()*6+wander(r,n,14,.25)),(.7*f(top*2.1,.8)*fold,m*.55,r.random()*6+wander(r,n,18,.5)),(.34*fold*np.ones(n),.8,r.random()*6+wander(r,n,22,1.))]
    return strip(P,Wd,width,folds,seed=seed,kt=lambda a,T: kt0+(kt1-kt0)*(1-smooth(a/70)),pin=pin,**k)
def knot(tilt=.22, size=1., seed=0, depth=44, width=60, amps=(1.35,.95,1.2), off=(0,0,0), **k):
    """one ribbon passing over the middle: it comes from behind at the top, crosses the front and goes under again"""
    a=np.linspace(-1.25*np.pi/2,1.25*np.pi/2,9); hy,hz=25*size,depth*size*.62
    P=np.stack([2.5*np.sin(a*1.3),hy*np.sin(a)*(1+.0*a),hz*np.cos(a)+depth*.38],1); Wd=np.tile([1.,0,0],(9,1))
    R=np.array([[np.cos(tilt),-np.sin(tilt),0],[np.sin(tilt),np.cos(tilt),0],[0,0,1]]); P=K+np.array(off)+P@R.T; Wd=Wd@R.T
    def folds(a,T,r):
        n=len(a); t=np.linspace(0,1,n); A=np.interp(t,(0,.5,1),amps); return [(A,2.6,r.random()*6+wander(r,n,8,.35)),(.5*np.ones(n),1.1,r.random()*6+wander(r,n,8,.3)),(.30*np.ones(n),5.3,r.random()*6+wander(r,n,6,.6))]
    return strip(P,Wd,width,folds,seed=seed,h=1.6,pin=(6,6),kt=.03,**k)
def band(R=52, width=46, tilt=.05, amp=.34, y=0, seed=0, **k):
    a=np.linspace(-np.pi*.52,np.pi*.52,9); P=K+np.stack([R*np.sin(a),y+R*np.sin(a)*tilt+5*np.cos(a),R*np.cos(a)-50],1); Wd=np.tile([0,-1.,0],(9,1))
    folds=lambda a,T,r: [(amp*np.ones(len(a)),2.1,r.random()*6+wander(r,len(a),14,.35)),(.16*np.ones(len(a)),3.7,r.random()*6+wander(r,len(a),10,.5))]
    return strip(P,Wd,width,folds,seed=seed,pin=(200,200),**k)

# ------------------------------------------------------------------------------------------------ the four bows
# Loops: direction (0 = right, counter-clockwise), length, how far the open side turns to the viewer at the front and at the back of the loop,
# sag, fullness. Tails: points relative to the knot and the turn of the ribbon there. No two sides are alike, as in a bow tied by hand.
LK=dict(kt0=.008,kt1=.15); TK=dict(pin=(999,0))
def classic():
    return dict(band=band(seed=3,y=7,width=40,dent=.04,wavy=.4),
      t1=tail([(-3,10,6),(-14,50,14),(-36,100,28),(-42,150,14),(-56,208,22),(-74,270,12)],[.1,.25,.7,1.25,2.2,2.8],seed=4,width=62,**TK),
      t2=tail([(4,10,10),(20,48,24),(38,95,16),(34,142,30),(50,192,14),(80,236,24)],[-.1,-.35,-.75,-.3,.35,.2],seed=5,width=62,**TK),
      l1=loop(pi-.74,204,-.50,-.98,z=.22,seed=1,sag=80,open=1.12,width=68,m=5.,gl=150,off=(0,0,5),**LK),
      l2=loop(.50,206,-.72,-.90,arc=.12,z=.34,seed=5,sag=84,open=1.15,width=68,m=5.2,gl=160,off=(0,0,5),**LK),
      knot=knot(seed=2,arch=.9)), dict(t1='v',t2='slant')
def double():
    return dict(band=band(seed=7,y=2,dent=.04,wavy=.4),
      t1=tail([(-3,10,6),(-22,48,18),(-52,92,24),(-64,140,12),(-88,190,22),(-110,240,10)],[.2,.5,.2,-.4,-.9,-1.2],seed=14,width=58,**TK),
      t2=tail([(4,10,8),(24,52,30),(42,100,18),(70,148,24),(78,200,12),(106,256,18)],[-.2,-.5,-1.0,-1.7,-2.5,-3.0],seed=15,width=58,**TK),
      l1=loop(pi-.92,236,-.45,-.90,z=.10,seed=11,sag=70,open=1.02,width=66,m=4.8,gl=160,off=(0,-4,-2),**LK),
      l2=loop(.60,252,-.62,-.88,arc=.12,z=.14,seed=12,sag=76,open=1.05,width=66,m=5.,gl=165,off=(0,-4,-2),**LK),
      l3=loop(pi-.10,190,-.66,-1.08,z=.40,seed=13,sag=48,open=1.0,width=64,m=5.,gl=140,off=(0,4,14),**LK),
      l4=loop(.16,172,-.86,-.74,arc=.12,z=.46,seed=16,sag=34,open=1.05,width=64,m=5.,gl=140,off=(0,4,14),**LK),
      knot=knot(seed=22,arch=.9,depth=62,tilt=-.2)), dict(t1='slant2',t2='v')
def trailing():
    return dict(band=band(seed=9,y=6,width=36,amp=.24,dent=.04,wavy=.4),
      t3=tail([(-2,8,2),(-8,50,14),(4,105,20),(-10,165,10),(-2,225,18),(-20,285,10)],[.3,.8,1.4,.7,.2,-.5],seed=26,width=48,**TK),
      t1=tail([(-3,10,8),(-30,55,20),(-66,110,28),(-70,170,14),(-104,230,24),(-98,285,12),(-124,328,18)],[.1,.5,1.0,1.9,2.7,3.3,3.0],seed=24,width=50,**TK),
      t2=tail([(4,10,10),(26,55,24),(38,112,16),(74,170,28),(80,232,14),(112,288,24),(108,330,14)],[-.2,-.4,-.9,-.5,.2,.8,.4],seed=25,width=50,**TK),
      l1=loop(pi-.62,146,-.55,-1.0,z=.24,seed=21,sag=50,open=1.2,width=54,m=4.4,gl=115,off=(0,0,5),**LK),
      l2=loop(.44,150,-.70,-.92,arc=.12,z=.36,seed=27,sag=48,open=1.25,width=54,m=4.4,gl=120,off=(0,0,5),**LK),
      knot=knot(seed=31,arch=.9,size=.86,width=52,depth=44)), dict(t1='v',t2='v',t3='slant')
def flat():
    return dict(band=band(seed=33,width=48,amp=.22,tilt=.04,dent=.05,wavy=.3),
      t1=tail([(-3,10,6),(-14,50,16),(-24,100,12),(-20,150,20),(-34,206,14)],[.1,.35,.8,.4,-.1],seed=34,width=42,top=50,**TK),
      t2=tail([(4,10,9),(16,45,20),(22,88,14),(36,128,20),(34,168,14)],[-.2,-.5,-.2,.4,.7],seed=35,width=42,top=50,**TK),
      knot=knot(seed=38,arch=.9,size=.84,width=52,depth=38,tilt=.16,amps=(1.1,.95,1.2))), dict(t1='v',t2='slant')
S=dict(classic=classic,double=double,trailing=trailing,band=flat,strap=None)
STRAP=(246,222,354,282)

def calm(P, start=45):
    """smooths a loop further out than 'start' units from the knot, so that only the gathers stay crisp"""
    n = np.arange(len(P)); q = np.minimum(n, n[::-1]) * np.linalg.norm(np.diff(P[:, P.shape[1] // 2], axis=0), axis=1).mean(); k = smooth((q - start) / 70)[:, None, None]
    return P * (1 - k) + gaussian_filter(P, (7, 3, 0), mode='nearest') * k
def settle(name, steps=120):
    """lets the loops and the knot of a bow find their place as cloth; returns the finished meshes"""
    D, ends = S[name](); names = list(D); width = {k: D[k]['dv'] * (D[k]['P'].shape[1] - 1) for k in names}; c = Cloth([D[k] for k in names])
    c.run(steps, collider=body, bend=.014, g=.0008, strides=(1, 2), r=2.1)
    for i, k in enumerate(names):
        if k[0] == 'l': c.P[c.piece == i] = calm(c.P[c.piece == i])
    for i in range(40):                                                  # smoothing may have pushed two layers into each other
        if i % 10 == 0: c.find(2.6)
        c.collide(2.6)
    q = dict(zip(names, c.split()))
    return [ribbon_mesh(q[k], width[k], ends.get(k), sm=1.2 if k[0] == 'l' else .8, along=3.5 if k == 'knot' else 0) for k in names if k != 'band']

# ------------------------------------------------------------------------------------------------ mesh, light, atlas
def ribbon_mesh(P,width,end=None,depth=16,a=4,b=4,sm=.8,trans=.12,along=0):
    """fine mesh of a strip. end: how a tail is cut ('v', 'slant', 'slant2'); along: smooths along the ribbon only. uv holds the place on the ribbon in units, which the weaves in the shader follow."""
    P=gaussian_filter(P,(max(sm,along),sm,0),mode='nearest'); n,m=(len(P)-1)*a+1,(P.shape[1]-1)*b+1; Q=refine(P,n,m); L=np.linalg.norm(np.diff(P[:,P.shape[1]//2],axis=0),axis=1).sum(); x=np.linspace(-1,1,m)
    e={'v':1-depth/L*(1-np.abs(x)),'slant':1-depth/L*(1-x)/2,'slant2':1-depth/L*(1+x)/2,None:np.ones(m)}[end]; u=np.linspace(0,1,n)[:,None]*e[None]*(n-1); i=np.minimum(u.astype(int),n-2); f=(u-i)[...,None]; j=np.arange(m)[None]
    M=grid(Q[i,j]*(1-f)+Q[i+1,j]*f); M['uv']=np.stack([u/(n-1)*L,np.repeat(x[None]*width/2,n,0)],-1).reshape(-1,2); return dict(mesh=M,hw=width/2,trans=trans)
def window(n=384):
    """the shop's studio light with a fifth column: the weight of each lamp in the gloss. The core of the window is bright, the walls are not."""
    o=studio(n); k=unit(np.array([-.55,-.70,.62])); f=unit(np.array([.85,-.1,.5])); c=o[:,:3]@k; key=np.isclose(o[:,3],.62/int(n*.42)); fil=np.isclose(o[:,3],.13/int(n*.12)); a=np.arccos(np.clip(c,-1,1))
    g=np.where(key,np.where(a<.26,2.1,.55),np.where(fil,2.0,.55)); return np.concatenate([o,(o[:,3]*g)[:,None]],1)
def render4(meshes, view, size, lights=None, shadow=4096, bias=None, rib=3.8):
    """runs softbox_ribbon.mjs; returns light, geo, extra (velvet sheen, ribbed light, rib gloss), sheer (light*a, gloss*a, a, optical depth)"""
    lights=window() if lights is None else np.asarray(lights); d=tempfile.mkdtemp(prefix='softbox-'); S=dict(size=list(size),view=list(view),lights=np.round(lights,6).tolist(),shadow=shadow,meshes=[],rib=rib)
    if bias is not None: S['bias']=bias
    try:
        for k,m in enumerate(meshes):
            q={a:b for a,b in m.items() if a!='mesh'}; g=m['mesh']
            for a,t in (('pos',np.float32),('idx',np.uint32),('nor',np.float32),('tan',np.float32),('uv',np.float32)): f=f'{k}-{a}.bin'; np.ascontiguousarray(g[a],t).tofile(os.path.join(d,f)); q[a]=f
            S['meshes'].append(q)
        json.dump(S,open(os.path.join(d,'scene.json'),'w')); r=subprocess.run(['node',SHADER,os.path.join(d,'scene.json')],capture_output=True,text=True,timeout=140)
        if r.returncode: raise RuntimeError(r.stderr or r.stdout)
        return tuple(np.fromfile(os.path.join(d,n+'.f32'),np.float32).reshape(size[1],size[0],4) for n in ('light','geo','extra','sheer'))
    finally: shutil.rmtree(d,ignore_errors=True)
def paper():
    """the wrapped paper under the bow, pinched at the tie: only there to receive the bow's shadow"""
    y=np.linspace(-40,640,300)[:,None]; x=np.linspace(-.995,.995,200)[None]; d=y-250; R=50+.62*(np.sqrt(d*d+400)-20); X=300+x*R; Z=50*np.sqrt(1-x*x)-53+0*y
    return np.stack([X,y+0*x,Z],-1),R
def shadow(M,size=300):
    """how much of the light the bow keeps from the paper, 0..1, fading out towards the paper's silhouette"""
    P,R=paper(); m=dict(mesh=grid(P[::-1]),hw=1e4,trans=0); m['mesh']['uv'][:]=0; li=window(192); q=dict(view=(0,0,600,600),size=(size,size),lights=li,shadow=2048)
    a=render4([m],**q)[0]; b=render4([m]+[{**k,'holdout':'hidden'} for k in M],**q)[0]; s=1-b[...,0]/np.maximum(a[...,0],1e-3); s=np.where(a[...,3]>.5,s,0); c=(np.arange(size)+.5)*600/size; X,Y=np.meshgrid(c,c); d=Y-250; R=50+.62*(np.sqrt(d*d+400)-20)
    return gaussian_filter(np.clip(s,0,1)*(1-smooth((np.abs(X-300)/R-.72)/.26))*(1-smooth((Y-485)/55)),1.0)
TOP=dict(light=1.,gloss=.9,pile=.32,ribs=1.1,veil=1.,glow=1.2)
def panels(R):
    L,G,X,O=R; A=np.clip(L[...,3],0,1); a=np.clip(A,1e-3,1); w=np.clip(O[...,2],1e-3,None); al=1-np.exp(-O[...,3])
    p=dict(light=(L[...,0]+L[...,1])/a,gloss=L[...,2]/a,pile=X[...,0]/a,ribs=(X[...,1]+.12*X[...,2])/a,veil=al/a,glow=O[...,0]/w+.45*O[...,1]/w); return {k:np.sqrt(np.clip(v/TOP[k],0,1)) for k,v in p.items()},A
WINDOW = (208, 192, 1040, 1200)                                                # px in the 1200 px map; the same numbers stand in ribbon.ts
def save_atlas(p, A, shade, path, q=88, window=WINDOW):
    x0, y0, x1, y1 = window; rest = A.copy(); rest[y0:y1, x0:x1] = 0; assert rest.max() < .02, 'the bow is larger than the atlas window'
    A = A[y0:y1, x0:x1]; h, w = A.shape; _, (iy, ix) = distance_transform_edt(A < .6, return_indices=True); f = np.clip(A / .6, 0, 1)
    def pad(v):                                                                # colour runs on under the soft rim, so scaling never drags in grey
        v = v[y0:y1, x0:x1]; e = v[iy, ix]; return np.where(A <= 0, gaussian_filter(e, 9) * .6 + e * .4, v * f + e * (1 - f))
    row = lambda names: np.concatenate([pad(p[k]) for k in names], 1); n = 0 if shade is None else len(shade); low = np.zeros((n, w * 3))
    g = np.concatenate([row(('light', 'gloss', 'pile')), row(('ribs', 'veil', 'glow')), low]); a = np.concatenate([np.tile(A, (2, 3)), low])
    if n: g[2 * h:, :n] = shade; a[2 * h:, :n] = 1
    g8 = (np.clip(g, 0, 1) * 255 + .5).astype('uint8'); Image.fromarray(np.dstack([g8, g8, g8, (np.clip(a, 0, 1) * 255 + .5).astype('uint8')])).save(path, quality=q, method=6, alpha_quality=95, exact=True); return os.path.getsize(path)

# ------------------------------------------------------------------------------------------------ previews
lin=lambda c: np.where(np.asarray(c)<=.04045,np.asarray(c)/12.92,((np.asarray(c)+.055)/1.055)**2.4)
srgb=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.clip(c,1e-9,None)**(1/2.4)-.055)
hexrgb=lambda h: np.array([int(h[i:i+2],16) for i in (1,3,5)])/255
COL=dict(burgundy='#64152A',crimson='#8E2439',blush='#E2B1B0',champagne='#D9BC9C',ivory='#EFE5D9',white='#FAF8F7',sage='#93A088',black='#232127')
def soft(x,k=.68): return np.where(x<k,x,k+(1-k)*(1-np.exp(-np.maximum(x-k,0)/(1-k))))
def colour(p,A,hexc,mat):
    """what paintRibbon in lib/engine/ribbon.ts does"""
    v={k:(q**2*TOP[k])[...,None] for k,q in p.items()}; c=lin(hexrgb(hexc)); top=c.max(); A=A[...,None]; bounce=lambda d,k=.62: d/(1-c*k*np.clip(1-d,0,1))
    if mat=='satin': im=c*bounce(v['light']/.74,.74)*(.60+.22*c.min())+v['gloss']*(.50+.12*top)*(c/top**.62+c**.62)+v['gloss']*.055*top**.3
    elif mat=='velvet': im=c*bounce(v['light']/.74)**(1.6-.45*top)*(.26+.50*top)+v['pile']*(5.2*c/(top+.02)**.40*(1-.45*top)+.08*top**.5)
    elif mat=='grosgrain': im=c*bounce(v['ribs']/.70)*.93
    else: im=(c**.92*.93+.045*top)*v['glow']/.68; A=A*v['veil']
    return np.concatenate([srgb(np.clip(soft(im),0,1)),A],2)
SHADE = dict(satin=.8, velvet=.85, grosgrain=.8, organza=.4)
def picture(p, A, sh, color, mat, box, size, dark=False):
    """a coloured bow on a plain wall, with its shadow"""
    q = colour(p, A, COL[color], mat); n = A.shape[0]; s = np.asarray(Image.fromarray(sh.astype(F)).resize((n, n), Image.BICUBIC))[..., None] * SHADE[mat]
    y = np.linspace(0, 1, n)[:, None, None]; x = np.linspace(0, 1, n)[None, :, None]; a, b = (([.72, .65, .58], [.60, .53, .48]) if dark else ([.94, .90, .86], [.86, .81, .76])); wall = np.array(a) + (np.array(b) - np.array(a)) * (x + y) / 2
    im = wall * (1 - s) + np.array([22, 8, 9]) / 255 * s; im = q[..., :3] * q[..., 3:] + im * (1 - q[..., 3:]); return Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype('uint8')).crop([int(v * n / 600) for v in box]).resize(size, Image.LANCZOS)
BOX = dict(classic=(100, 120, 520, 560), double=(90, 80, 532, 543), trailing=(80, 148, 512, 600), band=(164, 202, 436, 487))
MATERIALS = ('satin', 'velvet', 'organza', 'grosgrain')

def make(a):
    """one bow: cloth, light, atlas; returns its report and its preview tiles"""
    name, out, preview = a; t = time.time(); path = os.path.join(out, f'bow-{name}.webp')
    if name == 'strap':
        x0, y0, x1, y1 = STRAP; w, h = (x1 - x0) * 4, (y1 - y0) * 4; B = band(seed=33, y=2, width=46, amp=.24, tilt=.04, dent=.05, wavy=.3)
        p, A = panels(render4([ribbon_mesh(B['P'], 46)], view=STRAP, size=(w, h))); b = save_atlas(p, A, None, path, 92, (0, 0, w, h)); y, x = np.where(A > .5)
        return name, f'strap: {b >> 10} KB, x {x0 + x.min() / 4}-{x0 + x.max() / 4}, y {y0 + y.min() / 4}-{y0 + y.max() / 4}, {time.time() - t:.0f} s', {}
    M = settle(name); sh = shadow(M); p, A = panels(render4(M, view=(0, 0, 600, 600), size=(1200, 1200))); b = save_atlas(p, A, sh, path); y, x = np.where(A > .5); tiles = {}
    if preview:
        for c, dark in (('burgundy', False), ('ivory', True)):
            for m in MATERIALS: tiles[c, m] = picture(p, A, sh, c, m, BOX[name], (420, 440), dark)
        big = [picture(p, A, sh, c, m, BOX[name], (1050, 1100), dark) for c, m, dark in dict(classic=[('burgundy', 'satin', False)], double=[('blush', 'satin', True)], trailing=[('burgundy', 'velvet', False)], band=[('sage', 'grosgrain', False)])[name]]
        big[0].save(os.path.join(preview, f'close-{name}.png'))
    return name, f'{name}: {b >> 10} KB, x {x.min() // 2}-{x.max() // 2}, y {y.min() // 2}-{y.max() // 2}, {time.time() - t:.0f} s', tiles

if __name__ == '__main__':
    opt = dict(v[2:].split('=', 1) for v in sys.argv[1:] if v.startswith('--')); names = [v for v in sys.argv[1:] if not v.startswith('--')] or list(S); out, preview = opt.get('out', OUT), opt.get('preview')
    for f in (out, preview):
        if f: os.makedirs(f, exist_ok=True)
    with ProcessPoolExecutor(4) as ex: R = list(ex.map(make, [(n, out, preview) for n in names]))
    for r in R: print(r[1])
    R = [r for r in R if r[2]]; names = [r[0] for r in R]
    if preview and R:                                                    # four styles across; burgundy on the left, ivory on the right; one material a row
        sheet = Image.new('RGB', (420 * 2 * len(names), 440 * 4))
        for i, r in enumerate(R):
            for (c, m), im in r[2].items(): sheet.paste(im, ((i + (c == 'ivory') * len(names)) * 420, MATERIALS.index(m) * 440))
        sheet.save(os.path.join(preview, 'sheet.png'))
