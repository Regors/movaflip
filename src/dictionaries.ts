// The full dictionaries (src/lexicon/) and the lists of forms people actually
// write (src/known/) for the layout engine. Returns the written-forms lookups
// in the order spell.ts wants them: ru, uk, en.
import {useLexicon, type Language} from './engine.ts'
import {automaton} from './lexicon.ts'
import {lexicon} from './known.ts'

type Texts = Record<Language, string>
export function useDictionaries(full: Texts, known: Texts) {
  const seen = {ru: lexicon(known.ru), uk: lexicon(known.uk), en: lexicon(known.en)}
  useLexicon({ru: automaton(full.ru), uk: automaton(full.uk), en: automaton(full.en)}, seen)
  return [seen.ru, seen.uk, seen.en]
}
