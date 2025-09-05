// electron/main.js
const { app, BrowserWindow, ipcMain, globalShortcut, dialog } = require('electron');
const { Worker } = require('worker_threads');
const path = require('path');
const fs = require('fs');
const { PDFDocument } = require('pdf-lib');

const isDev = !app.isPackaged;

function createWindow() {
  const preloadPath = path.join(__dirname, 'preload.js');

  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      preload: preloadPath,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  const devURL = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5175';
  if (isDev) {
    win.loadURL(devURL);
    // 개발자도구 자동 오픈 제거 (F12로 수동 오픈 가능)
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  console.log('[main] preload:', preloadPath);

  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('file://')) e.preventDefault();
  });

  return win;
}

function runWorker(type, payload) {
  return new Promise((resolve, reject) => {
    const workerPath = path.resolve(__dirname, './workers/excel-worker.js');
    const worker = new Worker(workerPath);
    const cleanup = () => worker.terminate().catch(() => {});
    worker.once('message', (msg) => {
      if (msg?.type === 'done') { cleanup(); resolve(msg.payload); }
      else if (msg?.type === 'error') { cleanup(); reject(new Error(msg.error)); }
      else { cleanup(); reject(new Error('Unknown message from worker')); }
    });
    worker.once('error', (err) => { cleanup(); reject(err); });
    worker.postMessage({ type, payload });
  });
}

/* -------------------- IPC: Excel -------------------- */
ipcMain.handle('excel:find', async (_e, { excelPath, bizNo }) => {
  if (!excelPath || !bizNo) throw new Error('excelPath와 bizNo는 필수입니다.');
  return runWorker('find', { excelPath, bizNo });
});

ipcMain.handle('excel:dryRunUpdate', async (_e, payload) => {
  if (!payload?.excelPath || !payload?.bizNo || !payload?.update) {
    throw new Error('excelPath, bizNo, update는 필수입니다.');
  }
  return runWorker('dryRunUpdate', payload);
});

ipcMain.handle('excel:commitUpdate', async (_e, payload) => {
  if (!payload?.excelPath || !Array.isArray(payload?.diff)) {
    throw new Error('excelPath, diff는 필수입니다.');
  }
  return runWorker('commitUpdate', payload);
});

/* -------------------- IPC: File Open -------------------- */
function guessMime(ext) {
  switch (ext) {
    case '.pdf': return 'application/pdf';
    case '.png': return 'image/png';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.webp': return 'image/webp';
    case '.gif': return 'image/gif';
    default: return 'application/octet-stream';
  }
}

// ✅ 이 핸들러가 등록되어 있어야 렌더러에서 invoke 가능
ipcMain.handle('file:open', async () => {
  console.log('[ipc] file:open');
  const result = await dialog.showOpenDialog({
    title: 'PDF/이미지 열기',
    properties: ['openFile'],
    filters: [
      { name: 'Supported', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });

  if (result.canceled || !result.filePaths?.[0]) return null;

  const filePath = result.filePaths[0];
  const ext = path.extname(filePath).toLowerCase();
  const mime = guessMime(ext);

  const buf = fs.readFileSync(filePath);
  const base64 = buf.toString('base64');

  return { path: filePath, ext, mime, base64 };
});

// 파일 경로로 바이너리 읽기 (재로딩 케이스용)
ipcMain.handle('file:read', async (_e, filePath) => {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).toLowerCase();
  const mime = guessMime(ext);
  const buf = fs.readFileSync(filePath);
  const base64 = buf.toString('base64');
  return { path: filePath, ext, mime, base64 };
});

app.whenReady().then(() => {
  const win = createWindow();

  if (isDev) {
    globalShortcut.register('F12', () => {
      const w = BrowserWindow.getFocusedWindow();
      if (w) w.webContents.openDevTools({ mode: 'detach' });
    });
  }
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });


// --- PDF 내보내기 + 원본에서 삭제 ---

ipcMain.handle('pdf:exportAndDelete', async (_e, { srcPath, pages }) => {
  if (!srcPath || !fs.existsSync(srcPath)) throw new Error('원본 PDF 경로가 올바르지 않습니다.');
  if (!Array.isArray(pages) || pages.length === 0) throw new Error('내보낼 페이지가 없습니다.');

  // 선택 폴더
  const pick = await dialog.showOpenDialog({
    title: '내보낼 폴더 선택',
    properties: ['openDirectory', 'createDirectory'],
  });
  if (pick.canceled || !pick.filePaths?.[0]) return { ok: false, reason: 'canceled' };
  const outDir = pick.filePaths[0];

  const bytes = fs.readFileSync(srcPath);
  const srcPdf = await PDFDocument.load(bytes);
  const total = srcPdf.getPageCount();

  const exportPdf = await PDFDocument.create();
  const uniquePages = [...new Set(pages)].filter(p => p >= 1 && p <= total).sort((a,b)=>a-b);
  const copied = await exportPdf.copyPages(srcPdf, uniquePages.map(n => n-1));
  copied.forEach(p => exportPdf.addPage(p));

  const base = path.basename(srcPath, path.extname(srcPath));
  const stamp = new Date().toISOString().replace(/[:.]/g,'-');
  const exportPath = path.join(outDir, `${base}_export_${uniquePages.join('-')}_${stamp}.pdf`);
  const exportBytes = await exportPdf.save();
  fs.writeFileSync(exportPath, exportBytes);

  // 남길 페이지로 원본 재구성 (전부 내보냈으면 원본 삭제)
  const keepPdf = await PDFDocument.create();
  const keepIdx = [];
  for (let i=1;i<=total;i++){ if (!uniquePages.includes(i)) keepIdx.push(i-1); }

  const bak = srcPath + '.bak';
  fs.copyFileSync(srcPath, bak);

  if (keepIdx.length === 0) {
    fs.unlinkSync(srcPath);
    return { ok: true, exported: [exportPath], originalDeleted: true, backup: bak };
  } else {
    const kept = await keepPdf.copyPages(srcPdf, keepIdx);
    kept.forEach(p => keepPdf.addPage(p));
    const keepBytes = await keepPdf.save();
    fs.writeFileSync(srcPath, keepBytes);
    return { ok: true, exported: [exportPath], originalDeleted: false, backup: bak };
  }

});

ipcMain.handle('fs/countPdfsInSameFolder', async (_evt, filePath) => {
  try {
    if (!filePath) return { count: 0, paths: [] };
    const dir = path.dirname(filePath);
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    const pdfs = entries
      .filter((d) => d.isFile() && d.name.toLowerCase().endsWith('.pdf'))
      .map((d) => path.join(dir, d.name));
    return { count: pdfs.length, paths: pdfs };
  } catch (e) {
    return { count: 0, paths: [], error: String(e) };
  }
});

