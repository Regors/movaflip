const electron = require('electron')
const {app, BrowserWindow, Menu, Tray, clipboard, globalShortcut, ipcMain, nativeImage, nativeTheme, session, shell, systemPreferences} = electron
const path = require('node:path')
// Luma became MovaKey (0.2.1), MovaKey became MovaFlip (0.6.0): carry settings
// and the dictionary over once, from the newest old folder there is.
for (const old of ['MovaKey', 'Luma']) if (require('./migrate.cjs').migrate(path.join(app.getPath('appData'), old), app.getPath('userData'))) break
const key = 'CommandOrControl+Shift+Space'
const mac = process.platform === 'darwin'
let win = null, tray = null, cloud = null, lic = null, up = null, flow = null, ui = null, sys = null, typing = null, double = null, hook = null, quitting = false, shortcut = false

// Started at login: stay in the tray / menu bar until called.
const hidden = process.argv.includes('--hidden') || (mac && app.getLoginItemSettings().wasOpenedAtLogin)

function open(show = true) {
  win = new BrowserWindow({
    width: 1160, height: 880, minWidth: 760, minHeight: 610, show,
    title: 'MovaFlip', backgroundColor: nativeTheme.shouldUseDarkColors ? '#16171c' : '#f8f5f0', autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true, contextIsolation: true, nodeIntegration: false,
      spellcheck: false
    }
  })
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',e=>e.preventDefault())
  // Closing the window keeps MovaFlip working in other applications.
  win.on('close',e=>{
    if(quitting || !tray)return
    e.preventDefault()
    win.hide()
    if(mac)app.dock?.hide()
  })
  win.on('closed',()=>{win = null})
  win.loadFile(path.join(__dirname,'../dist/index.html'))
}

function reveal() {
  if(!win)open()
  if(mac)app.dock?.show()
  if(win.isMinimized())win.restore()
  win.show()
  win.focus()
}

// Synthetic copy and paste on macOS need Accessibility access.
const trusted = (prompt = false) => !mac || systemPreferences.isTrustedAccessibilityClient(prompt)

async function press() {
  if(flow){
    if(!trusted()){
      ui.notice('permission')
      trusted(true)
      return
    }
    void flow.run()
    return
  }
  // No system adapter (Linux, or the native module failed): the copied text
  // opens in the editor, as before.
  const text = await clipboard.readText()
  reveal()
  win.webContents.send('check',text.slice(0,12001))
}

function setShortcut(enabled) {
  globalShortcut.unregister(key)
  shortcut = false
  if(enabled) shortcut = globalShortcut.register(key, ()=>void press())
  paintTray()
  return enabled ? shortcut : true
}

// Programs the person asked MovaFlip to leave alone while typing.
let excludedApps = []

// Correction while typing (Punto-like). On by default where the system
// allows it; on a Mac only once access is granted (ask=false at start, so no
// system prompt appears by surprise). A switch in settings and the tray.
function setTyping(on, ask = true) {
  if(!flow || !sys?.type)return false
  if(!on){ typing?.stop(); paintTray(); return false }
  if(lic && !lic.allowed('typing')){ if(ask) ui?.notice('pro'); return false }
  if(!trusted(ask))return false
  try {
    typing ??= require('./live.cjs').live({hook: keyboard(), sys, decide: (key, layout) => ui.typing(key, layout)})
    typing.exclude(excludedApps)
    typing.start()
  } catch (error) {
    console.error('MovaFlip: keyboard hook unavailable', error)
    return false
  }
  paintTray()
  return true
}

// Double Ctrl through the person's AI service, or MovaFlip's cloud AI when
// there is none (desktop/license-config.json → server): 'ask' until they answer the
// card once, then 'on' or 'off' (also a switch in settings). null means
// "fix on the device" (no service, declined, offline, an odd answer).
let aiFix = 'ask'
async function proofread(text, caret, moved) {
  if (!cloud?.connected || aiFix === 'off' || text.length > 4000) return null
  if (aiFix === 'ask') {
    const answer = await ui.consent(caret, {moved, via: cloud.via()})
    if (!answer) return null
    aiFix = answer === 'ai' ? 'on' : 'off'
    win?.webContents.send('doubleAI', aiFix)
    if (aiFix === 'off') return null
  }
  await ui.working('fixing', caret)
  let out
  try { out = await cloud.proofread(text) } finally { ui.hide() }
  if (out === undefined) return null
  if (out === null) return {text, changes: []}
  // Keep the field's own leading and trailing space; refuse a rewrite.
  const fixed = text.match(/^\s*/)[0] + out.trim() + text.match(/\s*$/)[0]
  if (fixed.length < text.length * 0.6 || fixed.length > text.length * 1.5 + 40) return null
  return {text: fixed, changes: []}
}

