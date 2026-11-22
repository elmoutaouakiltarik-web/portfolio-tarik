"""Render the CFDML case figures straight from the solver output in assets/data.

No drawing by hand: every pixel comes from engine-*.bin (the same fields the
WebGL scenes use). Run from the repo root:  python tools/render-figs.py
Writes light and dark WebP pairs to assets/img/.
"""
import json
from pathlib import Path

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DATA, OUT = ROOT / "assets" / "data", ROOT / "assets" / "img"
META = json.loads((DATA / "engine-meta.json").read_text())

# same tokens as main.css (:root and the dark override)
THEMES = {
    "light": dict(surface="#f3f1ec", ink="#17191d", s1="#2d63ad", s2="#c2571a"),
    "dark": dict(surface="#1b1e22", ink="#eceae5", s1="#5f95dc", s2="#d27036"),
}


def save(fig, name):
    fig.savefig(OUT / name, dpi=100, format="webp", pil_kwargs={"quality": 82, "method": 6})
    plt.close(fig)


def canvas(w, h, bg):
    fig = plt.figure(figsize=(w / 100, h / 100), dpi=100, facecolor=bg)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_axis_off()
    ax.set_facecolor(bg)
    return fig, ax


def wake(t):
    m = META["wake"]
    nx, ny, T = m["nx"], m["ny"], m["T"]
    raw = np.fromfile(DATA / "engine-wake.bin", dtype="<i2").astype(np.float32) / 32767
    w = raw.reshape(T, ny, nx)[T - 1]          # last stored frame: fully developed shedding
    lim = np.percentile(np.abs(w), 99.2)
    cmap = LinearSegmentedColormap.from_list("v", [t["s1"], t["surface"], t["s2"]])
    fig, ax = canvas(1500, 480, t["surface"])
    ax.imshow(w, cmap=cmap, vmin=-lim, vmax=lim, interpolation="bicubic", origin="lower",
              extent=(0, nx, 0, ny), aspect="auto")
    ax.add_patch(plt.Circle((m["cx"], m["cy"]), m["r"], color=t["ink"]))
    ax.set_xlim(0, nx); ax.set_ylim(0, ny)
    return fig


def cavity(t):
    n = META["cav"]["n"]
    raw = np.fromfile(DATA / "engine-cav.bin", dtype="<i2").astype(np.float32) / 32767
    # channel order as in engine3d.js: speed, psi, vorticity (each scaled to its max)
    speed, psi = raw.reshape(3, n, n)[0], raw.reshape(3, n, n)[1]
    cmap = LinearSegmentedColormap.from_list("s", [t["surface"], t["s1"]])
    fig, ax = canvas(900, 900, t["surface"])
    ax.imshow(speed, cmap=cmap, vmin=0, vmax=1, interpolation="bicubic", origin="lower",
              extent=(0, 1, 0, 1), alpha=.85)
    x = np.linspace(0, 1, n)
    # streamlines are iso-lines of psi (primary vortex, psi < 0 after scaling)
    ax.contour(x, x, psi, levels=np.linspace(-1, 0, 14)[1:-1], colors=t["ink"],
               linewidths=1.2, linestyles="solid", alpha=.9)
    ax.plot([0, 1], [1, 1], color=t["s2"], lw=10, solid_capstyle="butt")   # moving lid
    ax.set_xlim(0, 1); ax.set_ylim(0, 1)
    return fig


def topology(t):
    m = META["topo"]
    nx, ny = m["nx"], m["ny"]
    rho = np.fromfile(DATA / "engine-topo.bin", dtype=np.uint8).astype(np.float32).reshape(ny, nx) / 255
    # bicubic upsampling, a Gaussian blur of about one solver cell and a smoothstep around
    # rho = 0.5: the grey checkerboard of the raw density becomes a crisp, anti-aliased solid
    rho = np.asarray(Image.fromarray(rho).resize((1200, 600), Image.BICUBIC)).clip(0, 1)
    sig = 0.95 * 1200 / nx
    r = int(3 * sig) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sig) ** 2); k /= k.sum()
    pad = np.pad(rho, r, mode="edge")
    pad = np.apply_along_axis(lambda v: np.convolve(v, k, mode="same"), 1, pad)
    rho = np.apply_along_axis(lambda v: np.convolve(v, k, mode="same"), 0, pad)[r:-r, r:-r]
    x = ((rho - 0.42) / 0.16).clip(0, 1)
    rho = x * x * (3 - 2 * x)
    cmap = LinearSegmentedColormap.from_list("d", [t["surface"], t["ink"]])
    fig, ax = canvas(1200, 600, t["surface"])
    ax.imshow(rho, cmap=cmap, vmin=0, vmax=1, interpolation="nearest", origin="lower",
              extent=(0, nx, 0, ny), aspect="auto")
    ax.set_xlim(0, nx); ax.set_ylim(0, ny)
    return fig


if __name__ == "__main__":
    for theme, tok in THEMES.items():
        save(wake(tok), f"cfdml-wake-{theme}.webp")
        save(cavity(tok), f"cfdml-cavity-{theme}.webp")
        save(topology(tok), f"cfdml-topo-{theme}.webp")
    print("ok", sorted(p.name for p in OUT.glob("cfdml-*.webp")))
