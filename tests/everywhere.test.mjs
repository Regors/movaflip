import '../tools/dictionaries.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {proposals} from '../src/everywhere.ts'
const {everywhere} = createRequire(import.meta.url)('../desktop/everywhere.cjs')

const texts = list => list.map(p => p.text)

test('fixes the whole selection and keeps everything around the words',()=>{
  const [first,...rest] = proposals('Ghbdsn, zr cghfdb?\r\n','uk')
  assert.equal(first.kind,'fix')
  assert.equal(first.text,'Привіт, як справи?\r\n')
  assert.equal(first.label,'Привіт · як справи')
  assert.deepEqual(rest,[],'no layout flip next to real fixes')
  assert.deepEqual(texts(proposals('Ghbdsn ','uk')),['Привіт '])
})

test('an ambiguous word offers its readings, context first',()=>{
  assert.deepEqual(texts(proposals('irjks','uk')),['школі','школы'])
  assert.deepEqual(texts(proposals('irjks','ru')),['школы','школі'])
  assert.equal(proposals('вчера я был около irjks','uk')[0].text,'вчера я был около школы')
  assert.equal(proposals('Учні цієї irjks','ru')[0].text,'Учні цієї школі')
})

test('Cyrillic typed for English comes back as English',()=>{
  assert.deepEqual(texts(proposals('Руддщ цщкдв','uk')),['Hello world'])
})

test('with nothing recognised the whole selection can still be flipped',()=>{
  assert.deepEqual(proposals('Привіт','uk').map(p=>[p.kind,p.text]),[['flip','Ghbdsn']])
  assert.deepEqual(texts(proposals('vs code','uk')),['мі сщву'],'only because the person asked, and never automatic')
  assert.deepEqual(proposals('2024-01-01','uk'),[])
})

test('the personal dictionary is respected',()=>{
  assert.deepEqual(proposals('irjks','uk',new Set(['irjks'])).map(p=>p.kind),['flip'])
})

test('labels stay short for a small card',()=>{
  const long='Ghbdsn '.repeat(40)
  for (const p of proposals(long,'uk')) assert.ok(p.label.length<=48,p.label)
  assert.ok(proposals(long,'uk').length<=4)
})

// A pretend application: one text field with a selection, a clipboard with
// formats, a foreground window, and keys that can still be held down.
function desk({value, start = value.length, end = start, clip = {text:'keep me', html:'<b>keep me</b>'}}) {
  const app = {value, start, end, clip, window: 'word', held: false, secure: false, copyBroken: false, log: []}
  const sys = {
    settle: 0,
    released: async () => !app.held,
    secure: () => app.secure,
    foreground: () => app.window,
    caret: () => ({x: 10, y: 20}),
    save: () => ({...app.clip}),
    restore: saved => { app.log.push('restore'); app.clip = saved },
    clear: () => { app.clip = {} },
    read: () => app.clip.text ?? '',
    write: text => { app.clip = {text} },
    copy: () => { app.log.push('copy'); if (!app.copyBroken && app.end > app.start) app.clip = {text: app.value.slice(app.start, app.end)} },
    paste: () => {
      app.log.push('paste')
      const text = app.clip.text
      app.value = app.value.slice(0, app.start) + text + app.value.slice(app.end)
      app.start = app.end = app.start + text.length
    },
    selectWord: () => {
      app.log.push('selectWord')
      const before = app.value.slice(0, app.start)
      const m = before.match(/\S+\s*$/)
      if (m) app.start -= m[0].length
    },
    collapse: () => { app.log.push('collapse'); app.start = app.end }
  }
  return {app, sys}
}

const answer = (pick, before) => ({
  asked: [],
  notices: [],
  async ask(text, caret, watch) {
    this.asked.push(text)
    await before?.(watch)
    const list = proposals(text, 'uk')
    return list.length ? pick(list) : null
  },
  notice(code) { this.notices.push(code); return code }
})
const wait = () => Promise.resolve()

test('selection in another app is replaced in place, clipboard restored',async()=>{
  const {app, sys} = desk({value: 'Ghbdsn, zr cghfdb?', start: 0, end: 18})
  const ui = answer(list => list[0].text)
  assert.equal(await everywhere({sys, ui, wait}).run(), 'replaced')
  assert.equal(app.value, 'Привіт, як справи?')
  assert.deepEqual(app.clip, {text: 'keep me', html: '<b>keep me</b>'}, 'all formats come back')
})

