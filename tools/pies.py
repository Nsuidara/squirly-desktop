"""Robi klatki pieska: grafiki/pies/surowe/ -> assets/sprites/pies/.

Poza skalowaniem dorabia to, czego Gemini nie narysowało: drugą klatkę machania, mruganie,
skulony bieg, ruch dalszej łapki przy kopaniu i karteczkę w pysku.
"""
import json
import sys
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from przygotuj_grafiki import BASE_HEIGHT, ROOT, SIZE, bbox, key_out

RAW, OUT = ROOT / "grafiki" / "pies" / "surowe", ROOT / "assets" / "sprites" / "pies"
ARM = [(40, 130), (262, 130), (290, 335), (262, 345), (268, 432), (284, 470), (300, 492), (338, 520), (352, 545), (330, 612), (300, 600), (190, 480), (40, 400)]
EAR = [(226, 214), (238, 194), (256, 172), (300, 136), (300, 256), (262, 240), (238, 232)]  # koniec ucha zachodzi na karteczkę
NOTE = [(72, 190), (248, 157), (284, 328), (110, 367)]
SHOULDER = (330, 580)
EYES = [(341, 372, 36, 46), (516, 385, 44, 46)]  # środek i promienie oczu na idle i wave_1
PAW_X = 290  # gdzie na dig_* kopią łapki


def load(name):
    return key_out(Image.open(next(RAW.glob(f"{name}.*"))))


def ramp(v, a, b):  # 0 przy a, 1 przy b, gładko
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def warp(im, fn):
    """fn(x, y) -> (dx, dy): o ile przesunąć treść."""
    px = np.asarray(im, float) / 255
    px[..., :3] *= px[..., 3:]
    h, w = px.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(float)
    dx, dy = fn(xx, yy)
    sx, sy = np.clip(xx - dx, 0, w - 1.001), np.clip(yy - dy, 0, h - 1.001)
    x0, y0 = sx.astype(int), sy.astype(int)
    fx, fy = (sx - x0)[..., None], (sy - y0)[..., None]
    out = (px[y0, x0] * (1 - fx) + px[y0, x0 + 1] * fx) * (1 - fy) + (px[y0 + 1, x0] * (1 - fx) + px[y0 + 1, x0 + 1] * fx) * fy
    a = out[..., 3:]
    out[..., :3] = np.divide(out[..., :3], a, out=np.zeros_like(out[..., :3]), where=a > 0)
    return Image.fromarray((np.clip(out, 0, 1) * 255).round().astype("uint8"), "RGBA")


def wave_2(im):  # łapka z karteczką wychylona na zewnątrz, chowa się za tułowiem
    mask = Image.new("L", im.size)
    d = ImageDraw.Draw(mask)
    d.polygon(ARM, fill=255)
    d.polygon(EAR, fill=0)
    a = np.asarray(im.getchannel("A"), float)
    m = np.asarray(mask.filter(ImageFilter.GaussianBlur(.7)), float) / 255
    arm, body = im.copy(), im.copy()
    arm.putalpha(Image.fromarray((a * m).astype("uint8")))
    body.putalpha(Image.fromarray((a * (1 - m)).astype("uint8")))
    full = Image.new("RGBA", im.size)  # karteczka uzupełniona tam, gdzie zasłaniało ją ucho
    inside = Image.new("L", im.size)
    ImageDraw.Draw(inside).polygon(NOTE, fill=255)
    patch = Image.new("L", im.size)
    ImageDraw.Draw(patch).rectangle((225, 150, 300, 245), fill=255)
    full.paste(im.getpixel((220, 260)), (0, 0), ImageChops.multiply(inside, patch))
    ImageDraw.Draw(full).line([(248, 157), (266, 243)], fill=(112, 92, 60, 255), width=3)
    full.alpha_composite(arm)
    arm = full
    # przy samym uchu zostaje żółta obwódka karteczki, usuwamy ją z tułowia
    px = np.asarray(body).copy()
    yellow = (px[..., 0].astype(int) - px[..., 2] > 45) & (px[..., 1] > 120)
    yy, xx = np.mgrid[0:im.height, 0:im.width]
    px[..., 3][yellow & (xx < 300) & (yy < 330) & (xx > 200)] = 0
    body = Image.fromarray(px, "RGBA")
    out = Image.new("RGBA", im.size)  # ciemne futro pod spodem, żeby przy barku nie było szpary
    ImageDraw.Draw(out).line([(312, 506), (346, 545), (336, 600)], fill=(27, 23, 20, 255), width=36, joint="curve")
    out.alpha_composite(arm.rotate(7, Image.BICUBIC, center=SHOULDER))
    out.alpha_composite(body)
    return out


