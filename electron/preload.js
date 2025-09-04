const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  runPython: (scriptName, data) => {
    ipcRenderer.send('run-python', { script: scriptName, data: data });
  },
  onPythonResponse: (callback) => {
    ipcRenderer.on('python-response', (event, ...args) => callback(...args));
  },
  onPythonError: (callback) => {
    ipcRenderer.on('python-error', (event, ...args) => callback(...args));
  }
});