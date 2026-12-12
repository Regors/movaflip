import model from './model.json' with { type: 'json' }

export const languages = ['en','ru','uk'] as const
export type Language = typeof languages[number]
export type Target = Language | 'auto'
type Candidate = { from: Language, to: Language, text: string, score: number }
export type Suggestion = {
  start: number, end: number, original: string, replacement: string,
  from: Language, to: Language, alternatives: Candidate[], safe: boolean
}

const keys = {
  en: "`qwertyuiop[]asdfghjkl;'zxcvbnm,./~QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>?",
  ru: "ёйцукенгшщзхъфывапролджэячсмитьбю.ЁЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ,",
  uk: "'йцукенгшщзхїфівапролджєячсмитьбю.₴ЙЦУКЕНГШЩЗХЇФІВАПРОЛДЖЄЯЧСМИТЬБЮ,"
}

export function convert(value: string, from: Language, to: Language) {
  return [...value].map(char => {
    const i = keys[from].indexOf(char)
    return i < 0 ? char : keys[to][i]
  }).join('')
}

const data: Record<Language,{words:Record<string,number>,grams:Record<string,number>}> = model
function frequency(text: string, lang: Language) {
  const words = data[lang].words
  return Object.hasOwn(words,text) ? words[text] : 0
}

function likelihood(word: string, lang: Language) {
  const padded = '^^' + word + '$'
  let sum = 0
  for (let i=2; i<padded.length; i++) {
    sum += data[lang].grams[padded.slice(i-2,i+1)] ?? -90
  }
  return sum / (word.length + 1)
}

// Candidate lists depend only on the token and the target language, so they are
// cached. Re-analysing a long document on every keystroke then costs a lookup
// per word instead of n-gram scoring.
const cache = new Map<string,Candidate[]>()
function candidates(raw: string, target: Target) {
  const key = target + '\u0000' + raw
  let list = cache.get(key)
  if (!list) {
    if (cache.size > 20000) cache.clear()
    cache.set(key, list = score(raw, target))
  }
  return list.map(c=>({...c}))
}

function score(raw: string, target: Target) {
  const lower = raw.toLowerCase()
  const list: Candidate[] = []
  if (languages.some(lang=>frequency(lower,lang))) return list
  if (raw.length < 2 || raw.length > 26 || /\p{Ll}\p{Lu}/u.test(raw)) return list
  // Drawn-out letters are emotion, not a layout mistake: "ыыы", "ммм", "zzz".
  if (/^(.)\1+$/u.test(lower)) return list
  const latin = /[a-z]/i.test(raw)
  if (latin && /[а-яёіїєґ]/i.test(raw)) return list
  const sources: Language[] = latin ? ['en'] : ['ru','uk']
  for (const from of sources) {
    if ([...raw].some(c => !keys[from].includes(c))) continue
    const current = likelihood(lower,from)
    for (const to of languages) {
      if (to === from || (target !== 'auto' && target !== to)) continue
      const text = convert(raw,from,to)
      const word = text.toLowerCase()
      if (word === lower || !/^\p{L}+$/u.test(text)) continue
      const freq = frequency(word,to)
      const gain = likelihood(word,to) - current
      // A high n-gram score alone must never be enough to rewrite text.
      if (freq < 32 || (gain < 4 && freq < 50)) continue
      const score = freq + Math.max(-10, Math.min(15, gain/2))
      list.push({from,to,text,score})
    }
  }
  return list.sort((a,b)=>b.score-a.score)
}

// Only words near the fragment vote. A switch of language earlier in the
// document should not affect the rest of the session.
function context(input: string, start: number, end: number) {
  const around = input.slice(Math.max(0,start-72),start).split('\n').at(-1) + ' ' +
    input.slice(end,end+72).split('\n')[0]
  let bias = 0
  for (const word of around.toLowerCase().match(/[а-яёіїєґ]+/gu) ?? []) {
    bias += Math.sign(frequency(word,'ru')-frequency(word,'uk'))
  }
  return Math.max(-4,Math.min(4,bias))*2
}

// Single letters that are words on their own. Without context they are never
// touched, but "z gjpdjy" next to an obvious mistake really means "я позвоню".
const letters: Record<Language,string> = {en:'ai', ru:'явксоуаиж', uk:'явксоуаіиз'}

type Token = {index:number, token:string, core:string, plain:string, skip:boolean}

function tokenize(input: string, ignored: Set<string>): Token[] {
  const list: Token[] = []
  // Keep offsets in UTF-16 so textarea selections work even after emoji.
  for (const match of input.matchAll(/\S+/gu)) {
    const token = match[0]
    const core = token.replace(/^[«“„"(]+/u,'').replace(/[!?»”")…]+$/u,'')
    const plain = core.replace(/[.,;]+$/u,'')
    const skip = token.length > 32 || /[\d@#:_=+<>\\/`~$]/u.test(token) || !plain ||
      ignored.has(token.toLowerCase()) || ignored.has(plain.toLowerCase())
    list.push({index:match.index, token, core, plain, skip})
  }
  return list
}

