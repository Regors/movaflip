import '../tools/dictionaries.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Typist} from '../src/typing.ts'

// Types a string key by key as the hook would report it: QWERTY characters,
// spaces, Backspace as "\b", a break as "\n". The layout is what the system
// had active. Returns the screen as an application would show it.
function session(prefer = 'uk') {
  const typist = new Typist(() => ({prefer, ignored: new Set()}))
  let screen = '', layout = 'en'
  const actions = []
  const keys = {
    use(l) { layout = l; return keys },
    type(text) {
      for (const ch of text) {
        if (ch === ' ') { screen += ' '; act(typist.key({kind: 'space'}, layout)) }
        else if (ch === '\b') { screen = screen.slice(0, -1); act(typist.key({kind: 'backspace'}, layout)) }
        else if (ch === '\n') { screen += '\n'; act(typist.key({kind: 'break'}, layout)) }
        else {
          // What the key prints in the active layout.
          screen += layout === 'en' ? ch : convertKey(ch, layout)
          act(typist.key({kind: 'char', qwerty: ch}, layout))
        }
      }
      return keys
    },
    get screen() { return screen },
    get layout() { return layout },
    actions, typist
  }
  function act(action) {
    if (!action) return
    actions.push(action)
    screen = screen.slice(0, screen.length - action.erase) + action.insert
    layout = action.layout
  }
  return keys
}
const en = "qwertyuiop[]asdfghjkl;'zxcvbnm,.QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>"
const map = {
  uk: "йцукенгшщзхїфівапролджєячсмитьбюЙЦУКЕНГШЩЗХЇФІВАПРОЛДЖЄЯЧСМИТЬБЮ",
  ru: "йцукенгшщзхъфывапролджэячсмитьбюЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ"
}
const convertKey = (ch, layout) => { const i = en.indexOf(ch); return i < 0 ? ch : map[layout][i] }

test('a confident word is fixed after the space and the layout follows',()=>{
  const s = session().type('ghbdsn ')
  assert.equal(s.screen, 'привіт ')
  assert.equal(s.layout, 'uk', 'the next word comes out right by itself')
  s.type('ckfdf ')
  assert.equal(s.screen, 'привіт слава ', 'the same keys now print Ukrainian, nothing to fix')
  assert.equal(s.actions.length, 1)
})

test('the word is never touched while it is being typed',()=>{
  const s = session().type('ghbds')
  assert.equal(s.screen, 'ghbds')
  assert.deepEqual(s.actions, [])
})

test('a capital at the start of a sentence is kept',()=>{
  assert.equal(session().type('Ghbdsn ').screen, 'Привіт ')
  assert.equal(session('ru').type('Ghbdtn ').screen, 'Привет ')
})

test('Backspace right after a fix puts the original back, and it is kept',()=>{
  const s = session().type('ghbdsn ')
  s.type('\b')
  assert.equal(s.screen, 'ghbdsn ')
  assert.equal(s.layout, 'en')
  s.type('ghbdsn ')
  assert.equal(s.screen, 'ghbdsn ghbdsn ', 'the person said no: left alone from now on')
})

test('Backspace later is just Backspace',()=>{
  const s = session().type('ghbdsn ckf')
  s.type('\b')
  assert.equal(s.screen, 'привіт сл')
  assert.equal(s.actions.length, 1)
})

test('English, short words, ambiguous words and long runs stay as typed',()=>{
  for (const text of ['hello world ', 'vs code ', 'ok ', 'irjks ', 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0 ']) {
    const s = session().type(text)
    assert.equal(s.screen, text, text)
  }
})

test('Cyrillic typed for English comes back as English',()=>{
  const s = session().use('uk').type('ckjdj ')
  assert.equal(s.screen, 'слово ', 'Ukrainian typed right stays')
  const r = session().use('ru').type('world ')
  assert.equal(r.screen, 'world ')
  assert.equal(r.layout, 'en')
})

test('a break forgets the context',()=>{
  const s = session().type('ghbdsn \n')
  assert.equal(s.typist.key({kind: 'backspace'}, 'uk'), null, 'no undo across a break')
})

test('unknown layout: nothing is done',()=>{
  const typist = new Typist(() => ({prefer: 'uk', ignored: new Set()}))
  for (const ch of 'ghbdsn') typist.key({kind: 'char', qwerty: ch}, null)
  assert.equal(typist.key({kind: 'space'}, null), null)
})

test('the dictionary is respected',()=>{
  const typist = new Typist(() => ({prefer: 'uk', ignored: new Set(['ghbdsn'])}))
  for (const ch of 'ghbdsn') typist.key({kind: 'char', qwerty: ch}, 'en')
  assert.equal(typist.key({kind: 'space'}, 'en'), null)
})
