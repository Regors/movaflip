// End-to-end check on a real desktop, run by CI: MOVAFLIP_SELFTEST=<result.json>.
// Everywhere: the native module loads and the card offers a fix.
// On Windows also: type wrong-layout text into Notepad, select it, run the
// real flow with the real card, accept with the card's key, read it back.
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {spawn} = require('node:child_process')

const sleep = ms => new Promise(r => setTimeout(r, ms))

async function selftest(electron, out) {
  const {app} = electron
  const result = {platform: process.platform, steps: {}}
  // Written after every step, so a hang still shows how far it got.
  const save = () => fs.writeFileSync(out, JSON.stringify(result, null, 2))
  const step = (name, value) => { result.steps[name] = value; console.log('selftest', name, JSON.stringify(value)); save() }
  setTimeout(() => { step('error', 'timeout'); app.exit(1) }, 90000)
  try {
    const sys = require('./system.cjs').system(electron)
    step('native', !!sys)
    const ui = require('./card.cjs').card(electron)
    electron.app.on('web-contents-created', (_e, contents) => contents.on('console-message', (_ev, level, message) => step('console', message)))
    // Accept the first offer once the card is on screen; keep a picture.
    const accept = () => {
      const poll = setInterval(async () => {
        if (!ui.open) return
        clearInterval(poll)
        await sleep(250)
        if (process.env.MOVAFLIP_SELFTEST_SHOT) fs.writeFileSync(process.env.MOVAFLIP_SELFTEST_SHOT, (await ui.shot()).toPNG())
        ui.press('apply')
      }, 50)
    }
    accept()
    step('card', await ui.ask('Ghbdsn', null))
    if (process.platform === 'win32' && sys) {
      const file = path.join(os.tmpdir(), 'movaflip-selftest.txt')
      fs.writeFileSync(file, 'Ghbdsn zr cghfdb')
      const notepad = spawn('notepad.exe', [file], {detached: true, stdio: 'ignore'})
      await sleep(2500)
      step('foreground', sys.foreground())
      step('app', sys.app())
      sys.selectAll()
      const flow = require('./everywhere.cjs').everywhere({sys, ui})
      accept()
      step('flow', await flow.run())
      await sleep(600)
      sys.selectAll()
      await sys.clear(); sys.copy(); await sleep(300)
      step('notepad', await sys.read())
      try { process.kill(notepad.pid) } catch {}
      spawn('taskkill', ['/IM', 'notepad.exe', '/F'], {stdio: 'ignore'})
      await sleep(800)

      // Correction while typing: real key presses into an empty Notepad.
      const blank = path.join(os.tmpdir(), 'movaflip-typing.txt')
      fs.writeFileSync(blank, '')
      spawn('notepad.exe', [blank], {detached: true, stdio: 'ignore'})
      await sleep(2500)
      const hook = require('./hook.cjs').shared(require('uiohook-napi').uIOhook)
      const typing = require('./live.cjs').live({hook, sys, decide: (k, l) => ui.typing(k, l)})
      typing.start()
      await sleep(500)
      step('layout', sys.layout())
      const koffi = require('koffi')
      const key = koffi.load('user32.dll').func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)')
      const scan = {G: 0x22, H: 0x23, B: 0x30, D: 0x20, S: 0x1f, N: 0x31, ' ': 0x39}
      for (const ch of 'GHBDSN ') {
        key(ch.charCodeAt(0), scan[ch], 0, 0)
        key(ch.charCodeAt(0), scan[ch], 2, 0)
        await sleep(60)
      }
      await sleep(1200)
      sys.selectAll()
      await sys.clear(); sys.copy(); await sleep(300)
      step('typing', await sys.read())
      spawn('taskkill', ['/IM', 'notepad.exe', '/F'], {stdio: 'ignore'})
      await sleep(800)

      // Double Ctrl: two real taps fix the whole field (no AI here: on the device).
      const line = path.join(os.tmpdir(), 'movaflip-double.txt')
      fs.writeFileSync(line, '\ufeffДякую, пропаную дагавар')
      spawn('notepad.exe', [line], {detached: true, stdio: 'ignore'})
      await sleep(2500)
      key(0x11, 0x1d, 0, 0); key(0x23, 0x4f, 1, 0); key(0x23, 0x4f, 3, 0); key(0x11, 0x1d, 2, 0)   // Ctrl+End
      await sleep(400)
      const double = require('./everywhere.cjs').everywhere({sys, ui})
      let fixed = null
      const tap = require('./tap.cjs').taps({onDouble: () => { fixed ??= double.fix() }})
      hook.on('keydown', e => tap.keydown(e))
      hook.on('keyup', e => tap.keyup(e))
      for (let i = 0; i < 2; i++) {
        key(0x11, 0x1d, 0, 0); await sleep(50); key(0x11, 0x1d, 2, 0); await sleep(120)
      }
      await sleep(1500)
      step('double', await fixed)
      await sleep(600)
      typing.stop()
      sys.selectAll()
      await sys.clear(); sys.copy(); await sleep(300)
      step('doubleText', await sys.read())
      spawn('taskkill', ['/IM', 'notepad.exe', '/F'], {stdio: 'ignore'})
    }
  } catch (error) {
    step('error', String(error?.stack || error))
  }
  save()
  app.exit(0)
}

module.exports = {selftest}
