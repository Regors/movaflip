// The operating system side of "select and press": synthetic copy and paste,
// held modifier keys, the focused window and caret, secure input, and a
// clipboard that is put back exactly as it was (text, HTML, RTF, image).
// Windows uses user32, macOS CoreGraphics and Carbon, both through koffi.
// Elsewhere there is no adapter and MovaKey falls back to manual copying.

// Electron 45's clipboard is asynchronous, like the web one. Saving every
// item with every type it carries (raw OS formats included) and writing them
// back restores what the person had copied, not just its text.
function clipboardOf(clipboard, ClipboardItem) {
  return {
    async save() {
      const saved = []
      for (const item of await clipboard.read()) {
        const record = {}
        for (const type of item.types) {
          try { record[type] = await item.getType(type) } catch {}
        }
        if (Object.keys(record).length) saved.push(record)
      }
      return saved
    },
    async restore(saved) {
      if (!saved.length) return clipboard.clear()
      await clipboard.write(saved.map(record => new ClipboardItem(record)))
    },
    clear: () => clipboard.clear(),
    read: () => clipboard.readText(),
    write: text => clipboard.writeText(text)
  }
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

function windows(koffi) {
  const user32 = koffi.load('user32.dll')
  const key = user32.func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)')
  const state = user32.func('int16_t __stdcall GetAsyncKeyState(int vk)')
  const foreground = user32.func('void* __stdcall GetForegroundWindow()')
  const thread = user32.func('uint32_t __stdcall GetWindowThreadProcessId(void* hwnd, void* pid)')
  const RECT = koffi.struct('MovaKeyRect', {left: 'int32_t', top: 'int32_t', right: 'int32_t', bottom: 'int32_t'})
  const INFO = koffi.struct('MovaKeyGuiThreadInfo', {
    cbSize: 'uint32_t', flags: 'uint32_t', hwndActive: 'void*', hwndFocus: 'void*', hwndCapture: 'void*',
    hwndMenuOwner: 'void*', hwndMoveSize: 'void*', hwndCaret: 'void*', rcCaret: RECT
  })
  const POINT = koffi.struct('MovaKeyPoint', {x: 'int32_t', y: 'int32_t'})
  const info = user32.func('bool __stdcall GetGUIThreadInfo(uint32_t thread, _Inout_ MovaKeyGuiThreadInfo *info)')
  const toScreen = user32.func('bool __stdcall ClientToScreen(void* hwnd, _Inout_ MovaKeyPoint *point)')

  const keyboard = user32.func('void* __stdcall GetKeyboardLayout(uint32_t thread)')
  const layouts = user32.func('int __stdcall GetKeyboardLayoutList(int count, _Out_ uint64_t *list)')
  const post = user32.func('bool __stdcall PostMessageW(void* hwnd, uint32_t message, uintptr_t w, intptr_t l)')
  const toggled = user32.func('int16_t __stdcall GetKeyState(int vk)')
  const owner = user32.func('uint32_t __stdcall GetWindowThreadProcessId(void* hwnd, _Out_ uint32_t *pid)')
  const kernel32 = koffi.load('kernel32.dll')
  const openProcess = kernel32.func('void* __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)')
  const imageName = kernel32.func('bool __stdcall QueryFullProcessImageNameW(void* process, uint32_t flags, void* name, _Inout_ uint32_t *size)')
  const closeHandle = kernel32.func('bool __stdcall CloseHandle(void* handle)')
  // The program in front, as its file name ("windowsterminal.exe"),
  // remembered per window so typing does not ask the system on every word.
  let lastWindow = null, lastApp = ''
  const KEYBDINPUT = koffi.struct('MovaKeyKeyboardInput', {wVk: 'uint16_t', wScan: 'uint16_t', dwFlags: 'uint32_t', time: 'uint32_t', dwExtraInfo: 'uintptr_t'})
  // INPUT is a type and a union whose largest member is 32 bytes: 40 in all.
  const INPUT = koffi.struct('MovaKeyInput', {type: 'uint32_t', ki: KEYBDINPUT, pad: koffi.array('uint8_t', 8)})
  const send = user32.func('uint32_t __stdcall SendInput(uint32_t count, const MovaKeyInput *inputs, int size)')
  const languages = {0x09: 'en', 0x19: 'ru', 0x22: 'uk'}
  const language = hkl => languages[Number(BigInt(hkl) & 0x3ffn)] ?? null
  const BACK = 0x08, UNICODE = 0x0004, INPUT_CHANGE = 0x0050
  const input = (vk, scan, flags) => ({type: 1, ki: {wVk: vk, wScan: scan, dwFlags: flags, time: 0, dwExtraInfo: 0}, pad: [0, 0, 0, 0, 0, 0, 0, 0]})

  const CONTROL = 0x11, SHIFT = 0x10, ALT = 0x12, LWIN = 0x5b, RWIN = 0x5c, SPACE = 0x20
  const UP = 2, EXTENDED = 1
  const extended = new Set([0x24, 0x25, 0x26, 0x27, 0x28])
  function press(mods, vk) {
    const flag = extended.has(vk) ? EXTENDED : 0
    for (const m of mods) key(m, 0, 0, 0)
    key(vk, 0, flag, 0)
    key(vk, 0, flag | UP, 0)
    for (const m of [...mods].reverse()) key(m, 0, UP, 0)
  }
  const down = vk => (state(vk) & 0x8000) !== 0
  return {
    released: async () => {
      for (let i = 0; i < 75; i++) {
        if (![CONTROL, SHIFT, ALT, LWIN, RWIN, SPACE].some(down)) return true
        await sleep(20)
      }
      return false
    },
    // Windows offers no reliable "this is a password box" for every toolkit;
    // password boxes refuse to copy, so the flow ends with "nothing selected".
    secure: () => false,
    foreground: () => {
      const hwnd = foreground()
      return hwnd ? String(koffi.address(hwnd)) : 'none'
    },
    app: () => {
      const hwnd = foreground()
      if (!hwnd) return ''
      const id = String(koffi.address(hwnd))
      if (id === lastWindow) return lastApp
      const pid = [0]
      owner(hwnd, pid)
      let name = ''
      const process = pid[0] ? openProcess(0x1000, false, pid[0]) : null
      if (process) {
        const buffer = Buffer.alloc(1040), size = [520]
        if (imageName(process, 0, buffer, size)) name = buffer.toString('utf16le', 0, size[0] * 2).split('\\').pop().toLowerCase()
        closeHandle(process)
      }
      lastWindow = id
      return lastApp = name
    },
    caret: () => {
      const hwnd = foreground()
      if (!hwnd) return null
      const gui = {cbSize: koffi.sizeof(INFO)}
      if (!info(thread(hwnd, null), gui) || !gui.hwndCaret) return null
      const point = {x: gui.rcCaret.left, y: gui.rcCaret.bottom}
      if (!toScreen(gui.hwndCaret, point)) return null
      return {x: point.x, y: point.y, physical: true}
    },
    copy: () => press([CONTROL], 0x43),
    paste: () => press([CONTROL], 0x56),
    selectWord: () => press([CONTROL, SHIFT], 0x25),
    selectLine: () => press([SHIFT], 0x24),
    selectAll: () => press([CONTROL], 0x41),
    collapse: () => press([], 0x27),
    settle: 450,
    // For correction while typing.
    layout: () => {
      const hwnd = foreground()
      if (!hwnd) return null
      return language(koffi.address(keyboard(thread(hwnd, null))))
    },
    switchTo: lang => {
      const hwnd = foreground()
      const list = new BigUint64Array(16)
      const count = layouts(16, list)
      const hkl = [...list.slice(0, count)].find(h => language(h) === lang)
      if (hwnd && hkl) post(hwnd, INPUT_CHANGE, 0, hkl)
      return !!hkl
    },
    // Erase with Backspace, then type any text as Unicode, whatever the layout.
    type: (erase, text) => {
      const inputs = []
      for (let i = 0; i < erase; i++) inputs.push(input(BACK, 0, 0), input(BACK, 0, UP))
      for (let i = 0; i < text.length; i++) {
        const unit = text.charCodeAt(i)
        inputs.push(input(0, unit, UNICODE), input(0, unit, UNICODE | UP))
      }
      return send(inputs.length, inputs, koffi.sizeof(INPUT)) === inputs.length
    },
    capsLock: () => (toggled(0x14) & 1) === 1
  }
}