test('no selection: the word before the caret is taken, as Punto does',async()=>{
  const {app, sys} = desk({value: 'Ну і де ти, Ghbdsn '})
  const ui = answer(list => list[0].text)
  assert.equal(await everywhere({sys, ui, wait}).run(), 'replaced')
  assert.equal(app.value, 'Ну і де ти, Привіт ')
  assert.deepEqual(ui.asked, ['Ghbdsn '])
})

test('Escape leaves the text alone and removes the selection MovaFlip made',async()=>{
  const {app, sys} = desk({value: 'Ghbdsn'})
  const ui = answer(() => null)
  assert.equal(await everywhere({sys, ui, wait}).run(), 'cancel')
  assert.equal(app.value, 'Ghbdsn')
  assert.equal(app.start, app.end, 'no leftover selection')
  assert.equal(app.clip.text, 'keep me')
})

test('a selection the person made stays selected after Escape',async()=>{
  const {app, sys} = desk({value: 'Ghbdsn', start: 0, end: 6})
  await everywhere({sys, ui: answer(() => null), wait}).run()
  assert.deepEqual([app.start, app.end], [0, 6])
  assert.ok(!app.log.includes('collapse'))
})

test('typing while the card is open cancels the replacement',async()=>{
  const {app, sys} = desk({value: 'Ghbdsn', start: 0, end: 6})
  const ui = answer(list => list[0].text, () => {
    app.value = 'Ghbdsn!'; app.start = app.end = 7       // kept typing
  })
  assert.equal(await everywhere({sys, ui, wait}).run(), 'changed')
  assert.equal(app.value, 'Ghbdsn!')
  assert.ok(!app.log.includes('paste'))
  assert.equal(app.clip.text, 'keep me')
})

test('switching to another window cancels the replacement',async()=>{
  const {app, sys} = desk({value: 'Ghbdsn', start: 0, end: 6})
  const ui = answer(list => list[0].text, watch => { app.window = 'excel'; assert.ok(watch.moved()) })
  assert.equal(await everywhere({sys, ui, wait}).run(), 'moved')
  assert.equal(app.value, 'Ghbdsn')
})

test('password fields and held keys are left alone',async()=>{
  const secure = desk({value: 'secret', start: 0, end: 6})
  secure.app.secure = true
  assert.equal(await everywhere({sys: secure.sys, ui: answer(l => l[0].text), wait}).run(), 'secure')
  assert.deepEqual(secure.app.log, [], 'the clipboard is not even touched')
  const held = desk({value: 'Ghbdsn', start: 0, end: 6})
  held.app.held = true
  assert.equal(await everywhere({sys: held.sys, ui: answer(l => l[0].text), wait}).run(), 'keys')
  assert.ok(!held.app.log.includes('copy'))
})

test('nothing to copy: a notice, no leftover selection, clipboard intact',async()=>{
  const {app, sys} = desk({value: 'abc   '})
  app.copyBroken = true
  const ui = answer(l => l[0].text)
  assert.equal(await everywhere({sys, ui, wait}).run(), 'empty')
  assert.equal(app.start, app.end)
  assert.equal(app.clip.text, 'keep me')
})

test('a second press while the card is open is ignored',async()=>{
  const {sys} = desk({value: 'Ghbdsn', start: 0, end: 6})
  let release
  const ui = {notice: c => c, ask: () => new Promise(r => { release = r })}
  const flow = everywhere({sys, ui, wait})
  const first = flow.run()
  await new Promise(r => setTimeout(r, 5))
  assert.equal(await flow.run(), 'busy')
  release(null)
  assert.equal(await first, 'cancel')
  assert.equal(flow.busy, false)
})

test('very long selections are declined politely',async()=>{
  const {sys} = desk({value: 'a'.repeat(13000), start: 0, end: 13000})
  assert.equal(await everywhere({sys, ui: answer(l => l[0].text), wait}).run(), 'long')
})

