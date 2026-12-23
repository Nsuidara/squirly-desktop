# Squirly Desktop 🐿️

A squirrel that runs along your Windows taskbar and keeps an eye on your deadlines. When a task is due, it climbs up to the sticky note on your desktop, grabs it and waves it until you respond.

> **Made for fun and as an experiment.** Use it at your own risk, with no warranty or support.

The app interface is currently in Polish only.

![The squirrel runs, climbs up to a sticky note and waves it as a reminder](docs/karteczka.gif)

![The squirrel runs around, gets picked up, drops back onto the taskbar and falls asleep](docs/zycie.gif)

Prefer a dog? The puppy doesn't climb, it digs the notes up instead:

![The puppy digs a hole, pulls the sticky note out and waves it](docs/piesek.gif)

## Download

Get the Windows (64-bit) installer from the [latest release](https://github.com/Nsuidara/squirly-desktop/releases/latest). It is not digitally signed, so Windows may show a SmartScreen warning.

## Features

- **Tasks and sticky notes** – with or without a due time. Place the notes anywhere on your desktop.
- **Characters** – a squirrel or a puppy, selectable in the menu and settings.
- **Reminders** – with a speech bubble, a sound (can be turned off) and a 10-minute snooze.
- **Stays out of the way** – clicks next to the character go to the windows underneath.
- **Monitors** – runs on the primary monitor, a chosen one or all of them. It only climbs or digs for notes on monitors it is allowed to use; notes from other monitors go straight into its paw.
- **Google Calendar** – through the secret iCal address, read-only, refreshed every 10 minutes. All-day events are listed but have no reminders.
- **Work timer** – off by default. Counts today's time at the computer and pauses after 10 seconds without mouse or keyboard input (adjustable). You can also pause, start and reset it yourself.
- **Phone notifications** – off by default, through the free [ntfy](https://ntfy.sh) app. When enabled, titles and times pass through the public ntfy.sh server, and your computer has to be on.

## Controls

| Action | Result |
| --- | --- |
| Double-click the character | new task |
| Right-click | menu: tasks, character, timer, monitor, quit |
| Hold the left button | carry the character; let go up high and it falls back to the taskbar |
| Hover | timer buttons, if the timer is on |
| Click the tray icon | task list, calendar and settings |

Your data stays on your computer in `%APPDATA%\Wiewiorka\dane.json`. The calendar address is stored there encrypted.

## Development

Built with Electron, no UI framework. Requires Node.js 22.

| Command | What it does |
| --- | --- |
| `npm install` | installs dependencies |
| `npm start` | runs the app |
| `npm test` | runs the logic tests |
| `npm run build` | builds the installer into `dist/` and removes older ones |
| `npm run grafiki` | processes the artwork in `grafiki/surowe/` and `grafiki/pies/surowe/` (requires Python, Pillow and NumPy) |

Pushing a `vX.Y.Z` tag that matches the version in `package.json` builds the installer and publishes a release.

## License

[MIT](LICENSE). The artwork was generated with Gemini, and some frames were derived from it with scripts; the prompts are in [grafiki/PROMPTY.md](grafiki/PROMPTY.md) and [grafiki/pies/PROMPTY.md](grafiki/pies/PROMPTY.md) (instructions in Polish). Dependencies have their own licenses, including ical.js (MPL-2.0) and Electron (MIT).
