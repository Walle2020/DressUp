"""Draws each garment as it hangs on a person: its outline, and the light and folds that lie over its colour.

Everything shares the figure's own units: x 0 to 130 with the spine at 65, y -36 (above the head) to 250 (the floor).
Writes lib/worn.json and public/worn. Run it after changing a shape: python3 scripts/worn.py [kind ...]
(needs numpy, scipy and pillow).
"""
import json, math, pathlib, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

ROOT = pathlib.Path(__file__).parent.parent
S, TOP, W, H = 6, -36, 130, 286
C = "corner"

# Outlines -------------------------------------------------------------------


def curve(points, closed=True):
    """A smooth line through the points, sharp at those marked C. Returns Bezier segments."""
    p = [np.array(q[:2], float) for q in points]
    sharp = [len(q) > 2 for q in points]
    n = len(p)
    out = []
    for i in range(n if closed else n - 1):
        a, b = p[i], p[(i + 1) % n]
        size = np.linalg.norm(b - a) or 1

        def way(k):
            k %= n
            if sharp[k] or (not closed and k in (0, n - 1)):
                return (b - a) / size
            d = p[(k + 1) % n] - p[k - 1]
            return d / (np.linalg.norm(d) or 1)

        out.append((a, a + way(i) * size / 3, b - way(i + 1) * size / 3, b))
    return out


def path(segments):
    n = lambda v: f"{v:.1f}".removesuffix(".0")
    at = lambda q: f"{n(q[0])} {n(q[1])}"
    return f"M{at(segments[0][0])}" + "".join(f"C{at(b)} {at(c)} {at(d)}" for _, b, c, d in segments) + "Z"


