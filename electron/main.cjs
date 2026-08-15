const { app, BrowserWindow, ipcMain, shell } = require('electron')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const DEV_URL = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173'
/** 固定埠，避免每次啟動換成新 origin 導致瀏覽器 localStorage 被清空 */
const STATIC_PORT = 17865
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.map': 'application/json',
}

/** @type {import('http').Server | null} */
let staticServer = null
/** @type {BrowserWindow | null} */
let mainWindow = null

function distRoot() {
  return path.join(__dirname, '..', 'dist')
}

function storeFilePath() {
  return path.join(app.getPath('userData'), 'autosave-store.json')
}

function readStore() {
  try {
    const raw = fs.readFileSync(storeFilePath(), 'utf8')
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
  } catch {
    /* missing or corrupt */
  }
  return {}
}

function writeStore(data) {
  const file = storeFilePath()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(data), 'utf8')
}

function registerStorageIpc() {
  ipcMain.on('ws:storage-get', (event, key) => {
    if (typeof key !== 'string') {
      event.returnValue = null
      return
    }
    const value = readStore()[key]
    event.returnValue = typeof value === 'string' ? value : null
  })

  ipcMain.on('ws:storage-set', (event, key, value) => {
    if (typeof key !== 'string' || typeof value !== 'string') {
      event.returnValue = false
      return
    }
    const next = readStore()
    next[key] = value
    try {
      writeStore(next)
      event.returnValue = true
    } catch {
      event.returnValue = false
    }
  })

  ipcMain.on('ws:storage-remove', (event, key) => {
    if (typeof key !== 'string') {
      event.returnValue = false
      return
    }
    const next = readStore()
    delete next[key]
    try {
      writeStore(next)
      event.returnValue = true
    } catch {
      event.returnValue = false
    }
  })
}

function startStaticServer() {
  const root = distRoot()
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url || '/', 'http://127.0.0.1')
        let rel = decodeURIComponent(url.pathname)
        if (rel.endsWith('/')) rel += 'index.html'
        if (rel === '/') rel = '/index.html'
        const filePath = path.normalize(path.join(root, rel))
        if (!filePath.startsWith(root)) {
          res.writeHead(403)
          res.end('Forbidden')
          return
        }
        if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
          res.writeHead(404)
          res.end('Not found')
          return
        }
        const ext = path.extname(filePath).toLowerCase()
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' })
        fs.createReadStream(filePath).pipe(res)
      } catch (e) {
        res.writeHead(500)
        res.end(String(e))
      }
    })
    server.once('error', reject)
    server.listen(STATIC_PORT, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${STATIC_PORT}/` })
    })
  })
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 900,
    minHeight: 640,
    title: '班表小幫手',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      partition: 'persist:work-schedule',
    },
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (!app.isPackaged) {
    await mainWindow.loadURL(DEV_URL)
    return
  }

  const { server, url } = await startStaticServer()
  staticServer = server
  await mainWindow.loadURL(url)
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(async () => {
    registerStorageIpc()
    await createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) void createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  if (staticServer) {
    staticServer.close()
    staticServer = null
  }
  if (process.platform !== 'darwin') app.quit()
})

// silence unused in some builds
void pathToFileURL
