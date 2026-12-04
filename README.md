# 🐾 DeskCat

A cute, free-roaming desktop pet cat for **Windows & macOS**. It wanders your
desktop, naps, plays, gets hungry, and reacts to you — pet it, drag it, feed it.
Built with Electron; the desktop stays fully usable (the cat is click-through
everywhere except on its own body).

DeskCat follows the system’s preferred languages and supports English and
Simplified Chinese. [简体中文说明](开发文档.md#简体中文界面)

<p align="center">
  <img src="docs/demo.gif" alt="DeskCat — a cat wandering the desktop" width="600">
</p>

## 🎬 Demo (full video)

<video src="https://github.com/coglabss/deskcat/raw/main/docs/demo.mp4" controls muted loop width="640">
  Your browser can't play this video —
  <a href="https://github.com/coglabss/deskcat/raw/main/docs/demo.mp4">download / view the demo here</a>.
</video>

## ⬇️ Download for Windows (no setup, no coding)

Just want the cat? Grab the ready-to-run build — **art and sounds are baked in**:

1. Go to the **[Releases page](https://github.com/coglabss/deskcat/releases/latest)**.
2. Download **`DeskCat-Windows-x64.zip`**.
3. Right-click the zip → **Extract All…**
4. Open the extracted folder and double-click **`DeskCat.exe`**. 🐈‍⬛

That's it — the cat starts wandering. Quit/feed/sleep from its **tray icon**
(bottom-right of the taskbar; click `^` to show hidden icons).

> First launch, Windows SmartScreen may show "Windows protected your PC" because
> the app isn't code-signed. Click **More info → Run anyway** (it's the build
> from this repo). To start the cat automatically at login: tray → *Start with system*.

_On macOS or want to tinker with the code? Use the [Quick start](#-quick-start) below._

## ✨ Features

- Free-roaming cat that walks, sits, naps, and plays on top of your desktop
- Moods that drift over time: **hungry, sleepy, tired, playful, content**
- Real cat sounds tied to mood + interaction (with anti-spam cooldowns)
- Interactions: **click to pet** (❤️), **double-click to play** (🧶), **drag** to move
- System-tray menu: **Feed** 🍖, **Sleep** 💤, **Play**, **Mute**, **Start with system**, **Quit**
- Cute floating effects: hearts when petted, food when fed, Zzz while asleep
- Transparent, always-on-top, click-through overlay — doesn't block your work
- Launches at login (optional)

## 🚀 Quick start

**Prerequisites:** [Node.js 18+](https://nodejs.org) and [Git](https://git-scm.com).

```bash
git clone https://github.com/coglabss/deskcat.git
cd deskcat
npm install
npm start
```

The cat appears immediately. Until you add art (next section) it shows a small
**orange placeholder block** and stays silent — that's expected, not a bug.

## 🎨 Add the art & sounds (one-time)

Until you add art, the app shows an orange placeholder block and stays silent —
that's normal. There are two ways to get the real cat. **Option A is the fastest.**

### ✅ Option A — Use the bundled asset packs (recommended)

This repo ships ready-to-use zips in [`bundled-assets/`](bundled-assets). Just
unzip each one into the matching folder:

1. **`bundled-assets/cat-art.zip` → `assets/cats/`**
   It contains `cat.png`. Extract it so the file lands at `assets/cats/cat.png`.
2. **`bundled-assets/cat-sounds.zip` → `assets/sounds/`**
   It contains the 6 sound files. Extract them so they land directly in
   `assets/sounds/` (e.g. `assets/sounds/meow.mp3`).

**How to unzip:**

- **Windows (PowerShell)** — from the project folder:
  ```powershell
  Expand-Archive -Force bundled-assets\cat-art.zip    assets\cats
  Expand-Archive -Force bundled-assets\cat-sounds.zip assets\sounds
  ```
  (Or right-click each zip → **Extract All…** → choose the matching `assets\…` folder.)

- **macOS / Linux** — from the project folder:
  ```bash
  unzip -o bundled-assets/cat-art.zip    -d assets/cats
  unzip -o bundled-assets/cat-sounds.zip -d assets/sounds
  ```

Then run `npm start` again — your cat comes to life. ✅

> Asset credits & licenses: see [`bundled-assets/CREDITS.txt`](bundled-assets/CREDITS.txt).
> The bundled sprite is from the "Cat Pack" by **octopusinkus**; the sounds are
> CC0 / royalty-free. These assets belong to their creators — the MIT license
> covers the **code** only.

### 🔄 Option B — Bring your own assets

Prefer a different cat or sounds? Drop your own files in using these names:

- **Sprite:** `assets/cats/cat.png` — the default mapping in
  `src/renderer/sprite-config.js` expects a **12×9 grid of 32×32 frames** (the
  octopusinkus Cat Pack layout). For a different sheet, adjust the `row`/`col`/
  `frames` values there.
- **Sounds:** in `assets/sounds/`, named `meow.mp3`, `beg.mp3`, `purr.mp3`,
  `snore.mp3`, `chirp.mp3`, `grumpy.mp3`.

| Sound file | When it plays |
|------------|---------------|
| `meow.mp3`  | occasional ambient meow |
| `beg.mp3`   | hungry (begging for food) |
| `purr.mp3`  | when you pet it |
| `snore.mp3` | while sleeping |
| `chirp.mp3` | eating / playing |
| `grumpy.mp3`| petted while sleepy/tired |

Missing files simply fall back to the placeholder / silence — the app never
crashes over a missing asset.

## 🎮 Controls

| Action | Result |
|--------|--------|
| Single-click the cat | pet it (purr + ❤️) |
| Double-click the cat | play (yarn 🧶) |
| Click, drag, and release | move the cat, then watch it drop and bounce |
| Right-click the cat | Feed · Sleep · Play · View status · Chase mode · Appearance · Reminders · Desktop features |
| **Open the tray or menu bar icon** | All cat actions · Mute · Start at login · Quit |

Choose **Follow cursor** or **Laser pointer** under **Chase mode** to start a
chase. **View status** shows hunger, energy, and happiness. DeskCat saves those
values between launches and adjusts them for time away.

**Appearance** offers three coats, three sizes (48 / 64 / 96 px), and a custom
name. **Import sprite sheet** adds a 384 × 288 PNG with the default 12 × 9
layout of 32 × 32 frames. Imported sheets and appearance choices are kept
between launches.

**Reminders** starts a 25-minute Pomodoro followed by a 5-minute break. View
the countdown in **View status**, or pause, resume, or cancel from the menu.
Enable stand-up reminders after 50 minutes of continuous computer activity or
water reminders every 60 minutes. The cat runs to the center and shows a
message when a reminder is due.

**Desktop features** can be enabled independently.

- **Perch on active window** follows the top edge of an active window on the
  cat’s display. The cat can walk, sleep, or land on the edge after a drop.
- **Input rhythm** animates keyboard and mouse presses using timing and counts.
  On macOS, grant the packaged app access under **System Settings → Privacy &amp;
  Security → Input Monitoring**, then reopen DeskCat and enable the feature.
- **System status and nudges** adds CPU, memory, and battery readings to
  **View status**. The cat yawns on low battery, sweats under sustained load,
  and shows a bedtime bubble after 15 minutes of activity between 11 p.m. and
  6 a.m.

The tray icon lives in the notification area (Windows: bottom-right by the
clock — click the `^` to show hidden icons; macOS: the menu bar, top-right).
On macOS, the packaged app's menu bar icon has the **Start at login** switch.

## 📦 Build a standalone app

```bash
npm run dist
```

Builds for **your current OS** into `dist/`:
- Windows → `dist/DeskCat-win32-x64/DeskCat.exe`
- macOS → `dist/DeskCat-darwin-<arch>/DeskCat.app`

See [the macOS build instructions](开发文档.md#安装打包与发布) for architecture
and signing details.

Double-click to run; the folder is self-contained and portable. (We use
[`@electron/packager`](https://github.com/electron/packager), which needs no
admin rights. A one-click Windows installer via `electron-builder` is possible
but requires Developer Mode/admin to unpack its signing tools.)

## ⚙️ Customize

- **Animations** — `src/renderer/sprite-config.js` (`row`, `col`, `frames`, `fps` per clip)
- **Sounds** — replace files in `assets/sounds/`; volume in `src/renderer/loop.js` (`makeBrowserAudio(0.7)`)
- **Personality** — tuning constants in `src/renderer/mood-model.js`
- **Ambient meow frequency** — the `Math.random() < 0.04` check in `src/renderer/loop.js`

## 🧪 Tests

```bash
npm test
```

Jest covers the mood model, behavior, animation, movement, input handling,
desktop features, and reminder scheduling.

## 🧠 How it works

- **Main process** (`src/main/`): transparent always-on-top overlay window,
  mouse click-through toggling, system tray, autostart, single-instance lock.
- **Renderer** (`src/renderer/`): a tiny engine — `MoodModel` → `BehaviorController`
  → `Mover` / `AnimationPlayer` / `AudioManager` → canvas, driven by a rAF loop.

The full design spec and implementation plan live in `docs/superpowers/`.

## 💻 Platform support

- **Windows 10/11** — ✅ fully supported
- **macOS** — Apple Silicon and Intel builds, with Input Monitoring permission for Input rhythm.
- **Linux** — may work, but transparency & always-on-top depend on your
  compositor (untested).

## 🙏 Credits

- **Code:** MIT (see [LICENSE](LICENSE)).
- **Cat sprite:** "Cat Pack" by **[octopusinkus](https://octopusinkus.itch.io/cat-pack)**
  — bundled in `bundled-assets/` for convenience; all rights belong to the artist.
- **Sounds:** CC0 / royalty-free clips from Pixabay / Freesound.
- Full asset attribution: [`bundled-assets/CREDITS.txt`](bundled-assets/CREDITS.txt).

The MIT license applies to the **source code only**; bundled assets remain under
their creators' terms.

## 📄 License

MIT — see [LICENSE](LICENSE).

---

Contributions welcome! Open an issue or PR. 🐈‍⬛
