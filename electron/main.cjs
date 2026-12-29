const { app, BrowserWindow, ipcMain } = require('electron');

app.setName('Four Years');
const fs = require('fs');
const path = require('path');

const KEY = /^[a-z0-9][a-z0-9._-]{0,80}$/i;

function savesDir() {
  return path.join(app.getPath('userData'), 'saves');
}

function fileFor(key) {
  if (typeof key !== 'string' || !KEY.test(key)) throw new Error('invalid save key');
  return path.join(savesDir(), `${key}.json`);
}

function ensureDir() {
  fs.mkdirSync(savesDir(), { recursive: true });
}

function atomicWrite(file, contents) {
  ensureDir();
  const temp = `${file}.tmp`;
  const backup = `${file}.bak`;
  fs.writeFileSync(temp, contents, 'utf8');
  const written = fs.readFileSync(temp, 'utf8');
  if (written !== contents) throw new Error('save verify failed');
  if (fs.existsSync(file)) fs.copyFileSync(file, backup);
  fs.renameSync(temp, file);
}

ipcMain.on('save:read', (event, key) => {
  try {
    const file = fileFor(key);
    event.returnValue = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  } catch {
    event.returnValue = null;
  }
});

ipcMain.on('save:write', (event, key, value) => {
  try {
    if (typeof value !== 'string') throw new Error('invalid save');
    atomicWrite(fileFor(key), value);
    event.returnValue = true;
  } catch {
    event.returnValue = false;
  }
});

ipcMain.on('save:remove', (event, key) => {
  try {
    const file = fileFor(key);
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch {
    // A missing or invalid key is already gone.
  }
  event.returnValue = null;
});

ipcMain.on('save:path', (event) => {
  ensureDir();
  event.returnValue = savesDir();
});

ipcMain.on('app:quit', () => app.quit());

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#140f0c',
    autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  const dev = process.env.FOUR_YEARS_DEV_URL;
  if (dev) win.loadURL(dev);
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
