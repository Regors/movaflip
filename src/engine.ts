import model from './model.json' with { type: 'json' }

export const languages = ['en','ru','uk'] as const
export type Language = typeof languages[number]
export type Target = Language | 'auto'
type Candidate = { from: Language, to: Language, text: string, score: number, rare?: boolean }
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

// The full dictionaries (src/lexicon/, every form of every word) and the lists
// of forms people actually write (src/known/). The model above knows the 45,000
// most frequent words per language; these let a rarer form such as «запусти»
// be recognised too. Without them the engine works on the model alone.
type Lookup = (word: string) => boolean
let dictionary: Partial<Record<Language, Lookup>> = {}
let seen: Partial<Record<Language, Lookup>> = {}
export function useLexicon(full: Partial<Record<Language, Lookup>>, known: Partial<Record<Language, Lookup>> = {}) {
  dictionary = full
  seen = known
  cache.clear(); quiet.clear(); lines.clear()
}
// A dictionary word is never a layout mistake, whatever it turns into.
const isWord = (text: string) => languages.some(l => dictionary[l]?.(text))
const real = (text: string, lang: Language) => !!(dictionary[lang]?.(text) || seen[lang]?.(text))

function likelihood(word: string, lang: Language) {
  // The model has no apostrophes: «м'ясо» reads as «мясо».
  if (lang === 'uk' && word.includes("'")) word = word.replaceAll("'", '')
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
  if (languages.some(lang=>frequency(lower,lang)) || lower.length >= 3 && isWord(lower)) return list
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
      // The Ukrainian apostrophe sits on the ` key: g`znybwz is «п'ятниця».
      if (word === lower || !/^\p{L}+(?:'\p{L}+)?$/u.test(text)) continue
      let freq = frequency(word,to)
      const gain = likelihood(word,to) - current
      let rare = false
      if (freq < 32) {
        // A rarer form counts only if the dictionary has it, what was typed is
        // no word in any language, and the letters read far better converted.
        if (word.length < 5 || gain < 8 || !real(word,to) || languages.some(l=>real(lower,l))) continue
        freq = 30
        rare = true
      }
      // A high n-gram score alone must never be enough to rewrite text.
      else if (gain < 4 && freq < 50) continue
      const score = freq + Math.max(-10, Math.min(15, gain/2))
      list.push({from,to,text,score,...(rare ? {rare} : {})})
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

// Per-token work that does not depend on the surrounding text is remembered:
// most words in a long document are seen again on the next keystroke.
type Shape = {core:string, plain:string, odd:boolean, quiet?:boolean}
const shapes = new Map<string,Shape>()
function shape(token: string): Shape {
  let found = shapes.get(token)
  if (!found) {
    if (shapes.size > 50000) shapes.clear()
    const core = token.replace(/^[«“„"(]+/u,'').replace(/[!?»”")…]+$/u,'')
    const plain = core.replace(/[.,;]+$/u,'')
    const odd = token.length > 32 || /[\d@#:_=+<>\\/~$]/u.test(token) || /`(?![a-z])|(?<![a-z])`/iu.test(token) || !plain
    found = {core, plain, odd}
    shapes.set(token, found)
  }
  return found
}

function tokenize(input: string, ignored: Set<string>): Token[] {
  const list: Token[] = []
  // Keep offsets in UTF-16 so textarea selections work even after emoji.
  for (const match of input.matchAll(/\S+/gu)) {
    const token = match[0]
    const {core, plain, odd} = shape(token)
    const skip = odd || (ignored.size > 0 && (ignored.has(token.toLowerCase()) || ignored.has(plain.toLowerCase())))
    list.push({index:match.index, token, core, plain, skip})
  }
  return list
}

// Only whitespace on one line separates words of the same phrase.
const joined = (input: string, from: number, to: number) => /^[ \t]+$/.test(input.slice(from,to))

// Tokens with no candidates in any target are the vast majority; remember them.
const quiet = new Set<string>()
function guess(input: string, t: Token, target: Target, prefer?: Language): Suggestion|undefined {
  if (t.skip) return
  const key = target + '\u0000' + t.token
  if (quiet.has(key)) return
  const options = languages.some(lang=>frequency(t.plain.toLowerCase(),lang)) ? [] :
    [t.plain,...(t.plain===t.core ? [] : [t.core])].map(original=>({
      original, choices:candidates(original,target)
    })).filter(x=>x.choices.length).sort((a,b)=>b.choices[0].score-a.choices[0].score)
  if (!options.length) {
    if (quiet.size > 50000) quiet.clear()
    quiet.add(key)
    return
  }
  const original = options.length>1 ? t.core : options[0].original
  const start = t.index + t.token.indexOf(original)
  const end = start + original.length
  const choices = options.flatMap(option => option.choices.map(c=>({
    ...c, text:c.text+original.slice(option.original.length)
  })))
  if (choices.length>1) {
    const bias=context(input,start,end)
    for(const c of choices)c.score+= (c.to==='ru'?bias:c.to==='uk'?-bias:0) + (c.to===prefer?3:0)
    choices.sort((a,b)=>b.score-a.score)
  }
  const best = choices[0]
  const alternatives = choices.filter((c,i)=>choices.findIndex(x=>x.text===c.text)===i)
  // Keys such as [ ; , . ' are letters in the other layout: х ж б ю э.
  const safe = original.length >= 5 && !/\p{Lu}/u.test(original) &&
    (/^\p{Ll}+$/u.test(original) || best.from === 'en' && /^[a-z]+[a-z[\];',.`]*[a-z[\];']$/.test(original)) &&
    alternatives.length===1 && options.length===1 &&
    ((best.score >= 60 || sure(original.toLowerCase(),best)) &&
      likelihood(original.toLowerCase(),best.from)<-40 &&
      (best.from==='en' || best.to==='en') || between(original.toLowerCase(),best))
  return {start,end,original,replacement:best.text,from:best.from,to:best.to,alternatives,safe}
}

// A rarer word is replaced on its own only when the Latin letters
// are clearly not English and the result reads clearly as Russian or Ukrainian
// (measured on every token in wordfreq: 0 wrong replacements, see
// tools/lexicon.mjs).
function sure(typed: string, best: Candidate) {
  return best.from === 'en' && !!dictionary.en && !/(.)\1\1/u.test(typed) && !languages.some(l => real(typed,l)) &&
    (!!best.rare || best.score >= 40) &&
    likelihood(typed,'en') < -50 && likelihood(best.text.toLowerCase(),best.to) > -30
}

// Russian typed on the Ukrainian layout (or the other way round) differs only
// in ы/і, э/є, ъ/ї, ё/': «віезжаем» is «выезжаем». Replaced on its own only
// when what was typed is a word in no dictionary and no list of written forms,
// and the result is a word the dictionary has.
function between(typed: string, best: Candidate) {
  return best.from !== 'en' && best.to !== 'en' && !!dictionary.ru &&
    !languages.some(l => real(typed,l)) && !!dictionary[best.to]?.(best.text.toLowerCase()) &&
    (frequency(best.text.toLowerCase(),best.to) > 0 || !!seen[best.to]?.(best.text.toLowerCase())) &&
    // «хорошый», «бомжы», «проэкты» are Russian misspelt, not Ukrainian.
    !(best.from === 'ru' && (frequency(best.text.toLowerCase(),'uk') === 0 ||
      [typed.replace(/ы/g,'и'), typed.replace(/э/g,'е'), typed.replace(/ы/g,'и').replace(/э/g,'е')].some(w => real(w,'ru'))))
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
    if (to === from) continue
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

// prefer: the language the person mostly writes in. It only breaks ties between
// several plausible readings (школы / школі); context still wins over it.
export function analyze(input: string, target: Target = 'auto', ignored = new Set<string>(), prefer?: Language): Suggestion[] {
  const tokens = tokenize(input,ignored)
  const found: (Suggestion|undefined)[] = tokens.map(t=>guess(input,t,target,prefer))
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

// Words never interact across a line break, so a document can be analysed one
// line at a time and unchanged lines reused. Same result as analyze(), but a
// keystroke in a long text only re-reads the line it touched.
const lines = new Map<string,Suggestion[]>()
let linesFor = ''
export function analyzeText(input: string, target: Target = 'auto', ignored = new Set<string>(), prefer?: Language): Suggestion[] {
  const key = target + '|' + (prefer ?? '') + '|' + [...ignored].join('\u0000')
  if (key !== linesFor) { lines.clear(); linesFor = key }
  const out: Suggestion[] = []
  let offset = 0
  for (const line of input.split('\n')) {
    let tips = lines.get(line)
    if (!tips) {
      if (lines.size > 4000) lines.clear()
      lines.set(line, tips = analyze(line,target,ignored,prefer))
    }
    for (const t of tips) out.push({...t, start:t.start+offset, end:t.end+offset, alternatives:t.alternatives.map(c=>({...c}))})
    offset += line.length + 1
  }
  return out
}
