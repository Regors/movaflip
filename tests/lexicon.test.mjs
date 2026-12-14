// The full dictionaries: every form of every word, not only the 45,000 most
// frequent ones per language.
import '../tools/dictionaries.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {automaton} from '../src/lexicon.ts'
import {analyze, convert} from '../src/engine.ts'
import {Typist} from '../src/typing.ts'
import {fix, useKnown} from '../src/spell.ts'
import {known} from '../tools/dictionaries.mjs'
useKnown(known)

const read = l => automaton(fs.readFileSync(new URL(`../src/lexicon/${l}.txt`, import.meta.url), 'utf8'))

test('the automaton knows every form and nothing else', () => {
  const ru = read('ru'), uk = read('uk'), en = read('en')
  for (const w of ['запусти', 'перезагрузи', 'разархивируй', 'кликни', 'сохрани']) assert.ok(ru(w), w)
  for (const w of ['зателефонуй', 'завантаж', 'перезавантаж', 'відправ', 'збережи', "п'ятниця"]) assert.ok(uk(w), w)
  for (const w of ['launch', 'downloaded', 'unzipping', 'tomorrow']) assert.ok(en(w), w)
  for (const w of ['', 'ъ', 'запустиа', 'pfgecnb', 'ghbdtn', 'zzzz']) assert.ok(!ru(w) && !uk(w), w)
  assert.ok(!en('ghbdtn') && !en('hello2'))
})

// The words people reported: rarer forms the 45,000-word model did not know.
const words = {ru: ['запусти', 'перезагрузи', 'скачай', 'поменяй', 'отправь', 'кликни', 'обнови', 'разархивируй', 'прокомментируй'],
  uk: ['зателефонуй', 'завантаж', 'перезавантаж', 'відправ', 'натисни']}

test('rarer forms typed in the wrong layout are recognised', () => {
  for (const [lang, list] of Object.entries(words)) for (const w of list) {
    const typed = convert(w, lang, 'en')
    assert.equal(analyze(typed)[0]?.replacement, w, typed)
  }
})

test('and fixed while typing, after the space', () => {
  for (const [lang, list] of Object.entries(words)) for (const w of list) {
    const typist = new Typist(() => ({prefer: lang, ignored: new Set()}))
    const typed = convert(w, lang, 'en')
    for (const ch of typed) typist.key({kind: 'char', qwerty: ch}, 'en')
    assert.deepEqual(typist.key({kind: 'space'}, 'en'), {kind: 'fix', erase: typed.length + 1, insert: w + ' ', layout: lang}, typed)
  }
  const typist = new Typist(() => ({prefer: 'uk', ignored: new Set()}))
  for (const ch of 'Pfgecnb') typist.key({kind: 'char', qwerty: ch}, 'en')
  assert.equal(typist.key({kind: 'space'}, 'en')?.insert, 'Запусти ')
})

test('real words, names and code stay as typed', () => {
  for (const text of ['kubectl apply', 'nginx', 'unzipping', 'downloaded', 'быль', 'выдра', 'гаубицы', 'європі', 'зузук', 'грррр', 'njdot']) {
    assert.ok(!analyze(text).some(t => t.safe), text)
  }
  for (const text of ['быль', 'выдра', 'вітер', 'unzipping', 'tomorrow']) assert.deepEqual(analyze(text), [], text)
})

test("the Ukrainian apostrophe comes from the ` key", () => {
  assert.equal(analyze('g`znybwz')[0]?.replacement, "п'ятниця")
  assert.equal(analyze('v`zcj')[0]?.replacement, "м'ясо")
  assert.deepEqual(analyze('run `npm test` now'), [])
})

test('Russian typed on the Ukrainian layout, and the other way round', () => {
  // ы is і, э is є on the other keyboard.
  assert.equal(fix('мі віезжаем завтра с утра', 'ru').text, 'мы выезжаем завтра с утра')
  const [tip] = analyze('мі віезжаем завтра с утра')
  assert.equal(tip.replacement, 'мы выезжаем')
  assert.equal(tip.safe, false, 'the short neighbour is a hint, never automatic')
  assert.equal(analyze('віезжаем')[0].safe, true)
  assert.equal(analyze('программі')[0]?.replacement, 'программы')
  assert.equal(analyze('першы')[0]?.replacement, 'перші')
  // Real words and Russian misspellings stay as typed.
  for (const w of ['біла', 'школі', 'хорошый', 'бомжы', 'проэкты']) assert.ok(!analyze(w).some(t => t.safe), w)
})
