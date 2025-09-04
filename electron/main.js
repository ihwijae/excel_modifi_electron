const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { PythonShell } = require('python-shell');

const isDev = process.env.NODE_ENV !== 'production';

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  // Vite 개발 서버 또는 빌드된 파일 로드
  win.loadURL(
    isDev
      ? 'http://localhost:5175'
      : `file://${path.join(__dirname, '../dist/index.html')}`
  );

  if (isDev) {
    win.webContents.openDevTools();
  }
  
  // Python 스크립트 실행 요청 리스너 (기존과 동일)
  ipcMain.on('run-python', (event, args) => {
    const { script, data } = args;
    const options = {
      mode: 'json',
      pythonOptions: ['-u'],
      scriptPath: path.join(app.getAppPath(), 'python_src'),
      args: [JSON.stringify(data)]
    };
    PythonShell.run(script, options).then(results => {
      win.webContents.send('python-response', results[0]);
    }).catch(err => {
      win.webContents.send('python-error', err.toString());
    });
  });
}

app.whenReady().then(createWindow);
// ... (이하 코드는 이전 main.js와 동일)