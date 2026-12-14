import '../tools/dictionaries.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {Typist} from '../src/typing.ts'
const {live, meaning} = createRequire(import.meta.url)('../desktop/live.cjs')

const code = Object.fromEntries([...'1234567890-='].map((c, i) => [c, 2 + i]).concat(
  [...'qwertyuiop[]'].map((c, i) => [c, 16 + i]), [...'asdfghjkl;\'`'].map((c, i) => [c, 30 + i]),
  [...'\\zxcvbnm,./'].map((c, i) => [c, 43 + i])))

// A pretend desktop: a hook we can press keys into, an application that prints
// what the active layout gives, and the adapter's erase-and-type.
function desk(layout = 'en') {
  const handlers = {}
  const hook = {on: (name, fn) => { handlers[name] = fn }, start() {}, stop() {}}
  const app = {screen: '', layout, caps: false}
  const print = ch => {
    if (app.layout === 'en') return ch
    const en = "qwertyuiop[]asdfghjkl;'zxcvbnm,.", uk = 'йцукенгшщзхїфівапролджєячсмитьбю', ru = 'йцукенгшщзхъфывапролджэячсмитьбю'
    const lower = ch.toLowerCase(), i = en.indexOf(lower)
    if (i < 0) return ch
    const out = (app.layout === 'uk' ? uk : ru)[i]
    return ch === lower ? out : out.toUpperCase()
  }
  const sys = {
    app: () => app.program ?? 'notepad.exe',
    secure: () => !!app.secure,
    capsLock: () => app.caps,
    layout: () => app.layout,
    switchTo: l => { app.layout = l; return true },
    type: (erase, text) => {
      for (let i = 0; i < erase; i++) { app.screen = app.screen.slice(0, -1); handlers.keydown({keycode: 14}) }
      app.screen += text
      for (const _ of text) handlers.keydown({keycode: 0})   // Unicode echoes
    }
  }
  const typist = new Typist(() => ({prefer: 'uk', ignored: new Set()}))
  const flow = live({hook, sys, decide: async (key, l) => typist.key(key, l)})
  flow.start()
  const settle = () => new Promise(r => setTimeout(r, 5))
  return {
    app, flow,
    async type(text, mods = {}) {
      for (const ch of text) {
        if (ch === ' ') { app.screen += ' '; handlers.keydown({keycode: 57, ...mods}) }
        else if (ch === '\b') { app.screen = app.screen.slice(0, -1); handlers.keydown({keycode: 14, ...mods}) }
        else if (ch === '\n') { app.screen += '\n'; handlers.keydown({keycode: 28, ...mods}) }
        else {
          const lower = ch.toLowerCase()
          const shift = ch !== lower
          app.screen += print(ch)
          handlers.keydown({keycode: code[lower], shiftKey: shift, ...mods})
        }
        await settle()
      }
    },
    click: () => handlers.mousedown({})
  }
}

test('keys mean what QWERTY prints, with Shift and Caps Lock',()=>{
  assert.deepEqual(meaning({keycode: 34}, false), {kind: 'char', qwerty: 'g'})
  assert.deepEqual(meaning({keycode: 34, shiftKey: true}, false), {kind: 'char', qwerty: 'G'})
  assert.deepEqual(meaning({keycode: 34}, true), {kind: 'char', qwerty: 'G'})
  assert.deepEqual(meaning({keycode: 34, shiftKey: true}, true), {kind: 'char', qwerty: 'g'})
  assert.deepEqual(meaning({keycode: 51}, true), {kind: 'char', qwerty: ','}, 'Caps Lock leaves punctuation alone')
  assert.deepEqual(meaning({keycode: 39, shiftKey: true}, false), {kind: 'char', qwerty: ':'})
  assert.deepEqual(meaning({keycode: 46, ctrlKey: true}, false), {kind: 'break'}, 'Ctrl+C is a shortcut')
  assert.deepEqual(meaning({keycode: 28}, false), {kind: 'break'}, 'Enter')
  assert.equal(meaning({keycode: 42}, false), null, 'Shift alone')
})

test('typing in another app: fixed after the space, layout switched',async()=>{
  const d = desk()
  await d.type('Ghbdsn ')
  assert.equal(d.app.screen, 'Привіт ')
  assert.equal(d.app.layout, 'uk')
  await d.type('zr cghfdb ')
  assert.equal(d.app.screen, 'Привіт як справи ', 'the next words come out right by themselves')
})

test('Backspace right after the fix brings the original back',async()=>{
  const d = desk()
  await d.type('ghbdsn ')
  await d.type('\b')
  assert.equal(d.app.screen, 'ghbdsn ')
  assert.equal(d.app.layout, 'en')
})

test('English, Enter and shortcuts are left alone',async()=>{
  const d = desk()
  await d.type('hello world ')
  await d.type('ghbdsn\n')
  assert.equal(d.app.screen, 'hello world ghbdsn\n', 'Enter ends a word without fixing: passwords end with Enter')
})

test('a click forgets the word being typed',async()=>{
  const d = desk()
  await d.type('ghb')
  d.click()
  await d.type('dsn ')
  assert.equal(d.app.screen, 'ghbdsn ', 'only "dsn" was seen after the click: not a word, not touched')
})

test('switched off: nothing happens',async()=>{
  const d = desk()
  d.flow.stop()
  await d.type('ghbdsn ')
  assert.equal(d.app.screen, 'ghbdsn ')
})

test('terminals, password managers, password fields and listed apps are left alone',async()=>{
  for (const [setup, why] of [[a => { a.program = 'windowsterminal.exe' }, 'terminal'], [a => { a.program = 'keepassxc.exe' }, 'passwords'],
    [a => { a.secure = true }, 'secure input'], [(a, flow) => { a.program = 'telegram.exe'; flow.exclude(['Telegram.exe']) }, 'listed']]) {
    const d = desk('en')
    setup(d.app, d.flow)
    await d.type('ghbdsn ')
    assert.equal(d.app.screen, 'ghbdsn ', why)
  }
  const d = desk('en')
  d.flow.exclude(['Telegram.exe'])
  await d.type('ghbdsn ')
  assert.equal(d.app.screen, 'привіт ', 'other programs still get fixed')
})
