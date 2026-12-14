// Double Ctrl: spelling, layout and the unfinished last word (src/spell.ts).
import '../tools/dictionaries.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {fix, distance, skeleton, useKnown} from '../src/spell.ts'
import {lexicon} from '../src/known.ts'

useKnown(['ru', 'uk', 'en'].map(l => lexicon(fs.readFileSync(new URL(`../src/known/${l}.txt`, import.meta.url), 'utf8'))))
const fixed = (text, prefer = 'uk') => fix(text, prefer).text

test('the owner\'s examples', () => {
  assert.equal(fixed('Правед'), 'Привет')
  assert.equal(fixed('Дагавар'), 'Договір')
  assert.equal(fixed('Плащадка'), 'Площадка')
  assert.equal(fixed('Пропаную'), 'Пропоную')
})

test('whole sentences keep punctuation, case and the language around', () => {
  assert.equal(fixed('Пропаную вам дагавар'), 'Пропоную вам договір')
  assert.equal(fixed('Правед, как дила?'), 'Привет, как дела?')
  assert.equal(fixed('Олег прислал дагавар'), 'Олег прислал договор', 'Russian around → Russian word')
  assert.equal(fixed('Привіт, пропаную зустрітися завтра'), 'Привіт, пропоную зустрітися завтра')
  assert.equal(fixed('Мы встретемся на плащадке'), 'Мы встретимся на площадке')
  assert.equal(fixed('Я прийду завтро'), 'Я прийду завтра')
})

test('wrong layout and spelling in one go', () => {
  assert.equal(fixed('Ghbdtn, rfr ltkf', 'ru'), 'Привет, как дела')
  const {changes} = fix('Ghbdtn, rfr ltkf', 'ru')
  assert.ok(changes.every(c => c.kind === 'layout'))
})

test('an unfinished last word is finished', () => {
  const result = fix('Вчера я был в шко')
  assert.equal(result.text, 'Вчера я был в школе')
  assert.equal(result.changes.at(-1).kind, 'completion')
  assert.equal(fixed('Дякую, пропаную підписати дагав'), 'Дякую, пропоную підписати договір')
  assert.equal(fixed('Привет! Как у тебя де'), 'Привет! Как у тебя де', 'two letters are not enough to guess')
  assert.equal(fixed('Я прийду завтро.'), 'Я прийду завтра.', 'a finished sentence is not extended')
})

test('correct text, links, names and slang stay as they are', () => {
  const src = fs.readFileSync(new URL('./phrases.test.mjs', import.meta.url), 'utf8')
  const clean = src.match(/const clean=`([\s\S]*?)`/)[1].split(/[|\n]/)
  for (const line of [...clean, 'молоко', 'https://example.com/pravet', 'Дякую, до зустрічі завтра']) {
    assert.equal(fixed(line), line, line)
  }
})

test('the personal dictionary wins', () => {
  assert.equal(fix('Дагавар', 'uk', new Set(['дагавар'])).text, 'Дагавар')
})

test('skeletons and distances behave as designed', () => {
  assert.equal(skeleton('дагавар'), skeleton('договір'))
  assert.ok(distance('дагавар', 'договір') < distance('дагавар', 'догляд'))
  assert.equal(distance('слово', 'слово'), 0)
})

test('the word lists read the same with Windows line ends', () => {
  const text = fs.readFileSync(new URL('../src/known/uk.txt', import.meta.url), 'utf8').slice(0, 20000)
  const unix = lexicon(text), windows = lexicon(text.replace(/\n/g, '\r\n'))
  const words = text.split('\n').slice(0, 300)
  let prev = ''
  for (const line of words.slice(0, -1)) {
    const word = prev.slice(0, line.charCodeAt(0) - 48) + line.slice(1)
    assert.ok(unix(word) && windows(word), word)
    prev = word
  }
})