// Only whitespace on one line separates words of the same phrase.
const joined = (input: string, from: number, to: number) => /^[ \t]+$/.test(input.slice(from,to))

function guess(input: string, t: Token, target: Target): Suggestion|undefined {
  if (t.skip || languages.some(lang=>frequency(t.plain.toLowerCase(),lang))) return
  const options = [t.plain,...(t.plain===t.core ? [] : [t.core])].map(original=>({
    original, choices:candidates(original,target)
  })).filter(x=>x.choices.length).sort((a,b)=>b.choices[0].score-a.choices[0].score)
  if (!options.length) return
  const original = options.length>1 ? t.core : options[0].original
  const start = t.index + t.token.indexOf(original)
  const end = start + original.length
  const choices = options.flatMap(option => option.choices.map(c=>({
    ...c, text:c.text+original.slice(option.original.length)
  })))
  if (choices.length>1) {
    const bias=context(input,start,end)
    for(const c of choices)c.score+= c.to==='ru'?bias:c.to==='uk'?-bias:0
    choices.sort((a,b)=>b.score-a.score)
  }
  const best = choices[0]
  const alternatives = choices.filter((c,i)=>choices.findIndex(x=>x.text===c.text)===i)
  const safe = original.length >= 5 && /^[\p{Ll}]+$/u.test(original) &&
    alternatives.length===1 && best.score >= 60 && options.length===1 &&
    likelihood(original.toLowerCase(),best.from)<-40 &&
    (best.from==='en' || best.to==='en')
  return {start,end,original,replacement:best.text,from:best.from,to:best.to,alternatives,safe}
}

// A real word can still be a layout mistake when its neighbours clearly are:
// in "vs dct ghbikb" the English "vs" is the Russian "мы". The phrase gives the
// evidence, so such words are suggested but never replaced automatically.
function neighbour(t: Token, anchor: Suggestion): Suggestion|undefined {
  if (t.skip || t.plain !== t.core || /\p{Ll}\p{Lu}/u.test(t.plain)) return
  const from = anchor.from
  if ([...t.plain].some(c => !keys[from].includes(c))) return
  let best: Suggestion|undefined
  for (const to of new Set(anchor.alternatives.map(c=>c.to))) {
    if ((from==='en') === (to==='en')) continue
    const text = convert(t.plain,from,to)
    const word = text.toLowerCase()
    if (word === t.plain.toLowerCase() || !/^\p{L}+$/u.test(text)) continue
    const freq = frequency(word,to)
    if (word.length===1 ? !letters[to].includes(word) : freq < 40) continue
    // Keep a genuinely common word in its own language, e.g. "the" or "что".
    if (frequency(t.plain.toLowerCase(),from) >= freq + 8) continue
    if (best && best.alternatives[0].score >= freq) continue
    const start = t.index + t.token.indexOf(t.plain)
    best = {start,end:start+t.plain.length,original:t.plain,replacement:text,from,to,
      alternatives:[{from,to,text,score:freq}],safe:false}
  }
  return best
}

export function analyze(input: string, target: Target = 'auto', ignored = new Set<string>()): Suggestion[] {
  const tokens = tokenize(input,ignored)
  const found: (Suggestion|undefined)[] = tokens.map(t=>guess(input,t,target))
  const vouched = new Set<Suggestion>()
  // Only confident words of three letters or more can vouch for a neighbour,
  // otherwise "zr lf jr" would talk itself into a phrase.
  const anchor = (x: Suggestion|undefined) => !!x && (x.original.length >= 3 || x.alternatives.length === 1 && x.safe)
  for (let changed=true; changed;) {
    changed = false
    tokens.forEach((t,i)=>{
      if (found[i]) return
      for (const j of [i-1,i+1]) {
        const other = found[j]
        if (!other || !anchor(other) || (target!=='auto' && target!==other.to)) continue
        const [a,b] = j<i ? [other.end,t.index] : [t.index+t.token.length,other.start]
        if (!/^[,;:]?[ \t]+$/.test(input.slice(a,b))) continue
        const item = neighbour(t,other)
        if (item) { found[i]=item; vouched.add(item); changed=true; return }
      }
    })
  }
  const list = found.filter((x): x is Suggestion => !!x)
  // Neighbouring single-choice words from the same mistake become one phrase.
  const merged: Suggestion[] = []
  for (const item of list) {
    const previous = merged.at(-1)
    if (previous && joined(input,previous.end,item.start) && previous.from===item.from &&
      previous.alternatives.length===1 && item.alternatives.length===1 && previous.to===item.to) {
      const gap = input.slice(previous.end,item.start)
      previous.original += gap + item.original
      previous.replacement += gap + item.replacement
      previous.end = item.end
      previous.safe = false
      previous.alternatives = [{...previous.alternatives[0], text:previous.replacement}]
      continue
    }
    merged.push({...item, alternatives:item.alternatives.map(c=>({...c}))})
    if (vouched.has(item)) vouched.add(merged.at(-1)!)
  }
  // Two-letter sequences are often abbreviations, only suggest them with context.
  return merged.filter(item=>item.original.length>=3 || /\s/.test(item.original) || vouched.has(item))
}
