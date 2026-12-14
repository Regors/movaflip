// Spelling: "Правед" → «Привет», "Дагавар" → «Договір», "Пропаную" → «пропоную»,
// and an unfinished last word completed: "Дагав" → «Договір». Runs on the
// device with the same 45 000-word lists per language as the layout engine.
//
// How it finds a word fast: people mostly miss vowels (а/о, е/и), voicing
// (д/т, з/с), soft signs and double letters. Every dictionary word gets a
// skeleton where those differences vanish: «договор», «договір» and "дагавар"
// all become "тVкVфVр". A misspelt word is looked up by its own skeleton and
// by the skeletons of its one-letter edits (for a slipped consonant), then
// the candidates are ranked by a weighted edit distance, word frequency and
// the language of the rest of the text.
import model from './model.json' with { type: 'json' }
import {analyze, languages, type Language} from './engine.ts'

const words = model as Record<Language, {words: Record<string, number>}>
const vowel = new Set([...'аоуыэяёюиеіїєaeiouy'])
const soft = new Set([...'ьъ\'’ʼ'])
const voicing: Record<string, string> = {д: 'т', б: 'п', з: 'с', г: 'к', ґ: 'к', ж: 'ш', в: 'ф', d: 't', b: 'p', z: 's', g: 'k', v: 'f'}
const cyrillic = /[а-яёіїєґ]/
const latin = /[a-z]/

// The skeleton: vowels → V, voiced → voiceless, no soft signs, no doubles.
export function skeleton(word: string) {
  let out = ''
  for (const c of word) {
    if (soft.has(c)) continue
    const k = vowel.has(c) ? 'V' : voicing[c] ?? c
    if (out.at(-1) !== k) out += k
  }
  return out
}

type Entry = {word: string, lang: Language, freq: number, key: string}
let index: Map<string, Entry[]> | null = null
let sorted: Record<Language, Entry[]> | null = null
function build() {
  index = new Map()
  sorted = {en: [], ru: [], uk: []}
  for (const lang of languages) {
    for (const [word, freq] of Object.entries(words[lang].words)) {
      if (word.length < 2) continue
      const key = skeleton(word)
      const entry = {word, lang, freq, key}
      const list = index.get(key)
      if (list) list.push(entry); else index.set(key, [entry])
      sorted[lang].push(entry)
    }
    sorted[lang].sort((a, b) => a.word < b.word ? -1 : 1)
  }
}

