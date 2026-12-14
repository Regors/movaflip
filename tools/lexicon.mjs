// Real words beyond the 45,000-word model, and false alarms on everything
// people write. Needs Python with wordfreq==3.1.1 (as tools/evaluate.mjs).
//   node tools/lexicon.mjs                       with the full dictionaries
//   MOVAFLIP_MODEL_ONLY=1 node tools/lexicon.mjs the model alone
// recall: up to 20,000 forms per language that wordfreq has seen, the model
// lacks and the dictionary has, typed in the wrong layout. right = the first
// option is the word; auto = replaced on its own while typing; wrongAuto =
// replaced on its own with something else.
// alarms: every wordfreq token of 4-20 letters, typed correctly. hints = any
// suggestion; auto = would be replaced on its own.
import './dictionaries.mjs'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import {analyze, convert} from '../src/engine.ts'
import {automaton} from '../src/lexicon.ts'

const words = JSON.parse(execFileSync(process.env.PYTHON || 'python3', ['-c', `
import json, re, wordfreq
model = json.load(open("src/model.json", encoding="utf-8"))
pattern = {"ru": "[а-яё]{4,20}", "uk": "[а-щьюяєіїґ']{4,20}", "en": "[a-z]{4,20}"}
out = {}
for lang, p in pattern.items():
    every = [w for w in wordfreq.top_n_list(lang, 2_000_000) if re.fullmatch(p, w)]
    out[lang] = {"every": every, "beyond": [w for w in every if w not in model[lang]["words"]]}
print(json.dumps(out))
`], {maxBuffer: 200_000_000, encoding: 'utf8'}))

const rows = []
for (const lang of ['ru', 'uk', 'en']) {
  const has = automaton(fs.readFileSync(new URL(`../src/lexicon/${lang}.txt`, import.meta.url), 'utf8'))
  const sample = words[lang].beyond.filter(has).slice(0, 20000)
  let right = 0, auto = 0, wrongAuto = 0
  for (const w of sample) {
    const tip = analyze(convert(w, lang, lang === 'en' ? 'ru' : 'en'))[0]
    if (tip?.replacement === w) right++
    if (tip?.safe) { auto++; if (tip.replacement !== w) wrongAuto++ }
  }
  let hints = 0, alarmsAuto = 0
  for (const w of words[lang].every) {
    const tip = analyze(w)[0]
    if (tip) { hints++; if (tip.safe) { alarmsAuto++; console.log('auto on correct text:', w, '→', tip.replacement) } }
  }
  rows.push({lang, words: sample.length, right: (100 * right / sample.length).toFixed(1) + '%',
    auto: (100 * auto / sample.length).toFixed(1) + '%', wrongAuto,
    tokens: words[lang].every.length, hints, alarmsAuto})
}
console.table(rows)

// Russian typed on the Ukrainian layout and Ukrainian on the Russian one:
// only ы/і, э/є, ъ/ї, ё/' differ. Every such wordfreq form, up to 20,000.
const between = []
for (const [lang, other, letters] of [['ru', 'uk', /[ыэъё]/], ['uk', 'ru', /[іїє']/]]) {
  const sample = words[lang].every.filter(w => letters.test(w)).slice(0, 20000)
  let right = 0, auto = 0, wrongAuto = 0
  for (const w of sample) {
    const tip = analyze(convert(w, lang, other))[0]
    if (tip?.replacement === w) right++
    if (tip?.safe) { auto++; if (tip.replacement !== w) wrongAuto++ }
  }
  between.push({typed: `${lang} on the ${other} layout`, words: sample.length,
    right: (100 * right / sample.length).toFixed(1) + '%', auto: (100 * auto / sample.length).toFixed(1) + '%', wrongAuto})
}
console.table(between)