// Double Ctrl on a selection: ask the AI for a better wording, same consent
// as above. undefined: no AI (fix on the device); null: it reads well.
async function improve(text, caret, moved) {
  if (!cloud?.connected || aiFix === 'off' || text.length > 4000) return undefined
  if (aiFix === 'ask') {
    const answer = await ui.consent(caret, {moved, via: cloud.via()})
    if (!answer) return undefined
    aiFix = answer === 'ai' ? 'on' : 'off'
    win?.webContents.send('doubleAI', aiFix)
    if (aiFix === 'off') return undefined
  }
  await ui.working('thinking', caret)
  let out
  try { out = await cloud.improve(text, (locale ?? app.getLocale()).slice(0, 2)) } finally { ui.hide() }
  if (!out) return out
  // A rewrite, not a new letter: refuse anything far from the original size.
  if (out.text.length > text.length * 2 + 80 || out.text.length < text.length * 0.3) return undefined
  return out
}

// The one keyboard hook, shared by typing correction and double Ctrl.
const keyboard = () => hook ??= require('./hook.cjs').shared(require('uiohook-napi').uIOhook)

// Double Ctrl: fix spelling and layout in place, on this device. On by
// default where the system allows it; on a Mac only once access is granted.
function setDouble(on, ask = true) {
  if(!flow || !sys?.selectAll)return false
  if(!on){ if(double?.on){ double.on = false; hook.stop() } paintTray(); return false }
  if(double?.on)return true
  if(!trusted(ask))return false
  try {
    const h = keyboard()
    if(!double){
      const tap = require('./tap.cjs').taps({onDouble: () => { if(!flow.busy && !ui.open) void flow.fix() }})
      double = {on: false}
      h.on('keydown', e => { if(double.on) tap.keydown(e) })
      h.on('keyup', e => { if(double.on) tap.keyup(e) })
      h.on('mousedown', () => { if(double.on) tap.mousedown() })
    }
    h.start()
    double.on = true
  } catch (error) {
    console.error('MovaFlip: keyboard hook unavailable', error)
    return false
  }
  paintTray()
  return true
}

function paintTray() {
  if(!tray)return
  const accelerator = mac ? '⌘⇧Space' : 'Ctrl+Shift+Space'
  const w = words()
  tray.setContextMenu(Menu.buildFromTemplate([
    {label: w.open, click: reveal},
    {label: `${flow ? w.fix : w.check} · ${accelerator}`, enabled: shortcut, click: ()=>void press()},
    ...(flow && sys?.selectAll ? [{label: w.double, type: 'checkbox', checked: !!double?.on, click: item => {
      const on = setDouble(item.checked)
      win?.webContents.send('double', on)
    }}] : []),
    ...(flow && sys?.type ? [{label: w.typing, type: 'checkbox', checked: !!typing?.on, click: item => {
      const on = setTyping(item.checked)
      win?.webContents.send('typing', on)
    }}] : []),
    {type: 'separator'},
    {label: w.login, type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: item => login(item.checked)},
    {type: 'separator'},
    up?.state.status === 'ready' ? {label: w.restart, click: () => { if (up.install()) { quitting = true; app.quit() } }} :
      up?.state.status === 'available' ? {label: `${w.update} · ${up.state.version}`, click: () => up.open()} :
      {label: w.update, enabled: !['checking', 'downloading', 'unsupported'].includes(up?.state.status), click: () => void up?.check({manual: true})},
    {type: 'separator'},
    {label: w.quit, role: 'quit'}
  ]))
}

// The interface language: chosen in the window, else the system's.
let locale = null
const words = () => require('./strings.cjs').pick(locale ?? app.getLocale())

function login(on) {
  app.setLoginItemSettings({openAtLogin: on, args: mac ? [] : ['--hidden']})
  paintTray()
  return app.getLoginItemSettings().openAtLogin
}

function makeTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, '../assets', mac ? 'trayTemplate.png' : 'tray.png'))
  if(mac)icon.setTemplateImage(true)
  tray = new Tray(icon)
  tray.setToolTip('MovaFlip')
  if(!mac)tray.on('click', reveal)
  paintTray()
}

// One MovaFlip at a time: a second launch brings the existing window forward
// instead of competing for the global shortcut.
if(!app.requestSingleInstanceLock()) app.quit()
app.on('second-instance',reveal)

