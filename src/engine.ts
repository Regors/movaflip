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

function candidates(raw: string, target: Target, ignored: Set<string>) {
  const lower = raw.toLowerCase()
  const list: Candidate[] = []
  if (ignored.has(lower) || languages.some(lang=>frequency(lower,lang))) return list
  if (raw.length < 2 || raw.length > 26 || /\p{Ll}\p{Lu}/u.test(raw)) return list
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

export function analyze(input: string, target: Target = 'auto', ignored = new Set<string>()): Suggestion[] {
  const found: Suggestion[] = []
  // Keep offsets in UTF-16 so textarea selections work even after emoji.
  for (const match of input.matchAll(/\S+/gu)) {
    const token = match[0]
    if (token.length > 32 || /[\d@#:_=+<>\\/`~$]/u.test(token)) continue
    const core = token.replace(/^[«“(]+/u,'').replace(/[!?»”)…]+$/u,'')
    const plain = core.replace(/[.,;]+$/u,'')
    if (!plain || ignored.has(token.toLowerCase()) || ignored.has(plain.toLowerCase())) continue
    if (languages.some(lang=>frequency(plain.toLowerCase(),lang))) continue
    const options = [plain,...(plain===core ? [] : [core])].map(original=>({
      original, choices:candidates(original,target,ignored)
    })).filter(x=>x.choices.length).sort((a,b)=>b.choices[0].score-a.choices[0].score)
    if (!options.length) continue
    const original = options.length>1 ? core : options[0].original
    const start = match.index + token.indexOf(original)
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
    const previous = found.at(-1)
    const gap = previous && input.slice(previous.end,start)
    if (previous && gap && /^[ \t]+$/.test(gap) && previous.from===best.from &&
      previous.alternatives.length===1 && alternatives.length===1 &&
      (previous.to===best.to || choices.some(c=>c.to===previous.to && c.text===best.text))) {
      previous.original += gap + original
      previous.replacement += gap + best.text
      previous.end = end
      previous.safe = false
      previous.alternatives[0].text = previous.replacement
      continue
    }
    const safe = original.length >= 5 && /^[\p{Ll}]+$/u.test(original) &&
      alternatives.length===1 && best.score >= 60 && options.length===1 &&
      likelihood(original.toLowerCase(),best.from)<-40 &&
      (best.from==='en' || best.to==='en')
    found.push({start,end,original,replacement:best.text,from:best.from,to:best.to,alternatives,safe})
  }
  // Two-letter sequences are often abbreviations, only suggest them with context.
  return found.filter((item,i)=>item.original.length>=3 ||
    (found[i+1]?.to===item.to && /^\s+$/.test(input.slice(item.end,found[i+1].start))))
}
