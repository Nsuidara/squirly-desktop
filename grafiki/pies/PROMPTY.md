# Prompty do Gemini: piesek

1. Wzorem postaci jest `surowe/idle.webp`. Dołączaj do każdego promptu tylko ten obrazek.
2. Generuj najlepiej w jednej rozmowie.
3. Jedna poza na raz, format kwadratowy. Zapisuj w `grafiki/pies/surowe/` pod podaną nazwą.

Komplet jest gotowy. Karteczkę w pysku (`dig_3`), drugą klatkę machania, mruganie i skulony bieg dorabia `tools/pies.py`. Dołek i lecącą ziemię rysuje aplikacja, więc na grafikach ma ich nie być.

## Wspólny początek (wklej przed każdym promptem)

> Use the attached image as the exact character reference: same small black and tan puppy with a cream chest, folded ears, big brown eyes, same proportions, fur shading and thick dark outline, grey headset with glowing cyan ring and microphone, dark belt with glowing cyan buckle. Same 2D cartoon style and line weight. One character only, full body including the whole tail visible, centered, nothing cropped, same character size as in the reference. Background must be one perfectly flat solid magenta colour #FF00FF: no gradient, no shadow, no ground, no glow or magenta light on the character, no text, no border. Square image. Pose:

## idle

> Same sitting three-quarter view as the reference, facing slightly LEFT, both front paws resting down in front of the body, mouth closed in a gentle smile, eyes open. No sticky note, nothing in the paws.

## wave_1 (powtórka w kolorach z idle)

> Same sitting three-quarter view as the reference, exactly the same fur colours and black markings as the reference. One front paw raised high on the LEFT side of the image, holding up one blank yellow square sticky note, the other front paw resting down. Excited open-mouth smile, eyes open.

## Bieg (widok z boku, pyszczek w LEWO)

**run_1**
> Strict side view, running on four legs to the LEFT, body fully stretched: front legs reaching far forward, hind legs extended far back, ears and tail streaming to the right. No sticky note.

**run_2**
> Strict side view, running on four legs to the LEFT, landing: front paws on the ground directly under the chest, hind legs swinging forward under the belly, back slightly arched. No sticky note. Legs must be clearly different from the stretched frame.

**run_3**
> Strict side view, running on four legs to the LEFT, body fully gathered: back strongly arched, all four paws bunched close together under the belly, hind paws ahead of the front paws. No sticky note. Legs must be clearly different from the previous frames.

## Kopanie (widok z boku, pyszczek w LEWO)

**dig_1**
> Strict side view facing LEFT, digging: chest and head low, nose pointing down, rear end up in the air, tail raised. The near front paw reaches far forward and down, the far front paw is pulled back under the chest. Hind legs stand firmly. No soil, no hole, no sticky note.

**dig_2**
> Exactly the same digging pose, view, body and head position as the previous image, only the front paws are swapped: the near front paw is pulled back under the chest, the far front paw reaches far forward and down. No soil, no hole, no sticky note.

**dig_3**
> Strict side view facing LEFT, standing on four legs, head raised proudly, holding one blank yellow square sticky note in the mouth by its edge, happy eyes, tail up. No soil, no hole.

## sleep

> Curled up asleep in a ball on its side, head resting on the front paws on the LEFT, tail wrapped around the body, eyes closed, peaceful smile. No letters, no sticky note.
