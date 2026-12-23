# Prompty do Gemini

1. Do **każdego** promptu dołącz obrazek `grafiki/bazowa.webp` jako wzór postaci.
2. Generuj jedną pozę na raz, format kwadratowy. Najlepiej wszystko w jednej rozmowie, wtedy postać jest spójniejsza.
3. Zapisz wynik w `grafiki/surowe/` pod podaną nazwą (`.png`, `.jpg` lub `.webp`).
4. Uruchom `npm run grafiki`. Skrypt usunie różowe tło i wyrówna wielkość. Potem `npm start`.

Możesz dodawać pozy stopniowo. Czego brakuje, to aplikacja zastępuje prostą animacją.
Kolejność według efektu: bieg, wspinanie, machanie, reszta.

## Wspólny początek (wklej przed każdym promptem)

> Use the attached image as the exact character reference: same small black squirrel, same proportions, face, fur shading, thick dark outline, grey headset with glowing cyan ring and microphone, grey belt with glowing cyan buckle. Same 2D cartoon style and line weight. One character only, full body including the whole tail visible, centered, nothing cropped. Background must be one perfectly flat solid magenta colour #FF00FF: no gradient, no shadow on the ground, no glow or magenta light on the character, no text, no border. Square image. Pose:

## Bieg (4 klatki, widok z boku, pyszczek w LEWO)

**run_1**
> Strict side view, running to the LEFT, gallop frame 1 of 4: body fully stretched, front paws reaching forward, hind legs extended far back, all feet off the ground, tail streaming behind to the right.

**run_2**
> Same side view, same size and direction as the previous image, gallop frame 2 of 4: front paws touching the ground under the chest, hind legs starting to swing forward, back slightly arched, tail slightly raised.

**run_3**
> Same side view, same size and direction as the previous image, gallop frame 3 of 4: body bunched up and compact, hind legs pulled forward past the front paws, back strongly arched, tail curved up.

**run_4** (opcjonalna: bez niej aplikacja używa w tym miejscu klatki 2; dołącz jako wzór `surowe/run_3.png`)
> Edit the attached image: keep the head, headset, belt, size and position exactly the same. Change only the legs, back and tail. Take-off pose: both hind feet still on the ground directly under the hips and pushing off with bent knees, chest rising, both front paws lifted off the ground and tucked under the chest. NOT stretched out, NOT flying. Tail halfway down.

## Wspinanie po linie

Gotowe: `python tools/wspinaczka.py` robi 8 klatek z jednego rysunku `grafiki/wspinaczka.png`, poruszając łapkami. Nie trzeba nic generować.

## Machanie karteczką (2 klatki)

**wave_1**
> Standing upright on hind legs, facing the viewer, excited open-mouth smile, holding a blank pale yellow sticky note high above the head with the paw on the LEFT side of the image, note tilted to the left. The other paw points at the note. The note has no text.

**wave_2** i **blink** – nie trzeba generować. Gemini powtarzało tu ten sam obrazek, więc robi je skrypt `python tools/warianty.py` z `wave_1` i `wave_blink`.

**wave_blink** (dołącz jako wzór `surowe/wave_1.webp`)
> Identical to the attached image, but with both eyes closed in a happy blink.

## Odpoczynek

**sleep**
> Curled up asleep on the ground, facing LEFT, eyes closed, peaceful smile, wrapped in the big fluffy tail like a blanket.