def sample(segments, k=14):
    t = np.linspace(0, 1, k, endpoint=False)[:, None]
    pts = np.vstack([(1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t**2 * c + t**3 * d for a, b, c, d in segments])
    return np.vstack([pts, segments[-1][3]])


flip = lambda pts: [(130 - q[0], *q[1:]) for q in pts][::-1]
both = lambda left: left + flip(left)


def raster(pts):
    im = Image.new("L", (W * S * 2, H * S * 2))
    ImageDraw.Draw(im).polygon([((x) * S * 2, (y - TOP) * S * 2) for x, y in pts], fill=255)
    return np.asarray(im.resize((W * S, H * S), Image.BOX), float) / 255


def stroke(strokes):
    """Lines that are thin at the ends, as a crease is. Each is (points, width, depth)."""
    out = np.zeros((H * S, W * S))
    for pts, width, depth in strokes:
        im = Image.new("L", (W * S, H * S))
        d = ImageDraw.Draw(im)
        line = sample(curve(pts, closed=False), 120)
        for i, (x, y) in enumerate(line):
            r = max(0.6, width * S / 2 * (math.sin(math.pi * (0.06 + 0.88 * i / len(line))) ** 0.7))
            d.ellipse([x * S - r, (y - TOP) * S - r, x * S + r, (y - TOP) * S + r], fill=255)
        out += nd.gaussian_filter(np.asarray(im, float) / 255, width * S * 0.32) * depth
    return out


def seam(lines, width=0.35):
    im = Image.new("L", (W * S * 2, H * S * 2))
    d = ImageDraw.Draw(im)
    for pts in lines:
        d.line([(x * S * 2, (y - TOP) * S * 2) for x, y in sample(curve(pts, closed=False))], fill=255, width=round(width * S * 2), joint="curve")
    return np.asarray(im.resize((W * S, H * S), Image.BOX), float) / 255


# The shapes -----------------------------------------------------------------

ARM_OUT = [(46.4, 24), (40.2, 26.2), (36.4, 32), (34.6, 41), (32.3, 53), (29.9, 64), (27.3, 75), (24.7, 85), (23.2, 91.5)]
ARM_IN = [(31.2, 93.6), (32.9, 86), (35.8, 77), (39.2, 68), (42.4, 59), (45.4, 51), (48.4, 45)]


def sleeve(o, cuff=0.0, short=None):
    """A sleeve `o` looser than the arm."""
    out = [(x - o * min(1, i / 2), y - o * 0.35 * (i < 3)) for i, (x, y) in enumerate(ARM_OUT)]
    inn = [(x + o * (0.75 if i < 5 else 0.3), y + o * 0.5 * (i > 4)) for i, (x, y) in enumerate(ARM_IN)]
    if short:
        out = [q for q in out if q[1] < short - 3] + [(33.4 - o * 1.5 - (short - 48) * 0.2, short, C)]
        inn = [(45.8 + o * 0.4 - (short - 48) * 0.35, short + 3.6, C)] + [q for q in inn if q[1] < short - 1]
    else:
        out[-1] = (out[-1][0] + cuff * 0.6, out[-1][1] + 1, C)
        inn[0] = (inn[0][0] - cuff * 0.5, inn[0][1] + 1, C)
    return [(46.4, 23.6, C)] + out[1:] + inn


def torso(neck, o, hem, flare=0.0, dip=1.6, waist=0.0):
    """The front, from the neckline to the hem. `neck` runs from the middle out to the shoulder."""
    return both([*neck, (45.6, 23.8 - o * 0.2, C), (45.2 - o * 0.2, 33), (47 - o * 0.6, 44), (48.4 - o * 0.8 + waist * 0.7, 58), (48.6 - o + waist, 70),
                 (47.6 - o + waist * 0.3, 84), (46.6 - o - flare * 0.6, 95 if hem > 97 else hem - 6), (46.4 - o - flare, hem, C), (55, hem + dip)])


def panel(o, hem, edge, flare=0.0):
    """One side of something worn open. `edge` runs down the front."""
    return [*edge, (47 - o * 0.9 - flare, hem, C), (47.2 - o - flare * 0.6, hem - 18 if hem > 110 else hem - 9), (47.9 - o, 80), (48.7 - o, 68), (48.4 - o * 0.8, 57), (47 - o * 0.6, 44), (45.2 - o * 0.2, 33), (45.6, 23.6 - o * 0.2, C)]


CREW = [(65, 27.2), (59.4, 25.2), (55.4, 18, C)]
V = lambda y, x=56: [(65, y, C), (60.6, 18 + (y - 18) * 0.52), (x, 17.4, C)]
LEG = lambda o, hem, w: [(45.9 - o, 92), (44.3 - o, 104), (44.1 - o, 122), (44.7 - o, 146), (45.3 - o, 170), (45.9 - w, 196), (46.2 - w, hem - 1, C), (52, hem + 0.9), (57.6 + w, hem - 0.4, C), (58.6 + w * 0.8, 192), (60.1 + o * 0.6, 168), (61.5 + o * 0.6, 146), (63 + o * 0.4, 128), (64.5, 113.5)]

ELBOW = [([(41, 62), (36, 65.5), (30.5, 66)], 2.2, -1), ([(39.5, 67), (35, 69), (30, 67.5)], 1.8, -0.9), ([(43, 57.5), (38, 63), (33, 61)], 1.6, -0.6), ([(37.6, 73), (33, 74), (28.6, 71.5)], 1.7, -0.7)]
WRIST = [([(33.5, 84.5), (29, 85.6), (25.2, 83)], 1.4, -0.7), ([(32.6, 88), (28, 88.6), (24.4, 86.5)], 1.2, -0.6)]
CAP = [([(47, 46), (42, 41), (38.4, 33)], 2.2, -0.8), ([(46.5, 48), (41, 47), (36, 42)], 2, -0.7), ([(43, 26), (40, 33), (38, 44)], 2.4, 0.5)]
PULL = [([(48, 47), (54, 50.5), (60, 57)], 2.6, -0.9), ([(48.5, 50), (53, 57), (56, 66)], 2.4, -0.8), ([(48, 45), (54, 44), (60, 41)], 2.2, -0.5), ([(49, 72), (55, 76), (63, 76)], 2.6, -0.8), ([(49, 80), (56, 82), (64, 80)], 2.2, -0.6),
        ([(82, 48), (77, 54), (73, 63)], 2.6, -0.9), ([(82, 46), (75, 46), (70, 42)], 2.2, -0.5), ([(81, 69), (76, 75), (68, 78)], 2.8, -0.9), ([(81.5, 77), (75, 81), (66, 84)], 2.4, -0.7), ([(80, 60), (76, 70), (73, 84)], 2.6, -0.6)]
LEGS = [([(65, 112), (57, 108.5), (48.5, 107)], 2.2, -0.9), ([(65, 114), (56.5, 114), (47.5, 117)], 2.4, -0.9), ([(63, 117), (57, 121), (51, 129)], 2.4, -0.7), ([(60, 151), (54, 154), (47, 152)], 2.6, -0.7), ([(60, 158), (53, 158), (47, 161)], 2.2, -0.7), ([(59, 164), (54, 167), (49, 175)], 2.4, -0.5),
        ([(47.5, 203), (52, 206), (57, 203)], 2, -0.8), ([(47.5, 208.5), (52, 210), (57, 208)], 1.7, -0.7), ([(48, 197), (53, 200), (57.4, 196)], 2, -0.5), ([(50, 120), (50.5, 140), (52, 152)], 3.2, 0.5)]
def hang(pts):
    """Arms are plotted held out a little. This lets them drop to the side."""
    return [(q[0] + max(0, q[1] - 30) * 0.062, *q[1:]) for q in pts]


mirror = lambda st, k=1.0, dy=0.0: [([(130 - x, y + dy) for x, y in p], w, d * k) for p, w, d in st]


def part(pts, r, creases=(), seams=(), relief=(), soft=1.0, rib=None, drop=0.0, arm=0):
    return dict(arm=arm, pts=pts, r=r, creases=list(creases), seams=list(seams), relief=list(relief), soft=soft, rib=rib, drop=drop)


def shirt_collar(k=0.0, tip=31.6):
    return part([(57.8, 12.6 - k * 0.6, C), (54.9 - k, 18), (54.2 - k, 23.4), (57.6 - k, tip + k, C), (64.4 - k * 0.6, 27.6, C), (60.4 - k * 0.3, 21)], 3, drop=1.0)


BACK = lambda k=0.0: both([(65, 13.6 - k), (58, 13.4 - k), (54.6 - k * 0.6, 18.6, C), (60, 27)])


def garment(kind):
    """The parts of a garment, back to front, and anything hidden behind the neck."""
    def arms(o, creases, seams=(), rib=None, short=None, cuff=0.0, soft=1.0):
        pts, seams = hang(sleeve(o, cuff, short)), [hang(s) for s in seams]
        creases = [(hang(p), w, d) for p, w, d in creases]
        return [("sleeve", part(pts, 7 + o, creases, seams, soft=soft, rib=rib, arm=-1)), ("sleeve", part(flip(pts), 7 + o, mirror(creases, 0.9, 0.8), [flip(s) for s in seams], soft=soft, rib=rib, arm=1))]

    two = lambda name, p: [(name, p), (name, {**p, "pts": flip(p["pts"]), "creases": mirror(p["creases"], 0.85, 1.2), "seams": [flip(s) for s in p["seams"]], "relief": mirror(p["relief"])})]
    long = CAP + ELBOW + WRIST
    cuffs = [[(24, 87.6), (28, 90), (32.8, 89.6)]]
    dots = lambda x, ys: [([(x - 0.01, y), (x + 0.01, y)], 1.0, 0) for y in ys]
    if kind == "tshirt":
        return BACK(0.4), arms(1.0, CAP, [[(31.4, 47), (37, 50.4), (45, 51)]], short=48.6) + [("body", part(torso(CREW, 1.0, 101), 15, PULL, [[(54.2, 19.6), (58.4, 27), (65, 29.4), (71.6, 27), (75.8, 19.6)], [(45.5, 99.8), (55, 101.4), (65, 101.7), (75, 101.4), (84.500, 99.8)]]))]
    if kind == "polo":
        return BACK(1), arms(0.8, CAP, [[(31.2, 47.6), (37, 51), (45, 51.6)]], short=49.6) + [("body", part(torso(V(30), 0.8, 100.5), 15, PULL, [[(62.6, 30), (62.6, 48), (67.4, 48), (67.4, 30)], [(45.700, 99.300), (55, 101), (65, 101.200), (75, 101), (84.300, 99.300)]], dots(65, [35, 41])))] + two("collar", shirt_collar(0, 30.4))
    if kind == "shirt":
        pocket = [[(71, 45), (78, 44.6), (78.2, 53), (74.8, 55), (71.4, 53.4), (71, 45)]]
        return BACK(1.4), arms(0.9, long, cuffs, cuff=0.4) + [("body", part(torso(V(30), 1.0, 102, dip=3), 15, PULL, [[(63, 30), (63, 67), (63, 105)], [(67.2, 30), (67.2, 67), (67.2, 105)], *pocket], dots(65.1, [37, 49, 61, 73, 85, 96])))] + two("collar", shirt_collar())
    if kind == "blouse":
        return BACK(0.4), arms(2.0, long, cuffs, cuff=2.6, soft=1.3) + [("body", part(torso(V(42, 55.4), 1.2, 100, dip=2, waist=0.8), 15, PULL, [[(65, 42), (65, 100)], [(54, 19), (59, 31), (65, 44), (71, 31), (76, 19)]], soft=1.4))]
    if kind in ("sweater", "sweatshirt", "rollneck", "quarterzip", "hoodie", "cardigan"):
        rib = dict(hem=95, cuff=86.6, every=2.0)
        neck = {"quarterzip": V(40, 55.6), "cardigan": V(54, 55), "hoodie": [(65, 29.6), (59.4, 27), (54.8, 18.4, C)]}.get(kind, [(65, 26.6), (59.4, 24.4), (55, 17.6, C)])
        band = {"cardigan": [[(53.400, 19), (58, 36), (62.6, 56), (62.800, 101)], [(76.600, 19), (72, 36), (67.4, 56), (67.2, 101)]], "quarterzip": [[(65, 40), (65, 46)]],
                "hoodie": [[(54, 90.500), (56.500, 73.500), (65, 73), (73.500, 73.500), (76, 90.500)]]}.get(kind, [[(53.6, 19.400), (58.4, 27), (65, 29.6), (71.6, 27), (76.4, 19.400)]])
        parts = arms(2.2, long, rib=rib, cuff=1.8, soft=1.15) + [("body", part(torso(neck, 2.2, 101, flare=-1.6, dip=1.2), 15, PULL, band, dots(65, [62, 73, 84, 95]) if kind == "cardigan" else (), soft=1.1, rib=rib))]
        if kind == "rollneck":
            parts.append(("collar", part(both([(65, 10.4), (59, 9.4), (56.6, 10, C), (55.4, 15), (53.8, 20), (57.6, 25), (65, 27)]), 9, [([(55.5, 17.500), (65, 21), (74.500, 17.500)], 1.6, -0.7)], drop=1.0)))
        if kind == "quarterzip":
            parts += two("collar", part([(57.6, 11.4, C), (54.4, 17), (54.6, 21.5), (58.4, 27.4), (64.6, 40, C), (62.8, 29), (60.2, 20)], 3, drop=0.9))
        if kind == "hoodie":
            parts += two("collar", part([(57, 11, C), (51.6, 14.5), (50.6, 21), (54.6, 28), (64.9, 34.5, C), (63.4, 28.5), (59.2, 20.5)], 5, [([(53, 16), (56, 24), (63, 31.500)], 1.8, -0.6)], drop=1.2))
            cords = [([(61.500, 33), (61, 42), (61.300, 50)], 0.9, 2.4), ([(68.500, 33), (69, 41), (68.700, 47)], 0.9, 2.4)]
            parts[2][1]["relief"] = cords
            return both([(65, 7), (56, 7.5), (50.4, 14), (51, 21, C), (60, 27)]), parts
        return BACK(0.8), parts
    if kind == "blazer":
        edge = [(56, 16.500, C), (59.6, 38), (60.6, 58), (59.6, 78), (57.4, 96), (52.6, 103.4)]
        lapel = part([(57.4, 12.8, C), (54.4, 17), (51.4, 25), (49.6, 33, C), (53.4, 34.6, C), (51.6, 38.4, C), (56, 49), (60.6, 59.6, C), (60.2, 42), (58.8, 26)], 2.6, seams=[[(53.4, 34.6), (57.6, 30.500)]], drop=1.2)
        return BACK(1.2), arms(2.6, CAP + ELBOW, [], cuff=0.8, soft=0.6) + two("body", part(panel(2.6, 103, edge, 1.2), 11, PULL[:5], [[(47.600, 80), (52, 80.500), (56.400, 80)], [(47.600, 82.400), (52, 83), (56.400, 82.400)], [(53, 56), (52.400, 70), (52.600, 80)]], soft=0.6)) + two("collar", lapel)
    if kind == "jacket":
        edge = [(56, 16.500, C), (58.4, 36), (58.4, 60), (57.4, 82), (56.6, 97.4, C)]
        return BACK(1.6), arms(3.0, long, [[(22.6, 86.6), (27.6, 89), (33.6, 88.6)]], cuff=1.6) + two("body", part(panel(3.0, 96.6, edge, -1), 11, PULL[:5], [[(45.4, 91.600), (51, 92.800), (56.900, 92.800)], [(48.600, 42.500), (55, 43), (55, 54), (51.800, 56), (48.600, 53.600), (48.600, 42.500)], [(48.600, 45.500), (55, 46)], [(57.200, 24), (57.200, 60), (55.600, 92)]])) + two("collar", part([(57.4, 11.6, C), (53.2, 17), (51.4, 24), (54.6, 33.4, C), (59.2, 28, C), (58.6, 21)], 3, drop=1.2))
    if kind == "coat":
        edge = [(56, 16.500, C), (59.6, 40), (59.8, 66), (57.6, 100), (55.4, 141, C)]
        drape = PULL[:5] + [([(51, 82), (50, 108), (48.500, 136)], 3.4, -0.8), ([(55, 90), (54, 112), (52.600, 138)], 3, 0.6)]
        return BACK(1.4), arms(3.8, CAP + ELBOW, [], cuff=0.6, soft=0.75) + two("body", part(panel(3.6, 140, edge, 3.4), 12, drape, [[(46.500, 84), (51, 83), (55, 84.500)], [(46.200, 87), (51, 86), (55, 87.500)]], dots(57.6, [66, 78]), soft=0.7)) + two("collar", part([(57.2, 11.6, C), (53, 17), (49.4, 26), (47.6, 36, C), (52.4, 37.4, C), (50.4, 41.4, C), (55.6, 55), (59.8, 65, C), (60.2, 44), (59, 26)], 2.8, seams=[[(52.4, 37.4), (57.6, 32.500)]], drop=1.4))
    if kind == "raincoat":
        edge = [(56, 16.500, C), (59.2, 40), (59.2, 66), (57.6, 96), (56, 126, C)]
        return both([(65, 6), (55, 6.5), (49, 14), (50, 22, C), (60, 27)]), arms(3.4, long, cuffs, cuff=0.6) + two("body", part(panel(3.4, 125, edge, 2.4), 12, PULL[:5], [[(47, 82), (55, 84.500), (55, 88), (47, 85.500), (47, 82)], [(57.500, 26), (57.700, 66), (54.800, 124)]], dots(58.2, [40, 56, 72, 88]))) + two("collar", part([(57, 10.6, C), (50.8, 14.5), (49.6, 21.5), (53.6, 29), (59.6, 35, C), (59.6, 28), (58.6, 20)], 5, [([(52.500, 16), (55, 25), (59, 31)], 1.8, -0.6)], drop=1.2))
    if kind in ("jeans", "trousers"):
        o, w = (0.5, 0.3) if kind == "jeans" else (0.8, 0.9)
        waist = [(65, 83.2), (56, 83), (47.6, 82.2, C)]
        top_line = [(47.300, 86.600), (56, 87.600), (65, 87.800), (74, 87.600), (82.700, 86.600)]
        fly = [(65, 88), (65.100, 100), (64.900, 112)]
        if kind == "jeans":
            lines = [top_line, fly, [(67.600, 88), (67.600, 102), (65.200, 107)], [(48.600, 88), (50.500, 95), (57, 96.500), (58, 88)], [(81.400, 88), (79.500, 95), (73, 96.500), (72, 88)], [(46.400, 211.800), (52, 213.400), (57.300, 212.400)], [(83.600, 211.800), (78, 213.400), (72.700, 212.400)], [(46.300, 94), (45.200, 122), (45.900, 180), (46.700, 212)]]
            fold = LEGS
        else:
            lines = [top_line, fly, [(52.500, 88), (48.600, 95), (46.600, 101)], [(77.500, 88), (81.400, 95), (83.400, 101)]]
            crease = [([(55, 90), (53.600, 130), (52.400, 170), (52, 213)], 1.4, 0.45)]
            fold = [(p, a, d * 0.75) for p, a, d in LEGS] + crease
        pts = both([*waist, *LEG(o, 214, w)])
        return None, [("body", part(pts, 9.5, fold + mirror(fold, 0.9, 1.4), lines, [([(65, 85.4), (65.02, 85.4)], 1.3, 0)]))]
    if kind == "shorts":
        pts = both([(65, 83.2), (56, 83), (47.6, 82.2, C), (45.3, 92), (43.4, 104), (42.4, 122), (41.8, 141, C), (51, 143.4), (62.4, 142.6, C), (63.6, 126), (64.5, 114)])
        fold = LEGS[:3] + [([(48, 118), (47, 130), (46, 140)], 2.6, -0.6), ([(57, 120), (57.500, 132), (57, 141)], 2.6, -0.6)]
        return None, [("body", part(pts, 10, fold + mirror(fold, 0.9, 1.2), [[(47.300, 86.600), (56, 87.600), (65, 87.800), (74, 87.600), (82.700, 86.600)], [(65, 88), (65.100, 100), (64.900, 112)], [(52.500, 88), (48.600, 95), (45.600, 101)], [(77.500, 88), (81.400, 95), (84.400, 101)], [(41.900, 138.600), (51, 140.800), (62.500, 140)], [(88.100, 138.600), (79, 140.800), (67.500, 140)]], [([(65, 85.4), (65.02, 85.4)], 1.3, 0)]))]
    drapes = lambda top, hem, spread: [([(65 + x * 0.55, top), (65 + x * 0.85, (top + hem) / 2), (65 + x * spread, hem)], w, d) for x, w, d in [(-17, 4, -1), (-11, 4, 0.8), (-5.500, 4.6, -1), (1, 4.4, 0.8), (6.500, 4.6, -1), (12, 4, 0.8), (17.500, 4, -1)]]
    if kind == "skirt":
        pts = both([(65, 82.8), (56, 82.6), (47.8, 81.8, C), (44, 98), (40.4, 120), (37, 148, C), (45, 151.6), (55, 152.4)])
        return None, [("body", part(pts, 14, drapes(88, 152, 1.55), [[(47.200, 86.200), (56, 87), (65, 87.200), (74, 87), (82.800, 86.200)]], soft=1.2))]
    if kind == "dress":
        pts = both([(65, 30), (58.6, 27), (54, 18.4, C), (46.4, 23.6, C), (45.8, 33), (47.6, 45), (49.6, 58), (50, 69), (46.6, 84), (42.8, 106), (39, 130), (36.4, 150, C), (45, 153.8), (55, 154.6)])
        return BACK(0), arms(0.4, CAP[:2], short=42) + [("body", part(pts, 14, PULL[:3] + PULL[5:7] + drapes(72, 154, 1.6), [[(49.800, 69), (57, 71), (65, 71.400), (73, 71), (80.200, 69)], [(53, 20), (58, 29), (65, 32), (72, 29), (77, 20)]], soft=1.2))]
    raise KeyError(kind)


def shoe(kind):
    """The left shoe, seen from the front with the toe turned out a little. The right one is its reflection."""
    if kind == "boots":
        upper = [(46.6, 196, C), (46.2, 206), (44.8, 215), (43.4, 223), (44, 230), (48.6, 233), (53.4, 232), (56.6, 226.5), (57.4, 217), (58, 206), (58.2, 196, C)]
        seams = [[(45, 217), (50, 221), (57.200, 217)], [(47, 200), (48.500, 208), (47.400, 215)], [(57.600, 200), (55.600, 208), (56.600, 215)]]
        sole = [(43.2, 226, C), (45, 230.500), (49, 232.6), (53.6, 231.6), (56.9, 226, C), (56.8, 229.6), (53.6, 234), (48.6, 235), (44, 232.4)]
    elif kind == "sandals":
        upper = [[(44.6, 212.6, C), (50, 209.6), (57, 211.6, C), (57.2, 216, C), (50, 214), (43.8, 217.2, C)], [(43.2, 219.6, C), (50, 216.6), (57.4, 218.6, C), (57.4, 224.4, C), (50, 222), (42.8, 225.4, C)]]
        seams = []
        sole = [(47.6, 209), (44.6, 216), (43, 224), (44.4, 231), (49, 233.6), (54, 232.4), (56.8, 226), (57, 217), (55.8, 209.500)]
    elif kind == "shoes":
        upper = [(47.6, 206, C), (46.4, 212), (44.6, 219), (43.6, 226), (45.2, 231.6), (49.4, 233.6), (53.6, 232), (56, 226), (56.8, 218), (56.8, 206, C)]
        seams = [[(44.400, 224), (49.500, 221.500), (56, 223)], [(49.600, 209), (49, 219.500)], [(54.400, 209), (54.600, 219.500)], [(49.500, 211.500), (54.500, 211.500)], [(49.300, 214), (54.600, 214)], [(49.200, 216.500), (54.600, 216.500)]]
        sole = [(43.4, 226, C), (45.2, 231), (49.4, 233), (53.8, 231.4), (56.2, 226, C), (56.2, 229), (53.8, 234), (49.2, 235.2), (44.8, 233)]
    else:
        upper = [(47, 205, C), (45.6, 212), (43.6, 219), (42.8, 226), (44.6, 231.6), (49.2, 233.4), (54.2, 232), (57, 226), (57.4, 218), (57.4, 205, C)]
        seams = [[(43.400, 225.500), (46, 221), (51, 219.800), (56, 221.500), (57, 225)], [(49, 207), (48, 219)], [(55, 207), (55.200, 219)], *[[(48.800 - i * 0.2, 208.800 + i * 2.700), (55, 208.800 + i * 2.700)] for i in range(4)]]
        sole = [(42.4, 224.6, C), (44.6, 229.4), (49.2, 231.4), (54.2, 230), (57.3, 224.6, C), (57.6, 229), (54.4, 234.4), (49, 235.6), (43.8, 233.4)]
    small = lambda pts: [(51.6 + (q[0] - 50.8) * 0.88, 205 + (q[1] - 205) * 0.92, *q[2:]) for q in pts]
    return [small(u) for u in (upper if isinstance(upper[0], list) else [upper])], [small(s) for s in seams], small(sole)


# Light ------------------------------------------------------------------------

KNIT, DENIM = {"sweater", "rollneck", "quarterzip", "cardigan"}, {"jeans"}
LOWER = {"jeans", "trousers", "shorts", "skirt"}
SMOOTH = {"sneakers", "shoes", "boots", "sandals", "body", "head"}


def noise(rng, sy, sx):
    # Drawn small and stretched, because wide blurs over the full size are slow.
    k = max(1, int(min(sy, sx) / 3))
    a = nd.gaussian_filter(rng.standard_normal((H * S // k + 2, W * S // k + 2)), (sy / k, sx / k))
    a = nd.zoom(a, k, order=1)[: H * S, : W * S] if k > 1 else a[: H * S, : W * S]
    return a / (a.std() + 1e-9)


def cloth(rng, kind):
    y, x = np.mgrid[0 : H * S, 0 : W * S].astype(float)
    if kind in KNIT:
        x = x + noise(rng, 40, 40) * 1.6
        return 0.24 * np.sin(x * 2 * np.pi / 8.5) + 0.15 * np.sin(y * 2 * np.pi / 6 + 1.6 * np.sin(x * 2 * np.pi / 8.5))
    if kind in DENIM:
        return 0.12 * np.sin((x + y) * 2 * np.pi / 5) + 0.1 * noise(rng, 3, 0.8)
    if kind in SMOOTH:
        return 0
    return 0.05 * noise(rng, 1.1, 1.1) + 0.045 * noise(rng, 5, 0.7) + 0.045 * noise(rng, 0.7, 5)


def dome(mask, r):
    d = np.clip(nd.distance_transform_edt(mask > 0.5) / (r * S), 0, 1)
    return r * S * np.sqrt(1 - (1 - d) ** 2)


def light(h):
    gy, gx = np.gradient(nd.gaussian_filter(h, 0.9))
    lx, ly, lz = -0.48, -0.44, 0.76
    return (gx * -lx + gy * -ly + lz) / np.sqrt(1 + gx**2 + gy**2) - lz


def beyond(mask, dx, dy, reach=14):
    """The cloth carried on past its end, so that a hem is not rounded off like a side."""
    y, x = np.mgrid[0 : H * S, 0 : W * S]
    along = x * dx + y * dy
    end = along[mask > 0.5].max()
    tip = mask * (along > end - (5 if dy > 0 else 2) * S)
    out = mask
    for k in range(S, reach * S, S):
        out = np.maximum(out, nd.shift(tip, (k * dy, k * dx), order=0))
    return out


def shade_part(p, mask, kind, rng, whole=None):
    whole = mask if whole is None else whole
    h = dome(whole, p["r"]) * (0.42 if kind in SMOOTH else 0.36)
    if kind not in SMOOTH:
        wander = noise(rng, 60, 60)
        crease = stroke(p["creases"])
        y, x = np.mgrid[0 : H * S, 0 : W * S].astype(float)
        # Nothing hangs in perfect curves.
        crease = nd.map_coordinates(crease, [y + wander * 5, x + noise(rng, 40, 40) * 4], order=1)
        amount = p["soft"] * (0.8 if kind in KNIT else 0.75 if kind in DENIM else 1)
        h = h + amount * (crease * 6.4 + noise(rng, 70, 16) * 1.5 + noise(rng, 26, 20) * 0.8) + cloth(rng, kind)
    line = seam(p["seams"]) if p["seams"] else np.zeros_like(mask)
    h = h - 1.5 * nd.gaussian_filter(line, 0.8) + 1.2 * nd.gaussian_filter(line, 4)
    relief = [q for q in p["relief"] if q[2]]
    if relief:
        h = h + stroke(relief) * 1.6
    if p["rib"]:
        y, x = np.mgrid[0 : H * S, 0 : W * S].astype(float)
        yy = y / S + TOP
        zone = 1 / (1 + np.exp(-np.clip(yy - (p["rib"]["hem"] if p["r"] > 10 else p["rib"]["cuff"] + (np.abs(x / S - 65) - 33.6) * -0.18), -9, 9) * 6))
        h = h + zone * (0.9 * np.sin(x * 2 * np.pi / (p["rib"]["every"] * S)) + 1.2) - 1.6 * zone * (1 - zone) * 4
    tone = light(h) - 0.16 * nd.gaussian_filter(line, 0.7)
    # Hollows hold shadow.
    tone = tone + 0.035 * np.clip(h - nd.gaussian_filter(h, 14), -6, 3)
    for pts, w, d in p["relief"]:
        if not d:
            x, y = pts[0]
            yy, xx = np.mgrid[0 : H * S, 0 : W * S]
            r = np.hypot(xx - x * S, yy - (y - TOP) * S) / (w * S / 2)
            tone = np.where(r < 1, 0.16 - 0.2 * r + 0.1 * (yy < (y - TOP) * S), np.where(r < 1.5, tone - 0.35 * (1.5 - r) * 2, tone))
    # A thin edge where the cloth turns under.
    return tone - 0.3 * np.clip(1 - nd.distance_transform_edt(whole > 0.5) / (0.6 * S), 0, 1) ** 2


def write(name, tone, mask, box):
    tone = tone + 0.03
    dark, bright = 0.72 * np.tanh(np.clip(-tone, 0, None) * 1.45), 0.42 * np.tanh(np.clip(tone, 0, None) * 1.7)
    alpha = np.where(tone < 0, dark, bright) * mask
    rgb = np.where(tone[..., None] < 0, np.array([18, 14, 24.0]), 255.0)
    out = np.dstack([rgb, alpha * 255]).clip(0, 255).astype("uint8")
    x, y, w, h = box
    crop = out[(y - TOP) * S : (y - TOP + h) * S, x * S : (x + w) * S]
    Image.fromarray(crop, "RGBA").save(ROOT / f"public/worn/{name}.webp", quality=62, alpha_quality=78, method=5)


def bounds(mask):
    ys, xs = np.where(mask > 0)
    x, y = max(0, xs.min() // S - 1), ys.min() // S + TOP - 1
    return [int(x), int(y), int(min(W, xs.max() // S + 2) - x), int(ys.max() // S + TOP + 2 - y)]


def layer_up(parts, kind, rng):
    tone, cover = np.zeros((H * S, W * S)), np.zeros((H * S, W * S))
    masks = [raster(sample(curve(p["pts"]))) for p in parts]
    worn = kind not in SMOOTH
    high = 1 / (1 + np.exp(np.clip((np.arange(H * S)[:, None] / S + TOP - 40) / 4.5, -30, 30)))
    for i, (p, mask) in enumerate(zip(parts, masks)):
        whole = mask
        if worn and p["r"] > 6:
            arm = p["arm"]
            whole = beyond(mask, 0.18 * arm, 0.98) if arm else beyond(mask, 0, 1)
            if kind in LOWER:
                whole = np.maximum(whole, beyond(mask, 0, -1, 6))
            # A sleeve and the body are one piece of cloth over the shoulder.
            elif arm:
                whole = np.maximum(whole, sum(m for m, q in zip(masks, parts) if q["r"] > 10 and not q["arm"]).clip(0, 1) * high)
            else:
                whole = np.maximum(whole, sum((m for m, q in zip(masks, parts) if q["arm"]), np.zeros_like(mask)).clip(0, 1) * high)
        # Each part throws a shadow on those beneath it.
        shadow = nd.gaussian_filter(np.roll(mask, (4, 3), (0, 1)), 6) * (0.55 if p["drop"] else 0.4 * (1 - high) + 0.05 if worn else 0.4)
        tone = np.where(cover > 0, tone - shadow * (1 - mask), tone)
        tone = tone * (1 - mask) + shade_part(p, mask, kind, rng, whole) * mask
        cover = np.maximum(cover, mask)
    return tone, cover


def make(kind):
    rng = np.random.default_rng(sum(map(ord, kind)) * 7 + 1)
    if kind in ("sneakers", "shoes", "boots", "sandals"):
        upper, seams, sole = shoe(kind)
        order = [part(u, 5, drop=1) for u in upper] if kind == "sandals" else [part(upper[0], 5.6, seams=seams), part(sole, 1.4)]
        pairs = [q for p in order for q in (p, {**p, "pts": flip(p["pts"]), "seams": [flip(s) for s in p["seams"]]})]
        tone, cover = layer_up(pairs, kind, rng)
        box = bounds(cover)
        write(kind, tone, cover, box)
        d = lambda pts: path(curve(pts)) + path(curve(flip(pts)))
        return kind, dict(box=box, body="".join(map(d, upper)), sole=d(sole))
    back, parts = garment(kind)
    if any(p["arm"] for _, p in parts):
        hole = [(45.8, 24.2), (45, 33), (46.600, 42), (47.400, 47)]
        for n, p in parts:
            if n == "body":
                left, right = min(q[0] for q in p["pts"]) < 60, max(q[0] for q in p["pts"]) > 70
                p["seams"] = p["seams"] + [hole] * left + [flip(hole)] * right
    tone, cover = layer_up([p for _, p in parts], kind, rng)
    box = bounds(cover)
    write(kind, tone, cover, box)
    of = lambda name: [path(curve(p["pts"])) for n, p in parts if n == name]
    out = dict(box=box, body="".join(of("body")))
    if back:
        out["back"] = path(curve(back))
    if of("sleeve"):
        out["sleeves"] = of("sleeve")
    if of("collar"):
        out["collar"] = "".join(of("collar"))
    return kind, out


# The person --------------------------------------------------------------------

TRUNK = both([(65, 30), (58, 24), (50, 24.6), (45.4, 27, C), (46.6, 40), (49, 52), (50, 66), (48, 80), (46.4, 94), (48, 104), (56, 109)])
ARM = hang([(47, 25, C), (40.6, 27.4), (37, 33), (35.6, 42), (33.4, 53), (31, 63), (28.4, 74), (26, 84), (24.6, 91), (22.6, 96), (21.8, 102), (23.2, 108), (25.6, 111.4), (27.4, 109.6), (28.8, 104.6), (29.6, 101.4), (31.4, 102.6), (32, 99.4), (30.8, 94), (31.4, 89), (34, 80), (37.6, 70.5), (41, 60), (44.8, 51), (48.4, 44)])
LIMB = [(46.6, 90, C), (45, 108), (45.6, 126), (47.2, 144), (46.6, 158), (47, 172), (48.8, 190), (49.4, 206), (48, 214), (45.6, 222), (45, 228), (47.8, 232), (52.6, 232.2), (56, 228), (56.2, 219), (55, 210), (56, 196), (58, 178), (58, 164), (58.4, 148), (60.6, 130), (64.6, 108), (64.8, 90, C)]
NECK = both([(65, -4, C), (59, -3, C), (59.1, 9), (57.4, 15.8), (51, 21.4), (44.8, 25.6, C), (56, 32)])
smaller = lambda pts: [(65 + (q[0] - 65) * 0.87, 11 + (q[1] - 11) * 0.87, *q[2:]) for q in pts]
HEAD = both([(65, -27.6), (57.6, -25.4), (53, -18), (52, -9.6), (53.2, -1), (57, 5.6), (61.4, 9.4), (65, 10.2)])
EAR = [(52.4, -10.6), (50.2, -11.2), (50.2, -6), (52.2, -2.6), (53.4, -4)]
UNDERLAYER = both([(65, 48), (57, 44), (53.6, 26, C), (50.4, 26, C), (48.8, 37), (47.4, 43), (49, 54), (50, 66), (48, 80), (46, 96), (45.4, 117, C), (63.6, 117, C), (65, 109, C)])
SHORT_HAIR = [(51.6, -7, C), (50.4, -17), (53, -26), (60, -31), (68, -31.4), (75.500, -28), (79.4, -20), (78.6, -7, C), (77.2, -12), (76.4, -18), (72, -20.6), (64, -20), (57.4, -22.4), (54.4, -17), (52.8, -12)]
LONG_HAIR = [(50.6, -2, C), (49.8, -15), (52.4, -25), (59, -30.6), (66, -31.6), (74, -29.4), (79.2, -22), (80.4, -12), (79.4, -2, C), (77.8, -12), (73.6, -19.6), (66, -24.6), (58.400, -20.400), (52.6, -12)]
LONG_BACK = both([(65, -29), (55, -27), (49.6, -16), (48.6, 0), (47.4, 14), (44.6, 27), (50, 32.4), (60, 30)])


HEAD, EAR, SHORT_HAIR, LONG_HAIR = map(smaller, (HEAD, EAR, SHORT_HAIR, LONG_HAIR))
LONG_BACK = [(65 + (q[0] - 65) * 0.9, q[1] * 0.94 + 1, *q[2:]) for q in LONG_BACK]


def person():
    rng = np.random.default_rng(5)
    whole = [part(LIMB, 7), part(flip(LIMB), 7), part(TRUNK, 13, seams=[[(65, 34), (65, 60)]]), part(ARM, 5.4), part(flip(ARM), 5.4), part(NECK, 7, seams=[[(63.4, 26.5), (56, 26), (48.500, 25.500)], [(66.6, 26.5), (74, 26), (81.500, 25.500)]])]
    head = [part(EAR, 1.6), part(flip(EAR), 1.6), part(HEAD, 12.6)]
    tone, cover = layer_up(whole, "body", rng)
    chin = raster(sample(curve(HEAD)))
    tone = tone * 0.8 - 0.5 * nd.gaussian_filter(np.roll(chin, (3 * S, 6), (0, 1)), 9)
    # No features, because this is nobody in particular.
    h_tone, h_cover = layer_up(head, "head", rng)
    h_tone = h_tone * 0.85
    tone, cover = tone * (1 - h_cover) + h_tone * h_cover, np.maximum(cover, h_cover)
    box = bounds(cover)
    write("person", tone, cover, box)
    out = {"person": dict(box=box, limbs=path(curve(LIMB)) + path(curve(flip(LIMB))), arms=path(curve(ARM)) + path(curve(flip(ARM))), trunk=path(curve(TRUNK)), neck=path(curve(NECK)), head=path(curve(EAR)) + path(curve(flip(EAR))) + path(curve(HEAD)), underlayer=path(curve(UNDERLAYER)))}
    for name, pts in (("short", SHORT_HAIR), ("long", LONG_HAIR)):
        mask = raster(sample(curve(pts)))
        y, x = np.mgrid[0 : H * S, 0 : W * S].astype(float)
        strands = noise(rng, 26, 1.3) * 0.55 + noise(rng, 40, 3) * 0.8
        flow = nd.map_coordinates(strands, [y, x + (y - 60) * 0.35 * np.sign(x - 62 * S)], order=1, mode="wrap")
        tone = light(dome(mask, 6) * 0.5 + flow)
        box = bounds(mask)
        write(f"hair-{name}", tone, mask, box)
        out[f"hair-{name}"] = dict(box=box, body=path(curve(pts)))
    out["hair-long"]["back"] = path(curve(LONG_BACK))
    return out


KINDS = ["tshirt", "polo", "shirt", "blouse", "sweater", "sweatshirt", "rollneck", "quarterzip", "hoodie", "cardigan", "blazer", "jacket", "coat", "raincoat", "jeans", "trousers", "shorts", "skirt", "dress", "sneakers", "shoes", "boots", "sandals"]

if __name__ == "__main__":
    (ROOT / "public/worn").mkdir(exist_ok=True)
    target = ROOT / "lib/worn.json"
    done = json.loads(target.read_text()) if target.exists() else {}
    wanted = sys.argv[1:] or [*KINDS, "person"]
    with ProcessPoolExecutor(4) as pool:
        who = pool.submit(person) if "person" in wanted else None
        done.update(dict(pool.map(make, [k for k in wanted if k in KINDS])))
        if who:
            done.update(who.result())
    target.write_text(json.dumps(done, separators=(",", ":")) + "\n")
