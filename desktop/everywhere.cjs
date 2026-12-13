// "Select and press" in any application: take the selection (or the word
// before the caret), ask the person, and replace only if nothing moved.
// sys is the operating system (desktop/system.cjs), ui the card near the caret.
// Both are injected so the rules can be tested without a desktop.

const limit = 12000

function everywhere({sys, ui, translate = null, wait = ms => new Promise(r => setTimeout(r, ms))}) {
  let busy = false

  // Clear, copy, and wait for the application to fill the clipboard. Office
  // and browsers answer within a few dozen milliseconds; give up after ~600.
  async function grab() {
    await sys.clear()
    sys.copy()
    for (let i = 0; i < 15; i++) {
      await wait(40)
      const text = await sys.read()
      if (text) return text
    }
    return ''
  }

  async function run() {
    if (busy) return 'busy'
    busy = true
    let saved = null
    let auto = false, outcome = 'cancel'
    try {
      // The shortcut's own keys are still down. Copying now would send
      // Ctrl+Shift+C, which opens developer tools in browsers.
      if (!await sys.released()) return outcome = ui.notice('keys')
      if (sys.secure()) return outcome = ui.notice('secure')
      saved = await sys.save()
      const target = sys.foreground()
      const caret = sys.caret()
      let text = await grab()
      if (!text) {
        // Nothing selected: take the word before the caret, as Punto does.
        auto = true
        sys.selectWord()
        text = await grab()
      }
      if (!text.trim()) return outcome = ui.notice('empty')
      if (text.length > limit) return outcome = ui.notice('long')
      let choice = await ui.ask(text, caret, {
        moved: () => sys.foreground() !== target
      })
      if (choice == null) return outcome = 'cancel'
      if (typeof choice === 'object') {
        // Translation: the only path here that sends text to the cloud, and
        // only because the person picked it in the card.
        if (!translate) return outcome = ui.notice('cloud', caret)
        if (text.length > 4000) return outcome = ui.notice('longTranslate', caret)
        await ui.working('translating', caret)
        try { choice = await translate(text, choice.translate) }
        catch (error) { return outcome = ui.notice(error?.message === 'pro' ? 'pro' : 'cloud', caret) }
        ui.hide()
        if (!choice) return outcome = ui.notice('same', caret)
      }
      if (sys.foreground() !== target) return outcome = ui.notice('moved')
      // Typed or clicked meanwhile? Then the selection is not what we fixed.
      const again = await grab()
      if (again !== text) {
        auto = false
        return outcome = ui.notice('changed')
      }
      await sys.write(choice)
      sys.paste()
      auto = false
      await wait(sys.settle)
      return outcome = 'replaced'
    } finally {
      // Leave no selection we made ourselves, and give the clipboard back.
      if (auto) sys.collapse()
      try { if (saved) await sys.restore(saved) } finally { busy = false }
    }
  }

  // Double Ctrl: fix spelling and layout and finish the last word, with no
  // card to choose from. The selection, or else the line before the caret.
  // The application's own Undo takes it back, because it is one paste.
  async function fix() {
    if (busy) return 'busy'
    busy = true
    let saved = null, auto = false
    try {
      if (!await sys.released()) return ui.notice('keys')
      if (sys.secure()) return ui.notice('secure')
      saved = await sys.save()
      const target = sys.foreground()
      const caret = sys.caret()
      let text = await grab()
      if (!text) {
        sys.selectLine()
        text = await grab()
        // Only a selection that exists can be collapsed without moving the caret.
        auto = !!text
      }
      if (!text.trim()) return ui.notice('empty')
      if (text.length > limit) return ui.notice('long')
      const result = await ui.fix(text)
      if (!result || result.text === text) return ui.notice('clean', caret)
      if (sys.foreground() !== target) return ui.notice('moved')
      const again = await grab()
      if (again !== text) {
        auto = false
        return ui.notice('changed')
      }
      await sys.write(result.text)
      sys.paste()
      auto = false
      await wait(sys.settle)
      ui.notice('fixed', caret, {count: result.changes.length})
      return 'fixed'
    } finally {
      if (auto) sys.collapse()
      try { if (saved) await sys.restore(saved) } finally { busy = false }
    }
  }

  return {run, fix, get busy() { return busy }}
}

module.exports = {everywhere, limit}
