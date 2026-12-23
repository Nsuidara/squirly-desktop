"""Robi z jednego rysunku (grafiki/wspinaczka.png) 8 klatek wspinania z ruchomymi łapkami.

Łapki poruszają się na krzyż: przednia bliższa z tylną dalszą i odwrotnie.
Potem `npm run grafiki`; wypisane ROPE_AT i STRIDE wpisz w src/pet.js, jeśli się zmieniły.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from przygotuj_grafiki import BASE, BASE_HEIGHT, RAW, ROOT, SIZE, area, bbox, key_out, trim

N, ARM, LEG = 8, 45, 34  # liczba klatek i wychylenia łapek w pikselach rysunku
ROPE_X = 386
# dalsza przednia łapka, na lewo od konturu pyszczka
FAR_ARM = [(360, 120), (404, 122), (424, 180), (433, 196), (427, 206), (422, 216), (421, 236), (423, 262), (428, 290),
           (440, 318), (456, 340), (455, 350), (442, 358), (432, 354), (400, 300), (385, 215), (360, 190)]


def ramp(v, a, b):  # 0 przy a, 1 przy b, gładko
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def warp(px, dy):  # przesuwa treść o dy w dół; px z przemnożoną alfą
    h, w = dy.shape
    yy, xx = np.mgrid[0:h, 0:w]
    src = np.clip(yy - dy, 0, h - 1.001)
    y0 = src.astype(int)
    f = (src - y0)[..., None]
    return px[y0, xx] * (1 - f) + px[y0 + 1, xx] * f


def main():
    im = key_out(Image.open(ROOT / "grafiki" / "wspinaczka.png"))
    mask = Image.new("L", im.size)
    ImageDraw.Draw(mask).polygon(FAR_ARM, fill=255)
    m = np.asarray(mask.filter(ImageFilter.GaussianBlur(.7)), float)[..., None] / 255
    px = np.asarray(im, float) / 255
    px[..., :3] *= px[..., 3:]
    far, body = px * m, px * (1 - m)
    yy, xx = np.mgrid[0:im.height, 0:im.width].astype(float)
    near_arm = ramp(xx, 500, 405) * ramp(yy, 318, 350) * ramp(yy, 565, 470)
    near_leg = ramp(xx, 455, 395) * ramp(yy, 500, 565) * ramp(yy, 720, 640)
    far_leg = ramp(yy, 650, 745) * ramp(xx, 535, 490) * ramp(yy, 860, 800)
    frames = []
    for i in range(N):
        t = i / N
        wave = 4 * abs(t - .5) - 1  # trójkąt 1 → -1 → 1: chwyt i sięganie w stałym tempie
        front = warp(body, -wave * (ARM * near_arm - LEG * near_leg + LEG * far_leg))
        down = ARM + wave * ARM
        # opuszczana łapka wsuwa się lekko za pyszczek, żeby nie było szpary
        back = np.roll(warp(far, np.full(xx.shape, down)), round(14 * min(1, down / 30)), axis=1)
        out = front + back * (1 - front[..., 3:])
        a = out[..., 3:]
        out[..., :3] = np.divide(out[..., :3], a, out=np.zeros_like(out[..., :3]), where=a > 0)
        frame = Image.fromarray((np.clip(out, 0, 1) * 255).round().astype("uint8"), "RGBA")
        frame.save(RAW / f"climb_{i + 1}.png")
        frames.append(frame)
    # te same przeliczenia co w przygotuj_grafiki, żeby lina trafiała w łapki
    b = [bbox(f) for f in frames]
    x0, y0, x1, y1 = min(v[0] for v in b), min(v[1] for v in b), max(v[2] for v in b), max(v[3] for v in b)
    base = trim(key_out(Image.open(BASE)))
    target = area(base) * (BASE_HEIGHT / base.height) ** 2
    k = min((target / (sum(map(area, frames)) / N)) ** .5, SIZE / (x1 - x0), SIZE / (y1 - y0))
    print("ROPE_AT = %.3f" % (((SIZE - round((x1 - x0) * k)) // 2 + (ROPE_X - x0) * k) / SIZE))
    print("STRIDE = %.3f" % (4 * ARM * k / SIZE))


if __name__ == "__main__":
    main()
