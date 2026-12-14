# 🛠️ How MovaFlip works inside

The interface is plain TypeScript with no framework; the desktop shell is Electron. No magic, just a bit of statistics and a lot of tests.

## Code map

| Where | What |
| --- | --- |
| `src/engine.ts` | The layout engine: `convert`, `analyze`, `analyzeText`. Pure functions with no DOM, UTF-16 positions |
| `src/model.json` | Frequencies of 45,000 words per language and letter-trigram probabilities. Generated; the format is in `tools/train.py` |
| `src/lexicon.ts`, `src/lexicon/*.txt`, `src/dictionaries.ts` | Every form of every word from the LibreOffice Hunspell dictionaries (1,420,058 RU, 3,149,231 UK, 77,976 EN), packed as a minimal automaton by `tools/lexicon.py` (`--check` verifies 1,500 forms per language against Hunspell through spylls). The layout engine uses them for rarer forms the model lacks; benchmark `node tools/lexicon.mjs` |
| `src/spell.ts`, `src/known.ts`, `src/known/*.txt` | Double Ctrl: spelling by word skeleton, weighted Damerau–Levenshtein, frequency and sentence language; layout through `analyze`; finishing the last word. `known/*.txt` holds 662,039 real word forms (wordfreq, Zipf ≥ 1.7, front-coded in blocks of 64, built by `tools/known.py`) |
| `src/editing.ts` | Editor rules: the unfinished word, picking the hint at the caret, carrying “Keep” across edits, undo step boundaries |
| `src/main.ts` | The editor, hint card, history, dictionary, settings |
| `src/assistant.ts` | The AI assistant: choosing the fragment, the pause, dropping stale answers |
| `src/everywhere.ts` | What to offer for text from another app: the fix, other readings, the whole text in the other layout |
| `src/typing.ts` | Fixing while typing: physical keys in, a “fix / put back” decision out |
| `src/card.ts`, `card.html` | The card over other apps; also hosts the typist from `typing.ts` and the Double Ctrl fixer |
| `src/i18n/` | Interface strings (uk, en, ru, kk) and `t()` with plurals through `Intl.PluralRules` |
| `desktop/` | Electron: window, tray, autostart, `window.movaflip`, safeStorage, OAuth PKCE, model adapters, migration from the old Luma name |
| `desktop/system.cjs` | The system layer through koffi: Ctrl+A/C/V on the user’s behalf, held keys, window and caret, the layout and switching it, Unicode typing (user32 on Windows, CoreGraphics and Carbon on Mac) |
| `desktop/everywhere.cjs` | Select and press: take the selection or the word before the caret, ask, check nothing changed, paste, restore the clipboard. `fix()`: Double Ctrl over the whole field, through the AI with consent or locally |
| `desktop/tap.cjs`, `desktop/hook.cjs` | The Double Ctrl detector (two clean presses ≤300 ms with a gap ≤400 ms, no other keys or clicks) and one shared uiohook for typing mode and Double Ctrl |
| `desktop/card.cjs` | The card window without focus; Tab, Enter, Esc and arrows are borrowed as global shortcuts only while the card is on screen |
| `desktop/live.cjs` | Typing mode: uiohook-napi → `typing.ts` → erase and type; MovaFlip’s own key presses don’t count |
| `desktop/selftest.cjs` | End-to-end check on a real OS in CI (Notepad on Windows) |
| `tests/` | Node tests and browser tests (`tests/ui/`) in Chromium through Playwright |
| `tools/` | Training and evaluating the model, benchmarks, building Electron and the standalone HTML |

## The layout engine

1. **Physical keys.** A word is mapped between EN QWERTY and UK/RU ЙЦУКЕН by the standard PC rows. On a Mac, pick a compatible layout: a few symbols may sit elsewhere.
2. **Scoring.** Every candidate is compared with the original by word frequency and trigram probability. Repeated letters (`ыыы`) are skipped: that’s an emotion, not a mistake.
3. **Neighbours.** A short word that’s a real word in its own language (`vs`, `z`) is fixed only next to a confident mistake of three letters or more. Neighbouring fixes merge into a phrase. Such edits are never automatic.
4. **Default language.** When there are several readings, the “I mostly write in” setting adds a small preference. The sentence’s context is still stronger.
5. **Heuristics.** Code, dates, links, addresses and unknown abbreviations are skipped, sometimes along with something worth fixing. That’s the price of caution.

## Double Ctrl spelling

