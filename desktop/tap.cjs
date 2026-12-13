// Double Ctrl: two quick, clean taps of Ctrl (either one) and nothing else.
// A Ctrl that is held, used in a shortcut (Ctrl+C), or followed by a click
// is not a tap, so copying, zooming and selecting with Ctrl never trigger it.
// Pure: the keyboard hook feeds it events, tests feed it a clock.
const CTRL = new Set([29, 3613])

function taps({onDouble, now = Date.now, gap = 400, hold = 300}) {
  let down = null, dirty = false, last = null
  const reset = () => { last = null }
  return {
    keydown(event) {
      if (CTRL.has(event.keycode)) {
        if (down !== null) return      // auto-repeat of a held Ctrl
        down = now()
        dirty = !!(event.shiftKey || event.altKey || event.metaKey)
        if (last !== null && down - last > gap) last = null
        return
      }
      if (down !== null) dirty = true // a shortcut such as Ctrl+C
      reset()
    },
    keyup(event) {
      if (!CTRL.has(event.keycode) || down === null) return
      const at = now(), held = at - down
      down = null
      if (dirty || held > hold) { dirty = false; return reset() }
      if (last !== null && at - last <= gap) { last = null; onDouble() }
      else last = at
    },
    mousedown() { if (down !== null) dirty = true; reset() }
  }
}

module.exports = {taps, CTRL}