app.whenReady().then(()=>{
  if(process.env.MOVAFLIP_SELFTEST)return require('./selftest.cjs').selftest(electron, process.env.MOVAFLIP_SELFTEST)
  const {licensing, machine} = require('./license.cjs')
  lic = licensing({file: path.join(app.getPath('userData'), 'license.json'), config: require('./license-config.json'), device: machine()})
  void lic.refresh()
  setInterval(() => void lic.refresh(), 12 * 3600000).unref?.()
  cloud = require('./assistant.cjs').assistant(electron,()=>win,lic)
  up = require('./updater.cjs').updater({app, shell, publicKey: require('./license.cjs').publicKeyFrom(require('./license-config.json').publicKey),
    onChange: state => { paintTray(); win?.webContents.send('update', state) }})
  up.start(true)
  session.defaultSession.setPermissionRequestHandler((contents,permission,reply)=>{
    reply(contents===win?.webContents && permission==='clipboard-read')
  })
  sys = require('./system.cjs').system(electron)
  if(sys){
    ui = require('./card.cjs').card(electron)
    flow = require('./everywhere.cjs').everywhere({sys, ui, translate: (text, to) => cloud.translate(text, to), proofread, improve})
    ui.warm()
  }
  const fromWindow = event => event.senderFrame===win?.webContents.mainFrame
  ipcMain.handle('shortcut',(event, enabled)=>{
    if(!fromWindow(event) || typeof enabled!=='boolean') return false
    return setShortcut(enabled)
  })
  ipcMain.handle('system',event=>fromWindow(event) ? {
    everywhere: !!flow, typing: !!(flow && sys?.type), double: !!(flow && sys?.selectAll), trusted: trusted(), login: app.getLoginItemSettings().openAtLogin, mac
  } : null)
  ipcMain.handle('typing',(event,on,ask)=>fromWindow(event) && typeof on==='boolean' ? setTyping(on, ask!==false) : false)
  ipcMain.handle('doubleAI',(event,mode)=>{ if(fromWindow(event)&&['ask','on','off'].includes(mode))aiFix=mode; return aiFix })
  ipcMain.handle('double',(event,on,ask)=>fromWindow(event) && typeof on==='boolean' ? setDouble(on, ask!==false) : false)
  ipcMain.handle('license',async(event,action,value)=>{
    if(!fromWindow(event))return null
    try{
      if(action==='activate')return await lic.activate(value)
      if(action==='remove')return lic.remove()
      if(action==='buy'){ const url=require('./license-config.json').buy; if(/^https:\/\//.test(url))void shell.openExternal(url); return lic.status() }
      return lic.status()
    }catch(error){ return {...lic.status(), error: error.message} }
  })
  ipcMain.handle('exclude',(event,list)=>{
    if(!fromWindow(event)||!Array.isArray(list))return false
    excludedApps=list.filter(n=>typeof n==='string'&&n.length<80).slice(0,50)
    typing?.exclude(excludedApps)
    return true
  })
  ipcMain.handle('update',async(event,action,value)=>{
    if(!fromWindow(event)||!up)return null
    if(action==='check')return await up.check({manual:true})
    if(action==='install'&&up.install()){ quitting=true; app.quit(); return up.state }
    if(action==='open')up.open()
    if(action==='auto'&&typeof value==='boolean')up.setAuto(value)
    return {...up.state}
  })
  ipcMain.handle('login',(event,on)=>fromWindow(event) && typeof on==='boolean' ? login(on) : false)
  ipcMain.handle('locale',(event,code)=>{
    if(!fromWindow(event)||typeof code!=='string'||!/^[a-z]{2}$/.test(code)||locale===code)return
    const first=locale===null
    locale=code
    paintTray()
    // The card keeps its page loaded; reload it in the new language.
    if(!first)ui?.reload?.()
  })
  ipcMain.handle('access',event=>{
    if(!fromWindow(event))return false
    if(trusted(true))return true
    void shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility')
    return false
  })
  makeTray()
  open(!hidden)
  if(hidden && mac)app.dock?.hide()
  app.on('activate',reveal)
})
// The tray keeps MovaFlip alive; without one, closing the last window quits.
app.on('window-all-closed',()=>{if(!tray && !mac)app.quit()})
app.on('before-quit',()=>{
  // A downloaded update installs quietly as MovaFlip quits (Windows).
  if(!quitting && up?.state.status === 'ready') up.install({restart: false})
  quitting = true
})
app.on('will-quit',()=>{
  typing?.stop()
  setDouble(false)
  globalShortcut.unregisterAll()
  cloud?.stop()
  ui?.destroy()
})
