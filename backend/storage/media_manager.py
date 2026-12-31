"""Pictures: cropping, title cards, captions and thumbnails."""
import io
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFont, ImageOps

from ..config import WEB

SIZES = {"9:16": (1080, 1920), "16:9": (1920, 1080), "1:1": (1080, 1080)}
Image.MAX_IMAGE_PIXELS = 60_000_000  # a picture from the web can't fill the memory
SYSTEM = Path(os.environ.get("WINDIR", "C:/Windows")) / "Fonts/arialbd.ttf"


def font(size: int) -> tuple[ImageFont.FreeTypeFont, bool]:
    if SYSTEM.exists():
        return ImageFont.truetype(str(SYSTEM), size), True
    f = ImageFont.truetype(str(WEB / "fonts/roboto.woff2"), size)
    try:
        f.set_variation_by_axes([700, 100])
    except (OSError, ValueError):
        pass
    return f, False


def is_picture(data: bytes) -> bool:
    try:
        with Image.open(io.BytesIO(data)) as im:
            im.verify()
            return im.width >= 300 and im.height >= 300
    except Exception:  # Pillow raises many kinds for a broken file
        return False


def wrap(draw: ImageDraw.ImageDraw, text: str, f, width: int) -> list[str]:
    lines = [""]
    for word in text.split():
        more = f"{lines[-1]} {word}".strip()
        if draw.textlength(more, font=f) <= width or not lines[-1]:
            lines[-1] = more
        else:
            lines.append(word)
    return lines


def _text(im: Image.Image, text: str, size: int, middle: float, fill="white") -> None:
    d = ImageDraw.Draw(im)
    while True:
        f, peso = font(size)
        lines = wrap(d, text if peso else text.replace("₱", "PHP "), f, int(im.width * 0.86))
        if size < 30 or len(lines) <= 4 and max(d.textlength(x, font=f) for x in lines) <= im.width * 0.9:
            break
        size = int(size * 0.88)
    step = int(size * 1.2)
    y = im.height * middle - step * len(lines) / 2
    for line in lines:
        d.text((im.width / 2, y), line, font=f, fill=fill, anchor="ma", stroke_width=max(3, size // 12), stroke_fill="black")
        y += step


def fit(data: bytes, to: Path, ratio: str) -> None:
    with Image.open(io.BytesIO(data)) as im:
        ImageOps.fit(ImageOps.exif_transpose(im).convert("RGB"), SIZES[ratio]).save(to, "JPEG", quality=90)


def card(text: str, to: Path, ratio: str, hue: int) -> None:
    """A designed title card for a scene no free picture fits."""
    w, h = SIZES[ratio]
    a, b = Image.new("HSV", (1, 1), (hue % 256, 170, 95)).convert("RGB"), Image.new("HSV", (1, 1), ((hue + 28) % 256, 190, 190)).convert("RGB")
    im = Image.composite(b.resize((w, h)), a.resize((w, h)), Image.linear_gradient("L").resize((w, h)))
    _text(im, text, w // 9, 0.45)
    im.save(to, "JPEG", quality=92)


def caption(text: str, to: Path, ratio: str) -> None:
    im = Image.new("RGBA", SIZES[ratio], (0, 0, 0, 0))
    _text(im, text, min(im.size) // 15, 0.76 if ratio == "9:16" else 0.84)
    im.save(to)


def thumbnail(picture: Path, headline: str, to: Path) -> None:
    with Image.open(picture) as src:
        im = ImageEnhance.Color(ImageEnhance.Brightness(ImageOps.fit(src.convert("RGB"), (1280, 720))).enhance(0.72)).enhance(1.25)
    _text(im, headline.upper(), 150, 0.52, "#ffd84a")
    im.save(to, "JPEG", quality=92)