1. **Skeleton.** Each word is reduced to a key: vowels become one symbol, voiced consonants become voiceless, soft signs and doubled letters disappear. «дагавар» and «договір» share a skeleton; so do «плащадка» and «площадка».
2. **Candidates.** Words with the same skeleton (and close ones) are ranked by a weighted Damerau–Levenshtein distance (vowel swaps are cheap), frequency, and the language of the words around.
3. **Caution.** The allowed edit cost grows with length (≤3 letters: nothing; 5 letters: 0.6; 8+: 2). Any word found in the known lists is left alone.
4. **The last word.** If the text ends mid-word, the most likely completion in the sentence’s language is added.

Benchmark: `node tools/spelling.mjs`, one vowel or voiced/voiceless mistake in ~940 frequent words per language.

| Language | Right word | Another word | Left alone | False fixes on correct words | Median |
| --- | ---: | ---: | ---: | ---: | ---: |
| UK | 92.4% | 2.8% | 4.8% | 0 | 1.4 ms |
| RU | 92.6% | 3.1% | 4.3% | 0 | 1.4 ms |
| EN | 95.5% | 1.5% | 3.1% | 0 | 0.4 ms |

The first call builds the index in ~350 ms, so the card warms it up in advance. On the clean phrases in `tests/phrases.test.mjs` there are 0 changes. The thresholds are tuned against both sets; run both after changing them.

## Speed

- `analyzeText` parses text by lines and caches each line. Words don’t affect each other across `\n`, so the result matches `analyze` (a test checks this).
- Highlighting is a transparent “mirror” under the textarea; only changed lines are redrawn.
- The hint card moves via `transform` in `requestAnimationFrame`; only `transform` and `opacity` are animated.

One key press in Chromium (headless, Linux):

| Text | Median | p95 |
| --- | ---: | ---: |
| Short | 1.4 ms | 1.7 ms |
| 12,000 characters in paragraphs | 5.0 ms | 6.4 ms |
| One 12,000-character paragraph | 11.1 ms | 18.3 ms |
| *Empty textarea, paragraphs (floor)* | *3.0 ms* | |

## Measuring quality

The trained model is already in the repo. Python 3 with `wordfreq==3.1.1` is only needed to retrain (`python3 tools/train.py`) and to evaluate single words (`node tools/evaluate.mjs`) and rarer words (`node tools/lexicon.mjs`). Rebuilding the dictionaries (`python3 tools/lexicon.py`) downloads the pinned LibreOffice files and takes about a minute. Set the interpreter path with `PYTHON`.

**Whole phrases**: `node tools/phrases.mjs`, no Python. 1,000 phrases of 3–6 frequent words per language typed in the wrong layout, and 1,000 correct mixed phrases:

| Language | Phrase fixed entirely, 0.2.0 → 0.2.1 | Words | False hints on correct text | Wrong auto-fixes |
| --- | ---: | ---: | ---: | ---: |
| EN | 72% → 92% | 92.7% → 98.1% | 0 | 0 |
| UK | 51.2% → 83.9% | 85.7% → 96.1% | 0 | 0 |
| RU | 60% → 85.6% | 88.8% → 96.4% | 0 | 0 |

**Single words**: 4,482 right first guesses out of 4,500, 0 wrong auto-fixes, 45 hints on 30,000 out-of-dictionary words.

An honest caveat: the phrases are built from the model’s vocabulary, so this is a test on familiar words. `tests/phrases.test.mjs` holds ~90 independent live phrases with slang, names, brands and commands, and there isn’t a single false hint on them. If you have examples of real mixed-language chat, [we need them badly](https://github.com/Regors/movaflip/issues/new/choose).

## Working in other apps

Every mode is first tested against a simulation (`tests/everywhere.test.mjs`, `tests/typing.test.mjs`, `tests/live.test.mjs`, `tests/tap.test.mjs`): a fake app with a field, a selection, a clipboard and a layout. Then `.github/workflows/desktop.yml` builds the app on real Windows and macOS and runs `desktop/selftest.cjs`:

- **Windows**: Notepad → selection → card → replace; then physical keys → fix while typing; then two real Ctrl taps → the whole field fixed;
- **macOS**: launch, the native module, the card (CI has no Accessibility permission).

Run the self-test locally with `MOVAFLIP_SELFTEST=result.json npx electron .` (on Linux under `xvfb-run`, where only the card is checked).

## Building

```sh
npm run package -- win32 x64
npm run package -- darwin arm64
npm run package -- darwin x64
```

The output lands in `release/`. npm installs native modules (koffi, uiohook-napi) only for the current OS, so build each platform on that platform, as CI does. Installers: `npx electron-builder --prepackaged release/MovaFlip-win32-x64 --win nsis` or `--prepackaged release/MovaFlip-darwin-arm64/MovaFlip.app --mac dmg` (settings in `electron-builder.yml`). To avoid downloading Electron every time, point `MOVAFLIP_ELECTRON_ZIPS` at a folder of archives. Standalone HTML: `npm run build && node tools/portable.mjs`.
