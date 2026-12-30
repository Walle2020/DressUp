"""Draws the folds, seams and weave that lie over each garment's flat colour.

Reads the outlines in components/garment-art.tsx and writes one transparent image per kind to public/cloth.
Run it after changing an outline: python3 scripts/cloth.py, with names after it to draw only those (needs numpy, scipy, pillow and playwright's Chromium).
"""
import json, pathlib, re, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = pathlib.Path(__file__).parent.parent
W, H = 600, 720
source = (ROOT / "components/garment-art.tsx").read_text()
paths = {k: v for k, v in re.findall(r'const (\w+_SLEEVE) = "([^"]+)"', source)}
kinds = {}
for kind, block in re.findall(r"^  (\w+): \{\n(.*?)^  \},", source, re.S | re.M):
    parts = dict(re.findall(r'(side|body|line|inside): "([^"]+)"', block))
    if (ref := re.search(r"side: (\w+_SLEEVE)", block)):
        parts["side"] = paths[ref[1]]
    kinds[kind] = parts

KNIT, DENIM, PADDED = {"sweater", "cardigan", "beanie", "scarf"}, {"jeans"}, {"snow"}
LEATHER = {"shoes", "boots", "sandals", "accessory", "sneakers", "slippers", "cap", "hat", "gloves", "belt", "necktie", "bowtie", "wallet", "backpack", "tote", "tag"}
SOFT = {"joggers", "tshirt", "polo", "hoodie", "blouse", "dress", "skirt"}


def svg(d, how):
    mirror = f'<path d="{d}" transform="matrix(-1 0 0 1 100 0)" {how}/>'
    return lambda both: f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 100 120"><rect width="100" height="120"/><path d="{d}" {how}/>{mirror if both else ""}</svg>'


def rasterise(tmp):
    fill, stroke = 'fill="#fff"', 'fill="none" stroke="#fff" stroke-width="0.75" stroke-linecap="round"'
    jobs = []
    for kind, p in kinds.items():
        for part, d in p.items():
            f = tmp / f"{kind}-{part}.svg"
            f.write_text(svg(d, stroke if part == "line" else fill)(part == "side"))
            jobs.append(str(f))
    script = """const { chromium } = require('playwright'); const { pathToFileURL } = require('url');
    (async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: %d, height: %d } });
    for (const f of JSON.parse(process.argv[1])) { await p.goto(pathToFileURL(f).href); await p.screenshot({ path: f.replace('.svg', '.png') }); } await b.close(); })()""" % (W, H)
    subprocess.run(["node", "-e", script, json.dumps(jobs)], check=True)


def unit(a):
    return (a - a.mean()) / (a.std() + 1e-6)


def dome(mask, r):
    """Cloth curves away at its edges."""
    d = np.clip(nd.distance_transform_edt(mask > 0.5) / r, 0, 1)
    return r * np.sqrt(1 - (1 - d) ** 2)


def folds(rng, kind):
    """Long soft creases, warped so no two run parallel."""
    y, x = np.mgrid[0:H, 0:W].astype(float)
    n = lambda sy, sx: unit(nd.gaussian_filter(rng.standard_normal((H, W)), (sy, sx)))
    long, diagonal = n(85, 15), n(38, 13)
    bend = n(70, 70) * 46
    diagonal = nd.map_coordinates(diagonal, [y, x + 0.45 * (y - H / 2) + bend], order=1, mode="wrap")
    crease = lambda a: np.sign(a) * np.abs(a) ** 0.8
    amount = 0.35 if kind in LEATHER else 1.25 if kind in SOFT else 0.8 if kind in KNIT else 1.0
    lower = 0.55 + 0.6 * y / H
    return amount * (crease(long) * 2.5 * lower + crease(diagonal) * 1.7 + n(24, 22) * 0.8)


def weave(rng, kind):
    y, x = np.mgrid[0:H, 0:W].astype(float)
    grain = rng.standard_normal((H, W))
    if kind in KNIT:
        wobble = nd.gaussian_filter(grain, 14) * 26
        return 0.62 * np.sin((x + wobble) * 2 * np.pi / 11) + 0.34 * np.sin(y * 2 * np.pi / 8 + 1.6 * np.sin((x + wobble) * 2 * np.pi / 11))
    if kind in DENIM:
        return 0.3 * np.sin((x + y) * 2 * np.pi / 6) + 0.14 * unit(nd.gaussian_filter(grain, (4, 1.2)))
    if kind in PADDED:
        return 5 * np.abs(np.sin(y * np.pi / 78)) ** 0.5
    if kind in LEATHER:
        return 0.1 * unit(nd.gaussian_filter(grain, 1.6))
    return 0.05 * unit(nd.gaussian_filter(grain, 1.2))


def light(height):
    gy, gx = np.gradient(nd.gaussian_filter(height, 1.1))
    nz = 1 / np.sqrt(1 + (gx * 1.0) ** 2 + (gy * 1.0) ** 2)
    lx, ly, lz = -0.46, -0.52, 0.72
    lit = (-gx * lx - gy * ly + lz) * nz
    return lit - lz


def shade(kind, tmp):
    rng = np.random.default_rng(sum(map(ord, kind)) * 7)
    load = lambda part: np.asarray(Image.open(tmp / f"{kind}-{part}.png").convert("L"), float) / 255 if part in kinds[kind] else np.zeros((H, W))
    body, side, inside, line = map(load, ("body", "side", "inside", "line"))
    seam = nd.gaussian_filter(line, 1.3)
    texture = weave(rng, kind)
    parts = []
    for mask, r in ((side, 38), (body, 52)):
        h = dome(mask, r) * 0.34 + folds(rng, kind) * 0.8 + texture
        if mask is body:
            h = h - 2.2 * seam + 0.9 * nd.gaussian_filter(line, 4)
        parts.append(light(h))
    on_side, on_body = parts
    under = nd.gaussian_filter(np.roll(body, (10, 0), (0, 1)), 11)
    on_side = on_side - 0.26 * under
    tone = np.where(body > 0.5, on_body - 0.2 * seam, on_side)
    if inside.any():
        lining = -0.36 - 0.3 * nd.gaussian_filter(body, 7) + 0.05 * texture
        tone = np.where((inside > 0.5) & (body <= 0.5), lining, tone)
    mask = np.clip(np.maximum.reduce([body, side, inside]), 0, 1)
    # Light falls off towards the hem.
    tone = tone + 0.05 - 0.11 * np.linspace(0, 1, H)[:, None]
    dark, bright = 0.62 * np.tanh(np.clip(-tone, 0, None) * 1.5), 0.34 * np.tanh(np.clip(tone, 0, None) * 2)
    alpha = np.where(tone < 0, dark, bright) * mask
    rgb = np.where(tone[..., None] < 0, np.array([16, 14, 26.0]), 255.0)
    out = np.dstack([rgb, alpha * 255]).clip(0, 255).astype("uint8")
    Image.fromarray(out, "RGBA").resize((480, 576), Image.LANCZOS).save(ROOT / f"public/cloth/{kind}.webp", quality=60, alpha_quality=80, method=4)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as t:
        tmp = pathlib.Path(t)
        rasterise(tmp)
        with ProcessPoolExecutor() as pool:
            wanted = sys.argv[1:] or list(kinds)
            list(pool.map(shade, wanted, [tmp] * len(wanted)))
