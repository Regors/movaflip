const {app, BrowserWindow, clipboard, globalShortcut, ipcMain, session} = require('electron')
const path = require('node:path')
const key = 'CommandOrControl+Shift+Space'
let win, stopAI

function open() {
  win = new BrowserWindow({
    width: 1160, height: 880, minWidth: 760, minHeight: 610,
    title: 'Luma', backgroundColor: '#f6f7fc', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      spellcheck: false
    }
  })
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.on('closed',()=>{
    stopAI()
    globalShortcut.unregister(key)
    win = null
  })
  win.loadFile(path.join(__dirname,'../dist/index.html'))
}

app.whenReady().then(()=>{
  stopAI = require('./assistant.cjs').assistant(require('electron'),()=>win)
  session.defaultSession.setPermissionRequestHandler((contents,permission,reply)=>{
    reply(contents===win?.webContents && permission==='clipboard-read')
  })
  ipcMain.handle('shortcut',(event, enabled)=>{
    if(event.senderFrame!==win?.webContents.mainFrame || typeof enabled!=='boolean') return false
    globalShortcut.unregister(key)
    if(!enabled)return true
    return globalShortcut.register(key,()=>{
      if(!win)return
      const text = clipboard.readText()
      if(win.isMinimized())win.restore()
      win.show()
      win.focus()
      win.webContents.send('check',text.slice(0,12001))
    })
  })
  open()
  app.on('activate',()=>{if(!win)open()})
})
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit()})
app.on('will-quit',()=>globalShortcut.unregisterAll())
