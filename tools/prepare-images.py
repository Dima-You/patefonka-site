#!/usr/bin/env python3
"""Prepare optimized Phase 1 photos + images.json from the downloaded originals.

Usage:
    python tools/prepare-images.py [--source ../../_work/photos_raw]

Requires Pillow. Never upscales; writes `name.jpg` (max 1600 px wide) and
`name-sm.jpg` (640 px wide) plus an `images.json` manifest used by build.mjs.
"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCE = ROOT.parent.parent / "_work" / "photos_raw"

# key -> original file name
SOURCES = {
    "hero-factory": "11_image_12.jpg",
    "sign": "07_0Z2A9095_3.png",
    "courtyard": "02_771a0215.jpg",
    "campground": "09_image_24.jpg",
    "cabins": "10_image_25.jpg",
    "foodtruck": "06_Intersect-2.jpg",
    "jewelry": "04_image_4_1.jpg",
    "festival": "01_0Z2A6301_2.png",
    "lawn": "16_0Z2A9592.jpg",
    "aerial-town": "08_slider1-1.jpg",
    "map": "17_Screenshot_2026-04-1.jpg",
    "gallery": "12_image_13.png",
    "hall": "13_image_18.jpg",
    "crowd": "05_0Z2A6357_1_1.jpg",
    "stage": "15_image_20.jpg",
}

MAX_FULL = 1600
SMALL = 640
PAPER = (244, 239, 230)


def flatten(im: Image.Image) -> Image.Image:
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        bg = Image.new("RGB", im.size, PAPER)
        bg.paste(im, mask=im.split()[-1])
        return bg
    return im.convert("RGB")


def save_jpeg(im: Image.Image, path: Path) -> None:
    im.save(path, "JPEG", quality=82, optimize=True, progressive=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", default=str(DEFAULT_SOURCE))
    args = ap.parse_args()
    source = Path(args.source)
    out = ROOT / "assets" / "img"
    out.mkdir(parents=True, exist_ok=True)

    manifest = {}
    for key, filename in SOURCES.items():
        src = source / filename
        if not src.exists():
            raise SystemExit(f"missing source: {src}")
        im = flatten(Image.open(src))
        w, h = im.size
        full_w = min(MAX_FULL, w)
        if full_w != w:
            full = im.resize((full_w, round(h * full_w / w)), Image.LANCZOS)
        else:
            full = im
        save_jpeg(full, out / f"{key}.jpg")

        entry = {"w": full.width, "h": full.height}
        if w > SMALL + 60:
            small = im.resize((SMALL, round(h * SMALL / w)), Image.LANCZOS)
            save_jpeg(small, out / f"{key}-sm.jpg")
            entry["sm"] = {"w": small.width, "h": small.height}
        manifest[key] = entry
        print(f"{key:14} {full.width}x{full.height}" + (f" (+{SMALL})" if "sm" in entry else ""))

    # Open Graph cover 1200x630 from the hero photo
    hero = flatten(Image.open(source / SOURCES["hero-factory"]))
    ratio = 1200 / 630
    if hero.width / hero.height > ratio:
        nh = hero.height
        nw = round(nh * ratio)
        left = (hero.width - nw) // 2
        hero = hero.crop((left, 0, left + nw, nh))
    else:
        nw = hero.width
        nh = round(nw / ratio)
        top = max(0, (hero.height - nh) // 2)
        hero = hero.crop((0, top, nw, top + nh))
    hero = hero.resize((1200, 630), Image.LANCZOS)
    shade = Image.new("RGBA", hero.size, (10, 9, 8, 118))
    hero = Image.alpha_composite(hero.convert("RGBA"), shade).convert("RGB")

    draw = ImageDraw.Draw(hero)
    font_path = "C:/Windows/Fonts/georgiab.ttf"
    try:
        title_font = ImageFont.truetype(font_path, 108)
        sub_font = ImageFont.truetype(font_path, 30)
    except OSError:
        title_font = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 108)
        sub_font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 30)

    draw.rectangle([(70, 400), (150, 404)], fill=(201, 162, 39))
    draw.text((70, 424), "ПАТЕФОНКА", font=title_font, fill=(244, 239, 230))
    draw.text((74, 552), "арт-квартал в Коломне · с 2010", font=sub_font, fill=(201, 162, 39))
    hero.save(out / "og-cover.jpg", "JPEG", quality=86, optimize=True, progressive=True)

    with open(out / "images.json", "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    print("manifest:", out / "images.json")


if __name__ == "__main__":
    main()