function mac(koffi) {
  const cg = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics')
  const cf = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation')
  const carbon = koffi.load('/System/Library/Frameworks/Carbon.framework/Carbon')
  const create = cg.func('void* CGEventCreateKeyboardEvent(void* source, uint16_t key, bool down)')
  const flags = cg.func('void CGEventSetFlags(void* event, uint64_t flags)')
  const post = cg.func('void CGEventPost(uint32_t tap, void* event)')
  const held = cg.func('uint64_t CGEventSourceFlagsState(int32_t state)')
  const keyDown = cg.func('bool CGEventSourceKeyState(int32_t state, uint16_t key)')
  const release = cf.func('void CFRelease(void* object)')
  const secure = carbon.func('bool IsSecureEventInputEnabled()')
  const unicode = cg.func('void CGEventKeyboardSetUnicodeString(void* event, long length, const uint16_t *text)')
  const current = carbon.func('void* TISCopyCurrentKeyboardInputSource()')
  const property = carbon.func('void* TISGetInputSourceProperty(void* source, void* key)')
  const sources = carbon.func('void* TISCreateInputSourceList(void* properties, bool all)')
  const select = carbon.func('int32_t TISSelectInputSource(void* source)')
  const count = cf.func('long CFArrayGetCount(void* array)')
  const item = cf.func('void* CFArrayGetValueAtIndex(void* array, long index)')
  const cstring = cf.func('bool CFStringGetCString(void* text, _Out_ uint8_t *buffer, long size, uint32_t encoding)')
  const equal = cf.func('bool CFEqual(void* a, void* b)')
  const constant = (lib, name) => koffi.decode(lib.symbol(name, 'void *'), 'void *')
  const LANGUAGES = constant(carbon, 'kTISPropertyInputSourceLanguages')
  const CATEGORY = constant(carbon, 'kTISPropertyInputSourceCategory')
  const KEYBOARD = constant(carbon, 'kTISCategoryKeyboardInputSource')
  const SELECTABLE = constant(carbon, 'kTISPropertyInputSourceIsSelectCapable')
  const TRUE = constant(cf, 'kCFBooleanTrue')
  const UTF8 = 0x08000100
  function string(ref) {
    const buffer = Buffer.alloc(64)
    return ref && cstring(ref, buffer, buffer.length, UTF8) ? buffer.toString('utf8', 0, buffer.indexOf(0)) : ''
  }
  function languageOf(source) {
    const list = property(source, LANGUAGES)
    if (!list || !count(list)) return null
    const code = string(item(list, 0)).slice(0, 2)
    return ['en', 'uk', 'ru'].includes(code) ? code : null
  }

  const COMMAND = 0x100000n, SHIFT = 0x20000n, OPTION = 0x80000n, CONTROL = 0x40000n
  const HID = 1, SPACE = 49
  function send(code, mask, down) {
    const event = create(null, code, down)
    flags(event, mask)
    post(0, event)
    release(event)
  }
  const press = (mask, code) => { send(code, mask, true); send(code, mask, false) }
  return {
    released: async () => {
      for (let i = 0; i < 75; i++) {
        const now = BigInt(held(HID))
        if (!(now & (COMMAND | SHIFT | OPTION | CONTROL)) && !keyDown(HID, SPACE)) return true
        await sleep(20)
      }
      return false
    },
    // Password fields switch on secure input; synthetic copy must not try.
    secure: () => secure(),
    // Without the Accessibility API there is no cheap frontmost window id;
    // the second copy before pasting still catches a change of field.
    foreground: () => 'front',
    caret: () => null,
    copy: () => press(COMMAND, 8),
    paste: () => press(COMMAND, 9),
    selectWord: () => press(OPTION | SHIFT, 123),
    selectLine: () => press(COMMAND | SHIFT, 123),
    selectAll: () => press(COMMAND, 0),
    collapse: () => press(0n, 124),
    settle: 450,
    layout: () => {
      const source = current()
      if (!source) return null
      const lang = languageOf(source)
      release(source)
      return lang
    },
    switchTo: lang => {
      const list = sources(null, false)
      if (!list) return false
      let done = false
      for (let i = 0; i < count(list) && !done; i++) {
        const source = item(list, i)
        if (!equal(property(source, CATEGORY), KEYBOARD) || !equal(property(source, SELECTABLE), TRUE)) continue
        if (languageOf(source) === lang) done = select(source) === 0
      }
      release(list)
      return done
    },
    type: (erase, text) => {
      for (let i = 0; i < erase; i++) press(0n, 51)
      // Up to 20 UTF-16 units per event; one event per character is safest.
      for (const char of text) {
        const units = Uint16Array.from(char, c => c.charCodeAt(0))
        for (const down of [true, false]) {
          const event = create(null, 0, down)
          unicode(event, units.length, units)
          post(0, event)
          release(event)
        }
      }
      return true
    },
    capsLock: () => (BigInt(held(HID)) & 0x10000n) !== 0n
  }
}

// Returns null where "select and press" cannot work, so the caller keeps the
// manual copy-and-shortcut route.
function system({clipboard, ClipboardItem}, platform = process.platform) {
  let keys = null
  try {
    const koffi = require('koffi')
    if (platform === 'win32') keys = windows(koffi)
    else if (platform === 'darwin') keys = mac(koffi)
  } catch (error) {
    console.error('MovaKey: system keys unavailable', error)
  }
  if (!keys) return null
  return {...clipboardOf(clipboard, ClipboardItem), ...keys}
}

module.exports = {system}
