'use strict';

// 当前桌面终端以 Electron 模拟 Node，会把 ASAR 当目录。直接生成标准松散资源包，
// 不经过 electron-builder 的 ASAR 拷贝流程；输出仍可作为 Steam Depot 内容目录。
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = __dirname;
const pkg = require('./package.json');
const output = path.resolve(root, process.env.DESKTOP_OUTPUT_DIR || 'release');
const unpacked = path.join(output, 'win-unpacked');
const electronDist = path.resolve(process.env.ELECTRON_DIST_DIR || path.join(root, 'node_modules', 'electron', 'dist'));
const appDir = path.join(unpacked, 'resources', 'app');
const productName = pkg.build && pkg.build.productName || '坏了！我穿进作业本了！';

if (!fs.existsSync(path.join(electronDist, 'electron.exe'))) {
  throw new Error('未找到 Electron Windows 二进制，请先运行 npm install');
}
fs.rmSync(unpacked, { recursive: true, force: true });
fs.mkdirSync(appDir, { recursive: true });

const defaultApp = path.join(electronDist, 'resources', 'default_app.asar');
fs.cpSync(electronDist, unpacked, {
  recursive: true,
  filter(source) { return path.resolve(source) !== defaultApp; }
});
const stagingExe = path.join(unpacked, 'NotebookGame.exe');
fs.renameSync(path.join(unpacked, 'electron.exe'), stagingExe);

const excluded = new Set(['server.js', 'build-desktop.js', 'desktop-launcher.js']);
for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (entry.isFile() && entry.name.endsWith('.js') && !entry.name.endsWith('-test.js') && !excluded.has(entry.name)) {
    fs.copyFileSync(path.join(root, entry.name), path.join(appDir, entry.name));
  }
}
fs.copyFileSync(path.join(root, 'index.html'), path.join(appDir, 'index.html'));
fs.cpSync(path.join(root, 'assets'), path.join(appDir, 'assets'), { recursive: true });

// 生产依赖保持为普通 Node 模块，Electron 主进程可直接加载。
for (const name of ['write-file-atomic', 'signal-exit']) {
  fs.cpSync(path.join(root, 'node_modules', name), path.join(appDir, 'node_modules', name), { recursive: true });
}
fs.writeFileSync(path.join(appDir, 'package.json'), JSON.stringify({
  name: pkg.name, version: pkg.version, private: true, description: pkg.description,
  main: 'electron-main.js', author: pkg.author,
  dependencies: { 'write-file-atomic': pkg.dependencies['write-file-atomic'] }
}, null, 2) + '\n');

const exe = path.join(unpacked, productName + '.exe');
const ico = path.join(root, 'assets', 'icon.ico');
const rcedit = path.join(root, 'node_modules', 'electron-winstaller', 'vendor', 'rcedit.exe');
if (!fs.existsSync(ico)) throw new Error('缺少 assets/icon.ico，请先运行 python make-desktop-ico.py');
if (!fs.existsSync(rcedit)) throw new Error('缺少 rcedit，无法写入手绘 EXE 图标');
// rcedit 无法读取当前的中文 EXE 路径，先在英文临时文件上写入再改名。
execFileSync(rcedit, [stagingExe, '--set-icon', ico], { stdio: 'inherit' });
fs.renameSync(stagingExe, exe);
console.log('WINDOWS_BUILD_OK');
console.log(exe);
console.log('完整目录：' + unpacked);
