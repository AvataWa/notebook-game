# 坏了！我穿进作业本了！ · Windows 桌面候选版

版本：0.3.1。复用现有横版 Canvas 游戏，以 Electron 提供离线桌面运行、键鼠操作、独立文件存档、设置、暂停和退出流程。

## 运行成品

- 下载后解压 `release/NotebookGame-Desktop-0.3.1.zip`，运行其中的 `坏了！我穿进作业本了！.exe`。
- 也可直接使用 `release/win-unpacked/` 完整目录；不要只复制其中的 EXE，必须保留旁边的 DLL 与资源目录。
- 当前为未签名 Windows x64 候选版，首次运行时系统可能显示安全提示。

## 桌面操作

| 操作 | 按键 |
| --- | --- |
| 移动 | WASD 或方向键 |
| 吸墨／彩墨斩 | 鼠标左键或 E |
| 墨潮 | 鼠标右键或 Q，按角色规则蓄力／释放 |
| 潜墨 | 空格 |
| 角色养成 | Tab |
| 暂停／返回 | Esc |
| 全屏／窗口 | F11 |
| 快速静音 | M |

切换窗口会自动暂停。主界面和暂停页均可进入设置或退出游戏；退出需要二次确认。

## 存档

桌面存档写入 `%APPDATA%/坏了！我穿进作业本了！/notebook-save-v1.json`，同时保留 `.bak` 最近备份。检测到主档损坏时会保留 `.corrupt` 并尝试读取备份。首次启动会从 `%APPDATA%/纸上涂鸦幻想/` 复制旧桌面存档，不移动或删除原文件，也不会覆盖已有新存档；旧浏览器 `localStorage` 进度同样支持迁移。

设置与局外进度会自动保存；进行中的单局战斗不作为断点续玩存档。

## 开发与验证

需要 Node.js。依赖已锁定在 `package-lock.json`。

```bash
npm install
npm run desktop
npm run test:desktop
```

桌面验收使用隔离测试目录 `.desktop-validation/`，不会读写正式玩家存档。

原有回归：

```bash
node character-system-test.js
node ui-test.js
node combat-feel-test.js
node narrative-test.js
node meta-progression-test.js
node smoke-test.js
```

## 打包 Windows

```bash
npm run dist:win
```

输出：`release/win-unpacked/` 完整程序目录，可作为后续 Steam Depot 的内容基础。

交付时可将其压缩为 `release/NotebookGame-Desktop-0.3.1.zip`。当前打包脚本使用松散资源目录，兼容本机以 Electron 模拟 Node 的终端，不生成单文件自解压 EXE。

此仓库尚未接入 Steamworks SDK，也未执行 Steam 商店或 Depot 上传。
