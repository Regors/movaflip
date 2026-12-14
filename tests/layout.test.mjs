import '../tools/dictionaries.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { analyze, convert } from '../src/engine.ts'

function corrected(input, target) {
  return analyze(input,target).reverse().reduce((text,t)=>
    text.slice(0,t.start)+t.replacement+text.slice(t.end), input)
}

test('mixed language, multiple corrections, punctuation and UTF-16 offsets',()=>{
  assert.equal(corrected('👋 Ghbdtn, rfr ltkf?\nРуддщ цщкдв!'),'👋 Привет, как дела?\nHello world!')
  assert.equal(corrected('Ghbdsn! Zr cghfdb?'),'Привіт! Як справи?')
  assert.equal(corrected('lzre.'),'дякую')
  assert.equal(corrected('cgfcb,j'),'спасибо')
})
test('letter case and distinct Ukrainian keys',()=>{
  assert.equal(convert('S]{\'','en','uk'),'ІїХє')
  assert.equal(convert('Їжак','uk','en'),'};fr')
  assert.equal(corrected('привыт'),'привіт')
})
test('no changes for normal prose, links, paths, code identifiers or personal words',()=>{
  for (const text of ['Привет! Як справи? All good.', 'Зустріч о 10:00, будем на месте.',
    'ghbdtn@example.com https://ghbdtn.com #ghbdtn @ghbdtn /ghbdtn ghbdtn.ru',
    'ghbdtn_2 ghbdtnKey Ctrl npm git JSON SDK 123ghbdtn ghbdtn=word','zr lf jr']) {
    assert.deepEqual(analyze(text),[],text)
  }
  assert.deepEqual(analyze('Ghbdtn!', 'auto',new Set(['ghbdtn'])),[])
})
test('context ranks candidates but ambiguity prevents automatic replacement',()=>{
  const r=analyze('вчера я был около irjks')[0]
  assert.equal(r.replacement,'школы')
  assert.equal(r.alternatives[1].text,'школі')
  assert.equal(r.safe,false)
  assert.equal(corrected('учні цієї irjks'),'учні цієї школі')
  assert.equal(corrected('irjks','ru'),'школы')
  assert.equal(corrected('irjks','uk'),'школі')
  assert.equal(corrected('irjks','en'),'irjks')
})
test('period may also be a letter',()=>{
  const tag=analyze('yjxm.')[0]
  assert.deepEqual(tag.alternatives.map(c=>c.text).sort(),['ночь.','ночью'])
  assert.equal(tag.safe,false)
})
test('auto eligibility is more conservative than the suggestions',()=>{
  for(const sample of ['ghbdtn','ghbdsn','руддщ'])assert.ok(analyze(sample)[0].safe)
  for(const sample of ['Rfr','GHBDTN','привыт','irjks','ghbdtn vbh'])assert.equal(analyze(sample)[0].safe,false)
})
