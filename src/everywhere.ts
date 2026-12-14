// What MovaFlip offers for text taken from another application. Pure: the
// desktop side grabs the selection, this decides, the person chooses.
import {analyzeText, convert, type Language, type Suggestion} from './engine.ts'

export type Proposal = {
  kind: 'fix' | 'alternative' | 'flip',
  text: string,     // the whole selection with the change applied
  label: string,    // what changes, short enough for a small card
  to: Language
}

const most = 4
const cyrillic = /[\p{Script=Cyrillic}]/u
const latin = /[A-Za-z]/

function apply(text: string, tips: Suggestion[], pick: (tip: Suggestion, i: number) => string) {
  let out = '', at = 0
  tips.forEach((tip, i) => {
    out += text.slice(at, tip.start) + pick(tip, i)
    at = tip.end
  })
  return out + text.slice(at)
}

function short(value: string, room = 48) {
  const flat = value.replace(/\s+/g, ' ').trim()
  return flat.length > room ? flat.slice(0, room - 1).trimEnd() + '…' : flat
}

function label(tips: Suggestion[], pick: (tip: Suggestion, i: number) => string) {
  return short(tips.map(pick).join(' · '))
}

// The layout the whole selection was probably meant in.
function flip(text: string, prefer: Language): {text: string, to: Language} | null {
  const letters = [...text].filter(c => cyrillic.test(c) || latin.test(c))
  if (!letters.length) return null
  const cyr = letters.filter(c => cyrillic.test(c)).length
  if (cyr * 2 > letters.length) {
    const from: Language = /[ыэъё]/i.test(text) ? 'ru' : /[іїєґ]/i.test(text) ? 'uk' : prefer === 'ru' ? 'ru' : 'uk'
    return {text: convert(text, from, 'en'), to: 'en'}
  }
  const to: Language = prefer === 'en' ? 'uk' : prefer
  return {text: convert(text, 'en', to), to}
}

export function proposals(text: string, prefer: Language = 'uk', ignored = new Set<string>()): Proposal[] {
  const tips = analyzeText(text, 'auto', ignored, prefer)
  const list: Proposal[] = []
  const add = (p: Proposal) => {
    if (list.length < most && p.text !== text && !list.some(o => o.text === p.text)) list.push(p)
  }
  if (tips.length) {
    const main = (tip: Suggestion) => tip.replacement
    add({kind: 'fix', text: apply(text, tips, main), label: label(tips, main), to: tips[0].to})
    // Other readings of each ambiguous word, the rest of the fixes kept.
    tips.forEach((tip, k) => {
      for (const other of tip.alternatives.slice(1)) {
        const pick = (t: Suggestion, i: number) => i === k ? other.text : t.replacement
        add({kind: 'alternative', text: apply(text, tips, pick), label: label(tips, pick), to: other.to})
      }
    })
  }
  // Nothing recognised, yet the person asked: offer the whole selection in the
  // other layout (Punto's "convert selection"). With real fixes it only adds noise.
  const whole = tips.length ? null : flip(text, prefer)
  if (whole) add({kind: 'flip', text: whole.text, label: short(whole.text), to: whole.to})
  return list
}
