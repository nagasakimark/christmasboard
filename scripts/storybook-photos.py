# Turns photos into storybook "illustrations" for the Christmas book: warm, slightly softened colours
# and ragged, unevenly fading edges (transparent WebP, so the page paper shows through).
#   python3 scripts/storybook-photos.py <in-dir> [name=file ...]
# Each <in-dir>/<id>.<anything> becomes public/learn/christmas/<id>.webp. name=file maps odd file names.
import sys, os, glob, random
import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'learn', 'christmas')
MAX_W, MAX_H = 760, 640
# pictures that need a gentler edge (e.g. words near the edge) or a bigger size: name -> settings
SPECIAL = {
    'cakes': {'band': 0.045, 'amp': 0.22, 'cut': 0.05},
    'world': {'band': 0.07, 'amp': 0.35, 'max': (1600, 1120)},   # the double-page picture inside the cover
}


def noise(w, h, rng, octaves=((4, 1.0), (9, 0.5), (22, 0.25), (50, 0.12))):
    total = np.zeros((h, w), np.float32)
    for cells, amp in octaves:
        small = rng.random((max(2, int(cells * h / max(w, h))) + 1, cells + 1)).astype(np.float32)
        big = Image.fromarray((small * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)
        total += (np.asarray(big, np.float32) / 255 - 0.5) * 2 * amp
    return total / sum(a for _, a in octaves)


def ragged_mask(w, h, seed, band=0.16, amp=0.55, cut=0.2):
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    band = band * min(w, h)
    edge = np.minimum.reduce([x, w - 1 - x, y, h - 1 - y]) / band       # 0 at the edge, 1 a band inside
    # round the corners a little more
    cx, cy = np.abs(x - w / 2) / (w / 2), np.abs(y - h / 2) / (h / 2)
    edge -= np.clip((cx ** 4 + cy ** 4) - 0.75, 0, None) * 0.9
    m = edge + noise(w, h, rng) * amp - cut
    m = np.clip((m - 0.05) / 0.5, 0, 1)
    m = m * m * (3 - 2 * m)                                              # smoothstep
    # a few soft "splashes" near the edge, like paint
    img = Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.4))
    return img


def illustrate(src, dst, seed, band=0.16, amp=0.55, cut=0.2, max=(MAX_W, MAX_H)):
    im = Image.open(src).convert('RGB')
    im.thumbnail(max, Image.LANCZOS)
    # storybook colour: a little softer and warmer
    im = im.filter(ImageFilter.SMOOTH_MORE)
    im = ImageEnhance.Color(im).enhance(0.88)
    im = ImageEnhance.Contrast(im).enhance(0.94)
    warm = Image.new('RGB', im.size, (255, 236, 205))
    im = Image.blend(im, warm, 0.10)
    im = im.convert('RGBA')
    im.putalpha(ragged_mask(*im.size, seed, band, amp, cut))
    im.save(dst, 'WEBP', quality=84, method=6)


if __name__ == '__main__':
    src_dir = sys.argv[1]
    rename = dict(a.split('=', 1) for a in sys.argv[2:])
    os.makedirs(OUT, exist_ok=True)
    files = {os.path.splitext(os.path.basename(f))[0]: f for f in glob.glob(os.path.join(src_dir, '*'))}
    for name, file in rename.items():
        files[name] = os.path.join(src_dir, file)
    for i, (name, f) in enumerate(sorted(files.items())):
        if name in rename.values() or len(name) > 30:
            continue
        illustrate(f, os.path.join(OUT, name + '.webp'), seed=sum(map(ord, name)), **SPECIAL.get(name, {}))
        print(name)
