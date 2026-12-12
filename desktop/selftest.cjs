// End-to-end check on a real desktop, run by CI: MOVAKEY_SELFTEST=<result.json>.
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
        if (process.env.MOVAKEY_SELFTEST_SHOT) fs.writeFileSync(process.env.MOVAKEY_SELFTEST_SHOT, (await ui.shot()).toPNG())
        ui.press('apply')
      }, 50)
    }
    accept()
    step('card', await ui.ask('Ghbdsn', null))
    if (process.platform === 'win32' && sys) {
      const file = path.join(os.tmpdir(), 'movakey-selftest.txt')
      fs.writeFileSync(file, 'Ghbdsn zr cghfdb')
      const notepad = spawn('notepad.exe', [file], {detached: true, stdio: 'ignore'})
      await sleep(2500)
      step('foreground', sys.foreground())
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
    }
  } catch (error) {
    step('error', String(error?.stack || error))
  }
  save()
  app.exit(0)
}

module.exports = {selftest}
