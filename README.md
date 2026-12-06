# 🐾 DeskCat

DeskCat 是一只 Windows / macOS 桌面猫。本项目参加「协同码力实践挑战」赛道二，在原桌宠上增加了可保存的养成状态、专注提醒和桌面联动。猫咪以外的区域允许鼠标穿透，学习和工作时仍能点击下方应用。

[参赛仓库](https://github.com/mannerth/deskcat) · [开发文档](开发文档.md) · [功能验收步骤](开发文档.md#参赛验收) · [演示录制稿](docs/参赛演示稿.md)

## 上游来源与增量贡献

上游是 Ashok Kumar 的 [coglabss/deskcat](https://github.com/coglabss/deskcat)，源码采用 MIT 许可证。本项目以 [`b571847`（2026-06-14）](https://github.com/coglabss/deskcat/tree/b5718472223bdb23d01abf92dae7bbd8d7de39b1) 为对照基线。上游已具备漫游、抚摸、逗玩、拖拽、初始心情模型、音效和托盘菜单。[上游演示视频](https://github.com/coglabss/deskcat/blob/b5718472223bdb23d01abf92dae7bbd8d7de39b1/docs/demo.mp4) 展示的是这一版。

| 本项目的增量 | 如何验证 |
| --- | --- |
| 交互与持久化。新增状态气泡、饥饿等数值存档和离线变化、追逐模式及拖放落地回弹 | 对比喂食前后饥饿度，再退出并重开，观察状态恢复 |
| 外观与提醒。新增改名、换色、尺寸、精灵表导入、番茄钟及起身和喝水提醒 | 改名后重开应用。开始、暂停、继续和取消同一轮专注 |
| 桌面联动。新增窗沿停靠、输入节拍、静默休眠与 CPU、内存、电量提示 | 切换前台窗口，观察停靠。进入静默睡眠后直接点击唤醒 |
| 跨平台与可用性。完善 macOS 输入权限、登录项与多屏适配，加入简体中文界面，整理菜单和设置面板 | 切换设置，在菜单栏和设置页核对同一个计时状态 |

[功能主提交 `5a70698`](https://github.com/mannerth/deskcat/commit/5a70698efa8c4f2cb4e02b97f226397fe48d6dff) · [macOS 与本地化提交 `1d62b1b`](https://github.com/mannerth/deskcat/commit/1d62b1bdb93e9059b8120540b67232799af65529)。在完整 Git 仓库运行 `git log --oneline b571847..HEAD` 可查看后续提交。

## 运行环境与启动

建议使用 Node.js 22 和 npm 10。Windows 使用 x64 Node.js。macOS 的 Node.js 架构与目标一致，Apple Silicon 用 arm64，Intel 用 x64。首次安装需要下载 npm 依赖及 Electron 运行时。

从[参赛仓库](https://github.com/mannerth/deskcat)获取源码，或解压参赛源码包。在包含 `package.json` 的目录执行对应命令。

**macOS 终端**

```sh
npm ci --include=dev --include=optional
npm start
```

**Windows PowerShell**

```powershell
npm.cmd ci --include=dev --include=optional
npm.cmd start
```

从屏幕右上角的 macOS 菜单栏或 Windows 通知区域打开 DeskCat。先点「查看状态」，再点「喂食」，可看到食物特效和饥饿度下降。完整的重启存档与番茄钟验收见 [开发文档](开发文档.md#参赛验收)。

### 素材与无素材运行

参赛源码包直接用 Canvas 绘制内置小猫，可验证喂食、休眠、设置、保存及番茄钟。缺少音效文件时使用静音表现。

本地需要自定义外观时，可通过设置导入有权使用的 384 × 288 PNG 精灵表，布局为 12 列 × 9 行，每帧 32 × 32。也可将有权使用的 PNG 放到 `assets/cats/cat.png`。可选音效放在 `assets/sounds/`，支持 `meow.mp3`、`beg.mp3`、`purr.mp3`、`snore.mp3`、`chirp.mp3`、`grumpy.mp3`。素材的使用与分发条件见[第三方资源与许可证](#第三方资源与许可证)。

## 🎮 Controls

| Action | Result |
|--------|--------|
| Single-click the cat | pet it (purr + ❤️) |
| Double-click the cat | play (yarn 🧶) |
| Click, drag, and release | move the cat, then watch it drop and bounce |
| Right-click the cat | Feed · Play · Sleep · View status · Settings |
| **Open the tray or menu bar icon** | Cat actions · Keep status visible · Pomodoro · Desktop features · Mute · Start at login · Settings · Quit |

Choose **Follow cursor** or **Laser pointer** under **Settings → Desktop → Chase mode**
to start a chase. **View status** shows hunger, energy, and happiness. DeskCat saves those
values between launches and adjusts them for time away.

**Settings → Cat** offers three coats, three sizes (48 / 64 / 96 px), and a custom
name. **Import sprite sheet** adds a 384 × 288 PNG with the default 12 × 9
layout of 32 × 32 frames. Imported sheets and appearance choices are kept
between launches.

**Settings** opens from the menu bar, tray, or the cat’s right-click menu. It
brings appearance, volume, display, and the desktop feature and reminder switches
into one window that follows the normal application window order. DeskCat remembers the selected display and uses the primary one
while that display is disconnected. The cat and effects render at the monitor’s
pixel density while keeping their logical size.

Start a 25-minute Pomodoro from the tray or **Settings → Reminders**. A 5-minute
break follows. Both entry points show the countdown and let you pause, resume,
or cancel. You can also see the countdown in the cat's status bubble.
Enable stand-up reminders after 50 minutes of continuous computer activity or
water reminders every 60 minutes. The cat runs to the center and shows a
message when a reminder is due. While the cat is asleep on an unlocked desktop,
it shows the message where it is and stays quiet. A locked or suspended desktop
defers reminders until the session is available.

Use **Desktop features** in the tray or menu bar for input rhythm, window
perching, and quiet sleep. **Settings → Desktop** also contains these switches
and the system status switch.

- **Perch on active window** follows the top edge of an active window on the
  cat’s display. The cat can walk, sleep, or land on the edge after a drop.
- **Input rhythm** makes the cat type on a pixel keyboard to the pace of your
  key presses.
  On macOS, grant the packaged app access under **System Settings → Privacy &amp;
  Security → Input Monitoring**, then reopen DeskCat and enable the feature.
- **Sleep quietly when inactive** is on by default. The cat stays still and
  silent after ten seconds without activity or as soon as the screen locks.
  On an unlocked desktop, interact directly with the cat to wake it. Typing
  counts as activity only while **Input rhythm** is enabled and has any required
  system permission.
- **System status and nudges** adds CPU, memory, and battery readings to
  **View status**. The cat yawns on low battery, sweats under sustained load,
  and shows a bedtime bubble after 15 minutes of activity between 11 p.m. and
  6 a.m.

The tray icon lives in the notification area (Windows: bottom-right by the
clock — click the `^` to show hidden icons; macOS: the menu bar, top-right).
On macOS, **Start at login** appears in the packaged app's menu bar menu and under **Settings → Desktop**.

## 📦 Build a standalone app

Run these commands from the repository root with Node.js 22 and npm 10. Builds
without the upstream media bundles use the built-in Canvas cat. Local custom
files in `assets/` remain available to the packaged app.

### Windows x64 (PowerShell)

```powershell
$env:ELECTRON_SKIP_BINARY_DOWNLOAD = '1'
npm.cmd ci --include=dev --include=optional
Remove-Item Env:ELECTRON_SKIP_BINARY_DOWNLOAD
npm.cmd test -- --runInBand
npm.cmd run dist -- --platform=win32 --arch=x64
```

Run `dist/DeskCat-win32-x64/DeskCat.exe` from its folder. To make a portable ZIP,
archive the entire `dist/DeskCat-win32-x64/` folder.

### macOS (Terminal)

```sh
deskcat_arch=$(node -p 'process.arch')
ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --include=dev --include=optional
npm test -- --runInBand
npm run dist -- --platform=darwin --arch="$deskcat_arch"
codesign --verify --deep --strict "dist/DeskCat-darwin-$deskcat_arch/DeskCat.app"
```

Use arm64 Node.js for Apple Silicon and x64 Node.js for Intel. Run the generated
`DeskCat.app` from `dist/DeskCat-darwin-<arch>/`. This build uses an ad hoc
signature by default. Both builds download the Electron runtime at packaging
time. Run `npm ci` without `ELECTRON_SKIP_BINARY_DOWNLOAD` when you need `npm start`
for development. For ZIP steps, cross-building, and local Electron downloads,
see [the full build guide](开发文档.md#安装打包与发布).

## ⚙️ Customize

- **Animations** — `src/renderer/sprite-config.js` (`row`, `col`, `frames`, `fps` per clip)
- **Sounds** — adjust volume in **Settings** or replace files in `assets/sounds/` to change the sound effects.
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

## 技术栈

Electron 31.7.7 提供主进程、托盘与透明窗口。渲染进程使用 JavaScript、HTML、CSS 和 Canvas。`electron-store` 8.2.0 保存本地设置和状态，Koffi 3.4.0 调用系统接口。测试使用 Jest 29.7.0，打包使用 Electron Packager 18.4.4。具体依赖版本以 [`package-lock.json`](package-lock.json) 为准。

## 第三方资源与许可证

- 上游 DeskCat 源码采用 MIT 许可证，保留 Ashok Kumar 的版权声明。[源码许可证](LICENSE)
- Electron、electron-store、Koffi 和 Jest 的包声明为 MIT。Electron Packager 的包声明为 BSD-2-Clause。传递依赖及其许可证信息见锁文件，Electron 运行时的第三方声明随打包产物附带。[依赖锁文件](package-lock.json)
- 上游素材包括 octopusINKUS 的 Cat Pack、上游注明来自 Pixabay / Freesound 的音效，以及上游演示视频和预览图。素材遵循各自权利人的条款。音效包缺少逐文件出处和授权记录。参赛源码包省略这批素材，录制参赛演示使用 Canvas 内置小猫。[素材来源与范围](bundled-assets/CREDITS.txt)

## AI 工具使用声明

本项目使用的 AI 工具为 **OpenAI Codex**。实际使用环节包括阅读代码定位问题、提出和实施代码修改、编写回归测试、验证跨平台打包，以及整理参赛文档与演示稿。Codex 参与了部分实际代码的编写。

参赛者提出并确认了交互需求，例如关闭输入监控后打字不唤醒小猫、恢复菜单栏快捷入口，以及将设置页改为普通窗口。以「只用鼠标错过番茄钟提醒」为例，Codex 根据问题描述构造了可复现的计时和休眠场景，并修改了提醒展示和回归用例。人工核心编码和复核以参赛者实际完成的工作及对应 Git 提交为准。DeskCat 运行时使用本地状态机与计时器，无需模型服务。

## 参赛成员

| 参与顺序 | 成员 | 分工 |
| --- | --- | --- |
| 第一成员 | 霍华德 | 功能开发、测试、演示视频录制 |
| 第二成员 | 张鑫兵 | 功能开发、测试 |

---

Contributions welcome! Open an issue or PR. 🐈‍⬛
