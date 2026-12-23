# Squirly Desktop 🐿️

Wiewiórka, która biega po pasku zadań Windows i pilnuje Twoich terminów. Gdy zbliża się pora, wspina się po karteczkę na pulpicie i macha nią, dopóki nie zareagujesz.

> **Projekt dla zabawy i testu.** Używaj na własną odpowiedzialność, bez gwarancji i wsparcia.

*A desktop squirrel for Windows that runs along your taskbar and fetches sticky notes when a task is due. Made for fun and as an experiment. The interface is in Polish. MIT license.*

![Wiewiórka biegnie, wspina się po karteczkę i macha nią przy przypomnieniu](docs/karteczka.gif)

![Wiewiórka biega, daje się przenieść, spada na pasek i zasypia](docs/zycie.gif)

Zamiast wiewiórki może biegać piesek. On nie wspina się po karteczki, tylko je wykopuje:

![Piesek kopie dołek, wyciąga z niego karteczkę i macha nią](docs/piesek.gif)

## Pobieranie

Instalator dla Windows (64-bit) jest w [najnowszym wydaniu](https://github.com/Nsuidara/squirly-desktop/releases/latest). Nie jest podpisany cyfrowo, więc Windows może pokazać ostrzeżenie SmartScreen.

## Co potrafi

- **Zadania i karteczki** – z terminem lub bez. Karteczki układasz na pulpicie, gdzie chcesz.
- **Postacie** – wiewiórka albo piesek, do wyboru w menu i ustawieniach.
- **Przypomnienia** – z dymkiem, dźwiękiem (można wyłączyć) i odłożeniem o 10 minut.
- **Nie przeszkadza** – kliknięcia obok wiewiórki trafiają do okien pod spodem.
- **Monitory** – biega po głównym, wybranym albo po wszystkich. Po karteczkę wspina się tylko tam, gdzie wolno jej biegać; z innego monitora dostaje ją od razu do łapki.
- **Kalendarz Google** – przez tajny adres iCal, tylko do odczytu, odświeżany co 10 minut. Wydarzenia całodniowe są na liście, ale bez przypomnień.
- **Stoper pracy** – domyślnie wyłączony. Liczy dzisiejszy czas przy komputerze, staje po 10 s bez myszy i klawiatury (czas do zmiany). Można go też ręcznie zatrzymać, uruchomić i wyzerować.
- **Powiadomienia na telefon** – domyślnie wyłączone, przez darmową aplikację [ntfy](https://ntfy.sh). Tytuły i godziny przechodzą wtedy przez publiczny serwer ntfy.sh, a komputer musi być włączony.

## Obsługa

| Gest | Działanie |
| --- | --- |
| Dwuklik w wiewiórkę | nowe zadanie |
| Prawy przycisk | menu: zadania, postać, stoper, monitor, zakończenie |
| Przytrzymanie lewego przycisku | przenoszenie; puszczona wysoko spada na pasek |
| Najechanie | przyciski stopera, jeśli jest włączony |
| Klik w ikonę obok zegara | lista zadań, kalendarz i ustawienia |

Dane zostają na komputerze, w `%APPDATA%\Wiewiorka\dane.json`. Adres kalendarza jest tam zaszyfrowany.

## Dla programistów

Electron, bez frameworków. Potrzebny Node.js 22.

| Polecenie | Co robi |
| --- | --- |
| `npm install` | pobiera zależności |
| `npm start` | uruchamia aplikację |
| `npm test` | testy logiki |
| `npm run build` | tworzy instalator w `dist/` i usuwa starsze wersje |
| `npm run grafiki` | przetwarza grafiki z `grafiki/surowe/` i `grafiki/pies/surowe/` (wymaga Pythona, Pillow i NumPy) |

Wysłanie tagu `vX.Y.Z`, zgodnego z wersją w `package.json`, buduje instalator i publikuje wydanie.

## Licencja

[MIT](LICENSE). Grafiki wygenerowano w Gemini, a część klatek powstała z nich skryptami; prompty są w [grafiki/PROMPTY.md](grafiki/PROMPTY.md) i [grafiki/pies/PROMPTY.md](grafiki/pies/PROMPTY.md). Zależności mają własne licencje, m.in. ical.js (MPL-2.0) i Electron (MIT).
