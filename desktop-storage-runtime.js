/* 桌面文件存档优先，浏览器 localStorage 作为旧档来源与降级备份。 */
(() => {
  'use strict';
  const memory = Object.create(null);
  const desktop = globalThis.NotebookDesktop;

  function browserGet(key) {
    try { return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null; }
    catch (_) { return null; }
  }
  function browserSet(key, value) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(key, value); } catch (_) {}
  }
  function browserRemove(key) {
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem(key); } catch (_) {}
  }

  globalThis.NotebookStorage = {
    getItem(key) {
      if (desktop && desktop.storage) {
        try {
          const value = desktop.storage.getItem(key);
          if (value !== null) return value;
          const legacy = browserGet(key);
          if (legacy !== null) {
            try { desktop.storage.setItem(key, legacy); } catch (_) {}
            return legacy;
          }
        } catch (_) {}
      }
      const legacy = browserGet(key);
      return legacy !== null ? legacy : (Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null);
    },
    setItem(key, value) {
      const text = String(value);
      memory[key] = text;
      browserSet(key, text);
      if (desktop && desktop.storage) {
        try { desktop.storage.setItem(key, text); } catch (_) {}
      }
    },
    removeItem(key) {
      delete memory[key];
      browserRemove(key);
      if (desktop && desktop.storage) {
        try { desktop.storage.removeItem(key); } catch (_) {}
      }
    },
    get persistent() { return !!(desktop && desktop.storage); }
  };
})();
