# 🐾 DeskCat

DeskCat 是一只 Windows / macOS 桌面猫。本项目参加「协同码力实践挑战」赛道二，在原桌宠上增加了可保存的养成状态、专注提醒和桌面联动。猫咪以外的区域允许鼠标穿透，学习和工作时仍能点击下方应用。

[参赛仓库](https://github.com/mannerth/deskcat) · [开发文档](开发文档.md) · [功能验收步骤](开发文档.md#参赛验收)

## 桌宠演示视频

完整演示约 5 分 15 秒，包含喂食、重启后恢复状态、静默休眠与番茄钟操作。



https://github.com/user-attachments/assets/126cdf32-16c0-44f6-a961-c8608f6fa014


## 上游来源与增量贡献

上游是 Ashok Kumar 的 [coglabss/deskcat](https://github.com/coglabss/deskcat)，源码采用 MIT 许可证。本项目以 [`b571847`（2026-06-14）](https://github.com/coglabss/deskcat/tree/b5718472223bdb23d01abf92dae7bbd8d7de39b1) 为对照基线。上游已具备漫游、抚摸、逗玩、拖拽、初始心情模型、音效和托盘菜单。[上游 README](https://github.com/coglabss/deskcat/blob/b5718472223bdb23d01abf92dae7bbd8d7de39b1/README.md) · [上游演示视频](https://github.com/coglabss/deskcat/blob/b5718472223bdb23d01abf92dae7bbd8d7de39b1/docs/demo.mp4)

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

## 使用方式

| 操作 | 结果 |
| --- | --- |
| 单击猫咪 | 抚摸并显示爱心 |
| 双击猫咪 | 逗玩 |
| 拖拽后松手 | 猫咪落下，速度足够时回弹 |
| 右键猫咪，或在 macOS 按住 Control 单击 | 喂食、逗玩、睡觉、查看状态、设置 |
| 点击菜单栏或托盘的 DeskCat 图标 | 打开状态常驻、番茄钟、桌面功能、静音和退出等快捷入口 |

- **设置 → 猫咪**可以改名、换毛色、调整尺寸和音量，或导入精灵表。
- **设置 → 桌面**可以选活动屏幕、开启光标或激光笔追逐、启用系统状态提示。外接显示器断开时暂用主显示器。macOS 的「登录时启动」只在打包版提供。
- **番茄钟**可从菜单栏、托盘或 **设置 → 提醒** 启动，一轮为 25 分钟专注和 5 分钟休息。支持暂停、继续和取消。起身与喝水提醒在 **设置 → 提醒** 中分别开启。
- **桌面功能**可切换前台窗口停靠、输入节拍和空闲时安静睡觉。macOS 的输入节拍需要系统的输入监控授权。精灵表正常加载时会显示像素键盘。

完整入口、默认值和运行条件见[已实现功能](开发文档.md#已实现的单猫功能)。

## 打包与测试

在仓库根目录操作。以下打包命令在安装依赖时跳过开发版 Electron 下载，由打包步骤获取目标运行时。需要用 `npm start` 调试时，按上方启动步骤正常安装依赖。

### Windows x64（PowerShell 命令）

```powershell
$env:ELECTRON_SKIP_BINARY_DOWNLOAD = '1'
npm.cmd ci --include=dev --include=optional
Remove-Item Env:ELECTRON_SKIP_BINARY_DOWNLOAD
npm.cmd test -- --runInBand
npm.cmd run dist -- --platform=win32 --arch=x64
```

在生成目录中运行 `dist/DeskCat-win32-x64/DeskCat.exe`。制作便携包时压缩 `dist/DeskCat-win32-x64/` 整个目录。

### macOS（终端）

```sh
deskcat_arch=$(node -p 'process.arch')
ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --include=dev --include=optional
npm test -- --runInBand
npm run dist -- --platform=darwin --arch="$deskcat_arch"
codesign --verify --deep --strict "dist/DeskCat-darwin-$deskcat_arch/DeskCat.app"
```

应用输出到 `dist/DeskCat-darwin-<arch>/DeskCat.app`，默认采用 ad hoc 签名。压缩、交叉打包、签名和运行时缓存步骤见[完整打包指南](开发文档.md#安装打包与发布)。

### 验证范围

- **自动化测试**覆盖互动与渲染、心情计算、计时提醒、窗口停靠和菜单设置。
- **macOS**已构建 Apple Silicon 和 Intel 版本。当前参赛版在 Apple Silicon 上实机验证了喂食和重启恢复。
- **Windows**已生成 x64 包并检查可执行文件与原生依赖的架构。当前参赛版的 Windows 实机启动待复测。查看[平台验证记录](开发文档.md#windows-基线验证记录)。

## 技术栈

Electron 31.7.7 提供主进程、托盘与透明窗口。渲染进程使用 JavaScript、HTML、CSS 和 Canvas。`electron-store` 8.2.0 保存本地设置和状态，Koffi 3.4.0 调用系统接口。测试使用 Jest 29.7.0，打包使用 Electron Packager 18.4.4。具体依赖版本以 [`package-lock.json`](package-lock.json) 为准。

## 第三方资源与许可证

- 上游 DeskCat 源码采用 MIT 许可证，保留 Ashok Kumar 的版权声明。[源码许可证](LICENSE)
- Electron、electron-store、Koffi 和 Jest 的包声明为 MIT。Electron Packager 的包声明为 BSD-2-Clause。传递依赖及其许可证信息见锁文件，Electron 运行时的第三方声明随打包产物附带。[依赖锁文件](package-lock.json)
- 上游素材包括 octopusINKUS 的 Cat Pack、上游注明来自 Pixabay / Freesound 的音效，以及上游演示视频和预览图。素材遵循各自权利人的条款。音效包缺少逐文件出处和授权记录。参赛源码包省略这批素材，录制参赛演示使用 Canvas 内置小猫。[素材来源与范围](bundled-assets/CREDITS.txt)

## AI 工具使用声明

本项目使用的 AI 工具为 **OpenAI Codex**。实际使用环节包括阅读代码定位问题、提出和实施代码修改、编写回归测试、验证跨平台打包，以及整理参赛文档与演示稿。Codex 参与了部分实际代码的编写。

参赛者提出并确认了交互需求，例如关闭输入监控后打字不唤醒小猫、恢复菜单栏快捷入口，以及将设置页改为普通窗口。以「只用鼠标错过番茄钟提醒」为例，Codex 根据问题描述构造了可复现的计时和休眠场景，并修改了提醒展示和回归用例。人工核心编码和复核以参赛者实际完成的工作及对应 Git 提交为准。DeskCat 运行时使用本地状态机与计时器，无需模型服务。