test('translate in the card: only after the choice, then replaced in place',async()=>{
  const {app, sys} = desk({value: 'Добрий день, колеги', start: 0, end: 19})
  const sent = []
  const ui = {...answer(() => ({translate: 'en'})), working: async c => { ui.notices.push(c) }, hide: () => {}}
  const translate = async (text, to) => { sent.push([text, to]); return 'Good afternoon, colleagues' }
  ui.ask = async () => ({translate: 'en'})
  assert.equal(await everywhere({sys, ui, wait, translate}).run(), 'replaced')
  assert.deepEqual(sent, [['Добрий день, колеги', 'en']])
  assert.equal(app.value, 'Good afternoon, colleagues')
  assert.deepEqual(ui.notices, ['translating'])
  assert.deepEqual(app.clip, {text: 'keep me', html: '<b>keep me</b>'})
})

test('translate fails or moves: nothing pasted, clipboard restored',async()=>{
  for (const [translate, expect] of [[async () => { throw new Error('auth') }, 'cloud'], [async () => null, 'same']]) {
    const {app, sys} = desk({value: 'Привіт', start: 0, end: 6})
    const ui = {...answer(() => null), working: async () => {}, hide: () => {}}
    ui.ask = async () => ({translate: 'en'})
    assert.equal(await everywhere({sys, ui, wait, translate}).run(), expect)
    assert.equal(app.value, 'Привіт')
    assert.ok(!app.log.includes('paste'))
  }
  const {app, sys} = desk({value: 'Привіт', start: 0, end: 6})
  const ui = {...answer(() => null), working: async () => {}, hide: () => {}}
  ui.ask = async () => ({translate: 'en'})
  assert.equal(await everywhere({sys, ui, wait, translate: async () => { app.window = 'chrome'; return 'Hi' }}).run(), 'moved')
  assert.equal(app.value, 'Привіт')
})

// Double Ctrl: no card and no selection; the whole field goes in one paste.
const {changed} = createRequire(import.meta.url)('../desktop/everywhere.cjs')
const fixer = (fixed = text => ({text: text.replace('Правед', 'Привет'), changes: [{}]})) => ({
  notices: [],
  fix: async text => fixed(text),
  notice(code, caret, values) { this.notices.push(values ? [code, values.n] : code); return code }
})
const field = (value, start = value.length) => {
  const {app, sys} = desk({value, start})
  sys.selectAll = () => { app.log.push('selectAll'); app.start = 0; app.end = app.value.length }
  return {app, sys}
}

test('double Ctrl: the whole field is fixed in place, nothing selected by hand',async()=>{
  const {app, sys} = field('Ну і де ти?\nПравед, как дела', 3)
  const ui = fixer()
  assert.equal(await everywhere({sys, ui, wait}).fix(), 'fixed')
  assert.equal(app.value, 'Ну і де ти?\nПривет, как дела')
  assert.deepEqual(ui.notices, [['fixed', 1]])
  assert.deepEqual(app.clip, {text: 'keep me', html: '<b>keep me</b>'})
})

test('double Ctrl: the device drafts, the AI polishes the draft; the device alone when the AI cannot',async()=>{
  const sent = []
  const ai = async text => { sent.push(text); return {text: 'Пропоную вам договір.', changes: []} }
  const one = field('Пропаную вам дагавар')
  const ui = fixer(text => ({text: 'Пропоную вам договір', changes: [{}, {}]}))
  assert.equal(await everywhere({sys: one.sys, ui, wait, proofread: ai}).fix(), 'fixed')
  assert.equal(one.app.value, 'Пропоную вам договір.')
  assert.deepEqual(sent, ['Пропоную вам договір'], 'the AI got the local draft')
  assert.deepEqual(ui.notices, [['fixed', 2]], 'counted by words')
  for (const broken of [async () => null, async () => { throw new Error('limit') }]) {
    const two = field('Правед')
    assert.equal(await everywhere({sys: two.sys, ui: fixer(), wait, proofread: broken}).fix(), 'fixed')
    assert.equal(two.app.value, 'Привет', 'fell back to the device')
  }
})

test('double Ctrl: nothing to fix leaves the text alone, no paste',async()=>{
  const {app, sys} = field('Привет, как дела')
  assert.equal(await everywhere({sys, ui: fixer(text => ({text, changes: []})), wait}).fix(), 'clean')
  assert.equal(app.value, 'Привет, как дела')
  assert.equal(app.start, app.end, 'the selection MovaFlip made is gone')
  assert.ok(!app.log.includes('paste'))
})

test('double Ctrl: an empty field does not move the caret',async()=>{
  const {app, sys} = field('')
  assert.equal(await everywhere({sys, ui: fixer(), wait}).fix(), 'empty')
  assert.ok(!app.log.includes('collapse'))
})

