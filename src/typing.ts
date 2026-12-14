// Correction while typing in any application, as Punto Switcher does, but
// with MovaFlip's caution. Pure: physical keys in, decisions out. The desktop
// side listens to the keyboard, asks for the active layout, and carries out
// the decision by erasing and typing. Nothing here is stored or logged; the
// last few words live in memory only and are dropped at every break.
import {analyzeText, convert, type Language} from './engine.ts'

export type Key =
  | {kind: 'char', qwerty: string}   // the character this key gives in US QWERTY
  | {kind: 'space'}
  | {kind: 'backspace'}
  | {kind: 'break'}                  // Enter, Tab, arrows, a click, shortcuts, another window

export type Action =
  | {kind: 'fix', erase: number, insert: string, layout: Language}
  | {kind: 'undo', erase: number, insert: string, layout: Language}

const keep = 6          // words of context kept for the engine
const longest = 40      // longer runs are not words (hashes, links, keys)

export class Typist {
  private word = ''                // QWERTY characters of the word being typed
  private words: string[] = []     // the last words as they appear on screen
  private last: {original: string, fixed: string, from: Language} | null = null
  readonly kept = new Set<string>() // words the person undid: left alone from now on

  private settings: () => {prefer: Language, ignored: Set<string>}
  constructor(settings: () => {prefer: Language, ignored: Set<string>}) { this.settings = settings }

  reset() {
    this.word = ''
    this.words = []
    this.last = null
  }

  key(key: Key, layout: Language | null): Action | null {
    const undo = this.last
    this.last = null
    switch (key.kind) {
      case 'char':
        this.word += key.qwerty
        if (this.word.length > longest) this.reset()
        return null
      case 'backspace':
        // Right after a fix, Backspace means "no, I meant that": the person's
        // key removed the space, put the original back with its space.
        if (undo && !this.word) {
          this.kept.add(undo.original.toLowerCase())
          this.words.pop()
          return {kind: 'undo', erase: undo.fixed.length, insert: undo.original + ' ', layout: undo.from}
        }
        if (this.word) this.word = this.word.slice(0, -1)
        else this.reset()
        return null
      case 'break':
        this.reset()
        return null
      case 'space': {
        const typed = layout ? convert(this.word, 'en', layout) : ''
        this.word = ''
        if (!typed) return this.remember('')
        const action = layout ? this.decide(typed, layout) : null
        this.remember(action ? action.insert.trimEnd() : typed)
        if (action) this.last = {original: typed, fixed: action.insert.trimEnd(), from: layout!}
        return action
      }
    }
  }

  private remember(word: string) {
    if (!word) { this.words = []; return null }
    this.words.push(word)
    if (this.words.length > keep) this.words.shift()
    return null
  }

  private decide(typed: string, layout: Language): Action | null {
    if (this.kept.has(typed.toLowerCase())) return null
    // A capital at the start of a sentence is still the same word: decide on
    // the lower-case form and give the capital back.
    const title = typed.length > 1 && typed[0] !== typed[0].toLowerCase() && typed.slice(1) === typed.slice(1).toLowerCase()
    const word = title ? typed[0].toLowerCase() + typed.slice(1) : typed
    const {prefer, ignored} = this.settings()
    const context = [...this.words, word].join(' ')
    const tips = analyzeText(context, 'auto', ignored, prefer)
    const tip = tips.find(t => t.end === context.length && t.start === context.length - word.length)
    // Only what the editor would also fix on its own: one reading, confident,
    // and typed in the layout it came from.
    if (!tip || !tip.safe || tip.from !== layout) return null
    const fixed = title ? tip.replacement[0].toUpperCase() + tip.replacement.slice(1) : tip.replacement
    return {kind: 'fix', erase: typed.length + 1, insert: fixed + ' ', layout: tip.to}
  }
}