// Keyboard neighbours: a slipped finger costs less than a random letter.
const rows = [['йцукенгшщзхъї', 'фывапролджэє', 'ячсмитьбю'], ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']]
const near = new Set<string>()
for (const layout of rows) layout.forEach((row, r) => [...row].forEach((c, i) => {
  const add = (d: string | undefined) => { if (d) { near.add(c + d); near.add(d + c) } }
  add(row[i + 1])
  add(layout[r + 1]?.[i]); add(layout[r + 1]?.[i - 1])
}))
near.add('иі'); near.add('іи'); near.add('ыі'); near.add('іы'); near.add('еє'); near.add('єе'); near.add('ий'); near.add('йи')

function substitution(a: string, b: string) {
  if (a === b) return 0
  if (vowel.has(a) && vowel.has(b)) return 0.5
  // Final devoicing and its mirror: «правед» for «привет».
  if (voicing[a] === b || voicing[b] === a) return 0.35
  if (soft.has(a) && soft.has(b)) return 0.2
  return near.has(a + b) ? 0.7 : 1
}
const gap = (c: string, before: string | undefined) => soft.has(c) ? 0.4 : c === before ? 0.5 : vowel.has(c) ? 0.8 : 1

// Weighted Damerau–Levenshtein between what was typed and a dictionary word.
export function distance(a: string, b: string, limit = 3) {
  const m = a.length, n = b.length
  if (Math.abs(m - n) > limit + 1) return Infinity
  const d: number[][] = Array.from({length: m + 1}, () => new Array(n + 1).fill(0))
  for (let i = 1; i <= m; i++) d[i][0] = d[i - 1][0] + gap(a[i - 1], a[i - 2])
  for (let j = 1; j <= n; j++) d[0][j] = d[0][j - 1] + gap(b[j - 1], b[j - 2])
  for (let i = 1; i <= m; i++) {
    let best = Infinity
    for (let j = 1; j <= n; j++) {
      let v = Math.min(
        d[i - 1][j] + gap(a[i - 1], a[i - 2]),
        d[i][j - 1] + gap(b[j - 1], b[j - 2]),
        d[i - 1][j - 1] + substitution(a[i - 1], b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2][j - 2] + 0.7)
      d[i][j] = v
      if (v < best) best = v
    }
    if (best > limit) return Infinity
  }
  return d[m][n]
}

// Every word form seen often enough (src/known/, ~660 000) counts as correct,
// so inflections and slang the frequency model lacks are left alone.
let lists: ((word: string) => boolean)[] = []
export const useKnown = (lookups: ((word: string) => boolean)[]) => { lists = lookups }
// Short rare forms there are often typos themselves («дила», «шко»), so the
// big list speaks only for words of five letters or more.
const known = (word: string) => languages.some(l => Object.hasOwn(words[l].words, word)) || (word.length >= 5 && lists.some(has => has(word)))
// How far a word of this length may be from what was typed.
const allowed = (length: number) => length <= 3 ? 0 : length === 4 ? 0.5 : length === 5 ? 0.6 : length <= 7 ? 1.5 : 2

const alphabet = {cyr: [...'абвгґдеєжзиіїйклмнопрстуфхцчшщьыъэюя'], lat: [...'abcdefghijklmnopqrstuvwxyz']}
function nearby(word: string, letters: string[]) {
  const keys = new Set([skeleton(word)])
  for (let i = 0; i <= word.length; i++) {
    const head = word.slice(0, i), tail = word.slice(i)
    if (tail) keys.add(skeleton(head + tail.slice(1)))
    if (tail.length > 1) keys.add(skeleton(head + tail[1] + tail[0] + tail.slice(2)))
    for (const c of letters) {
      if (vowel.has(c)) continue
      keys.add(skeleton(head + c + tail))
      if (tail) keys.add(skeleton(head + c + tail.slice(1)))
    }
  }
  return keys
}

type Pick = {word: string, lang: Language, cost: number, score: number}
function rank(entry: Entry, cost: number, context: Language | null) {
  return entry.freq + (entry.lang === context ? 6 : 0) - cost * 20
}

// The first letter is almost never the typo; a vowel there is the exception.
const sameStart = (a: string, b: string) => a[0] === b[0] || (vowel.has(a[0]) && vowel.has(b[0]))

// strong: the rest of the text clearly is in the context language, so a word
// from the other language is not considered.
export function correct(word: string, context: Language | null, strong = false): Pick | null {
  if (!index) build()
  const limit = allowed(word.length)
  if (!limit) return null
  const script = cyrillic.test(word) ? 'cyr' : 'lat'
  let best: Pick | null = null
  for (const key of nearby(word, alphabet[script])) {
    for (const entry of index!.get(key) ?? []) {
      if ((script === 'cyr') !== (entry.lang !== 'en') || !sameStart(word, entry.word)) continue
      const cost = distance(word, entry.word, limit)
      if (cost > limit || (strong && context && entry.lang !== context)) continue
      const score = rank(entry, cost, context)
      if (!best || score > best.score) best = {word: entry.word, lang: entry.lang, cost, score}
    }
  }
  return best
}

// The unfinished last word: the most likely word that starts like it, even
// with the same kind of slips ("дагав" → «договір»).
export function complete(start: string, context: Language | null, strong = false): Pick | null {
  if (!sorted) build()
  // Long words are usually finished, just not in our dictionary.
  if (start.length < 3 || start.length > 5) return null
  const script = cyrillic.test(start) ? 'cyr' : 'lat'
  const limit = allowed(start.length + 1) - 0.5
  const key = skeleton(start)
  let best: Pick | null = null
  for (const lang of languages) {
    if ((script === 'cyr') !== (lang !== 'en')) continue
    for (const entry of sorted![lang]) {
      if (entry.freq < 36 || entry.word.length <= start.length || !sameStart(start, entry.word)) continue
      if (strong && context && lang !== context) continue
      if (!entry.key.startsWith(key.slice(0, -1))) continue
      const cost = distance(start, entry.word.slice(0, start.length), limit)
      if (cost > limit) continue
      const score = rank(entry, cost, context) + 2 - (entry.word.length - start.length) * 1.2
      if (!best || score > best.score) best = {word: entry.word, lang, cost, score}
    }
  }
  return best
}

// Which language the text is in, from its known words and telling letters.
export function language(text: string, prefer: Language = 'uk') {
  return detect(text, prefer).language
}
function detect(text: string, prefer: Language): {language: Language | null, strong: boolean} {
  const count = {en: 0, ru: 0, uk: 0}
  for (const token of text.toLowerCase().match(/\p{L}+(?:['’ʼ]\p{L}+)*/gu) ?? []) {
    if (/[іїєґ]/.test(token)) count.uk += 2
    if (/[ыэъё]/.test(token)) count.ru += 2
    // Only words that belong to one language tell which one it is.
    const in_ = languages.filter(lang => Object.hasOwn(words[lang].words, token))
    if (in_.length === 1) count[in_[0]]++
  }
  const cyr: Language = count.uk === count.ru ? prefer === 'en' ? 'uk' : prefer : count.uk > count.ru ? 'uk' : 'ru'
  const lang: Language | null = cyrillic.test(text) ? cyr : latin.test(text.toLowerCase()) ? 'en' : null
  const others = Math.max(...languages.filter(l => l !== lang).map(l => count[l]))
  return {language: lang, strong: !!lang && count[lang] >= 1 && count[lang] >= 2 * others}
}

function shape(original: string, word: string) {
  if (original === original.toUpperCase() && original.length > 1) return word.toUpperCase()
  if (original[0] === original[0].toUpperCase()) return word[0].toUpperCase() + word.slice(1)
  return word
}

// Build the index ahead of the first double Ctrl (about half a second once).
export const warm = () => { if (!index) build() }

export type Change = {from: string, to: string, kind: 'layout' | 'spelling' | 'completion'}

// Make the text right: wrong layout first, then spelling, then the
// unfinished last word. Names, abbreviations, links and words you keep in the
// dictionary stay as they are.
export function fix(text: string, prefer: Language = 'uk', ignored = new Set<string>()): {text: string, changes: Change[]} {
  const changes: Change[] = []
  let out = text
  const tips = analyze(text, 'auto', ignored, prefer)
  // Words the layout fix chose from the dictionary are final: «віезжаем» is
  // «выезжаем», not then «выезжает» because the shorter list lacks that form.
  const chosen = new Set<string>()
  for (const tip of [...tips].reverse()) {
    out = out.slice(0, tip.start) + tip.replacement + out.slice(tip.end)
    changes.unshift({from: tip.original, to: tip.replacement, kind: 'layout'})
    for (const w of tip.replacement.toLowerCase().match(/\p{L}+(?:['’ʼ]\p{L}+)*/gu) ?? []) chosen.add(w)
  }
  const {language: context, strong} = detect(out, prefer)
  const finished = /[\s.!?,;:)»"]$/u.test(out)
  const tokens = [...out.matchAll(/\p{L}+(?:['’ʼ]\p{L}+)*/gu)]
  let result = '', at = 0
  tokens.forEach((m, i) => {
    const raw = m[0], start = m.index!, end = start + raw.length
    const lower = raw.toLowerCase()
    result += out.slice(at, start)
    at = end
    const before = out[start - 1] ?? '', after = out[end] ?? ''
    const last = i === tokens.length - 1 && !finished
    const skip = known(lower) || chosen.has(lower) || ignored.has(lower) || raw.length < 3 || /['’ʼ]/.test(raw) && latin.test(lower) ||
      /[@/\\_#\d]/.test(before + after) || (after === '.' && /\p{L}/u.test(out[end + 1] ?? '')) ||
      (cyrillic.test(lower) && latin.test(lower)) || /\p{Ll}\p{Lu}/u.test(raw) ||
      (raw === raw.toUpperCase() && raw.length <= 5) ||
      // A capital in the middle of a sentence is most likely a name.
      (raw[0] !== lower[0] && start > 0 && !/[.!?…]\s*$|^\s*$/u.test(out.slice(0, start)))
    if (skip) { result += raw; return }
    const fixed = correct(lower, context, strong)
    // A close fix wins; otherwise an unfinished last word of a phrase may be
    // completed. A lone word is more likely slang than half a word.
    const done = last && tokens.length > 1 && !(fixed && fixed.cost < 1) ? complete(lower, context, strong) : null
    const pick = fixed && (!done || fixed.score >= done.score) ? fixed : done
    if (!pick) { result += raw; return }
    const word = shape(raw, pick.word)
    result += word
    changes.push({from: raw, to: word, kind: pick === done ? 'completion' : 'spelling'})
  })
  result += out.slice(at)
  return {text: result, changes}
}
