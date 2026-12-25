#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Peppermoth Fontgenerator
========================
Erzeugt die eigenen Schriften "Peppermoth Display" und "Peppermoth Mono"
(Regular + Bold) komplett aus Parametern. Keine Vorlagen, kein Netz.

  python tools/fontgen.py            baut alle Dateien in den Projektordner
  python tools/fontgen.py --check    baut und prueft (Zeichensatz, Konturen, Dickte)

Aufbau
  1. Geometrie-Kern (Shape): Rechtecke, Parallelogramme, Ellipsenringe und
     Ellipsenbogen mit frei geschnittenen Enden. Ueberlappende Konturen haben
     gleiche Drehrichtung (nonzero), Gegenformen (Loecher) die andere.
  2. Face: Glyphen-Konstruktionen (ein Methodenname g_<glyphname> je Zeichen),
     gesteuert ueber die Parameter-Tabellen DISPLAY, MONO_REGULAR, MONO_BOLD.
  3. Zurichtung (Seitenabstaende nach Rund/Gerade-Regel), Kerning, Tabellen,
     TTF + WOFF2. Alles deterministisch (feste Zeitstempel).
"""
import hashlib
import math
import os
import sys

from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, newTable

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D2R = math.pi / 180.0
FIXED_STAMP = 3_900_000_000  # Sekunden seit 1904, fest -> byte-gleiche Ausgabe
COPYRIGHT = "Eigene Schrift für Peppermoth, erzeugt mit tools/fontgen.py"

# --------------------------------------------------------------------------
# 1. Geometrie-Kern
# --------------------------------------------------------------------------


def ell_pt(cx, cy, rx, ry, t):
    return (cx + rx * math.cos(t), cy + ry * math.sin(t))


def arc_cubics(cx, cy, rx, ry, t0, t1):
    """Ellipsenbogen (Parameterwinkel, Bogenmass, vorzeichenbehaftet) als Kubiken."""
    span = t1 - t0
    n = max(1, int(math.ceil(abs(span) / (math.pi / 2) - 1e-9)))
    dt = span / n
    k = 4.0 / 3.0 * math.tan(dt / 4.0)
    out = []
    for i in range(n):
        a = t0 + i * dt
        b = a + dt
        p0 = ell_pt(cx, cy, rx, ry, a)
        p3 = ell_pt(cx, cy, rx, ry, b)
        d0 = (-rx * math.sin(a), ry * math.cos(a))
        d3 = (-rx * math.sin(b), ry * math.cos(b))
        c1 = (p0[0] + k * d0[0], p0[1] + k * d0[1])
        c2 = (p3[0] - k * d3[0], p3[1] - k * d3[1])
        out.append(("C", c1, c2, p3))
    return out


def solve_cut(cx, cy, rx, ry, a_rad, line):
    """Parameterwinkel, an dem die Ellipse die Schnittgerade trifft (naechster zu a_rad)."""
    _, px, py, dx, dy = line

    def f(t):
        return dx * ((cy + ry * math.sin(t)) - py) - dy * ((cx + rx * math.cos(t)) - px)

    lo0 = a_rad - 75 * D2R
    n = 150
    step = 150 * D2R / n
    best = None
    pt, pf = lo0, f(lo0)
    for i in range(1, n + 1):
        t = lo0 + i * step
        fv = f(t)
        if pf == 0 or pf * fv < 0:
            lo, hi, flo = pt, t, pf
            for _ in range(60):
                mid = (lo + hi) / 2
                fm = f(mid)
                if flo * fm <= 0:
                    hi = mid
                else:
                    lo, flo = mid, fm
            root = (lo + hi) / 2
            if best is None or abs(root - a_rad) < abs(best - a_rad):
                best = root
        pt, pf = t, fv
    return best if best is not None else a_rad


def end_angles(cx, cy, rxo, ryo, rxi, ryi, a_deg, spec):
    a = a_deg * D2R
    if spec is None:
        return a, a
    kind = spec[0]
    Rx = (rxo + rxi) / 2
    Ry = (ryo + ryi) / 2
    px, py = cx + Rx * math.cos(a), cy + Ry * math.sin(a)
    if kind == "T":      # radialer Schnitt, um spec[1] Grad gedreht (Fluegelrand)
        tl = spec[1] * D2R
        rx_, ry_ = Rx * math.cos(a), Ry * math.sin(a)
        dx_ = rx_ * math.cos(tl) - ry_ * math.sin(tl)
        dy_ = rx_ * math.sin(tl) + ry_ * math.cos(tl)
        line = ("L", px, py, dx_, dy_)
    elif kind == "H":    # waagerechte Gerade, um spec[1] Grad gekippt
        tl = spec[1] * D2R
        line = ("L", px, py, math.cos(tl), math.sin(tl))
    elif kind == "Y":
        line = ("L", 0.0, spec[1], 1.0, 0.0)
    elif kind == "X":
        line = ("L", spec[1], 0.0, 0.0, 1.0)
    else:
        line = spec
    return (solve_cut(cx, cy, rxo, ryo, a, line), solve_cut(cx, cy, rxi, ryi, a, line))


class Shape:
    """Menge geschlossener Konturen. Kontur: dict(hole, start, segs)."""

    def __init__(self):
        self.cs = []

    # -- Grundformen -------------------------------------------------------
    def _add(self, start, segs, hole=False):
        self.cs.append({"hole": hole, "start": start, "segs": segs})

    def poly(self, pts, hole=False):
        self._add(pts[0], [("L", p) for p in pts[1:]], hole)

    def rect(self, x0, y0, x1, y1):
        self.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])

    def ellipse(self, x0, y0, x1, y1, hole=False):
        cx, cy, rx, ry = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2
        self._add((cx + rx, cy), arc_cubics(cx, cy, rx, ry, 0, 2 * math.pi), hole)

    def ring(self, x0, y0, x1, y1, tx, ty):
        self.ellipse(x0, y0, x1, y1)
        self.ellipse(x0 + tx, y0 + ty, x1 - tx, y1 - ty, hole=True)

    def arc(self, x0, y0, x1, y1, tx, ty, a0, a1, e0=None, e1=None):
        """Ellipsenring-Streifen von Winkel a0 nach a1 (Grad, gegen den Uhrzeiger
        positiv). tx = Dicke links/rechts, ty = Dicke oben/unten."""
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        rxo, ryo = (x1 - x0) / 2, (y1 - y0) / 2
        rxi, ryi = max(rxo - tx, 1.0), max(ryo - ty, 1.0)
        t0o, t0i = end_angles(cx, cy, rxo, ryo, rxi, ryi, a0, e0)
        t1o, t1i = end_angles(cx, cy, rxo, ryo, rxi, ryi, a1, e1)
        start = ell_pt(cx, cy, rxo, ryo, t0o)
        segs = arc_cubics(cx, cy, rxo, ryo, t0o, t1o)
        segs.append(("L", ell_pt(cx, cy, rxi, ryi, t1i)))
        segs += arc_cubics(cx, cy, rxi, ryi, t1i, t0i)
        self._add(start, segs)
        return {"o0": start, "i0": ell_pt(cx, cy, rxi, ryi, t0i),
                "o1": ell_pt(cx, cy, rxo, ryo, t1o), "i1": ell_pt(cx, cy, rxi, ryi, t1i)}

    def diag(self, xb, yb, xt, yt, w):
        """Parallelogramm mit waagerechten Schnitten; Mitten (xb,yb) und (xt,yt),
        waagerechte Breite w."""
        self.poly([(xb - w / 2, yb), (xb + w / 2, yb), (xt + w / 2, yt), (xt - w / 2, yt)])

    def vdiag(self, x0, y0, x1, y1, t):
        """Parallelogramm mit senkrechten Schnitten, senkrechte Dicke t."""
        self.poly([(x0, y0 - t / 2), (x0, y0 + t / 2), (x1, y1 + t / 2), (x1, y1 - t / 2)])

    def bar(self, p0, p1, w):
        """Gerader Strich mit rechtwinkligen Enden, Dicke w."""
        dx, dy = p1[0] - p0[0], p1[1] - p0[1]
        L = math.hypot(dx, dy)
        nx, ny = -dy / L * w / 2, dx / L * w / 2
        self.poly([(p0[0] + nx, p0[1] + ny), (p1[0] + nx, p1[1] + ny),
                   (p1[0] - nx, p1[1] - ny), (p0[0] - nx, p0[1] - ny)])

    # -- Umformen ----------------------------------------------------------
    def xf(self, fn):
        out = Shape()
        for c in self.cs:
            segs = []
            for sg in c["segs"]:
                if sg[0] == "L":
                    segs.append(("L", fn(sg[1])))
                else:
                    segs.append(("C", fn(sg[1]), fn(sg[2]), fn(sg[3])))
            out._add(fn(c["start"]), segs, c["hole"])
        return out

    def shift(self, dx, dy):
        return self.xf(lambda p: (p[0] + dx, p[1] + dy))

    def mirror(self):
        return self.xf(lambda p: (-p[0], p[1]))

    def flipy(self, yc):
        return self.xf(lambda p: (p[0], 2 * yc - p[1]))

    def rot180(self, cx, cy):
        return self.xf(lambda p: (2 * cx - p[0], 2 * cy - p[1]))

    def add(self, other):
        self.cs += other.cs
        return self

    def points(self, n=10):
        pts = []
        for c in self.cs:
            pts += flatten(c, n)
        return pts

    def bbox(self):
        pts = self.points(16)
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        return (min(xs), min(ys), max(xs), max(ys))


def flatten(c, n=10):
    pts = [c["start"]]
    cur = c["start"]
    for sg in c["segs"]:
        if sg[0] == "L":
            pts.append(sg[1])
            cur = sg[1]
        else:
            _, c1, c2, p = sg
            for i in range(1, n + 1):
                t = i / n
                mt = 1 - t
                pts.append((mt ** 3 * cur[0] + 3 * mt * mt * t * c1[0] + 3 * mt * t * t * c2[0] + t ** 3 * p[0],
                            mt ** 3 * cur[1] + 3 * mt * mt * t * c1[1] + 3 * mt * t * t * c2[1] + t ** 3 * p[1]))
            cur = p
    return pts


def signed_area(pts):
    a = 0.0
    for i in range(len(pts)):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % len(pts)]
        a += x0 * y1 - x1 * y0
    return a / 2


def reverse_contour(c):
    segs = c["segs"]
    if segs[-1][-1] != c["start"]:
        segs = segs + [("L", c["start"])]
    nodes = [c["start"]] + [sg[-1] for sg in segs]
    out = []
    for i in range(len(segs), 0, -1):
        sg = segs[i - 1]
        if sg[0] == "L":
            out.append(("L", nodes[i - 1]))
        else:
            out.append(("C", sg[2], sg[1], nodes[i - 1]))
    return {"hole": c["hole"], "start": nodes[-1], "segs": out}


def rnd(p):
    return (int(round(p[0])), int(round(p[1])))


def to_ttglyph(shape):
    pen = TTGlyphPen(None)
    qpen = Cu2QuPen(pen, 0.7, reverse_direction=False)
    for c in shape.cs:
        pts = flatten(c, 12)
        area = signed_area(pts)
        if abs(area) < 4:
            continue
        want_cw = not c["hole"]          # Fuellung im Uhrzeigersinn (Fl. < 0)
        if (area < 0) != want_cw:
            c = reverse_contour(c)
        qpen.moveTo(rnd(c["start"]))
        cur = rnd(c["start"])
        for sg in c["segs"]:
            if sg[0] == "L":
                cur = rnd(sg[1])
                qpen.lineTo(cur)
            else:
                qpen.curveTo(rnd(sg[1]), rnd(sg[2]), rnd(sg[3]))
                cur = rnd(sg[3])
        qpen.closePath()
    return pen.glyph()


# --------------------------------------------------------------------------
# 2. Parameter
# --------------------------------------------------------------------------

DISPLAY_W = dict(
    A=600, B=470, C=540, D=510, E=410, F=390, G=560, H=520, I=124, J=340, K=520, L=390, M=680,
    N=530, O=600, P=460, Q=580, R=490, S=470, T=500, U=520, V=580, W=830, X=560, Y=560, Z=490,
    a=450, b=490, c=440, d=490, e=470, f=330, g=490, h=450, i=124, j=150, k=450, l=124, m=720,
    n=450, o=500, p=490, q=490, r=300, s=410, t=320, u=450, v=470, w=700, x=470, y=470, z=420,
    zero=440, one=300, two=410, three=410, four=450, five=410, six=420, seven=400, eight=420, nine=420,
)
MONO_W = dict(
    A=480, B=400, C=420, D=410, E=360, F=350, G=430, H=420, I=340, J=380, K=420, L=360, M=480,
    N=430, O=440, P=390, Q=440, R=410, S=390, T=420, U=420, V=470, W=520, X=450, Y=440, Z=400,
    a=380, b=400, c=370, d=400, e=390, f=350, g=400, h=390, i=340, j=340, k=400, l=340, m=500,
    n=390, o=400, p=400, q=400, r=340, s=350, t=340, u=390, v=420, w=500, x=420, y=420, z=370,
    zero=410, one=380, two=380, three=380, four=420, five=380, six=390, seven=380, eight=390, nine=390,
)

DISPLAY = dict(
    key="display", family="Peppermoth Display", style="Bold", weight=700, bold=True, mono=False,
    file="pm-display", cap=700, xh=520, asc=730, desc=210, ov=10,
    sx=124, sy=104, dp=114, tilt=12, wing=34, dot=0.98, sS=1.12, W=DISPLAY_W, adv_digits=540,
)
MONO_REGULAR = dict(
    key="mono", family="Peppermoth Mono", style="Regular", weight=400, bold=False, mono=True,
    file="pm-mono", cap=700, xh=540, asc=730, desc=210, ov=9,
    sx=78, sy=68, dp=74, tilt=0, wing=0, dot=1.0, sS=1.08, W=MONO_W, adv_digits=600,
)
MONO_BOLD = dict(
    key="monobold", family="Peppermoth Mono", style="Bold", weight=700, bold=True, mono=True,
    file="pm-mono-bold", cap=700, xh=540, asc=730, desc=210, ov=9,
    sx=114, sy=98, dp=106, tilt=0, wing=0, dot=1.0, sS=1.08, W=MONO_W, adv_digits=600,
)

# Zeichensatz: (Unicode, Glyphenname)
CHARSET = (
    [(ord(c), c) for c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"]
    + [(0x30 + i, n) for i, n in enumerate("zero one two three four five six seven eight nine".split())]
    + [(0xC4, "Adieresis"), (0xD6, "Odieresis"), (0xDC, "Udieresis"), (0xE4, "adieresis"),
       (0xF6, "odieresis"), (0xFC, "udieresis"), (0xDF, "germandbls"), (0x20, "space"), (0xA0, "nbspace"),
       (0x2E, "period"), (0x2C, "comma"), (0x3A, "colon"), (0x3B, "semicolon"), (0x21, "exclam"),
       (0x3F, "question"), (0x2D, "hyphen"), (0x2013, "endash"), (0x2014, "emdash"),
       (0x27, "quotesingle"), (0x22, "quotedbl"), (0x201E, "quotedblbase"), (0x201C, "quotedblleft"),
       (0x201D, "quotedblright"), (0x201A, "quotesinglbase"), (0x2018, "quoteleft"),
       (0x2019, "quoteright"), (0x28, "parenleft"), (0x29, "parenright"), (0x5B, "bracketleft"),
       (0x5D, "bracketright"), (0x2F, "slash"), (0x26, "ampersand"), (0x25, "percent"), (0x2B, "plus"),
       (0xD7, "multiply"), (0xB7, "periodcentered"), (0x23, "numbersign"), (0x40, "at"),
       (0x2A, "asterisk"), (0x5F, "underscore"), (0x3D, "equal"), (0x3C, "less"), (0x3E, "greater"),
       (0x2026, "ellipsis"), (0xB0, "degree"), (0x20AC, "Euro")]
)
REQUIRED_TEXT = ("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789ÄÖÜäöüß .,:;!?-–—'\"„“‚‘"
                 "()[]/&%+×·#@*_=<>…°€”’")

# Seitenabstaende (Display) nach Art der Kante: s gerade, r rund, d diagonal, f flach/offen, o offen rund
SB_KIND = dict(s=70, r=38, d=8, f=20, o=30)
SB_DISPLAY = dict(
    A="dd", B="sr", C="ro", D="sr", E="sf", F="sf", G="rs", H="ss", I="ss", J="os", K="sd", L="sf",
    M="ss", N="ss", O="rr", P="sr", Q="rr", R="sr", S="rr", T="ff", U="ss", V="dd", W="dd", X="dd",
    Y="dd", Z="ff",
    a="rs", b="sr", c="ro", d="rs", e="ro", f="fo", g="rs", h="ss", i="ss", j="os", k="sd", l="ss",
    m="ss", n="ss", o="rr", p="sr", q="rs", r="sf", s="rr", t="ff", u="ss", v="dd", w="dd", x="dd",
    y="dd", z="ff", germandbls="sr", Adieresis="dd", Odieresis="rr", Udieresis="ss",
    adieresis="rs", odieresis="rr", udieresis="ss",
)
# feste Abstaende (links, rechts) fuer Satzzeichen u. a. (Display)
SB_FIXED = dict(
    period=(56, 56), comma=(48, 56), colon=(56, 56), semicolon=(48, 56), exclam=(62, 62), question=(40, 48),
    hyphen=(48, 48), endash=(30, 30), emdash=(20, 20), quotesingle=(46, 46), quotedbl=(46, 46),
    quotedblbase=(40, 40), quotedblleft=(40, 40), quotedblright=(40, 40), quotesinglbase=(40, 40),
    quoteleft=(40, 40), quoteright=(40, 40), parenleft=(46, 30), parenright=(30, 46), bracketleft=(54, 30),
    bracketright=(30, 54), slash=(10, 10), ampersand=(36, 40), percent=(34, 34), plus=(50, 50),
    multiply=(50, 50), periodcentered=(56, 56), numbersign=(30, 30), at=(36, 36), asterisk=(40, 40),
    underscore=(0, 0), equal=(50, 50), less=(50, 50), greater=(50, 50), ellipsis=(40, 40), degree=(40, 40),
    Euro=(34, 34),
)
KERN_DISPLAY = [
    ("A", "V", -76), ("A", "T", -78), ("L", "T", -112), ("T", "A", -76), ("T", "o", -80), ("T", "e", -80),
    ("T", "a", -80), ("P", "A", -70), ("V", "A", -76), ("Y", "o", -74), ("A", "W", -52), ("A", "Y", -76),
    ("A", "v", -34), ("A", "w", -26), ("A", "y", -34), ("L", "V", -92), ("L", "Y", -94), ("L", "W", -62),
    ("L", "y", -50), ("P", "o", -28), ("P", "e", -28), ("P", "a", -28), ("T", "u", -50), ("T", "r", -50),
    ("T", "y", -56), ("T", "s", -62), ("T", "c", -78), ("T", "O", -22), ("T", "period", -84), ("T", "comma", -84),
    ("V", "a", -48), ("V", "e", -52), ("V", "o", -52), ("V", "period", -80), ("V", "comma", -80),
    ("W", "A", -48), ("W", "o", -34), ("W", "e", -34), ("Y", "A", -78), ("Y", "e", -74), ("Y", "a", -70),
    ("Y", "u", -50), ("Y", "period", -92), ("Y", "comma", -92), ("F", "A", -66), ("F", "o", -30),
    ("F", "a", -30), ("F", "e", -30), ("F", "period", -80), ("F", "comma", -80), ("r", "period", -56),
    ("r", "comma", -56), ("y", "period", -56), ("y", "comma", -56), ("v", "period", -50), ("w", "period", -40),
    ("L", "quotedblright", -120), ("L", "quoteright", -120), ("quoteright", "s", -26),
    ("p", "e", -6), ("e", "p", -4), ("P", "e", -26), ("o", "t", -4), ("t", "h", -4),
    ("A", "C", -16), ("A", "G", -16), ("A", "O", -16), ("A", "Q", -16), ("A", "U", -12),
    ("K", "o", -22), ("K", "e", -22), ("K", "O", -22), ("R", "T", -22), ("R", "V", -22), ("R", "Y", -30),
    ("one", "one", -30), ("seven", "four", -50), ("seven", "period", -50),
]

# --------------------------------------------------------------------------
# 3. Glyphen
# --------------------------------------------------------------------------


def _simplify(pts, tol):
    """Douglas-Peucker fuer eine geschlossene Punktfolge (haelt Ecken, wirft fast gerade Zwischenpunkte weg)."""
    def dist(p, a, b):
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        if L == 0:
            return math.hypot(p[0] - a[0], p[1] - a[1])
        return abs(dx * (a[1] - p[1]) - dy * (a[0] - p[0])) / L

    def rec(i0, i1, keep):
        stack = [(i0, i1)]
        while stack:
            a, b = stack.pop()
            dm, im = 0.0, -1
            for i in range(a + 1, b):
                d = dist(pts[i], pts[a], pts[b])
                if d > dm:
                    dm, im = d, i
            if im >= 0 and dm > tol:
                keep.add(im)
                stack.append((a, im))
                stack.append((im, b))

    n = len(pts)
    h = n // 2
    keep = {0, h, n - 1}
    rec(0, h, keep)
    rec(h, n - 1, keep)
    return [pts[i] for i in sorted(keep)]


class Face:
    def __init__(self, cfg):
        self.__dict__.update(cfg)
        self.dsq = self.sx * self.dot            # Seitenlaenge Punkt-Quadrat

    # ----- kleine Helfer ---------------------------------------------------
    def w(self, name):
        return self.W[name]

    def T(self, sign=1):
        return ("T", sign * self.tilt) if self.tilt else None

    def dgw(self, xb, yb, xt, yt):
        """Breite eines Diagonalstrichs (waagerecht gemessen) fuer gleiche Strichdicke."""
        ang = math.atan2(abs(xt - xb), abs(yt - yb))
        return self.dp / max(math.cos(ang), 0.3)

    def dg(self, s, xb, yb, xt, yt):
        s.diag(xb, yb, xt, yt, self.dgw(xb, yb, xt, yt))

    def asc_stem(self, s, x0, ybot, ytop):
        """Stamm mit schraeg angeschnittenem Kopf (linke Ecke tiefer)."""
        wg = self.wing
        s.poly([(x0, ybot), (x0 + self.sx, ybot), (x0 + self.sx, ytop), (x0, ytop - wg)])

    def hbar(self, s, x0, x1, y, t=None):
        s.rect(x0, y, x1, y + (t or self.sy))

    def dotsq(self, s, cx, y0, size=None):
        z = size or self.dsq
        s.rect(cx - z / 2, y0, cx + z / 2, y0 + z)

    # Halbrundung fuer B D P R (rechts), mit gerader Mitte
    def bowl_r(self, s, xs, ytop, ybot, xr, flat=0.25, bars=True, xbar=0):
        P = self
        h = ytop - ybot
        ra = (h * (1 - flat)) / 2
        rxo = xr - xs
        s.arc(xs - rxo, ytop - 2 * ra, xr, ytop, P.sx, P.sy, 90, 0)
        s.arc(xs - rxo, ybot, xr, ybot + 2 * ra, P.sx, P.sy, 0, -90)
        if flat > 0:
            s.rect(xr - P.sx, ybot + ra, xr, ytop - ra)
        if bars:
            s.rect(xbar, ytop - P.sy, xs, ytop)
            s.rect(xbar, ybot, xs, ybot + P.sy)

    # Bogen fuer n m h
    def arch(self, s, x0, x1, ytop):
        P = self
        ryo = min(0.56 * (x1 - x0), 0.5 * P.xh - 22)
        cy = ytop - ryo
        s.arc(x0, ytop - 2 * ryo, x1, ytop, P.sx, P.sy, 180, 0)
        s.rect(x1 - P.sx, 0, x1, cy)
        return cy

    # S-Kurve aus zwei Ellipsenbogen (S, s, 5-aehnlich)
    def s_curve(self, x0, x1, y0, y1, ta, tb, a_up=28, a_lo=-152):
        P = self
        s = Shape()
        ty = P.sy * P.sS
        tx = P.sx
        ym = (y0 + y1) / 2
        yb, yt = ym - ty / 2, ym + ty / 2
        d = 0.03 * (x1 - x0)
        s.arc(x0 + d, yb, x1 - d, y1, tx, ty, a_up, 270, e0=("T", ta) if ta is not None else None)
        s.arc(x0, y0, x1, yt, tx, ty, 90, a_lo, e1=("T", tb) if tb is not None else None)
        return s

    # ===== Grossbuchstaben ==================================================
    def g_A(self):
        P, W = self, self.w("A")
        s = Shape()
        d = P.dgw(W / 2, 0, W / 2 - 0.1 * P.dp, P.cap)
        xt = W / 2 - 0.1 * d
        s.diag(d / 2, 0, xt, P.cap, d)
        s.diag(W - d / 2, 0, W - xt, P.cap, d)
        yb = 0.20 * P.cap
        xl = d / 2 + (xt - d / 2) * (yb + P.sy / 2) / P.cap
        s.rect(xl, yb, W - xl, yb + P.sy)
        return s

    def g_B(self):
        P, W = self, self.w("B")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        ym = 0.50 * P.cap - P.sy / 2
        xb = P.sx - 4
        self.bowl_r(s, W * 0.50, P.cap, ym, W * 0.93, flat=0.18, xbar=xb)
        self.bowl_r(s, W * 0.53, ym + P.sy, 0, W, flat=0.18, xbar=xb)
        return s

    def g_C(self):
        P, W = self, self.w("C")
        s = Shape()
        s.arc(0, -P.ov, W, P.cap + P.ov, P.sx, P.sy, 44, 316, e0=P.T(1), e1=P.T(-1))
        return s

    def g_D(self):
        P, W = self, self.w("D")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        self.bowl_r(s, W * 0.40, P.cap, 0, W, flat=0.34, xbar=P.sx - 4)
        return s

    def g_E(self):
        P, W = self, self.w("E")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        self.hbar(s, 0, W, P.cap - P.sy)
        self.hbar(s, 0, W, 0)
        self.hbar(s, 0, W * 0.90, 0.5 * P.cap - P.sy / 2)
        return s

    def g_F(self):
        P, W = self, self.w("F")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        self.hbar(s, 0, W, P.cap - P.sy)
        self.hbar(s, 0, W * 0.86, 0.46 * P.cap - P.sy / 2)
        return s

    def g_G(self):
        P, W = self, self.w("G")
        s = Shape()
        cy = P.cap / 2
        ybar = 0.50 * P.cap
        s.arc(0, -P.ov, W, P.cap + P.ov, P.sx, P.sy, 38, 360, e0=P.T(1), e1=("Y", ybar))
        s.rect(W * 0.50, ybar - P.sy, W, ybar)
        return s

    def g_H(self):
        P, W = self, self.w("H")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        s.rect(W - P.sx, 0, W, P.cap)
        self.hbar(s, 0, W, 0.5 * P.cap - P.sy / 2)
        return s

    def g_I(self):
        P = self
        s = Shape()
        if P.mono:
            W = P.w("I")
            s.rect(W / 2 - P.sx / 2, 0, W / 2 + P.sx / 2, P.cap)
            s.rect(0, P.cap - P.sy, W, P.cap)
            s.rect(0, 0, W, P.sy)
        else:
            s.rect(0, 0, P.sx, P.cap)
        return s

    def g_J(self):
        P, W = self, self.w("J")
        s = Shape()
        ry = min(W / 2, 190)
        s.rect(W - P.sx, ry - P.ov, W, P.cap)
        s.arc(0, -P.ov, W, 2 * ry - P.ov, P.sx, P.sy, 0, -168, e1=P.T(-1))
        if P.mono:
            s.rect(W * 0.18, P.cap - P.sy, W, P.cap)
        return s

    def g_K(self):
        P, W = self, self.w("K")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        ym = 0.40 * P.cap
        dgw = P.dp
        # Arm: von der Stammmitte zur rechten oberen Ecke
        xt = W - dgw / 2
        xa = max(P.sx / 2 + 6, P.dgw(P.sx, ym, xt, P.cap) / 2 + 1)
        w1 = P.dgw(xa, ym, xt, P.cap)
        s.diag(xa, ym, xt, P.cap, w1)
        # Bein: vom Arm zur rechten unteren Ecke
        yj = ym + 0.28 * (P.cap - ym)
        xj = xa + (xt - xa) * (yj - ym) / (P.cap - ym)
        xe = W - dgw / 2
        w2 = P.dgw(xj, yj, xe, 0)
        s.diag(xe, 0, xj, yj, w2)
        return s

    def g_L(self):
        P, W = self, self.w("L")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        self.hbar(s, 0, W, 0)
        return s

    def g_M(self):
        P, W = self, self.w("M")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        s.rect(W - P.sx, 0, W, P.cap)
        w1 = P.dgw(W / 2, 0, P.sx / 2, P.cap)
        s.diag(W / 2, 0, w1 / 2, P.cap, w1)
        s.diag(W / 2, 0, W - w1 / 2, P.cap, w1)
        return s

    def g_N(self):
        P, W = self, self.w("N")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        s.rect(W - P.sx, 0, W, P.cap)
        w1 = P.dgw(W - P.dp / 2, 0, P.dp / 2, P.cap)
        s.diag(W - w1 / 2, 0, w1 / 2, P.cap, w1)
        return s

    def g_O(self):
        P, W = self, self.w("O")
        s = Shape()
        s.ring(0, -P.ov, W, P.cap + P.ov, P.sx, P.sy)
        return s

    def g_P(self):
        P, W = self, self.w("P")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        self.bowl_r(s, W * 0.44, P.cap, 0.36 * P.cap, W, flat=0.20, xbar=P.sx - 4)
        return s

    def _mono_Q(self):
        P, W = self, self.w("Q")
        s = self.g_O()
        xe = W * 0.86
        w1 = P.dgw(W * 0.58, 0.2 * P.cap, xe, -60)
        s.diag(xe, -60, W * 0.58, 0.20 * P.cap, w1)
        return s

    def g_R(self):
        P, W = self, self.w("R")
        s = Shape()
        s.rect(0, 0, P.sx, P.cap)
        yb = 0.40 * P.cap
        self.bowl_r(s, W * 0.46, P.cap, yb, W * 0.97, flat=0.14, xbar=P.sx - 4)
        xs = W * 0.46
        xe = W - P.dp / 2
        w1 = P.dgw(xs, yb + P.sy, xe, 0)
        s.diag(xe, 0, xs + 6, yb + P.sy * 0.5, w1)
        return s

    def g_S(self):
        P, W = self, self.w("S")
        return self.s_curve(0, W, -P.ov, P.cap + P.ov, 14 if P.tilt else None, -14 if P.tilt else None)

    def g_T(self):
        P, W = self, self.w("T")
        s = Shape()
        s.rect(0, P.cap - P.sy, W, P.cap)
        s.rect(W / 2 - P.sx / 2, 0, W / 2 + P.sx / 2, P.cap)
        return s

    def g_U(self):
        P, W = self, self.w("U")
        s = Shape()
        ry = W / 2
        s.rect(0, ry - P.ov, P.sx, P.cap)
        s.rect(W - P.sx, ry - P.ov, W, P.cap)
        s.arc(0, -P.ov, W, 2 * ry - P.ov, P.sx, P.sy, 180, 360)
        return s

    def g_V(self):
        P, W = self, self.w("V")
        s = Shape()
        w1 = P.dgw(W / 2, 0, 0, P.cap)
        s.diag(W / 2 - 0.1 * w1, 0, w1 / 2, P.cap, w1)
        s.diag(W / 2 + 0.1 * w1, 0, W - w1 / 2, P.cap, w1)
        return s

    def g_W(self):
        P, W = self, self.w("W")
        s = Shape()
        w1 = P.dgw(0.27 * W, 0, 0, P.cap)
        xa, xb = 0.255 * W, 0.745 * W
        s.diag(xa, 0, w1 / 2, P.cap, w1)
        s.diag(xa, 0, W / 2, P.cap, w1)
        s.diag(xb, 0, W / 2, P.cap, w1)
        s.diag(xb, 0, W - w1 / 2, P.cap, w1)
        return s

    def g_X(self):
        P, W = self, self.w("X")
        s = Shape()
        w1 = P.dgw(0, 0, W, P.cap)
        s.diag(w1 / 2, 0, W - w1 / 2, P.cap, w1)
        s.diag(W - w1 / 2, 0, w1 / 2, P.cap, w1)
        return s

    def g_Y(self):
        P, W = self, self.w("Y")
        s = Shape()
        yj = 0.42 * P.cap
        w1 = P.dgw(0, yj, W / 2, P.cap)
        s.diag(W / 2, yj, w1 / 2, P.cap, w1)
        s.diag(W / 2, yj, W - w1 / 2, P.cap, w1)
        s.rect(W / 2 - P.sx / 2, 0, W / 2 + P.sx / 2, yj + 4)
        return s

    def g_Z(self):
        P, W = self, self.w("Z")
        s = Shape()
        self.hbar(s, 0, W, P.cap - P.sy)
        self.hbar(s, 0, W, 0)
        xt, xb = W - 0.5 * P.dp - 6, 0.5 * P.dp + 6
        w1 = P.dgw(xb, P.sy, xt, P.cap - P.sy)
        s.diag(xb, 0, xt, P.cap, w1)
        return s

    # ===== Kleinbuchstaben ==================================================
    def _mono_a(self):
        P, W = self, self.w("a")
        s = Shape()
        top = P.xh + P.ov
        yb = 0.56 * P.xh
        ry = 0.40 * P.xh
        ty = P.sy * 0.86
        s.ring(0, -P.ov, W, yb, P.sx, ty)
        s.rect(W - P.sx, 0, W, top - ry)
        s.arc(0.04 * W, top - 2 * ry, W, top, P.sx, ty, 148, 0, e0=P.T(-1))
        return s

    def g_b(self):
        P, W = self, self.w("b")
        s = Shape()
        self.asc_stem(s, 0, 0, P.asc)
        s.ring(0, -P.ov, W, P.xh + P.ov, P.sx, P.sy)
        return s

    def g_c(self):
        P, W = self, self.w("c")
        s = Shape()
        s.arc(0, -P.ov, W, P.xh + P.ov, P.sx, P.sy, 44, 316, e0=P.T(1), e1=P.T(-1))
        return s

    def g_d(self):
        P, W = self, self.w("d")
        s = Shape()
        s.ring(0, -P.ov, W, P.xh + P.ov, P.sx, P.sy)
        self.asc_stem(s, W - P.sx, 0, P.asc)
        return s

    def g_e(self):
        P, W = self, self.w("e")
        s = Shape()
        top = P.xh + P.ov
        cy = (top - P.ov) / 2
        yb = cy - 0.42 * P.sy
        s.arc(0, -P.ov, W, top, P.sx, P.sy, 0, 322, e0=("Y", yb + P.sy), e1=P.T(-1))
        s.rect(P.sx / 2, yb, W, yb + P.sy)
        return s

    def g_f(self):
        P, W = self, self.w("f")
        s = Shape()
        ry = 190
        top = P.asc
        s.poly([(0, 0), (P.sx, 0), (P.sx, top - ry), (0, top - ry)])
        s.arc(0, top - 2 * ry, W, top, P.sx, P.sy, 180, 40, e1=P.T(1))
        s.rect(-P.sx * 0.5, P.xh - P.sy, P.sx + P.sx * 0.9, P.xh)
        return s

    def _mono_g(self):
        P, W = self, self.w("g")
        s = Shape()
        ry = 150
        s.ring(0, -P.ov, W, P.xh + P.ov, P.sx, P.sy)
        s.rect(W - P.sx, -P.desc + ry, W, P.xh)
        s.arc(0.02 * W, -P.desc, W, -P.desc + 2 * ry, P.sx, P.sy * 0.9, 0, -158)
        return s

    def g_h(self):
        P, W = self, self.w("h")
        s = Shape()
        self.asc_stem(s, 0, 0, P.asc)
        self.arch(s, 0, W, P.xh + P.ov)
        return s

    def g_i(self):
        P = self
        s = Shape()
        if P.mono:
            W = P.w("i")
            cx = W / 2
            s.rect(cx - P.sx / 2, 0, cx + P.sx / 2, P.xh)
            s.rect(cx - P.sx / 2 - W * 0.26, P.xh - P.sy, cx + P.sx / 2, P.xh)
            s.rect(0, 0, W, P.sy)
            self.dotsq(s, cx, P.asc - P.dsq)
        else:
            s.rect(0, 0, P.sx, P.xh)
            self.dotsq(s, P.sx / 2, P.asc - P.dsq)
        return s

    def g_j(self):
        P, W = self, self.w("j")
        s = Shape()
        if P.mono:
            sx0 = W * 0.62
            s.rect(sx0 - P.sx / 2, -P.desc + 150, sx0 + P.sx / 2, P.xh)
            s.rect(sx0 - P.sx / 2 - W * 0.26, P.xh - P.sy, sx0 + P.sx / 2, P.xh)
            s.arc(sx0 + P.sx / 2 - 2 * 170, -P.desc, sx0 + P.sx / 2, -P.desc + 300, P.sx, P.sy, 0, -158)
            self.dotsq(s, sx0, P.asc - P.dsq)
        else:
            ry = 150
            x1 = P.sx
            s.rect(0, -P.desc + ry, x1, P.xh)
            s.arc(x1 - 270, -P.desc, x1, -P.desc + 2 * ry, P.sx, P.sy * 0.9, 0, -158)
            self.dotsq(s, x1 / 2, P.asc - P.dsq)
        return s

    def g_k(self):
        P, W = self, self.w("k")
        s = Shape()
        self.asc_stem(s, 0, 0, P.asc)
        ym = 0.34 * P.xh
        xt = W - P.dp / 2
        xa = max(P.sx / 2 + 6, P.dgw(P.sx, ym, xt, P.xh) / 2 + 1)
        w1 = P.dgw(xa, ym, xt, P.xh)
        s.diag(xa, ym, xt, P.xh, w1)
        yj = ym + 0.3 * (P.xh - ym)
        xj = xa + (xt - xa) * (yj - ym) / (P.xh - ym)
        w2 = P.dgw(xj, yj, xt, 0)
        s.diag(xt, 0, xj, yj, w2)
        return s

    def g_l(self):
        P = self
        s = Shape()
        if P.mono:
            W = P.w("l")
            cx = W / 2
            s.rect(cx - P.sx / 2, 0, cx + P.sx / 2, P.asc)
            s.rect(cx - P.sx / 2 - W * 0.26, P.asc - P.sy, cx + P.sx / 2, P.asc)
            s.rect(0, 0, W, P.sy)
        else:
            self.asc_stem(s, 0, 0, P.asc)
        return s

    def g_m(self):
        P, W = self, self.w("m")
        s = Shape()
        s.rect(0, 0, P.sx, P.xh)
        bw = (W + P.sx) / 2
        self.arch(s, 0, bw, P.xh + P.ov)
        self.arch(s, W - bw, W, P.xh + P.ov)
        s.rect(W - bw, 0, W - bw + P.sx, P.xh * 0.5)
        return s

    def g_n(self):
        P, W = self, self.w("n")
        s = Shape()
        s.rect(0, 0, P.sx, P.xh)
        self.arch(s, 0, W, P.xh + P.ov)
        return s

    def g_o(self):
        P, W = self, self.w("o")
        s = Shape()
        s.ring(0, -P.ov, W, P.xh + P.ov, P.sx, P.sy)
        return s

    def g_p(self):
        P, W = self, self.w("p")
        s = Shape()
        s.rect(0, -P.desc, P.sx, P.xh)
        s.ring(0, -P.ov, W, P.xh + P.ov, P.sx, P.sy)
        return s

    def g_q(self):
        P, W = self, self.w("q")
        s = Shape()
        s.rect(W - P.sx, -P.desc, W, P.xh)
        s.ring(0, -P.ov, W, P.xh + P.ov, P.sx, P.sy)
        return s

    def g_r(self):
        P, W = self, self.w("r")
        s = Shape()
        s.rect(0, 0, P.sx, P.xh)
        ry = 0.46 * P.xh
        s.arc(0, P.xh + P.ov - 2 * ry, W * 1.15, P.xh + P.ov, P.sx, P.sy, 180, 42, e1=P.T(1))
        return s

    def g_s(self):
        P, W = self, self.w("s")
        return self.s_curve(0, W, -P.ov, P.xh + P.ov, 14 if P.tilt else None, -14 if P.tilt else None)

    def g_t(self):
        P, W = self, self.w("t")
        s = Shape()
        ry = 150
        topt = P.xh + 130
        s.poly([(0, ry - P.ov), (P.sx, ry - P.ov), (P.sx, topt), (0, topt - P.wing)])
        s.arc(0, -P.ov, W * 1.08, 2 * ry - P.ov, P.sx, P.sy, 180, 318, e1=P.T(-1))
        s.rect(-P.sx * 0.55, P.xh - P.sy, P.sx + P.sx * 0.75, P.xh)
        return s

    def g_u(self):
        s = self.g_n()
        return s.rot180(self.w("n") / 2, self.xh / 2)

    def g_v(self):
        P, W = self, self.w("v")
        s = Shape()
        w1 = P.dgw(W / 2, 0, 0, P.xh)
        s.diag(W / 2 - 0.1 * w1, 0, w1 / 2, P.xh, w1)
        s.diag(W / 2 + 0.1 * w1, 0, W - w1 / 2, P.xh, w1)
        return s

    def g_w(self):
        P, W = self, self.w("w")
        s = Shape()
        w1 = P.dgw(0.27 * W, 0, 0, P.xh)
        xa, xb = 0.255 * W, 0.745 * W
        s.diag(xa, 0, w1 / 2, P.xh, w1)
        s.diag(xa, 0, W / 2, P.xh, w1)
        s.diag(xb, 0, W / 2, P.xh, w1)
        s.diag(xb, 0, W - w1 / 2, P.xh, w1)
        return s

    def g_x(self):
        P, W = self, self.w("x")
        s = Shape()
        w1 = P.dgw(0, 0, W, P.xh)
        s.diag(w1 / 2, 0, W - w1 / 2, P.xh, w1)
        s.diag(W - w1 / 2, 0, w1 / 2, P.xh, w1)
        return s

    def g_y(self):
        P, W = self, self.w("y")
        s = Shape()
        xe, ye = W * 0.10, -P.desc
        xt = W - P.dp / 2 - 4
        wr = P.dgw(xe, ye, xt, P.xh)
        yj = 10
        xj = xt + (xe - xt) * (P.xh - yj) / (P.xh - ye)
        wl = P.dgw(xj, yj, P.dp / 2, P.xh)
        s.diag(xe, ye, xt, P.xh, wr)
        s.diag(xj, yj, wl / 2, P.xh, wl)
        return s

    def g_z(self):
        P, W = self, self.w("z")
        s = Shape()
        self.hbar(s, 0, W, P.xh - P.sy)
        self.hbar(s, 0, W, 0)
        xt, xb = W - 0.5 * P.dp - 6, 0.5 * P.dp + 6
        w1 = P.dgw(xb, P.sy, xt, P.xh - P.sy)
        s.diag(xb, 0, xt, P.xh, w1)
        return s

    def _mono_germandbls(self):
        P = self
        s = Shape()
        W = 470 if not P.mono else 400
        top = P.asc
        ty = P.sy * P.sS
        ymid = 0.54 * P.asc
        yb, yt = ymid - ty / 2, ymid + ty / 2
        wu = W * 0.92
        self.asc_stem(s, 0, 0, top - 140)
        s.rect(0, 0, P.sx, top - 130)
        s.arc(0, yb, wu, top, P.sx, ty, 180, -90)
        s.arc(P.sx * 0.1, -P.ov, W, yt, P.sx, ty, 90, -150, e1=P.T(-1))
        s.rect(P.sx * 0.5, yb, wu / 2 + 8, yt)
        return s

    # ===== Nachgearbeitete Display-Glyphen (Stufe 14): a g ß & @ Q ===========
    # Mono bleibt bei den frueheren Konstruktionen (_mono_<name>), damit pm-mono* byte-gleich bleiben.
    # Die Formen entstehen mit einer "Breitfeder": Mittellinie (Linien, Ellipsenbogen) wird mit einer Ellipsenfeder
    # der Dicke tx (waagerecht) mal ty (senkrecht) ausgezogen; Ringe aus Shape.ring haben dieselbe Dickenverteilung.
    @staticmethod
    def _path(*parts):
        """Mittellinie aus Teilstuecken: ("L", (x0,y0), (x1,y1)) oder ("A", cx, cy, rx, ry, a0, a1) (Grad)."""
        pts = []
        for p in parts:
            if p[0] == "L":
                (x0, y0), (x1, y1) = p[1], p[2]
                n = max(2, int(math.hypot(x1 - x0, y1 - y0) / 30))
                seg = [(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) for i in range(n + 1)]
            else:
                _, cx, cy, rx, ry, a0, a1 = p
                n = max(8, int(abs(a1 - a0) * D2R * max(rx, ry) / 3))
                seg = [(cx + rx * math.cos((a0 + (a1 - a0) * i / n) * D2R),
                        cy + ry * math.sin((a0 + (a1 - a0) * i / n) * D2R)) for i in range(n + 1)]
            if pts and abs(pts[-1][0] - seg[0][0]) < 0.01 and abs(pts[-1][1] - seg[0][1]) < 0.01:
                seg = seg[1:]
            pts += seg
        return pts

    def _pen(self, pts, tx=None, ty=None, c0=0.0, c1=0.0):
        """Feder entlang der Mittellinie pts; c0/c1 = Schraegung der Endschnitte in Grad (0 = rechtwinklig)."""
        tx = self.sx if tx is None else tx
        ty = self.sy if ty is None else ty
        n = len(pts)
        left, right, tans = [], [], []
        for i in range(n):
            q0, q1 = pts[max(i - 1, 0)], pts[min(i + 1, n - 1)]
            dx, dy = q1[0] - q0[0], q1[1] - q0[1]
            L = math.hypot(dx, dy) or 1.0
            dx, dy = dx / L, dy / L
            nx, ny = -dy, dx
            w = math.hypot(tx * nx, ty * ny)
            p = pts[i]
            left.append((p[0] + nx * w / 2, p[1] + ny * w / 2))
            right.append((p[0] - nx * w / 2, p[1] - ny * w / 2))
            tans.append((dx, dy, w))
        for idx, ang in ((0, c0), (n - 1, c1)):
            if ang:
                dx, dy, w = tans[idx]
                k = math.tan(ang * D2R) * w / 2
                left[idx] = (left[idx][0] + dx * k, left[idx][1] + dy * k)
                right[idx] = (right[idx][0] - dx * k, right[idx][1] - dy * k)
        poly = _simplify(left + right[::-1], 0.2)
        s = Shape()
        s.poly(poly)
        return s

    def g_a(self):
        P, W = self, self.w("a")
        if P.mono:
            return self._mono_a()
        # einstoeckig wie g, d, q: Ring plus Stamm rechts
        s = Shape()
        s.ring(0, -P.ov, W, P.xh + P.ov, P.sx, P.sy)
        s.rect(W - P.sx, 0, W, P.xh)
        return s

    def g_g(self):
        P, W = self, self.w("g")
        if P.mono:
            return self._mono_g()
        s = Shape()
        s.ring(0, -P.ov, W, P.xh + P.ov, P.sx, P.sy)
        ty = P.sy * 0.96
        xs = W - P.sx / 2
        yb = -P.desc + ty / 2                     # unterste Mittellinie
        cyh, ryh = -52.0, -52.0 - yb              # Kruemmungsmitte und Halbachse des Hakens
        cxh = W * 0.50
        rxh = xs - cxh
        s.add(self._pen(self._path(("L", (xs, P.xh), (xs, cyh)), ("A", cxh, cyh, rxh, ryh, 0, -146)), ty=ty))
        return s

    def g_germandbls(self):
        P = self
        if P.mono:
            return self._mono_germandbls()
        s = Shape()
        W = 490
        top = P.asc
        ty = P.sy * 0.96
        xs = P.sx / 2
        ym = 0.50 * top                          # Mittellinie der Verbindung
        # Stamm und obere Rundung (schmaler) in einem Zug: hoch, ueber die Kuppe, rechts herum, zurueck zum Stamm
        ryu = (top - ty / 2 - ym) / 2
        cyu = ym + ryu
        rxu = 0.44 * W - P.sx / 2
        cxu = xs + rxu
        s.add(self._pen(self._path(("L", (xs, 0), (xs, cyu)), ("A", cxu, cyu, rxu, ryu, 180, -90),
                                   ("L", (cxu, ym), (xs, ym))), ty=ty))
        # untere Rundung (breiter): ab der Verbindung nach rechts, unten herum, links offen
        cxl = 262.0
        rxl = W - P.sx / 2 - cxl
        ryl = (ym + ty / 2 + P.ov) / 2 - ty / 2
        cyl = ym - ryl
        s.add(self._pen(self._path(("L", (xs, ym), (cxl, ym)), ("A", cxl, cyl, rxl, ryl, 90, -122)), ty=ty))
        return s

    def g_ampersand(self):
        P = self
        if P.mono:
            return self._mono_ampersand()
        s = Shape()
        W = 620
        t = P.sx * 0.9
        ty = P.sy * 0.92
        # oberer Kreis
        s.ring(W * 0.12, 0.48 * P.cap, W * 0.68, P.cap + P.ov, t, ty)
        # unterer Bogen: von der Mitte des Kreises ueber links unten bis rechts, dort offen
        s.arc(0, -P.ov, W * 0.76, 0.62 * P.cap, t, ty, 82, 334)
        # Strich von unten rechts hoch in den Bauch
        yt, xt = 0.56 * P.cap, W * 0.30
        w1 = P.dgw(xt, yt, W - P.dp * 0.5, 0)
        s.diag(W - w1 / 2, 0, xt, yt, w1)
        return s

    def g_at(self):
        P = self
        if P.mono:
            return self._mono_at()
        s = Shape()
        W = 660
        H = 640
        y0 = -70
        t = P.sx * 0.72
        ty = P.sy * 0.74
        # aeusserer Ring: laeuft unten rechts aus, die Luecke liegt unter dem Fuss des Stamms
        s.arc(0, y0, W, y0 + H, t, ty, -14, 322, e1=P.T(-1) if P.tilt else None)
        # inneres a, einstoeckig wie die Grundschrift
        ix0, ix1 = W * 0.27, W * 0.66
        iy0, iy1 = y0 + 205, y0 + 205 + 250
        ti, tyi = t * 0.95, ty * 0.95
        s.ring(ix0, iy0, ix1, iy1, ti, tyi)
        s.rect(ix1 - ti, iy0 + 20, ix1, iy1)
        # Fuss des Stamms bis in den Ring
        s.rect(ix1 - ti, iy0 + 20, W - 16, iy0 + 20 + tyi)
        return s

    def g_Q(self):
        P, W = self, self.w("Q")
        if P.mono:
            return self._mono_Q()
        s = self.g_O()
        xt, yt = W * 0.55, 0.11 * P.cap
        xe, ye = W * 0.90, -112
        w1 = P.dgw(xt, yt, xe, ye)
        s.diag(xe, ye, xt, yt, w1)
        return s

    # ===== Umlaute ==========================================================
    def _umlaut(self, base, ytop, gap=None):
        s = base
        x0, y0, x1, y1 = s.bbox()
        cx = (x0 + x1) / 2
        z = self.dsq * 0.94
        sp = z * 0.9
        yb = ytop + (gap if gap is not None else 0.12 * self.cap)
        # Punkte sitzen ueber der Mitte der Rundung
        self.dotsq(s, cx - (z + sp) / 2, yb, z)
        self.dotsq(s, cx + (z + sp) / 2, yb, z)
        return s

    def g_Adieresis(self):
        return self._umlaut(self.g_A(), self.cap)

    def g_Odieresis(self):
        return self._umlaut(self.g_O(), self.cap + self.ov)

    def g_Udieresis(self):
        return self._umlaut(self.g_U(), self.cap)

    def g_adieresis(self):
        return self._umlaut(self.g_a(), self.xh + self.ov, 0.15 * self.cap)

    def g_odieresis(self):
        return self._umlaut(self.g_o(), self.xh + self.ov, 0.15 * self.cap)

    def g_udieresis(self):
        return self._umlaut(self.g_u(), self.xh, 0.15 * self.cap)

    # ===== Ziffern ==========================================================
    def g_zero(self):
        P, W = self, self.w("zero")
        s = Shape()
        s.ring(0, -P.ov, W, P.cap + P.ov, P.sx, P.sy)
        if P.mono:
            z = 80
            self.dotsq(s, W / 2, P.cap / 2 - z / 2, z)
        return s

    def g_one(self):
        P, W = self, self.w("one")
        s = Shape()
        xs = W * (0.50 if P.mono else 0.62) - P.sx / 2
        s.rect(xs, 0, xs + P.sx, P.cap)
        w1 = P.dp
        s.diag(xs - 105 + (0 if not P.mono else 0), P.cap - 175, xs + w1 / 2, P.cap, w1)
        if P.mono:
            s.rect(xs + P.sx / 2 - W * 0.44, 0, xs + P.sx / 2 + W * 0.44, P.sy)
        return s

    def g_two(self):
        P, W = self, self.w("two")
        s = Shape()
        top = P.cap + P.ov
        ry = 0.30 * P.cap
        a = s.arc(0, top - 2 * ry - 40, W, top, P.sx, P.sy, 158, -38, e1=("Y", top - ry - 40 - 10))
        # Diagonale vom Bogenende nach links unten
        xo, xi = a["o1"][0], a["i1"][0]
        yy = a["o1"][1]
        xb = P.dp / 2 + 4
        wb = (xo - xi)
        s.poly([(xi, yy), (xo, yy), (xb + wb * 0.5 + 0, P.sy), (xb - wb * 0.5 - 20, P.sy)])
        s.rect(0, 0, W, P.sy)
        return s

    def g_three(self):
        P, W = self, self.w("three")
        s = Shape()
        ty = P.sy * P.sS
        ymid = 0.52 * P.cap
        yb, yt = ymid - ty / 2, ymid + ty / 2
        wu = W * 0.94
        s.arc(W - wu, yb, W, P.cap + P.ov, P.sx, ty, 152, -90, e0=P.T(-1))
        s.arc(0, -P.ov, W, yt, P.sx, ty, 90, -152, e1=P.T(-1))
        s.rect(W * 0.30, yb, W * 0.62, yt)
        return s

    def g_four(self):
        P, W = self, self.w("four")
        s = Shape()
        xs = W * 0.70 - P.sx / 2
        yb = 0.22 * P.cap
        s.rect(xs, 0, xs + P.sx, P.cap)
        s.rect(0, yb, W, yb + P.sy)
        w1 = P.dgw(P.dp / 2, yb, xs + P.sx / 2, P.cap)
        s.poly([(0, yb), (w1 + 10, yb), (xs + P.sx * 0.9, P.cap), (xs - 4, P.cap)])
        return s

    def g_five(self):
        P, W = self, self.w("five")
        s = Shape()
        ybt = 0.62 * P.cap
        s.rect(P.sx * 0.0, ybt - 30, P.sx, P.cap)
        self.hbar(s, 0, W * 0.96, P.cap - P.sy)
        s.arc(0, -P.ov, W, ybt + 22, P.sx, P.sy * P.sS, 128, -150, e1=P.T(-1))
        return s

    def g_six(self):
        P, W = self, self.w("six")
        s = Shape()
        yb = 0.62 * P.cap
        s.ring(0, -P.ov, W, yb, P.sx, P.sy)
        s.arc(0, -P.ov, W, P.cap + P.ov, P.sx, P.sy, 188, 52, e1=P.T(1))
        return s

    def g_seven(self):
        P, W = self, self.w("seven")
        s = Shape()
        self.hbar(s, 0, W, P.cap - P.sy)
        xt, xb = W - P.dp / 2 + 6, W * 0.22
        w1 = P.dgw(xb, 0, xt, P.cap - P.sy)
        s.diag(xb, 0, xt, P.cap, w1)
        return s

    def g_eight(self):
        P, W = self, self.w("eight")
        s = Shape()
        ym = 0.53 * P.cap
        s.ring(W * 0.04, ym - P.sy / 2, W * 0.96, P.cap + P.ov, P.sx * 0.96, P.sy)
        s.ring(0, -P.ov, W, ym + P.sy / 2, P.sx, P.sy)
        return s

    def g_nine(self):
        s = self.g_six()
        return s.rot180(self.w("six") / 2, self.cap / 2)

    # ===== Satzzeichen ======================================================
    def g_space(self):
        return Shape()

    def g_nbspace(self):
        return Shape()

    def g_period(self):
        s = Shape()
        self.dotsq(s, self.dsq / 2, 0)
        return s

    def _comma(self):
        P = self
        s = Shape()
        z = P.dsq
        s.rect(0, 0, z, z)
        s.poly([(0, 6), (z, 6), (z * 0.46, -z * 1.18), (-z * 0.16, -z * 1.18)])
        return s

    def g_comma(self):
        return self._comma()

    def g_colon(self):
        P = self
        s = Shape()
        self.dotsq(s, P.dsq / 2, 0)
        self.dotsq(s, P.dsq / 2, P.xh - P.dsq)
        return s

    def g_semicolon(self):
        P = self
        s = self._comma()
        self.dotsq(s, P.dsq / 2, P.xh - P.dsq)
        return s

    def _taper(self, s, cx, y0, y1, wtop, wbot):
        s.poly([(cx - wbot / 2, y0), (cx + wbot / 2, y0), (cx + wtop / 2, y1), (cx - wtop / 2, y1)])

    def g_exclam(self):
        P = self
        s = Shape()
        self._taper(s, P.dsq / 2, 0.30 * P.cap, P.cap, P.sx * 1.04, P.sx * 0.78)
        self.dotsq(s, P.dsq / 2, 0)
        return s

    def g_question(self):
        P = self
        W = 380 if not P.mono else 340
        s = Shape()
        top = P.cap + P.ov
        ry = 0.30 * P.cap
        a = s.arc(0, top - 2 * ry, W, top, P.sx, P.sy, 160, -34, e0=P.T(-1), e1=("Y", top - ry - 20))
        xs = W * 0.46
        w1 = a["o1"][0] - a["i1"][0]
        s.poly([(a["i1"][0], a["i1"][1]), (a["o1"][0], a["o1"][1]), (xs + P.sx / 2, 0.36 * P.cap),
                (xs - P.sx / 2, 0.36 * P.cap)])
        s.rect(xs - P.sx / 2, 0.27 * P.cap, xs + P.sx / 2, 0.40 * P.cap)
        self.dotsq(s, xs, 0)
        return s

    def g_hyphen(self):
        P = self
        W = 270 if not P.mono else 260
        s = Shape()
        y = 0.5 * P.xh - 14
        s.rect(0, y, W, y + P.sy * 0.95)
        return s

    def g_endash(self):
        P = self
        s = Shape()
        y = 0.5 * P.xh - 14
        s.rect(0, y, 520 if not P.mono else 520, y + P.sy * 0.95)
        return s

    def g_emdash(self):
        P = self
        s = Shape()
        y = 0.5 * P.xh - 14
        s.rect(0, y, 940 if not P.mono else 580, y + P.sy * 0.95)
        return s

    def _straight_quote(self, n):
        P = self
        s = Shape()
        h = 0.30 * P.cap
        gap = P.sx * 1.15
        for i in range(n):
            self._taper(s, i * (P.sx * 0.9 + gap), P.cap - h, P.cap, P.sx * 0.98, P.sx * 0.66)
        return s

    def g_quotesingle(self):
        return self._straight_quote(1)

    def g_quotedbl(self):
        return self._straight_quote(2)

    def _curly(self, n, up, raised):
        """n Kommata (9-Form unten/ 6-Form oben)."""
        P = self
        base = self._comma()
        z = P.dsq
        s = Shape()
        for i in range(n):
            s.add(base.shift(i * (z * 1.5), 0))
        if up:   # 180 Grad drehen (6-Form), Oberkante an Versalhoehe
            x0, y0, x1, y1 = s.bbox()
            s = s.rot180((x0 + x1) / 2, (y0 + y1) / 2)
            x0, y0, x1, y1 = s.bbox()
            s = s.shift(0, P.cap - y1)
        elif raised:   # 9-Form oben
            x0, y0, x1, y1 = s.bbox()
            s = s.shift(0, P.cap - (y0 + z + 1.18 * z) + 1.18 * z - 0)
            x0, y0, x1, y1 = s.bbox()
            s = s.shift(0, P.cap - y1)
        return s

    def g_quotedblbase(self):
        return self._curly(2, False, False)

    def g_quotesinglbase(self):
        return self._curly(1, False, False)

    def g_quotedblleft(self):
        return self._curly(2, True, False)

    def g_quoteleft(self):
        return self._curly(1, True, False)

    def g_quotedblright(self):
        return self._curly(2, False, True)

    def g_quoteright(self):
        return self._curly(1, False, True)

    def g_parenleft(self):
        P = self
        s = Shape()
        top, bot = P.cap + 40, -170
        ym = (top + bot) / 2
        half = 36
        ry = ((top - bot) / 2) / math.sin(half * D2R)
        rx = ry * 0.80
        # Bogen einer grossen Ellipse, radiale Enden, gleichmaessige Dicke
        s.arc(0, ym - ry, 2 * rx, ym + ry, P.sx * 0.72, P.sx * 0.72, 180 - half, 180 + half)
        return s

    def g_parenright(self):
        s = self.g_parenleft()
        return s.mirror()

    def g_bracketleft(self):
        P = self
        s = Shape()
        top, bot = P.cap + 30, -150
        s.rect(0, bot, P.sx * 0.9, top)
        s.rect(0, top - P.sy * 0.9, P.sx * 0.9 + 140, top)
        s.rect(0, bot, P.sx * 0.9 + 140, bot + P.sy * 0.9)
        return s

    def g_bracketright(self):
        return self.g_bracketleft().mirror()

    def g_slash(self):
        P = self
        s = Shape()
        w1 = P.dgw(0, 0, 330, P.cap + 90)
        s.diag(w1 / 2 - 4, -70, 330 - w1 / 2 + 4, P.cap + 30, w1 * 0.86)
        return s

    def g_plus(self):
        P = self
        s = Shape()
        yc = 0.38 * P.cap
        L = 360 if not P.mono else 340
        s.rect(0, yc - P.sy / 2, L, yc + P.sy / 2)
        s.rect(L / 2 - P.sx / 2, yc - L / 2, L / 2 + P.sx / 2, yc + L / 2)
        return s

    def g_multiply(self):
        P = self
        s = Shape()
        yc = 0.38 * P.cap
        h = 150
        s.bar((-h, yc - h), (h, yc + h), P.sy * 1.0)
        s.bar((-h, yc + h), (h, yc - h), P.sy * 1.0)
        return s

    def g_periodcentered(self):
        P = self
        s = Shape()
        self.dotsq(s, P.dsq / 2, 0.38 * P.cap - P.dsq / 2)
        return s

    def g_numbersign(self):
        P = self
        s = Shape()
        W = 470 if not P.mono else 440
        ww = P.sx * 0.80
        s.diag(ww / 2 + 30, 0, ww / 2 + 100, P.cap, ww)
        s.diag(W - ww / 2 - 100 + 30, 0, W - ww / 2 + 30, P.cap, ww)
        s.rect(0, 0.40 * P.cap - P.sy * 0.4, W + 30, 0.40 * P.cap + P.sy * 0.6)
        s.rect(0, 0.64 * P.cap - P.sy * 0.4, W + 30, 0.64 * P.cap + P.sy * 0.6)
        return s

    def g_asterisk(self):
        P = self
        s = Shape()
        R = 150
        yc = P.cap - 170
        t = P.sx * 0.72
        for ang in (90, 30, -30):
            a = ang * D2R
            s.bar((-R * math.cos(a), yc - R * math.sin(a)), (R * math.cos(a), yc + R * math.sin(a)), t)
        return s

    def g_underscore(self):
        P = self
        s = Shape()
        W = 560 if not P.mono else 600
        s.rect(0, -P.sy - 30, W, -30)
        return s

    def g_equal(self):
        P = self
        s = Shape()
        yc = 0.38 * P.cap
        L = 360 if not P.mono else 340
        s.rect(0, yc + 52, L, yc + 52 + P.sy * 0.92)
        s.rect(0, yc - 52 - P.sy * 0.92, L, yc - 52)
        return s

    def g_less(self):
        P = self
        s = Shape()
        yc = 0.38 * P.cap
        t = P.sy * 1.0
        s.vdiag(0, yc, 330, yc + 190, t * 1.25)
        s.vdiag(0, yc, 330, yc - 190, t * 1.25)
        return s

    def g_greater(self):
        return self.g_less().mirror()

    def g_ellipsis(self):
        P = self
        s = Shape()
        z = P.dsq
        for i in range(3):
            self.dotsq(s, z / 2 + i * z * 2.0, 0)
        return s

    def g_degree(self):
        P = self
        s = Shape()
        d = 200 if not P.mono else 190
        t = P.sx * 0.64
        s.ring(0, P.cap - d + 8, d, P.cap + 8, t, t * 0.9)
        return s

    def g_percent(self):
        P = self
        s = Shape()
        W = 700 if not P.mono else 520
        rw, rh = (250, 290) if not P.mono else (190, 240)
        t = P.sx * 0.64
        s.ring(0, P.cap - rh, rw, P.cap, t, t * 0.92)
        s.ring(W - rw, 0, W, rh, t, t * 0.92)
        w1 = P.sx * 0.72
        s.diag(W * 0.17 + w1 / 2, -10, W - W * 0.17 - w1 / 2, P.cap + 10, w1)
        return s

    def _mono_ampersand(self):
        P = self
        s = Shape()
        W = 600 if not P.mono else 440
        t = P.sx * 0.92
        ty = P.sy * 0.96
        # oberer Kreis
        xu0, xu1 = W * 0.10, W * 0.64
        yu = 0.47 * P.cap
        s.ring(xu0, yu, xu1, P.cap + P.ov, t, ty)
        # unterer Bogen (offen unten rechts)
        s.arc(0, -P.ov, W * 0.80, 0.60 * P.cap, t, ty, 62, 338, e0=P.T(1) if P.tilt else None)
        # Diagonale: von oben links nach unten rechts
        w1 = P.dgw(W * 0.20, 0.55 * P.cap, W - P.dp * 0.5, 0)
        s.diag(W - w1 / 2, 0, W * 0.20 + 20, 0.60 * P.cap, w1 * 0.95)
        return s

    def _mono_at(self):
        P = self
        s = Shape()
        W = 640 if not P.mono else 480
        H = 620
        y0 = -60
        t = P.sx * 0.72
        ty = P.sy * 0.74
        s.arc(0, y0, W, y0 + H, t, ty, 12, 322)
        # inneres a
        ix0, ix1 = W * 0.27, W * 0.64
        iy0, iy1 = y0 + 160, y0 + 160 + 280
        s.ring(ix0, iy0 + 12, ix1, iy1 - 52, t * 0.9, ty * 0.9)
        s.rect(ix1 - t * 0.9, iy0 + 12 + 70, ix1, iy1 - 72)
        s.rect(ix1 - t * 0.9, iy0 + 20, ix1, iy1)
        s.rect(ix1 - t * 0.9 + 4, iy0 + 20, W - t - 4 + 0, iy0 + 20 + ty * 0.9)
        return s

    def g_Euro(self):
        P = self
        W = P.w("C") + (0 if P.mono else 0)
        s = Shape()
        s.arc(0, -P.ov, W, P.cap + P.ov, P.sx, P.sy, 42, 318, e0=P.T(1), e1=P.T(-1))
        yc = P.cap / 2
        t = P.sy * 0.9
        s.rect(-70, yc + 40, W * 0.62, yc + 40 + t)
        s.rect(-70, yc - 40 - t, W * 0.62, yc - 40)
        return s


# --------------------------------------------------------------------------
# 4. Zurichtung, Kerning, Tabellen
# --------------------------------------------------------------------------


def build_shapes(face):
    out = {}
    for _, gname in CHARSET:
        out[gname] = getattr(face, "g_" + gname)()
    return out


def place(face, shapes):
    """Seitenabstaende bestimmen. Gibt name -> (Shape, advance) zurueck."""
    res = {}
    digits = {"zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"}
    for gname, s in shapes.items():
        if gname in ("space", "nbspace"):
            adv = 600 if face.mono else 250
            res[gname] = (Shape(), adv)
            continue
        x0, y0, x1, y1 = s.bbox()
        if face.mono:
            adv = 600
            dx = adv / 2 - (x0 + x1) / 2
            if gname in ("underscore",):
                dx = -x0
            res[gname] = (s.shift(dx, 0), adv)
            continue
        if gname in digits:
            adv = face.adv_digits
            dx = adv / 2 - (x0 + x1) / 2
            res[gname] = (s.shift(dx, 0), adv)
            continue
        if gname in SB_FIXED:
            l, r = SB_FIXED[gname]
        else:
            k = SB_DISPLAY.get(gname, "ss")
            l, r = SB_KIND[k[0]], SB_KIND[k[1]]
        if gname == "f":
            l, r = 12, 0
        if gname == "t":
            l, r = 14, 14
        if gname == "r":
            l, r = 70, 4
        if gname == "j":
            l, r = 24, 70
        dx = l - x0
        res[gname] = (s.shift(dx, 0), int(round(l + (x1 - x0) + r)))
    return res


def kern_fea(face):
    if face.mono:
        return ""
    lines = ["feature kern {"]
    seen = set()
    for a, b, v in KERN_DISPLAY:
        if (a, b) in seen:
            continue
        seen.add((a, b))
        lines.append("  pos %s %s %d;" % (a, b, v))
    lines.append("} kern;")
    return "\n".join(lines)


def notdef_shape(face):
    s = Shape()
    s.rect(60, 0, 460, face.cap)
    s.poly([(60 + face.sx * 0.7, face.sy * 0.7), (60 + face.sx * 0.7, face.cap - face.sy * 0.7),
            (460 - face.sx * 0.7, face.cap - face.sy * 0.7), (460 - face.sx * 0.7, face.sy * 0.7)], hole=True)
    return s


def build_font(cfg):
    face = Face(cfg)
    shapes = build_shapes(face)
    placed = place(face, shapes)
    names = [".notdef"] + [g for _, g in CHARSET]
    glyphs = {".notdef": to_ttglyph(notdef_shape(face))}
    adv = {".notdef": 520 if not face.mono else 600}
    if face.mono:
        nd = notdef_shape(face).shift(60, 0)
        glyphs[".notdef"] = to_ttglyph(nd)
    for _, g in CHARSET:
        sh, a = placed[g]
        glyphs[g] = to_ttglyph(sh)
        adv[g] = a

    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap({u: g for u, g in CHARSET})
    fb.setupGlyf(glyphs)
    metrics = {}
    glyf = fb.font["glyf"]
    for n in names:
        gl = glyf[n]
        metrics[n] = (adv[n], gl.xMin if gl.numberOfContours != 0 else 0)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=960, descent=-260, lineGap=0)
    fb.setupHead(unitsPerEm=1000, created=FIXED_STAMP, modified=FIXED_STAMP,
                 macStyle=1 if face.bold else 0, lowestRecPPEM=8, fontRevision=1.0)
    full = face.family + " " + face.style
    ps = (face.family + "-" + face.style).replace(" ", "")
    fb.setupNameTable({
        "copyright": COPYRIGHT, "familyName": face.family, "styleName": face.style,
        "uniqueFontIdentifier": "Peppermoth;" + ps + ";1.000", "fullName": full,
        "version": "Version 1.000", "psName": ps, "licenseDescription": COPYRIGHT,
    })
    fsel = 0x80 | (0x20 if face.bold else 0x40)
    fb.setupOS2(
        sTypoAscender=960, sTypoDescender=-260, sTypoLineGap=0, usWinAscent=1020, usWinDescent=300,
        sxHeight=face.xh, sCapHeight=face.cap, usWeightClass=face.weight, usWidthClass=5 if face.mono else 4,
        fsType=0, fsSelection=fsel, achVendID="PPMT", ulUnicodeRange1=0x00000003, ulCodePageRange1=0x00000001,
        usFirstCharIndex=0x20, usLastCharIndex=0x20AC, version=4,
        panose=dict(bFamilyType=2, bSerifStyle=11, bWeight=8 if face.bold else 5,
                    bProportion=9 if face.mono else 3, bContrast=2, bStrokeVariation=2, bArmStyle=2,
                    bLetterForm=2, bMidline=2, bXHeight=4),
    )
    fb.setupPost(isFixedPitch=1 if face.mono else 0, underlinePosition=-100, underlineThickness=int(face.sy * 0.8))
    gasp = newTable("gasp")
    gasp.version = 1
    gasp.gaspRange = {65535: 0x000A}
    fb.font["gasp"] = gasp
    fea = kern_fea(face)
    if fea:
        addOpenTypeFeaturesFromString(fb.font, fea)
    # OVERLAP_SIMPLE (Bit 6 des ersten Punktflags) fuer ueberlappende Konturen
    for n in names:
        gl = glyf[n]
        if gl.numberOfContours > 0:
            gl.flags[0] |= 0x40
    fb.font.recalcTimestamp = False
    return fb.font, face


def write_font(font, path_base):
    ttf = path_base + ".ttf"
    woff2 = path_base + ".woff2"
    font.save(ttf)
    f2 = TTFont(ttf, recalcTimestamp=False)
    f2.flavor = "woff2"
    f2.save(woff2)
    return ttf, woff2


def sha(path):
    with open(path, "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()


def check_font(path, cfg):
    """Grundpruefungen: Zeichensatz, Konturen, Dickte, Metriken. Gibt Fehlerliste zurueck."""
    errs = []
    f = TTFont(path)
    cmap = f.getBestCmap()
    missing = [c for c in REQUIRED_TEXT if ord(c) not in cmap]
    if missing:
        errs.append("fehlende Zeichen: %r" % "".join(missing))
    glyf = f["glyf"]
    hmtx = f["hmtx"]
    for u, g in CHARSET:
        gl = glyf[g]
        if g not in ("space", "nbspace") and gl.numberOfContours == 0:
            errs.append("leeres Glyph: " + g)
        if gl.numberOfContours > 0:
            coords, ends, flags = gl.getCoordinates(glyf)
            start = 0
            for e in ends:
                if e < start + 2:
                    errs.append("Kontur mit < 3 Punkten: " + g)
                start = e + 1
            if gl.xMin < -200 or gl.xMax > 1400 or gl.yMax > 1020 or gl.yMin < -300:
                errs.append("ausserhalb Metrikband: %s %s" % (g, (gl.xMin, gl.yMin, gl.xMax, gl.yMax)))
    if cfg["mono"]:
        advs = {hmtx[g][0] for _, g in CHARSET}
        if len(advs) != 1:
            errs.append("Dickte nicht einheitlich: %s" % sorted(advs))
    os2, hhea = f["OS/2"], f["hhea"]
    if hhea.ascent != os2.sTypoAscender or hhea.descent != os2.sTypoDescender:
        errs.append("hhea/OS2 inkonsistent")
    return errs


# --------------------------------------------------------------------------
# 4. Peppermoth Pixel: eigene Rasterschrift (5 x 7 Punkte, Quadrate zu 100 Einheiten)
#    Jedes Zeichen ist hier von Hand als Punktraster entworfen: Zeilen von oben nach
#    unten, '#' = Punkt. Zahl nach dem Strich = Zeilen unter der Grundlinie.
# --------------------------------------------------------------------------

PX = 100
PIXEL = dict(
    family="Peppermoth Pixel", style="Regular", weight=400, file="pm-pixel", adv=600,
)
_PG = {}


def _g(name, rows, depth=0):
    _PG[name] = ([r for r in rows.split("/")], depth)


def _px_define():
    caps = {
        "A": ".###./#...#/#...#/#####/#...#/#...#/#...#",
        "B": "####./#...#/#...#/####./#...#/#...#/####.",
        "C": ".####/#..../#..../#..../#..../#..../.####",
        "D": "####./#...#/#...#/#...#/#...#/#...#/####.",
        "E": "#####/#..../#..../####./#..../#..../#####",
        "F": "#####/#..../#..../####./#..../#..../#....",
        "G": ".####/#..../#..../#..##/#...#/#...#/.####",
        "H": "#...#/#...#/#...#/#####/#...#/#...#/#...#",
        "I": "#####/..#../..#../..#../..#../..#../#####",
        "J": "..###/...#./...#./...#./...#./#..#./.##..",
        "K": "#...#/#..#./#.#../##.../#.#../#..#./#...#",
        "L": "#..../#..../#..../#..../#..../#..../#####",
        "M": "#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#",
        "N": "#...#/##..#/##..#/#.#.#/#..##/#..##/#...#",
        "O": ".###./#...#/#...#/#...#/#...#/#...#/.###.",
        "P": "####./#...#/#...#/####./#..../#..../#....",
        "Q": ".###./#...#/#...#/#...#/#.#.#/#..#./.##.#",
        "R": "####./#...#/#...#/####./#.#../#..#./#...#",
        "S": ".####/#..../#..../.###./....#/....#/####.",
        "T": "#####/..#../..#../..#../..#../..#../..#..",
        "U": "#...#/#...#/#...#/#...#/#...#/#...#/.###.",
        "V": "#...#/#...#/#...#/#...#/#...#/.#.#./..#..",
        "W": "#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#",
        "X": "#...#/#...#/.#.#./..#../.#.#./#...#/#...#",
        "Y": "#...#/#...#/.#.#./..#../..#../..#../..#..",
        "Z": "#####/....#/...#./..#../.#.../#..../#####",
    }
    for k, v in caps.items():
        _g(k, v)
    low = {
        "a": ".###./....#/.####/#...#/.####",
        "b": "#..../#..../####./#...#/#...#/#...#/####.",
        "c": ".####/#..../#..../#..../.####",
        "d": "....#/....#/.####/#...#/#...#/#...#/.####",
        "e": ".###./#...#/#####/#..../.####",
        "f": "..##./.#.../####./.#.../.#.../.#.../.#...",
        "h": "#..../#..../####./#...#/#...#/#...#/#...#",
        "i": "..#../...../.##../..#../..#../..#../.###.",
        "k": "#..../#..../#..#./#.#../##.../#.#../#..#.",
        "l": ".##../..#../..#../..#../..#../..#../.###.",
        "m": "##.#./#.#.#/#.#.#/#.#.#/#.#.#",
        "n": "####./#...#/#...#/#...#/#...#",
        "o": ".###./#...#/#...#/#...#/.###.",
        "r": "#.##./##..#/#..../#..../#....",
        "s": ".####/#..../.###./....#/####.",
        "t": ".#.../####./.#.../.#.../.#..#/..##.",
        "u": "#...#/#...#/#...#/#..##/.##.#",
        "v": "#...#/#...#/#...#/.#.#./..#..",
        "w": "#...#/#...#/#.#.#/#.#.#/.#.#.",
        "x": "#...#/.#.#./..#../.#.#./#...#",
        "z": "#####/...#./..#../.#.../#####",
    }
    for k, v in low.items():
        _g(k, v)
    _g("g", ".####/#...#/#...#/#...#/.####/....#/.###.", 2)
    _g("j", "...#./...../..##./...#./...#./...#./...#./#..#./.##..", 2)
    _g("p", "####./#...#/#...#/#...#/####./#..../#....", 2)
    _g("q", ".####/#...#/#...#/#...#/.####/....#/....#", 2)
    _g("y", "#...#/#...#/#...#/#...#/.####/....#/.###.", 2)
    digits = {
        "zero": ".###./#...#/#..##/#.#.#/##..#/#...#/.###.",
        "one": "..#../.##../..#../..#../..#../..#../.###.",
        "two": ".###./#...#/....#/...#./..#../.#.../#####",
        "three": "####./....#/....#/.###./....#/....#/####.",
        "four": "...#./..##./.#.#./#..#./#####/...#./...#.",
        "five": "#####/#..../####./....#/....#/#...#/.###.",
        "six": ".###./#..../#..../####./#...#/#...#/.###.",
        "seven": "#####/....#/...#./..#../.#.../.#.../.#...",
        "eight": ".###./#...#/#...#/.###./#...#/#...#/.###.",
        "nine": ".###./#...#/#...#/.####/....#/....#/.###.",
    }
    for k, v in digits.items():
        _g(k, v)
    # Umlaute: Punkte, Luecke, Grundform
    for name, base in (("Adieresis", "A"), ("Odieresis", "O"), ("Udieresis", "U")):
        _g(name, ".#.#./...../" + "/".join(_PG[base][0]))
    for name, base in (("adieresis", "a"), ("odieresis", "o"), ("udieresis", "u")):
        _g(name, ".#.#./...../" + "/".join(_PG[base][0]))
    _g("germandbls", ".###./#...#/#...#/####./#...#/#...#/#.##.")
    _g("space", ".....")
    _g("nbspace", ".....")
    _g("period", "..#..")
    _g("comma", "..#../.#...", 1)
    _g("colon", "..#../...../...../...../..#..")
    _g("semicolon", "..#../...../...../..#../.#...", 1)
    _g("exclam", "..#../..#../..#../..#../..#../...../..#..")
    _g("question", ".###./#...#/....#/...#./..#../...../..#..")
    _g("hyphen", ".###.", 3)
    _g("endash", "#####", 3)
    _g("emdash", "#######", 3)
    _g("quotesingle", "..#../..#../.....".rsplit("/", 1)[0] + "/.....", 5)
    _g("quotedbl", ".#.#./.#.#./.....", 5)
    _g("quotedblbase", ".#.#./#.#..", 0)
    _g("quotesinglbase", "..#../.#...", 0)
    _g("quotedblleft", "..#.#/.#.#.", 5)
    _g("quoteleft", "...#./..#..", 5)
    _g("quotedblright", ".#.#./#.#..", 5)
    _g("quoteright", "..#../.#...", 5)
    _g("parenleft", "...#./..#../.#.../.#.../.#.../..#../...#.")
    _g("parenright", ".#.../..#../...#./...#./...#./..#../.#...")
    _g("bracketleft", ".###./.#.../.#.../.#.../.#.../.#.../.###.")
    _g("bracketright", ".###./...#./...#./...#./...#./...#./.###.")
    _g("slash", "....#/....#/...#./..#../.#.../#..../#....")
    _g("ampersand", ".##../#..#./#.#../.#.../#.#.#/#..#./.##.#")
    _g("percent", "##..#/##..#/...#./..#../.#.../#..##/#..##")
    _g("plus", "..#../..#../#####/..#../..#..", 1)
    _g("multiply", "#...#/.#.#./..#../.#.#./#...#", 1)
    _g("periodcentered", "..#..", 3)
    _g("numbersign", ".#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.")
    _g("at", ".###./#...#/#.###/#.#.#/#.###/#..../.####")
    _g("asterisk", "..#../#.#.#/.###./#.#.#/..#..", 2)
    _g("underscore", "#####", -1)
    _g("equal", "#####/...../#####", 2)
    _g("less", "...#./..#../.#.../..#../...#.", 1)
    _g("greater", ".#.../..#../...#./..#../.#...", 1)
    _g("ellipsis", "#.#.#")
    _g("degree", ".##../#..#./.##..", 4)
    _g("Euro", "..###/.#.../#####/.#.../#####/.#.../..###")


def pixel_glyph(name):
    rows, depth = _PG[name]
    pen = TTGlyphPen(None)
    h = len(rows)
    # waagerechte Laeufe, dann gleiche Laeufe in aufeinanderfolgenden Zeilen verschmelzen
    runs = []
    for ri, r in enumerate(rows):
        x = 0
        while x < len(r):
            if r[x] == "#":
                x0 = x
                while x < len(r) and r[x] == "#":
                    x += 1
                runs.append([x0, x, ri, ri])
            else:
                x += 1
    merged = []
    for rn in runs:
        for m in merged:
            if m[0] == rn[0] and m[1] == rn[1] and m[3] + 1 == rn[2]:
                m[3] = rn[2]
                break
        else:
            merged.append(rn)
    for x0, x1, r0, r1 in merged:
        yt = (h - r0 - depth) * PX      # Oberkante der obersten Zeile
        yb = (h - r1 - 1 - depth) * PX  # Unterkante der untersten Zeile
        pen.moveTo((x0 * PX, yb))
        pen.lineTo((x0 * PX, yt))
        pen.lineTo((x1 * PX, yt))
        pen.lineTo((x1 * PX, yb))
        pen.closePath()
    cols = max(len(r) for r in rows)
    return pen.glyph(), (cols + 1) * PX


def build_pixel_font():
    _PG.clear()
    _px_define()
    names = [".notdef"] + [g for _, g in CHARSET]
    glyphs, adv = {}, {}
    # .notdef: Rahmen 5 x 7
    pen = TTGlyphPen(None)
    pen.moveTo((0, 0)); pen.lineTo((0, 700)); pen.lineTo((500, 700)); pen.lineTo((500, 0)); pen.closePath()
    pen.moveTo((100, 100)); pen.lineTo((400, 100)); pen.lineTo((400, 600)); pen.lineTo((100, 600)); pen.closePath()
    glyphs[".notdef"] = pen.glyph()
    adv[".notdef"] = 600
    for _, g in CHARSET:
        glyphs[g], adv[g] = pixel_glyph(g)
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap({u: g for u, g in CHARSET})
    fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]
    fb.setupHorizontalMetrics({n: (adv[n], glyf[n].xMin if glyf[n].numberOfContours != 0 else 0) for n in names})
    fb.setupHorizontalHeader(ascent=960, descent=-260, lineGap=0)
    fb.setupHead(unitsPerEm=1000, created=FIXED_STAMP, modified=FIXED_STAMP, macStyle=0, lowestRecPPEM=7, fontRevision=1.0)
    fam = PIXEL["family"]
    fb.setupNameTable({
        "copyright": COPYRIGHT, "familyName": fam, "styleName": "Regular",
        "uniqueFontIdentifier": "Peppermoth;PeppermothPixel-Regular;1.000", "fullName": fam + " Regular",
        "version": "Version 1.000", "psName": "PeppermothPixel-Regular", "licenseDescription": COPYRIGHT,
    })
    fb.setupOS2(
        sTypoAscender=960, sTypoDescender=-260, sTypoLineGap=0, usWinAscent=1020, usWinDescent=300,
        sxHeight=500, sCapHeight=700, usWeightClass=400, usWidthClass=5, fsType=0, fsSelection=0x40 | 0x80,
        achVendID="PPMT", ulUnicodeRange1=0x00000003, ulCodePageRange1=0x00000001,
        usFirstCharIndex=0x20, usLastCharIndex=0x20AC, version=4,
        panose=dict(bFamilyType=2, bSerifStyle=11, bWeight=5, bProportion=9, bContrast=2, bStrokeVariation=2,
                    bArmStyle=2, bLetterForm=2, bMidline=2, bXHeight=4),
    )
    fb.setupPost(isFixedPitch=1, underlinePosition=-100, underlineThickness=100)
    gasp = newTable("gasp")
    gasp.version = 1
    gasp.gaspRange = {65535: 0x0003}
    fb.font["gasp"] = gasp
    fb.font.recalcTimestamp = False
    return fb.font


def check_pixel(path):
    errs = []
    f = TTFont(path)
    cmap = f.getBestCmap()
    missing = [c for c in REQUIRED_TEXT if ord(c) not in cmap]
    if missing:
        errs.append("fehlende Zeichen: %r" % "".join(missing))
    glyf = f["glyf"]
    for u, g in CHARSET:
        gl = glyf[g]
        if g not in ("space", "nbspace") and gl.numberOfContours == 0:
            errs.append("leeres Glyph: " + g)
    return errs


def main():
    check = "--check" in sys.argv
    outdir = ROOT
    for a in sys.argv[1:]:
        if a.startswith("--out="):
            outdir = a[6:]
    report = []
    pf = build_pixel_font()
    ttf, woff2 = write_font(pf, os.path.join(outdir, PIXEL["file"]))
    report.append("%-16s ttf %6d B  woff2 %6d B  sha256 %s" % (
        PIXEL["file"], os.path.getsize(ttf), os.path.getsize(woff2), sha(ttf)[:16]))
    if check:
        for p in (ttf, woff2):
            errs = check_pixel(p)
            report.append("  prüfe %s: %s" % (os.path.basename(p), "ok (fehlende Zeichen = 0)" if not errs else errs))
    for cfg in (DISPLAY, MONO_REGULAR, MONO_BOLD):
        font, face = build_font(cfg)
        ttf, woff2 = write_font(font, os.path.join(outdir, cfg["file"]))
        line = "%-16s ttf %6d B  woff2 %6d B  sha256 %s" % (
            cfg["file"], os.path.getsize(ttf), os.path.getsize(woff2), sha(ttf)[:16])
        report.append(line)
        if check:
            for p in (ttf, woff2):
                errs = check_font(p, cfg)
                report.append("  prüfe %s: %s" % (os.path.basename(p), "ok (fehlende Zeichen = 0)" if not errs else errs))
    print("\n".join(report))


if __name__ == "__main__":
    main()
