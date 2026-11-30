'use strict';

const { app, BrowserWindow, dialog, ipcMain, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const writeFileAtomic = require('write-file-atomic');

app.setName('坏了！我穿进作业本了！');
if (process.env.NOTEBOOK_USER_DATA_DIR) app.setPath('userData', path.resolve(process.env.NOTEBOOK_USER_DATA_DIR));

const SAVE_FILE = 'notebook-save-v1.json';
const WINDOW_FILE = 'desktop-window-v1.json';
let mainWindow = null;
let saveValues = null;
let saveRecovered = false;
let windowSaveTimer = null;

function dataFile(name) { return path.join(app.getPath('userData'), name); }
function legacyDataFile(name) {
  const directory = process.env.NOTEBOOK_LEGACY_USER_DATA_DIR
    ? path.resolve(process.env.NOTEBOOK_LEGACY_USER_DATA_DIR)
    : path.join(app.getPath('appData'), '纸上涂鸦幻想');
  return path.join(directory, name);
}
function migrateLegacyData() {
  // 改名后首次启动只复制旧文件，不移动、不删除，也不覆盖任何新存档。
  if (fs.existsSync(dataFile(SAVE_FILE))) return;
  if (!fs.existsSync(legacyDataFile(SAVE_FILE)) && !fs.existsSync(legacyDataFile(SAVE_FILE + '.bak'))) return;
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  for (const name of [SAVE_FILE, SAVE_FILE + '.bak', WINDOW_FILE]) {
    const source = legacyDataFile(name), target = dataFile(name);
    if (!fs.existsSync(source) || path.resolve(source) === path.resolve(target) || fs.existsSync(target)) continue;
    fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
  }
}
function validKey(key) { return typeof key === 'string' && /^notebook-[a-z0-9-]+$/.test(key) && key.length <= 80; }
function ownSender(event) { return mainWindow && !mainWindow.isDestroyed() && event.sender.id === mainWindow.webContents.id; }

function parseSave(text) {
  const parsed = JSON.parse(text);
  const values = parsed && parsed.version === 1 && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Invalid save root');
  const clean = Object.create(null);
  for (const [key, value] of Object.entries(values)) {
    if (validKey(key) && typeof value === 'string' && value.length <= 8 * 1024 * 1024) clean[key] = value;
  }
  return clean;
}

function loadSave() {
  if (saveValues) return saveValues;
  const file = dataFile(SAVE_FILE);
  try {
    saveValues = parseSave(fs.readFileSync(file, 'utf8'));
    return saveValues;
  } catch (_) {
    try { if (fs.existsSync(file)) fs.copyFileSync(file, file + '.corrupt'); } catch (_) {}
  }
  try {
    saveValues = parseSave(fs.readFileSync(file + '.bak', 'utf8'));
    saveRecovered = true;
  } catch (_) {
    saveValues = Object.create(null);
  }
  return saveValues;
}

function persistSave() {
  const file = dataFile(SAVE_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  try {
    if (fs.existsSync(file)) {
      parseSave(fs.readFileSync(file, 'utf8'));
      fs.copyFileSync(file, file + '.bak');
    }
  } catch (_) { /* 损坏主档已经单独保留，不覆盖可用备份。 */ }
  writeFileAtomic.sync(file, JSON.stringify({ version: 1, data: loadSave() }), { encoding: 'utf8' });
}

function loadWindowState() {
  try {
    const value = JSON.parse(fs.readFileSync(dataFile(WINDOW_FILE), 'utf8'));
    return {
      width: Math.max(960, Math.min(3840, Math.floor(+value.width) || 1440)),
      height: Math.max(600, Math.min(2160, Math.floor(+value.height) || 900)),
      x: Number.isFinite(+value.x) ? Math.floor(+value.x) : undefined,
      y: Number.isFinite(+value.y) ? Math.floor(+value.y) : undefined,
      fullscreen: value.fullscreen === true
    };
  } catch (_) {
    return { width: 1440, height: 900, fullscreen: false };
  }
}

function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const bounds = mainWindow.getNormalBounds();
    writeFileAtomic.sync(dataFile(WINDOW_FILE), JSON.stringify({
      width: bounds.width, height: bounds.height, x: bounds.x, y: bounds.y,
      fullscreen: mainWindow.isFullScreen()
    }), { encoding: 'utf8' });
  } catch (error) { console.error('Window state save failed:', error); }
}

function scheduleWindowSave() {
  clearTimeout(windowSaveTimer);
  windowSaveTimer = setTimeout(saveWindowState, 250);
}

function sendFullscreenState() {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('notebook:fullscreen-changed', mainWindow.isFullScreen());
}

function toggleFullscreen() {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  mainWindow.setFullScreen(!mainWindow.isFullScreen());
  return mainWindow.isFullScreen();
}

