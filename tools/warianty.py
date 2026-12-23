"""Robi z gotowych grafik klatki, których Gemini nie narysowało:

wave_2 = wave_1 z karteczką przechyloną w drugą stronę
blink  = poza bazowa z zamkniętymi oczami przeniesionymi z wave_blink
Uruchamiaj tylko po podmianie wave_1 lub wave_blink, potem `npm run grafiki`.
"""
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageStat
from przygotuj_grafiki import BASE, RAW, key_out

NOTE = [(66, 184), (252, 150), (292, 332), (106, 376)]  # obrys karteczki na wave_1
GRIP, ANGLE = (222, 345), 22
EYES = [(282, 318, 372, 424), (462, 318, 592, 432)]     # oczy na wave_blink


def wave():
    im = key_out(Image.open(RAW / "wave_1.webp"))
    r, g, b, a = im.split()
    # karteczka i jej obwódka są żółtawe (G wyraźnie nad B), futro jest szare
    yellow = ImageChops.subtract(g, b).point(lambda v: 255 if v > 22 else 0)
    zone = Image.new("L", im.size)
    ImageDraw.Draw(zone).polygon(NOTE, fill=255)
    mask = ImageChops.multiply(yellow, zone).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(3))
    # łapka zostaje: ciemne piksele przy chwycie
    dark = im.convert("L").point(lambda v: 255 if v < 75 else 0)
    hand = Image.new("L", im.size)
    ImageDraw.Draw(hand).rectangle((165, 308, 262, 400), fill=255)
    mask = ImageChops.subtract(ImageChops.multiply(mask, zone), ImageChops.multiply(dark, hand))
    border = Image.new("L", im.size)  # cienka obwódka z dala od łapki
    ImageDraw.Draw(border).polygon(NOTE, fill=255)
    mask = ImageChops.lighter(mask, ImageChops.subtract(border, hand))

    # pełna karteczka: okolica kciuka zamalowana od nowa, całość obrócona wokół chwytu
    near = Image.new("L", im.size)
    ImageDraw.Draw(near).rectangle((180, 296, 268, 400), fill=255)
    note = Image.new("RGBA", im.size)
    d = ImageDraw.Draw(note)
    d.polygon([(170, 290), (272, 290), (278, 332), (170, 354)], fill=im.getpixel((150, 300)))
    d.line([(170, 354), (278, 332)], fill=(112, 92, 60, 255), width=3)
    old = Image.new("RGBA", im.size)
    old.paste(im, (0, 0), ImageChops.multiply(ImageChops.subtract(mask, near), a))
    note.alpha_composite(old)
    turned = note.rotate(-ANGLE, Image.BICUBIC, center=GRIP)

    body = im.copy()
    # z dala od łapki usuwamy też resztki obwódki tuż za obrysem
    wide = ImageChops.subtract(border.filter(ImageFilter.MaxFilter(9)), hand)
    cut = ImageChops.lighter(mask, wide).filter(ImageFilter.GaussianBlur(.6))
    body.putalpha(ImageChops.subtract(a, cut))
    # łapka była ucięta krawędzią karteczki, domykamy ją konturem
    ImageDraw.Draw(body).line([(171, 362), (190, 358), (213, 353)], fill=(18, 17, 16, 255), width=5, joint="curve")
    turned.alpha_composite(body)
    turned.save(RAW / "wave_2.png")


def blink():
    base = Image.open(BASE).convert("RGBA")
    src = key_out(Image.open(RAW / "wave_blink.webp"))
    # dopasowanie po nosie: jedyny element identyczny na obu rysunkach
    nose = src.convert("L").crop((372, 418, 432, 456))
    g = base.convert("L")
    dx, dy = min(((x, y) for x in range(-30, 31) for y in range(-20, 21)), key=lambda o: ImageStat.Stat(
        ImageChops.difference(nose, g.crop((372 + o[0], 418 + o[1], 432 + o[0], 456 + o[1])))).sum[0])
    print("przesunięcie głowy:", dx, dy)
    mask = Image.new("L", src.size)
    for box in EYES:
        ImageDraw.Draw(mask).ellipse(box, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(5))
    layer = ImageChops.offset(src, dx, dy)
    mask = ImageChops.multiply(ImageChops.offset(mask, dx, dy), base.getchannel("A"))
    out = Image.composite(layer, base, mask)
    out.putalpha(base.getchannel("A"))
    out.save(RAW / "blink.png")


if __name__ == "__main__":
    wave()
    blink()
