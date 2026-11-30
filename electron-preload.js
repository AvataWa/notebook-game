'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const bootstrap = ipcRenderer.sendSync('notebook:bootstrap');
const values = Object.assign(Object.create(null), bootstrap.values);

function validKey(key) {
  return typeof key === 'string' && /^notebook-[a-z0-9-]+$/.test(key) && key.length <= 80;
}

contextBridge.exposeInMainWorld('NotebookDesktop', {
  isDesktop: true,
  version: bootstrap.version,
  platform: bootstrap.platform,
  storage: {
    getItem(key) {
      return validKey(key) && Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null;
    },
    setItem(key, value) {
      if (!validKey(key)) throw new Error('Invalid storage key');
      const text = String(value);
      const result = ipcRenderer.sendSync('notebook:storage-set', { key, value: text });
      if (!result || !result.ok) throw new Error(result && result.error || 'Storage write failed');
      values[key] = text;
      return true;
    },
    removeItem(key) {
      if (!validKey(key)) return true;
      const result = ipcRenderer.sendSync('notebook:storage-remove', { key });
      if (!result || !result.ok) throw new Error(result && result.error || 'Storage remove failed');
      delete values[key];
      return true;
    }
  },
  getInfo: () => ipcRenderer.invoke('notebook:window-info'),
  toggleFullscreen: () => ipcRenderer.invoke('notebook:toggle-fullscreen'),
  quit: () => ipcRenderer.send('notebook:quit'),
  onFullscreenChanged(callback) {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, value) => callback(!!value);
    ipcRenderer.on('notebook:fullscreen-changed', listener);
    return () => ipcRenderer.removeListener('notebook:fullscreen-changed', listener);
  }
});