function createWindow() {
  const saved = loadWindowState();
  const options = {
    width: saved.width, height: saved.height,
    minWidth: 960, minHeight: 600,
    show: false, autoHideMenuBar: true,
    backgroundColor: '#292931', title: '坏了！我穿进作业本了！',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'electron-preload.js'),
      nodeIntegration: false, contextIsolation: true, sandbox: true,
      partition: 'persist:notebook-desktop', spellcheck: false,
      webSecurity: true, devTools: !app.isPackaged
    }
  };
  if (saved.x !== undefined && saved.y !== undefined) {
    const visible = screen.getAllDisplays().some(display => {
      const a = display.workArea;
      return saved.x < a.x + a.width - 80 && saved.x + saved.width > a.x + 80
        && saved.y < a.y + a.height - 60 && saved.y + saved.height > a.y + 60;
    });
    if (visible) { options.x = saved.x; options.y = saved.y; }
  }

  mainWindow = new BrowserWindow(options);
  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    if (saved.fullscreen) mainWindow.setFullScreen(true);
    mainWindow.show(); mainWindow.focus();
  });
  mainWindow.on('resize', scheduleWindowSave);
  mainWindow.on('move', scheduleWindowSave);
  mainWindow.on('enter-full-screen', () => { sendFullscreenState(); scheduleWindowSave(); });
  mainWindow.on('leave-full-screen', () => { sendFullscreenState(); scheduleWindowSave(); });
  mainWindow.on('close', () => { clearTimeout(windowSaveTimer); saveWindowState(); });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', event => event.preventDefault());
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      event.preventDefault(); toggleFullscreen();
    }
  });
  mainWindow.webContents.on('render-process-gone', async (_event, details) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const result = await dialog.showMessageBox(mainWindow, {
      type: 'error', title: '坏了！我穿进作业本了！', message: '游戏画面意外关闭',
      detail: '桌面存档已经保留。可以重新加载画面，或退出后再次启动。\n' + details.reason,
      buttons: ['重新加载', '退出游戏'], defaultId: 0, cancelId: 1
    });
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (result.response === 0) mainWindow.reload(); else mainWindow.close();
    }
  });
  mainWindow.loadFile('index.html').catch(error => {
    console.error('Game load failed:', error);
    dialog.showErrorBox('坏了！我穿进作业本了！', '游戏资源加载失败，请重新安装完整程序。\n' + error.message);
  });
}

ipcMain.on('notebook:bootstrap', event => {
  event.returnValue = {
    version: require('./package.json').version, platform: process.platform,
    values: loadSave(), savePath: dataFile(SAVE_FILE), recovered: saveRecovered
  };
});
ipcMain.on('notebook:storage-set', (event, payload) => {
  if (!ownSender(event)) { event.returnValue = { ok: false, error: 'Invalid sender' }; return; }
  try {
    const { key, value } = payload || {};
    if (!validKey(key) || typeof value !== 'string' || value.length > 8 * 1024 * 1024) throw new Error('Invalid storage entry');
    if (loadSave()[key] !== value) { loadSave()[key] = value; persistSave(); }
    event.returnValue = { ok: true };
  } catch (error) {
    console.error('Save write failed:', error);
    event.returnValue = { ok: false, error: error.message };
  }
});
ipcMain.on('notebook:storage-remove', (event, payload) => {
  if (!ownSender(event)) { event.returnValue = { ok: false, error: 'Invalid sender' }; return; }
  try {
    const key = payload && payload.key;
    if (!validKey(key)) throw new Error('Invalid storage key');
    if (Object.prototype.hasOwnProperty.call(loadSave(), key)) { delete loadSave()[key]; persistSave(); }
    event.returnValue = { ok: true };
  } catch (error) { event.returnValue = { ok: false, error: error.message }; }
});
ipcMain.handle('notebook:window-info', event => {
  if (!ownSender(event)) throw new Error('Invalid sender');
  return {
    version: require('./package.json').version, platform: process.platform,
    fullscreen: !!(mainWindow && mainWindow.isFullScreen()),
    savePath: dataFile(SAVE_FILE), recovered: saveRecovered,
    persistent: true
  };
});
ipcMain.handle('notebook:toggle-fullscreen', event => {
  if (!ownSender(event)) throw new Error('Invalid sender');
  return toggleFullscreen();
});
ipcMain.on('notebook:quit', event => { if (ownSender(event) && mainWindow) mainWindow.close(); });

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) app.quit();
else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show(); mainWindow.focus();
  });
  app.whenReady().then(() => {
    try { migrateLegacyData(); } catch (error) { console.error('Legacy save migration failed:', error); }
    fs.mkdirSync(app.getPath('userData'), { recursive: true });
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
}

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
