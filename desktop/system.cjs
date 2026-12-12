// The operating system side of "select and press": synthetic copy and paste,
// held modifier keys, the focused window and caret, secure input, and a
// clipboard that is put back exactly as it was (text, HTML, RTF, image).
// Windows uses user32, macOS CoreGraphics and Carbon, both through koffi.
// Elsewhere there is no adapter and MovaKey falls back to manual copying.

function clipboardOf(clipboard, nativeImage) {
  return {
    save() {
      const formats = clipboard.availableFormats()
      const saved = {}
      if (formats.some(f => f.startsWith('text/plain'))) saved.text = clipboard.readText()
      if (formats.includes('text/html')) saved.html = clipboard.readHTML()
      if (formats.includes('text/rtf')) saved.rtf = clipboard.readRTF()
      if (formats.some(f => f.startsWith('image/'))) {
        const image = clipboard.readImage()
        if (!image.isEmpty()) saved.image = image
      }
      return saved
    },
    restore(saved) {
      if (!Object.keys(saved).length) return clipboard.clear()
      clipboard.write(saved)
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

  const CONTROL = 0x11, SHIFT = 0x10, ALT = 0x12, LWIN = 0x5b, RWIN = 0x5c, SPACE = 0x20
  const UP = 2, EXTENDED = 1
  const extended = new Set([0x25, 0x26, 0x27, 0x28])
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
    selectAll: () => press([CONTROL], 0x41),
    collapse: () => press([], 0x27),
    settle: 450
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
    selectAll: () => press(COMMAND, 0),
    collapse: () => press(0n, 124),
    settle: 450
  }
}

// Returns null where "select and press" cannot work, so the caller keeps the
// manual copy-and-shortcut route.
function system({clipboard, nativeImage}, platform = process.platform) {
  let keys = null
  try {
    const koffi = require('koffi')
    if (platform === 'win32') keys = windows(koffi)
    else if (platform === 'darwin') keys = mac(koffi)
  } catch (error) {
    console.error('MovaKey: system keys unavailable', error)
  }
  if (!keys) return null
  return {...clipboardOf(clipboard, nativeImage), ...keys}
}

module.exports = {system}
