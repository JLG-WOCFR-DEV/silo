/** Processus principal Electron : fenêtre native, charge Vite (dev) ou dist (packagé). */
import { app, BrowserWindow, Menu, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function devUrl() {
  const fromArg = process.argv.find((a) => a.startsWith('--silo-url='));
  if (fromArg) return fromArg.slice('--silo-url='.length);
  return process.env.SILO_DEV_URL ?? null;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 880,
    minHeight: 560,
    backgroundColor: '#eae8e4',
    autoHideMenuBar: process.platform !== 'darwin',
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.once('ready-to-show', () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    const ok =
      url.startsWith('file:') ||
      url.startsWith('http://localhost:') ||
      url.startsWith('http://127.0.0.1:');
    if (!ok) event.preventDefault();
  });

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
    if (input.key === 'F12' && !app.isPackaged) {
      win.webContents.toggleDevTools();
      event.preventDefault();
    }
  });

  void loadApp(win);
  return win;
}

/** Requête de partage passée au lanceur : `silo "?seed=…"` ou une URL SILO complète. */
function sharedSearch() {
  for (const arg of process.argv.slice(1)) {
    const at = arg.indexOf('?');
    if (at < 0) continue;
    const q = new URLSearchParams(arg.slice(at + 1).split('#')[0]);
    if (q.has('seed')) return q.toString();
  }
  return '';
}

async function loadApp(win) {
  if (app.isPackaged) {
    const search = sharedSearch();
    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), search ? { search } : undefined);
    return;
  }
  const url = devUrl() ?? 'http://localhost:5173/';
  for (let i = 0; i < 40; i++) {
    try {
      await win.loadURL(url);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  await win.loadURL(url);
}

function setupMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac
      ? [{ role: 'appMenu' }]
      : [{ label: 'SILO', submenu: [{ role: 'quit' }] }]),
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'togglefullscreen' },
        ...(app.isPackaged
          ? []
          : [{ role: 'reload' }, { role: 'toggleDevTools' }])
      ]
    },
    { role: 'windowMenu' }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  });

  app.whenReady().then(() => {
    setupMenu();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
