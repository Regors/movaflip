import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {taps} = createRequire(import.meta.url)('../desktop/tap.cjs')

// Play keys against a fake clock: ['down', 29, at], ['up', 29, at], ['click', at].
function play(events, options = {}) {
  let time = 0, fired = 0
  const t = taps({onDouble: () => fired++, now: () => time, ...options})
  for (const [kind, a, b] of events) {
    if (kind === 'click') { time = a; t.mousedown(); continue }
    time = b
    t[kind === 'down' ? 'keydown' : 'keyup']({keycode: a})
  }
  return fired
}
const tap = (at, key = 29) => [['down', key, at], ['up', key, at + 60]]

test('two quick taps fire once', () => {
  assert.equal(play([...tap(0), ...tap(200)]), 1)
  assert.equal(play([...tap(0), ...tap(200, 3613)]), 1, 'left then right Ctrl')
  assert.equal(play([...tap(0), ...tap(200), ...tap(400)]), 1, 'a third tap starts over')
})

test('slow taps, held Ctrl and auto-repeat do not fire', () => {
  assert.equal(play([...tap(0), ...tap(900)]), 0)
  assert.equal(play([['down', 29, 0], ['up', 29, 500], ...tap(600)]), 0, 'held too long')
  assert.equal(play([['down', 29, 0], ['down', 29, 30], ['down', 29, 60], ['up', 29, 90], ...tap(200)]), 1, 'repeats are one press')
})

test('shortcuts and clicks in between do not fire', () => {
  assert.equal(play([['down', 29, 0], ['down', 46, 20], ['up', 29, 60], ...tap(200)]), 0, 'Ctrl+C then Ctrl')
  assert.equal(play([...tap(0), ['down', 30, 100], ...tap(200)]), 0, 'a letter between')
  assert.equal(play([...tap(0), ['click', 100], ...tap(200)]), 0, 'a click between')
  assert.equal(play([['down', 29, 0], ['click', 30], ['up', 29, 60], ...tap(200)]), 0, 'Ctrl+click')
})
