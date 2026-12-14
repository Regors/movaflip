// The card over other applications. It never takes focus: the application
// keeps its caret and selection, and the card's keys (Tab, Enter, Escape,
// arrows) are borrowed as global shortcuts only while it is on screen.
const path = require('node:path')

function card({BrowserWindow, globalShortcut, ipcMain, screen}) {
  let win = null, ready = null, settle = null, timer = null, watch = null

  function make() {
    if (win && !win.isDestroyed()) return win
    win = new BrowserWindow({
      show: false, frame: false, transparent: true, resizable: false, movable: false,
      minimizable: false, maximizable: false, fullscreenable: false, focusable: false,
      skipTaskbar: true, hasShadow: false, alwaysOnTop: true,
      type: process.platform === 'darwin' ? 'panel' : 'toolbar',
      width: 420, height: 200,
      webPreferences: {
        preload: path.join(__dirname, 'card-preload.cjs'),
        sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false
      }
    })
    win.setAlwaysOnTop(true, 'pop-up-menu')
    win.setVisibleOnAllWorkspaces(true, {visibleOnFullScreen: true})
    win.webContents.setWindowOpenHandler(() => ({action: 'deny'}))
    win.webContents.on('will-navigate', e => e.preventDefault())
    win.loadFile(path.join(__dirname, '../dist/card.html'))
    return win
  }

  const loaded = () => new Promise(resolve => {
    const w = make()
    if (!w.webContents.isLoading()) resolve(w)
    else w.webContents.once('did-finish-load', () => resolve(w))
  })

  ipcMain.on('card:ready', (event, size) => {
    if (event.sender !== win?.webContents || !ready) return
    ready(size)
  })
  // Correction while typing: the page holds the typist (src/typing.ts).
  let asked = 0
  const answers = new Map()
  ipcMain.on('card:typed', (event, id, action) => {
    if (event.sender !== win?.webContents) return
    answers.get(id)?.(action ?? null)
    answers.delete(id)
  })
  ipcMain.on('card:fixed', (event, id, result) => {
    if (event.sender !== win?.webContents) return
    const ok = result && typeof result.text === 'string' && Array.isArray(result.changes)
    answers.get(id)?.(ok ? {text: result.text, changes: result.changes} : null)
    answers.delete(id)
  })
  ipcMain.on('card:choose', (event, text) => {
    if (event.sender !== win?.webContents) return
    if (typeof text === 'string') return settle?.(text)
    // A request to translate carries only the target language.
    const to = text?.translate
    settle?.(typeof to === 'string' && /^[a-z]{2}$/.test(to) ? {translate: to} : null)
  })

  // Place the card just under the caret, or the pointer when the
  // application does not expose a caret, and keep it on that display.
  function place(size, caret) {
    let point = screen.getCursorScreenPoint()
    if (caret) point = caret.physical && screen.screenToDipPoint ? screen.screenToDipPoint(caret) : caret
    const area = screen.getDisplayNearestPoint(point).workArea
    const width = Math.min(size.width, area.width), height = Math.min(size.height, area.height)
    let x = Math.round(point.x - 22), y = Math.round(point.y + 4)
    if (y + height > area.y + area.height) y = Math.round(point.y - height - 22)
    x = Math.max(area.x, Math.min(x, area.x + area.width - width))
    y = Math.max(area.y, Math.min(y, area.y + area.height - height))
    win.setBounds({x, y, width, height})
  }

  // The page answers in a few milliseconds; if it never does, give up
  // rather than leave MovaFlip waiting with the shortcut dead.
  const within = (promise, ms, fallback) => Promise.race([promise, new Promise(r => setTimeout(() => r(fallback), ms))])

  async function present(job, caret) {
    const w = await within(loaded(), 5000, null)
    if (!w) return {count: 0, width: 0, height: 0, failed: true}
    const size = await within(new Promise(resolve => {
      ready = resolve
      w.webContents.send('card:show', job)
    }), 2000, {count: 0, width: 0, height: 0, failed: true})
    ready = null
    if (size.failed) return size
    place(size, caret)
    w.showInactive()
    return size
  }

  const keys = {Tab: 'apply', Enter: 'apply', Up: 'up', Down: 'down'}
  function borrow() {
    for (const [accelerator, key] of Object.entries(keys)) {
      globalShortcut.register(accelerator, () => win?.webContents.send('card:key', key))
    }
    globalShortcut.register('Escape', () => settle?.(null))
  }
  function giveBack() {
    for (const accelerator of [...Object.keys(keys), 'Escape']) globalShortcut.unregister(accelerator)
  }

  function hide() {
    clearTimeout(timer)
    clearInterval(watch)
    giveBack()
    settle = null
    if (win && !win.isDestroyed()) win.hide()
  }

  return {
    // Resolves with the chosen text, or null for Escape, a click elsewhere,
    // a change of window or a long wait.
    async ask(text, caret, {moved} = {}, job = {mode: 'ask', text}) {
      hide()
      const size = await present(job, caret)
      if (size.failed) return null
      if (!size.count) {
        timer = setTimeout(hide, 1400)
        return null
      }
      return new Promise(resolve => {
        settle = value => { hide(); resolve(value) }
        borrow()
        timer = setTimeout(() => settle?.(null), 15000)
        if (moved) watch = setInterval(() => { if (moved()) settle?.(null) }, 200)
      })
    },
    // Double Ctrl, once: may the whole field go to the AI service?
    // Resolves with 'ai', 'local', or null (Escape: ask again next time).
    async consent(caret, {moved, via = 'own'} = {}) {
      const answer = await this.ask('', caret, {moved}, {mode: 'consent', via})
      return answer === 'ai' || answer === 'local' ? answer : null
    },
    // A notice that stays until the work is done (translation).
    async working(code, caret) {
      hide()
      await present({mode: 'notice', code}, caret)
      timer = setTimeout(hide, 60000)
    },
    hide: () => hide(),
    notice(code, caret, values) {
      hide()
      void present({mode: 'notice', code, values}, caret).then(() => { timer = setTimeout(hide, 2200) })
      return code
    },
    // Load the page ahead of the first press, so the card appears at once.
    warm: () => void loaded(),
    async typing(key, layout) {
      const w = await loaded()
      const id = ++asked
      return new Promise(resolve => {
        answers.set(id, resolve)
        w.webContents.send('card:typing', id, key, layout)
        setTimeout(() => { if (answers.delete(id)) resolve(null) }, 500)
      })
    },
    // Double Ctrl: the page fixes spelling and layout (src/spell.ts). The
    // first call builds the index; later ones take a few milliseconds.
    async fix(text) {
      const w = await within(loaded(), 5000, null)
      if (!w) return null
      const id = ++asked
      return new Promise(resolve => {
        answers.set(id, resolve)
        w.webContents.send('card:fix', id, text)
        setTimeout(() => { if (answers.delete(id)) resolve(null) }, 4000)
      })
    },
    // For the end-to-end check: whether a question is open, and a picture.
    get open() { return !!settle },
    shot: () => win.webContents.capturePage(),
    press: key => key === 'escape' ? settle?.(null) : win?.webContents.send('card:key', key),
    hide,
    reload() { hide(); if (win && !win.isDestroyed()) win.webContents.reload() },
    destroy() { hide(); win?.destroy(); win = null }
  }
}

module.exports = {card}
