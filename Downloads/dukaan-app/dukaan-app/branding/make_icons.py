"""Generate the Dukaan AI launcher icons, splash screens and store icon.

Logo: a shop awning (amber/white stripes) over a shopfront with a microphone,
i.e. a "voice-first dukaan". Original artwork, no third-party marks.

Usage (from the project root):  python3 branding/make_icons.py
Needs: playwright + Chrome (to rasterise the SVG) and Pillow.
"""
import io
import os
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android/app/src/main/res"
OUT = ROOT / "branding"

TEAL = "#0f766e"
AMBER = "#fbbf24"

# The artwork lives in a 108x108 box (Android adaptive-icon grid). Everything important
# sits inside the central 66x66 "safe zone" so launchers can mask it to any shape.
def _awning() -> str:
    # 4 equal stripes on a symmetric trapezoid; each stripe ends in a scallop.
    tx = [33 + 10.5 * i for i in range(5)]   # top edge x (y=30)
    bx = [25 + 14.5 * i for i in range(5)]   # bottom edge x (y=46)
    r = 14.5 / 2
    out = []
    for i in range(4):
        fill = "#ffffff" if i % 2 == 0 else AMBER
        out.append(
            f'<path d="M{tx[i]} 30 L{tx[i+1]} 30 L{bx[i+1]} 46 A{r} {r} 0 0 1 {bx[i]} 46 Z" '
            f'fill="{fill}" stroke="{TEAL}" stroke-width="1.4" stroke-linejoin="round"/>'
        )
    return "\n  ".join(out)


ART = f"""
<g>
  <!-- shopfront -->
  <rect x="30" y="46" width="48" height="36" rx="4" fill="#ffffff"/>
  <!-- awning: amber/white stripes with scalloped edge -->
  {_awning()}
  <!-- microphone: the "voice-first" part -->
  <rect x="49" y="57" width="10" height="15" rx="5" fill="{TEAL}"/>
  <path d="M44 65 a10 10 0 0 0 20 0" fill="none" stroke="{TEAL}" stroke-width="2.6" stroke-linecap="round"/>
  <path d="M54 75 V78 M49.5 78 H58.5" fill="none" stroke="{TEAL}" stroke-width="2.6" stroke-linecap="round"/>
</g>
"""


def svg(kind: str) -> str:
    if kind == "foreground":  # transparent, for adaptive icons
        body = ART
    elif kind == "square":  # legacy + store icon
        body = f'<rect x="3" y="3" width="102" height="102" rx="24" fill="{TEAL}"/>' \
               f'<g transform="translate(54 54) scale(1.12) translate(-54 -54)">{ART}</g>'
    elif kind == "round":
        body = f'<circle cx="54" cy="54" r="52" fill="{TEAL}"/>' \
               f'<g transform="translate(54 54) scale(1.0) translate(-54 -54)">{ART}</g>'
    else:
        raise ValueError(kind)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108" width="1024" height="1024">{body}</svg>'


def render(page, kind: str) -> Image.Image:
    page.set_content(
        f'<html><body style="margin:0;background:transparent">{svg(kind)}</body></html>'
    )
    png = page.screenshot(omit_background=True, clip={"x": 0, "y": 0, "width": 1024, "height": 1024})
    return Image.open(io.BytesIO(png)).convert("RGBA")


def main():
    # keep editable sources next to the generated files
    for k in ("foreground", "square", "round"):
        (OUT / f"logo-{k}.svg").write_text(svg(k).replace('width="1024" height="1024"', 'width="512" height="512"'))

    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        page = b.new_page(viewport={"width": 1024, "height": 1024})
        fg, sq, rd = render(page, "foreground"), render(page, "square"), render(page, "round")
        b.close()

    dens = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
    for d, m in dens.items():
        folder = RES / f"mipmap-{d}"
        sq.resize((round(48 * m),) * 2, Image.LANCZOS).save(folder / "ic_launcher.png")
        rd.resize((round(48 * m),) * 2, Image.LANCZOS).save(folder / "ic_launcher_round.png")
        fg.resize((round(108 * m),) * 2, Image.LANCZOS).save(folder / "ic_launcher_foreground.png")

    (RES / "values/ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        f'    <color name="ic_launcher_background">{TEAL.upper()}</color>\n</resources>\n'
    )

    # Play Store icon
    sq.resize((512, 512), Image.LANCZOS).save(OUT / "play-store-icon-512.png")

    # Splash screens: teal field with the logo centred (logo ~ 40% of the short side)
    sizes = {
        "port-mdpi": (320, 480), "port-hdpi": (480, 800), "port-xhdpi": (720, 1280),
        "port-xxhdpi": (960, 1600), "port-xxxhdpi": (1280, 1920),
        "land-mdpi": (480, 320), "land-hdpi": (800, 480), "land-xhdpi": (1280, 720),
        "land-xxhdpi": (1600, 960), "land-xxxhdpi": (1920, 1280),
    }
    r, g, bl = (int(TEAL[i:i + 2], 16) for i in (1, 3, 5))
    for name, (w, h) in sizes.items():
        canvas = Image.new("RGBA", (w, h), (r, g, bl, 255))
        s = round(min(w, h) * 0.42)
        # the foreground art only fills the middle ~60% of its box, so scale up a little
        logo = fg.resize((round(s * 1.5),) * 2, Image.LANCZOS)
        canvas.alpha_composite(logo, ((w - logo.width) // 2, (h - logo.height) // 2))
        canvas.convert("RGB").save(RES / f"drawable-{name}/splash.png")
    Image.open(RES / "drawable-port-xhdpi/splash.png").save(RES / "drawable/splash.png")

    # contact sheet for a quick visual check
    sheet = Image.new("RGBA", (1000, 360), (240, 244, 243, 255))
    d = ImageDraw.Draw(sheet)
    x = 20
    for img, size in ((sq, 192), (rd, 192), (fg, 192)):
        if img is fg:  # show the adaptive icon on its background, masked to a circle
            base = Image.new("RGBA", (1024, 1024), (r, g, bl, 255))
            base.alpha_composite(fg)
            mask = Image.new("L", (1024, 1024), 0)
            ImageDraw.Draw(mask).ellipse((0, 0, 1023, 1023), fill=255)
            base.putalpha(mask)
            img = base
        sheet.alpha_composite(img.resize((size, size), Image.LANCZOS), (x, 20))
        sheet.alpha_composite(img.resize((72, 72), Image.LANCZOS), (x, 250))
        sheet.alpha_composite(img.resize((48, 48), Image.LANCZOS), (x + 90, 262))
        x += 230
    sheet.convert("RGB").save(OUT / "preview.png")
    print("icons written")


if __name__ == "__main__":
    os.chdir(ROOT)
    main()
