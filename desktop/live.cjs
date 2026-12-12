// Correction while typing in any application. The keyboard hook reports
// physical keys; src/typing.ts (hosted in the card page) decides; the system
// adapter erases and types. Nothing is written anywhere: the current word and
// a few words of context live in memory and are dropped at every break.
//
// Off by default. Never acts on Enter or Tab, only after a space, so a
// password confirmed with Enter is not touched; on macOS secure input (every
// password field) blinds the hook entirely.

// PC scan codes (what uiohook reports) → the US QWERTY character, plain and shifted.
const rows = [
  [2, '1234567890-=', '!@#$%^&*()_+'],
  [16, 'qwertyuiop[]', 'QWERTYUIOP{}'],
  [30, "asdfghjkl;'`", 'ASDFGHJKL:"~'],
  [43, '\\zxcvbnm,./', '|ZXCVBNM<>?']
]
const keys = new Map()
for (const [start, plain, shifted] of rows) {
  for (let i = 0; i < plain.length; i++) keys.set(start + i, [plain[i], shifted[i]])
}
const SPACE = 57, BACKSPACE = 14
const quiet = new Set([42, 54, 29, 3613, 56, 3640, 3675, 3676, 58]) // Shift, Ctrl, Alt, Meta, Caps Lock

// What a key means for the word being typed.
function meaning(event, capsLock) {
  if (quiet.has(event.keycode)) return null
  if (event.ctrlKey || event.altKey || event.metaKey) return {kind: 'break'}
  if (event.keycode === SPACE) return {kind: 'space'}
  if (event.keycode === BACKSPACE) return {kind: 'backspace'}
  const pair = keys.get(event.keycode)
  if (!pair) return {kind: 'break'}
  let char = pair[event.shiftKey ? 1 : 0]
  if (capsLock && /[a-z]/i.test(pair[0])) char = event.shiftKey ? pair[0] : pair[1]
  return {kind: 'char', qwerty: char}
}

// hook: uiohook-napi's uIOhook; decide(key, layout) → Promise<action|null>.
// Programs where typing correction never acts: terminals, password
// managers, remote desktops. The person can add more in Settings.
const always = ['windowsterminal.exe', 'wt.exe', 'cmd.exe', 'powershell.exe', 'pwsh.exe', 'conhost.exe', 'putty.exe',
  'mintty.exe', 'alacritty.exe', 'wezterm-gui.exe', 'keepass.exe', 'keepassxc.exe', '1password.exe', 'bitwarden.exe',
  'mstsc.exe', 'vmconnect.exe']

function live({hook, sys, decide, now = Date.now}) {
  let on = false
  let excluded = new Set(always)
  let echo = {backspaces: 0, until: 0}  // our own Backspaces coming back through the hook
  let chain = Promise.resolve()

  async function act(action) {
    if (!action) return
    // Password fields (macOS reports them) and excluded programs: hands off.
    if (sys.secure?.() || excluded.has(sys.app?.() ?? '')) return
    echo = {backspaces: action.erase, until: now() + 400}
    sys.type(action.erase, action.insert)
    sys.switchTo(action.layout)
  }

  function onKey(event) {
    // Injected Unicode characters arrive without a scan code; our Backspaces
    // arrive as Backspaces: skip exactly those.
    if (!event.keycode) return
    if (event.keycode === BACKSPACE && echo.backspaces > 0 && now() < echo.until) {
      echo.backspaces--
      return
    }
    const key = meaning(event, sys.capsLock())
    if (!key) return
    // Ask the layout only when it matters, and keep decisions in order.
    const needs = key.kind === 'space' || key.kind === 'backspace'
    chain = chain.then(() => decide(key, needs ? sys.layout() : null)).then(act).catch(() => {})
  }
  const onClick = () => { if (on) chain = chain.then(() => decide({kind: 'break'}, null)).catch(() => {}) }

  hook.on('keydown', event => { if (on) onKey(event) })
  hook.on('mousedown', onClick)
  return {
    start() { if (on) return true; hook.start(); on = true; return true },
    stop() { if (!on) return; on = false; hook.stop() },
    exclude(names) { excluded = new Set([...always, ...names.map(n => String(n).trim().toLowerCase()).filter(Boolean)]) },
    get on() { return on }
  }
}

module.exports = {live, meaning, always}
