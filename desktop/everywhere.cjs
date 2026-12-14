// "Select and press" in any application: take the selection (or the word
// before the caret), ask the person, and replace only if nothing moved.
// sys is the operating system (desktop/system.cjs), ui the card near the caret.
// Both are injected so the rules can be tested without a desktop.

const limit = 12000

function everywhere({sys, ui, translate = null, proofread = null, wait = ms => new Promise(r => setTimeout(r, ms))}) {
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

  // Double Ctrl: the whole field, no selection needed. Proofread by the
  // person's AI service when they agreed to it, else on the device (spelling,
  // layout, the unfinished last word). One paste, so the application's own
  // Undo takes it back.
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
      sys.selectAll()
      const text = await grab()
      // Only a selection that exists can be collapsed without moving the caret.
      auto = !!text
      if (!text.trim()) return ui.notice('empty')
      if (text.length > limit) return ui.notice('long')
      // The device first: layout and sound-alike spelling are its strength.
      // Then the AI, if the person agreed, polishes that draft: grammar,
      // punctuation, English. Measured on the live server: given raw
      // «Пропаную вам дагавар» or `Ghbdtn, rfr ltkf?` the model left the
      // first as is and translated the second; given the local draft it
      // only fixes what's left.
      let result = await ui.fix(text)
      if (proofread) {
        try { result = await proofread(result?.text ?? text, caret, () => sys.foreground() !== target) ?? result }
        catch {}
      }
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
      ui.notice('fixed', caret, {n: result.changes.length || changed(text, result.text)})
      return 'fixed'
    } finally {
      if (auto) sys.collapse()
      try { if (saved) await sys.restore(saved) } finally { busy = false }
    }
  }

  return {run, fix, get busy() { return busy }}
}

// How many words of the new text are not in the old one, in order (LCS).
function changed(before, after) {
  const a = before.split(/\s+/).filter(Boolean), b = after.split(/\s+/).filter(Boolean)
  if (a.length * b.length > 1e6) return Math.max(1, Math.abs(a.length - b.length))
  let row = new Array(b.length + 1).fill(0)
  for (const word of a) {
    const next = [0]
    for (let j = 0; j < b.length; j++) next.push(word === b[j] ? row[j] + 1 : Math.max(row[j + 1], next[j]))
    row = next
  }
  return Math.max(1, b.length - row[b.length])
}

module.exports = {everywhere, limit, changed}
