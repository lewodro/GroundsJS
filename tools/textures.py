# GroundsJS, https://github.com/maxliebscher/GroundsJS
# SPDX-FileCopyrightText: 2026 Max Liebscher
# SPDX-License-Identifier: Apache-2.0
"""Tileable maps: gravel from individually placed stones (colour + height, normal + occlusion + sand) and mown lawn from single blades.
Usage: python tools/textures.py [gravel] [lawn]"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../textures'); os.makedirs(OUT, exist_ok=True)
what = sys.argv[1:] or ['gravel', 'lawn']

def blur(a, s):
    f = np.fft.fftfreq(a.shape[0])[:, None]**2 + np.fft.fftfreq(a.shape[1])[None]**2
    return np.fft.ifft2(np.fft.fft2(a)*np.exp(-2*np.pi**2*s*s*f)).real
def rank(a):
    o = np.empty(a.size, np.float32); o[np.argsort(a.ravel(), kind='stable')] = np.linspace(0, 1, a.size); return o.reshape(a.shape)
def half(a): return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2])/4
def noise(r, n, lo, hi, k=1.):
    f = np.hypot(np.fft.fftfreq(n)[:, None]*n, np.fft.fftfreq(n)[None]*n); s = np.fft.fft2(r.normal(size=(n, n)))
    return rank(np.fft.ifft2(s*np.where((f >= lo) & (f <= hi), np.maximum(f, 1)**-k, 0)).real)
srgb = lambda c: np.where(c <= .0031308, c*12.92, 1.055*np.maximum(c, 1e-9)**(1/2.4) - .055)
def save(name, *ch, q=90):
    a = np.uint8(np.clip(np.stack(ch, -1), 0, 1)*255 + .5); f = os.path.join(OUT, name); Image.fromarray(a).save(f, quality=q, method=4, exact=True); print(name, a.shape, os.path.getsize(f)//1024, 'KB')

if 'gravel' in what:
    N, SIZE = 2048, .72; mm = N/(SIZE*1000); r = np.random.default_rng(1900)
    H = np.zeros((N, N), np.float32); C = np.zeros((N, N, 3), np.float32); C[:] = (.46, .385, .275)

    pal = np.array([[.62, .55, .43], [.56, .47, .33], [.50, .385, .235], [.45, .41, .335], [.70, .655, .56], [.27, .235, .185], [.43, .29, .19]]); w = np.array([.27, .27, .16, .13, .07, .07, .03])
    n = 40000; d = 3.0*(1 - r.random(n))**(-1/2.6); d = np.minimum(d, 15); order = np.argsort(d + r.normal(size=n)*2.2)
    for i in order:
        a = d[i]*mm/2; b = a*(.62 + .36*r.random()); th = r.random()*np.pi; cx, cy = r.random(2)*N; R = int(a) + 2
        ix = np.arange(int(cx) - R, int(cx) + R + 1); iy = np.arange(int(cy) - R, int(cy) + R + 1); X, Y = np.meshgrid(ix - cx, iy - cy); ix %= N; iy %= N
        u, v = (X*np.cos(th) + Y*np.sin(th))/a, (-X*np.sin(th) + Y*np.cos(th))/b
        q = (np.abs(u)**2.3 + np.abs(v)**2.3)**(1/2.3)
        for _ in range(3):
            t = r.random()*2*np.pi; q = np.maximum(q, (u*np.cos(t) + v*np.sin(t))*(1.05 + .25*r.random()))
        m = q < 1
        top = np.minimum(1 - q**2.6, .55 + .4*r.random() + (u*r.normal() + v*r.normal())*.16)
        z = (r.random()*1.6 + d[i]*(.16 + .40*np.clip(top, 0, 1))).astype(np.float32)
        g = np.ix_(iy, ix); h = H[g]; k = m & (z > h); h[k] = z[k]; H[g] = h
        c = pal[r.choice(7, p=w)]*(.84 + .32*r.random())*(1 + r.normal(size=3)*.010); cc = C[g]; cc[k] = c; C[g] = cc
    fine = noise(r, N, 60, 700, .4); mid = noise(r, N, 12, 90, 1.)
    H += fine*.22
    ao = np.clip(1 - np.maximum(0, blur(H, 5) - H)*.42 - np.maximum(0, blur(H, 18) - H)*.12, .25, 1)
    C *= (.86 + .20*fine + .08*mid)[..., None]
    dx = (np.roll(H, -1, 1) - np.roll(H, 1, 1))*.5*mm; dy = (np.roll(H, -1, 0) - np.roll(H, 1, 0))*.5*mm; l = np.sqrt(dx*dx + dy*dy + 1)
    nx, ny = half(-dx/l), half(-dy/l); C = np.stack([half(C[..., k]) for k in range(3)], -1); h = rank(half(H)); ao = half(ao)
    rr = np.random.default_rng(7); sand = noise(rr, N//2, 90, 512, .15)*.6 + noise(rr, N//2, 8, 60, 1.)*.4
    print('Mittel', C.mean((0, 1)), 'Verdeckung', ao.mean(), 'Neigung', np.hypot(nx, ny).mean())
    s = srgb(C); save('gravel.webp', s[..., 0], s[..., 1], s[..., 2], .25 + .75*h, q=88); save('gravel-normal.webp', nx*.5 + .5, ny*.5 + .5, ao, .25 + .75*sand, q=90)

if 'lawn' in what:
    N, S = 1024, 2; W = N*S; mpp = .80/W; r = np.random.default_rng(303509); im = Image.new('RGB', (W, W), (34, 30, 16)); hi = Image.new('L', (W, W), 0); D, E = ImageDraw.Draw(im), ImageDraw.Draw(hi)
    m = 30000; age = np.sort(r.random(m))
    for i in range(m):
        t = age[i]; x, y = r.random(2)*W; a = r.random()*2*np.pi; L = (.012 + .026*r.random())/mpp; bw = (.0016 + .0016*r.random())/mpp; bend = r.normal()*.5
        dry = r.random() < .075; base = np.array([150, 138, 78] if dry else [92, 110, 44]) * (.80 + .4*r.random()) * np.array([1 + r.normal()*.07, 1, 1])
        p = [(x, y)]
        for s in (1, 2, 3): p.append((p[-1][0] + np.cos(a + bend*s/3)*L/3, p[-1][1] + np.sin(a + bend*s/3)*L/3))
        x0, x1 = min(q[0] for q in p), max(q[0] for q in p); y0, y1 = min(q[1] for q in p), max(q[1] for q in p)
        for ox in ((0,) + ((W,) if x0 < 4 else ()) + ((-W,) if x1 > W - 4 else ())):
            for oy in ((0,) + ((W,) if y0 < 4 else ()) + ((-W,) if y1 > W - 4 else ())):
                for s in range(3):
                    k = (.30 + .70*t)*(.62 + .19*(s + 1)); c = tuple(int(v) for v in np.clip(base*k, 0, 255)); wd = max(1, int(round(bw*(1 - .28*s))))
                    e = (p[s][0] + ox, p[s][1] + oy, p[s+1][0] + ox, p[s+1][1] + oy); D.line(e, fill=c, width=wd); E.line(e, fill=int(255*np.clip(t*(.5 + .17*(s + 1)), 0, 1)), width=wd)
    c = np.asarray(im.resize((N, N), Image.BOX), np.float32)/255; h = rank(np.asarray(hi.resize((N, N), Image.BOX), np.float32)); print('Mittel', (c**2.2).mean((0, 1)))
    save('lawn.webp', c[..., 0], c[..., 1], c[..., 2], .25 + .75*h, q=86)
