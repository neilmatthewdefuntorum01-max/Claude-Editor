"""Pictures: cropping, title cards, captions and thumbnails."""
import io
import math
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps, ImageStat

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


THUMBS = {"16:9": (1280, 720), "9:16": (1080, 1920), "1:1": (1080, 1080)}
SHAPES = {"wide": "16:9", "tall": "9:16", "square": "1:1"}
PLACES = {"top": 0.2, "middle": 0.52, "bottom": 0.82}


def thumbnail(picture: Path, headline: str, to: Path, ratio: str = "16:9", place: str = "middle") -> None:
    with Image.open(picture) as src:
        im = ImageEnhance.Color(ImageEnhance.Brightness(ImageOps.fit(src.convert("RGB"), THUMBS[ratio])).enhance(0.72 if headline else 1)).enhance(1.25 if headline else 1.08)
    if headline:
        _text(im, headline.upper(), min(im.size) // 5, PLACES[place], "#ffd84a")
    im.save(to, "JPEG", quality=92)


LAPLACE = ImageFilter.Kernel((3, 3), (0, 1, 0, 1, -4, 1, 0, 1, 0), scale=1, offset=128)


def judge(picture: Path) -> dict:
    """How well a still would do as a thumbnail: measured sharpness, light, contrast and colour. problem says what is wrong with it."""
    with Image.open(picture) as src:
        im = ImageOps.contain(src.convert("RGB"), (480, 480))
    grey = im.convert("L")
    edges = grey.filter(LAPLACE).crop((1, 1, grey.width - 1, grey.height - 1))
    sharp, light, contrast = ImageStat.Stat(edges).var[0], ImageStat.Stat(grey).mean[0], ImageStat.Stat(grey).stddev[0]
    colour = ImageStat.Stat(im.convert("HSV")).mean[1]
    problem = "empty" if contrast < 12 else "too dark" if light < 38 else "too bright" if light > 222 else "blurry" if sharp < 25 else ""
    score = 45 * min(math.log1p(sharp) / math.log1p(900), 1) + 25 * (1 - abs(light - 125) / 130) + 20 * min(contrast / 65, 1) + 10 * min(colour / 110, 1)
    return {"score": max(0, round(score)) // (3 if problem else 1), "problem": problem}


def small(picture: Path, side: int = 640) -> bytes:
    """A light copy for a brain to look at."""
    out = io.BytesIO()
    with Image.open(picture) as src:
        ImageOps.contain(src.convert("RGB"), (side, side)).save(out, "JPEG", quality=80)
    return out.getvalue()