test('double Ctrl: typing during the AI answer wins, password fields are never read',async()=>{
  const {app, sys} = field('Правед')
  const slow = async () => { app.value = 'Правед!'; app.start = app.end = 7; return {text: 'Привет', changes: []} }
  assert.equal(await everywhere({sys, ui: fixer(), wait, proofread: slow}).fix(), 'changed')
  assert.equal(app.value, 'Правед!')
  const secret = field('Правед')
  secret.app.secure = true
  assert.equal(await everywhere({sys: secret.sys, ui: fixer(), wait}).fix(), 'secure')
  assert.deepEqual(secret.app.log, [])
})

test('changed counts the words that differ',()=>{
  assert.equal(changed('Пропаную вам дагавар', 'Пропоную вам договір.'), 2)
  assert.equal(changed('a b c', 'a b c d'), 1)
})

// Double Ctrl on a selection: the device fixes it, then the AI suggests a
// better wording in the card; only the selection is replaced.
const asker = (answer) => ({...fixer(text => ({text: text.replace('пропаную', 'пропоную'), changes: [{}]})), asked: [],
  async ask(text, caret, opts, job) { this.asked.push(job); return answer }})

test('double Ctrl on a selection: the AI suggests, Tab takes it, the rest of the field stays',async()=>{
  const value = 'Привіт! я пропаную зустрітись завтра бо сьогодні не можу. Дякую'
  const sentence = 'я пропаную зустрітись завтра бо сьогодні не можу.'
  const start = value.indexOf(sentence)
  const {app, sys} = field(value, start)
  app.end = start + sentence.length
  const sent = []
  const improve = async text => { sent.push(text); return {text: 'Я пропоную зустрітися завтра, бо сьогодні не можу.', reason: 'Кома перед «бо»'} }
  const ui = asker('apply')
  assert.equal(await everywhere({sys, ui, wait, improve}).fix(), 'fixed')
  assert.deepEqual(sent, ['я пропоную зустрітись завтра бо сьогодні не можу.'], 'the AI got the local draft of the selection only')
  assert.deepEqual(ui.asked, [{mode: 'improve', text: 'Я пропоную зустрітися завтра, бо сьогодні не можу.', reason: 'Кома перед «бо»'}])
  assert.equal(app.value, 'Привіт! Я пропоную зустрітися завтра, бо сьогодні не можу. Дякую')
  assert.ok(!app.log.includes('selectAll'), 'the field was not selected')
  assert.deepEqual(app.clip, {text: 'keep me', html: '<b>keep me</b>'})
})

test('double Ctrl on a selection: Esc keeps it; no AI fixes it on the device; reads well says so',async()=>{
  const sentence = 'я пропаную договір'
  const make = () => { const f = field(sentence, 0); f.app.end = sentence.length; return f }
  const idea = async () => ({text: 'Я пропоную договір.', reason: ''})
  const one = make()
  assert.equal(await everywhere({sys: one.sys, ui: asker(null), wait, improve: idea}).fix(), 'cancel')
  assert.equal(one.app.value, sentence)
  const two = make(), ui = asker('apply')
  assert.equal(await everywhere({sys: two.sys, ui, wait, improve: async () => undefined}).fix(), 'fixed')
  assert.equal(two.app.value, 'я пропоную договір')
  assert.deepEqual(ui.asked, [], 'no card without AI')
  assert.deepEqual(ui.notices, [['fixed', 1]])
  const three = field('Все добре.', 0); three.app.end = 10
  const calm = asker('apply')
  assert.equal(await everywhere({sys: three.sys, ui: calm, wait, improve: async () => null}).fix(), 'good')
  assert.equal(three.app.value, 'Все добре.')
})

test('double Ctrl: a code editor\'s whole-line copy is not a selection',async()=>{
  const {app, sys} = field('Правед, как дела')
  sys.copy = () => { app.log.push('copy'); app.clip = {text: app.end > app.start ? app.value.slice(app.start, app.end) : app.value + '\n'} }
  let asked = false
  assert.equal(await everywhere({sys, ui: fixer(), wait, improve: async () => { asked = true; return null }}).fix(), 'fixed')
  assert.equal(app.value, 'Привет, как дела')
  assert.equal(asked, false)
})
