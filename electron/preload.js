// electron/preload.js
if (!globalThis.__PRELOAD_INITIALIZED__) {
  globalThis.__PRELOAD_INITIALIZED__ = true;

  const { contextBridge, ipcRenderer } = require('electron');

  const api = {
    excel: {
      find: (args) => ipcRenderer.invoke('excel:find', args),
      dryRunUpdate: (args) => ipcRenderer.invoke('excel:dryRunUpdate', args),
      commitUpdate: (args) => ipcRenderer.invoke('excel:commitUpdate', args),
    },
    file: {
      open: () => ipcRenderer.invoke('file:open'),
      read: (path) => ipcRenderer.invoke('file:read', path),
    },

    // ✅ PDF 내보내기+삭제
    pdf: {
      exportAndDelete: (args) => ipcRenderer.invoke('pdf:exportAndDelete', args),
    },
  };

  try {
    contextBridge.exposeInMainWorld('api', api);
    // 확인용: 개발자도구 콘솔에서 window.api 확인 가능
  } catch (e) {
    console.error('[preload] exposeInMainWorld failed:', e);
  }

contextBridge.exposeInMainWorld('bridge', {
  fs: {
    countPdfsInSameFolder: (filePath) =>
      ipcRenderer.invoke('fs/countPdfsInSameFolder', filePath),
  },
});

}
