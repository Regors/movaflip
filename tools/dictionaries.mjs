// Loads src/lexicon/ and src/known/ into the engine for Node tests and
// benchmarks, as card.ts and main.ts do in the app. MOVAFLIP_MODEL_ONLY=1
// leaves them out, to compare with the 45,000-word model alone.
import fs from 'node:fs'
import {useDictionaries} from '../src/dictionaries.ts'
const read = (dir) => Object.fromEntries(['ru', 'uk', 'en'].map(l =>
  [l, fs.readFileSync(new URL(`../src/${dir}/${l}.txt`, import.meta.url), 'utf8')]))
export const known = process.env.MOVAFLIP_MODEL_ONLY ? [] : useDictionaries(read('lexicon'), read('known'))