def blink(im):
    lids = im.copy()
    d = ImageDraw.Draw(lids)
    for x, y, rx, ry in EYES:
        d.ellipse((x - rx, y - ry, x + rx, y + ry), fill=(58, 49, 43, 255))
    mask = Image.new("L", im.size)
    m = ImageDraw.Draw(mask)
    for x, y, rx, ry in EYES:
        m.ellipse((x - rx, y - ry, x + rx, y + ry), fill=255)
    out = Image.composite(lids, im, mask.filter(ImageFilter.GaussianBlur(2)))
    d = ImageDraw.Draw(out)
    for x, y, rx, _ in EYES:  # zadowolone łuczki
        d.arc((x - rx + 5, y - 8, x + rx - 5, y + 40), 195, 345, fill=(214, 150, 88, 255), width=13)
        d.arc((x - rx + 5, y - 5, x + rx - 5, y + 43), 195, 345, fill=(18, 15, 13, 255), width=8)
    return out


def gathered(im):  # tułów krótszy, grzbiet w łuk, zad podciągnięty pod siebie
    def f(x, y):
        # mapowanie wsteczne: kolumny za środkiem tułowia przesuwają się w lewo
        back = ramp(x, 440, 700)
        arch = np.exp(-((x - 600) / 150) ** 2) * ramp(y, 760, 560)
        legs = ramp(x, 520, 600) * ramp(y, 640, 820)
        return -95 * back - 45 * legs, -34 * arch + 0 * y
    return warp(im, f)


def dig(im, far, dip):  # far: cofnięcie dalszej łapki, dip: przód ciała w dół
    def f(x, y):
        leg = ramp(y, 730, 850) * ramp(x, 455, 395)
        return far * leg, dip * ramp(x, 640, 330) * ramp(y, 860, 700)
    return warp(im, f)


def with_note(im):
    s = 4  # rysowana większa, żeby brzegi były gładkie
    layer = Image.new("RGBA", (im.width * s, im.height * s))
    pts = [(142, 668), (296, 640), (322, 790), (168, 820)]
    ImageDraw.Draw(layer).polygon([(x * s, y * s) for x, y in pts], fill=(253, 240, 160, 255))
    ImageDraw.Draw(layer).line([(x * s, y * s) for x, y in pts + pts[:2]], fill=(92, 74, 46, 255), width=4 * s, joint="curve")
    out = im.copy()
    out.alpha_composite(layer.resize(im.size, Image.LANCZOS))
    # górna warga i nos zostają przed karteczką
    lip = Image.new("L", im.size)
    ImageDraw.Draw(lip).polygon([(100, 500), (150, 640), (170, 668), (196, 677), (232, 672), (270, 650), (300, 622), (330, 600), (400, 500)], fill=255)
    lip = np.asarray(lip.filter(ImageFilter.GaussianBlur(.7)), float) / 255
    top = im.copy()
    top.putalpha(Image.fromarray((np.asarray(im.getchannel("A"), float) * lip).astype("uint8")))
    out.alpha_composite(top)
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    idle, wave, run_2, d1, d2 = (load(n) for n in ("idle", "wave_1", "run_2", "dig_1", "dig_2"))
    front = {"idle": idle, "blink": blink(idle), "wave_1": wave, "wave_2": wave_2(wave), "wave_blink": blink(wave)}
    side = {
        "run_1": load("run_1"), "run_2": run_2, "run_3": gathered(load("run_3")),
        "dig_1": dig(d1, 60, 0), "dig_2": dig(d1, 25, 26), "dig_3": dig(d2, 0, 34), "dig_4": dig(d2, 0, 10),
        "fetch": with_note(load("dig_3")), "sleep": load("sleep"),
    }
    b = bbox(idle)
    k = BASE_HEIGHT / (b[3] - b[1])
    for name, im in front.items():  # wspólny kadr, żeby głowa nie drgała
        im = im.resize((round(im.width * k),) * 2, Image.LANCZOS)
        frame = Image.new("RGBA", (SIZE, SIZE))
        frame.paste(im, ((SIZE - im.width) // 2, round(SIZE - b[3] * k)))
        frame.save(OUT / f"{name}.png", optimize=True)
    # widoki z boku narysowano w jednej skali
    k = SIZE / max(bbox(im)[2] - bbox(im)[0] for im in side.values())
    for name, im in side.items():
        group = [bbox(v) for n, v in side.items() if n[:3] == name[:3]]
        x0, x1 = min(v[0] for v in group), max(v[2] for v in group)
        # w biegu łapki zawsze na ziemi; przy kopaniu poziom łapek z pierwotnego rysunku
        bottom = bbox(d1)[3] if name[:3] == "dig" or name == "fetch" else bbox(im)[3]
        if name == "fetch":
            x0, x1 = bbox(d1)[0], bbox(d1)[2]
        if name[:3] == "dig":
            x0, x1 = bbox(d1)[0], bbox(d1)[2]
            at = (SIZE / 2 + (PAW_X - (x0 + x1) / 2) * k) / SIZE
        big = im.resize((round(im.width * k),) * 2, Image.LANCZOS)
        frame = Image.new("RGBA", (SIZE, SIZE))
        frame.paste(big, (round(SIZE / 2 - (x0 + x1) / 2 * k), round(SIZE - bottom * k)))
        frame.save(OUT / f"{name}.png", optimize=True)
    (OUT / "sprites.json").write_text(json.dumps([*front, *side]), encoding="utf-8")
    print("DIG_AT = %.3f" % at, "skala", round(k, 3))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
