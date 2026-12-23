"""Zamienia surowe obrazki z Gemini na klatki gotowe dla aplikacji.

grafiki/surowe/<poza>.png  ->  assets/sprites/wiewiorka/<poza>.png + sprites.json
Usuwa jednolite tło magenta (#FF00FF), wyrównuje skalę i stawia łapki na dole.
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RAW, OUT = ROOT / "grafiki" / "surowe", ROOT / "assets" / "sprites" / "wiewiorka"
BASE = ROOT / "grafiki" / "bazowa.webp"
POSES = ["idle", "blink", "run_1", "run_2", "run_3", "run_4", "wave_1", "wave_2", "wave_blink", *(f"climb_{i}" for i in range(1, 9)), "sleep"]
SIZE = 512          # bok kwadratowej klatki
BASE_HEIGHT = 400   # wysokość pozy bazowej w klatce


def key_out(im):
    im = im.convert("RGBA")
    r, g, b, a = im.split()
    if a.getextrema()[0] > 200:  # brak przezroczystości: usuń magentę
        # "magentowość" = min(R,B) - G; futro i cyjan mają ją bliską zera
        m = ImageChops.subtract(ImageChops.darker(r, b), g)
        a = m.point(lambda v: 255 if v < 30 else 0 if v > 200 else int(255 * (200 - v) / 170))
        r, b = ImageChops.subtract(r, m), ImageChops.subtract(b, m)
        im = Image.merge("RGBA", (r, g, b, a))
    return im


def bbox(im):
    a = im.getchannel("A")
    # filtr medianowy pomija pojedyncze zabłąkane piksele
    box = a.point(lambda v: 255 if v > 60 else 0).filter(ImageFilter.MedianFilter(5)).getbbox()
    if not box:
        raise ValueError("obrazek jest pusty po usunięciu tła")
    return box


def trim(im):
    return im.crop(bbox(im))


def area(im):
    return sum(im.getchannel("A").histogram()[128:])


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    base = trim(key_out(Image.open(BASE)))
    target = area(base) * (BASE_HEIGHT / base.height) ** 2
    done, groups = [], {}
    for pose in POSES:
        src = next((p for e in ("png", "webp", "jpg", "jpeg") if (p := RAW / f"{pose}.{e}").exists()), None)
        if src is None and pose == "idle":
            src = BASE
        if src is None:
            (OUT / f"{pose}.png").unlink(missing_ok=True)
            continue
        groups.setdefault(pose.split("_")[0], {})[pose] = key_out(Image.open(src))
        done.append(pose)
    # Te pozy narysowano na kadrze bazowym: ta sama skala i miejsce, żeby postać nie drgała.
    raw = key_out(Image.open(BASE))
    bx, k0 = bbox(raw), BASE_HEIGHT / base.height
    for name in ("idle", "blink", "wave"):
        for pose, im in groups.get(name, {}).items():
            if im.size != raw.size:
                continue
            im = im.resize((round(raw.width * k0), round(raw.height * k0)), Image.LANCZOS)
            frame = Image.new("RGBA", (SIZE, SIZE))
            frame.paste(im, (round(SIZE / 2 - (bx[0] + bx[2]) / 2 * k0), round(SIZE - bx[3] * k0)))
            frame.save(OUT / f"{pose}.png", optimize=True)
        if all(im.size == raw.size for im in groups.get(name, {}).values()):
            groups.pop(name, None)
    for name, frames in groups.items():
        # Klatki jednej animacji dostają wspólny kadr i skalę: głowa narysowana
        # w tym samym miejscu zostaje w miejscu, a podskok łapek jest zachowany.
        boxes = [bbox(im) for im in frames.values()]
        box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
        w, h = box[2] - box[0], box[3] - box[1]
        mean = sum(area(im) for im in frames.values()) / len(frames)
        k = min((target / mean) ** 0.5, SIZE / w, SIZE / h)
        size = (round(w * k), round(h * k))
        for pose, im in frames.items():
            lift = round((box[3] - bbox(im)[3]) * k) if name == "run" else 0  # w biegu łapki zawsze na ziemi
            im = im.crop(box).resize(size, Image.LANCZOS)
            frame = Image.new("RGBA", (SIZE, SIZE))
            frame.paste(im, ((SIZE - size[0]) // 2, SIZE - size[1] + lift))
            frame.save(OUT / f"{pose}.png", optimize=True)
    (OUT / "sprites.json").write_text(json.dumps(done), encoding="utf-8")
    # ikona: sama głowa, żeby była czytelna w zasobniku
    w, h = base.size
    head = trim(base.crop((0, 0, round(w * .62), round(h * .5))))
    s = max(head.size)
    s = round(s * 1.12)
    icon = Image.new("RGBA", (s, s))
    # jasne koło, bo czarna wiewiórka znika na ciemnym pasku zadań
    ImageDraw.Draw(icon).ellipse((0, 0, s - 1, s - 1), fill="#a9eef3")
    layer = Image.new("RGBA", (s, s))
    layer.paste(head, ((s - head.width) // 2, s - head.height))
    layer.putalpha(ImageChops.multiply(layer.getchannel("A"), icon.getchannel("A")))
    icon.alpha_composite(layer)
    icon = icon.resize((256, 256), Image.LANCZOS)
    icon.save(ROOT / "assets" / "icon.png")
    icon.save(ROOT / "assets" / "icon.ico", sizes=[(n, n) for n in (16, 24, 32, 48, 64, 128, 256)])
    print("Gotowe pozy:", ", ".join(done))
    missing = [p for p in POSES if p not in done]
    if missing:
        print("Brakuje (aplikacja użyje animacji zastępczej):", ", ".join(missing))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
