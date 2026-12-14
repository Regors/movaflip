<p align="center">
  <img src="docs/assets/hero.svg" width="880" alt="MovaFlip: tap Ctrl twice and the text is fixed in place. «Пропаную вам дагавар» becomes «Пропоную вам договір», «Ghbdtn, rfr ltkf?» becomes «Привет, как дела?», «Вчера я был в шко» becomes «Вчера я был в школе».">
</p>

<h3 align="center">The keyboard assistant that understands what you meant, knows when to doubt, and never gets in the way of your typing.</h3>

<p align="center">
  Ukrainian · English · Russian, even in the same sentence · Windows &amp; macOS · works in any app
</p>

<p align="center">
  <a href="https://github.com/Regors/movaflip/actions/workflows/ci.yml"><img src="https://github.com/Regors/movaflip/actions/workflows/ci.yml/badge.svg" alt="Tests"></a>
  <a href="https://github.com/Regors/movaflip/actions/workflows/desktop.yml"><img src="https://github.com/Regors/movaflip/actions/workflows/desktop.yml/badge.svg" alt="Windows and macOS"></a>
  <a href="https://github.com/Regors/movaflip/releases"><img src="https://img.shields.io/github/v/release/Regors/movaflip?include_prereleases&label=release&color=6AB7F3" alt="Release"></a>
  <img src="https://img.shields.io/badge/engine-offline-0D0E16" alt="Offline engine">
  <img src="https://img.shields.io/badge/wrong%20auto--fixes-0-F7D858?labelColor=0D0E16" alt="0 wrong auto-fixes in our benchmarks">
</p>

<p align="center">
  <a href="https://github.com/Regors/movaflip/releases"><b>Download</b></a> ·
  <a href="#-how-it-works">How it works</a> ·
  <a href="#-why-nothing-else-does-this">Why it’s different</a> ·
  <a href="docs/blog/">Blog</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://github.com/Regors/movaflip/issues/new/choose">Report a word</a>
</p>

---

## The problem

You type «Як справи?», look up, and the screen says `Zr cghfdb?`. You type «договір» in a hurry and get «дагавар». You stop mid-word because the meeting started. Every day, for everyone who writes in more than one alphabet.

Layout switchers have tried to fix the first one for twenty years. They guess, and sometimes they guess `vs code` into «мі сщву», proudly. Spell checkers fix the second one, but in one language at a time, and only in the apps that ship one. Nobody fixes all three at once.

MovaFlip does, with one rule at its heart:

> **A wrong automatic fix costs more than a missed hint.**

So MovaFlip is built to **understand intent**, **doubt out loud** and **stay out of your way**.

## ⌃⌃ The gesture

Tap <kbd>Ctrl</kbd> twice. That’s it.

No selecting, no copying, no window to switch to. MovaFlip reads the whole field you’re typing in, fixes the wrong layout, the misspellings and the word you didn’t finish, and puts the text back in one undo step. Don’t like it? <kbd>Ctrl</kbd>+<kbd>Z</kbd> in the app itself.

| You typed | Tap Ctrl twice |
| --- | --- |
| `Пропаную вам дагавар` | Пропоную вам договір |
| `Правед, как дила?` | Привет, как дела? |
| `Ghbdtn, rfr ltkf?` | Привет, как дела? |
| `Олег прислал дагавар` | Олег прислал договор *(Russian around it, so the Russian word)* |
| `Дякую, пропаную підписати дагав` | Дякую, пропоную підписати договір *(the last word finished)* |

It works **offline, on your computer**, in about 1.4 ms per word. Want more? MovaFlip asks you **once** whether it may use AI: your own service if you’ve connected one, or **MovaFlip AI**, built in, no account needed. From then on the AI proofreads up to 4,000 characters, and the local engine steps in if the AI is slow or unreachable. Held Ctrl, Ctrl+C or Ctrl+click never trigger it.

### Select a sentence, tap Ctrl twice: say it better

Select just one sentence first, and the AI goes further than spelling: it suggests a clearer, more literate way to say it, with a one-line why. <kbd>Tab</kbd> takes it, <kbd>Esc</kbd> keeps yours. Only the selection changes. For example, the card can suggest:

> `я пропаную зустрітись завтра бо сьогодні не можу`
> → **Я пропоную зустрітися завтра, бо сьогодні не можу.**
> <sub>Comma before «бо», capital letter at the start.</sub>

## ⌨️ And it fixes as you type

On from the start: type `ghbdsn` and a space, get «привіт», and the layout switches itself. Only confident words, only after the space, never in terminals or password managers. <kbd>Backspace</kbd> right after puts it back. One switch in settings turns it off.

## 🧠 Why nothing else does this

MovaFlip isn’t a layout switcher with a dictionary bolted on, or a grammar checker that learned a second alphabet. It’s one engine that reads Ukrainian, Russian and English **together** and asks: *what did this person mean?*

- **It tells Ukrainian from Russian by context.** `irjks` is «школі» in «Учні цієї irjks» and «школы» in «вчера я был около irjks». Same keys, same layout, different language, decided by the neighbours.
- **It doubts.** When a word reads two ways and the sentence can’t settle it, MovaFlip shows both and changes nothing. Short ambiguous words like `vs` are fixed only next to an obvious mistake (`vs dct ghbikb` → «мы все пришли»), and never automatically.
- **It waits for you.** The word under the caret is never judged while you’re typing it. Hints appear after the space, not in the middle of a thought.
- **It remembers “no”.** Press Esc or undo a fix, and that word is yours. MovaFlip won’t touch it again.
- **It spells by sound.** The spelling engine matches the *skeleton* of a word (vowels blurred, voiced and voiceless consonants merged, soft signs and doubles dropped), so «дагавар», «плащадка» and «правед» land on the right word. Candidates are weighed by edit cost, frequency and the language of the sentence, and 662,039 real word forms keep it from “fixing” words that are already right.

### Side by side

| | **MovaFlip** | Punto Switcher | Caramba Switcher | Grammarly | LanguageTool |
| --- | :---: | :---: | :---: | :---: | :---: |
| Fixes text typed in the wrong layout | ✅ | ✅ | ✅ | ➖ | ➖ |
| Tells Ukrainian from Russian **by the sentence**, offers both when unsure | ✅ | ➖ | ➖ | ➖ | ➖ |
| Fixes misspellings in Ukrainian and Russian | ✅ | ➖ | ➖ | ➖ | ✅ |
| Layout + spelling + **unfinished words** in one gesture, no selection | ✅ | ➖ | ➖ | ➖ | ➖ |
| Core engine runs fully offline | ✅ | ✅ | ✅ | ➖ | ◐ |
| AI proofreading built in or with **your own** account, only after you agree | ✅ | ➖ | ➖ | ◐ | ◐ |
| Source code open to read | ✅ | ➖ | ➖ | ➖ | ✅ |

<sub>✅ yes · ◐ partly · ➖ no. Based on each product’s public description as of December 2026. If we got something wrong about another product, <a href="https://github.com/Regors/movaflip/issues/new/choose">tell us</a> and we’ll fix the table.</sub>

## 🧭 How it works

MovaFlip lives in the tray (the menu bar on a Mac) and helps in every app: Word, Excel, browsers, messengers, Notepad. Three ways, you choose:

<p align="center">
  <img src="docs/screenshots/card.png" width="49%" alt="The MovaFlip card over a document, offering «школі» or «школы»">
  <img src="docs/screenshots/card-dark.png" width="49%" alt="The same card in dark mode">
</p>

1. **Double Ctrl** *(on by default)*. The whole field: layout, spelling, unfinished words. With a selection: a better wording from the AI. Described above.
2. **Select and press** *(on by default)*. Select text, or just put the caret after a word, and press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Space</kbd> (<kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>Space</kbd> on Mac). A small card appears at the caret: <kbd>Tab</kbd> to replace, <kbd>↑</kbd><kbd>↓</kbd> for another reading, <kbd>Esc</kbd> to keep. Your clipboard comes back exactly as it was, every format included.
3. **While typing** *(on by default, one switch turns it off)*. Type `ghbdsn` and a space, get «привіт», and the layout switches itself. Only confident words, only after the space. It knows every form of every word: 1.4 million Russian, 3.1 million Ukrainian, 78 thousand English. <kbd>Backspace</kbd> right after puts it back, and MovaFlip leaves that word alone from then on.

MovaFlip never pastes if you changed the text or moved to another window while it was thinking.

### And a quiet editor of its own

<p align="center">
  <img src="docs/screenshots/editor.png" width="760" alt="The MovaFlip editor: a word typed in the wrong layout is highlighted, with a hint card underneath">
</p>

| | |
| --- | --- |
| ⌨️ **Layout** | Highlights words typed in the wrong layout (EN QWERTY ↔ UK/RU ЙЦУКЕН) and offers the fix right under the word |
| ⇥ **Tab / Esc** | Tab takes the hint at the caret, Esc keeps the word as it is |
| 🧹 **Fix all** | Applies only the unambiguous hints, in one undo step |
| ↩️ **Undo by words** | <kbd>Ctrl</kbd>+<kbd>Z</kbd> brings back a word, not a letter |
| 📖 **Dictionary** | Your names, brands and jargon, never “corrected” |
| 🌍 **Translate** *(optional)* | 24 languages, in the editor and in the card in any app, in the same tone |
| ✍️ **AI assistant** | “Check”, “Shorter”, “Softer” through the built-in MovaFlip AI, no setup; or your own OpenAI, Claude or Gemini. Asks once before sending; no cloud edit is applied without your click |
| 🙅 **Exceptions** | Terminals, password managers, remote desktops and apps you choose get no fixes while typing |
| 🗣️ **Interface** | Ukrainian, English, Russian and Kazakh, following your system |
| 🔄 **Updates** | Downloads the new version, checks its checksum, installs on restart |

<p align="center">
  <img src="docs/screenshots/ambig-dark.png" width="49%" alt="An ambiguous word in dark mode, with both readings offered">
  <img src="docs/screenshots/settings.png" width="49%" alt="Settings">
</p>

## ⚡ Measured, not promised

Every number here comes from a test you can run yourself.

| What | Result | How |
| --- | --- | --- |
| Keystroke cost in the editor | **1.4 ms** in short text, **5.0 ms** at 12,000 characters (an empty browser textarea alone takes 3.0 ms) | Chromium, real key presses |
| Single words in the wrong layout | **4,482 of 4,500** right on the first guess, **0** wrong auto-fixes | `node tools/evaluate.mjs` |
| Rarer words in the wrong layout | recognised: **RU 95.7%**, **UK 93.3%**, **EN 97.7%** of 20,000 real words per language beyond the 45,000 most frequent (was 2.6% / 3.6% / 0%); **0** wrong auto-fixes | `node tools/lexicon.mjs` |
| Whole phrases in the wrong layout | fixed entirely: **EN 92%**, **RU 85.6%**, **UK 83.9%**; **0** wrong auto-fixes | `node tools/phrases.mjs`, 1,000 phrases per language |
| False hints on real-life text | **0** on ~90 live phrases with slang, names, brands and commands | `tests/phrases.test.mjs` |
| Double Ctrl spelling | right word: **UK 92.4%**, **RU 92.6%**, **EN 95.5%**; **0** false fixes on the same words spelled right | `node tools/spelling.mjs`, 2,820 misspellings |
| Double Ctrl speed | median **0.4–1.4 ms** per word, on your computer | same |
| Real operating systems | Windows CI opens Notepad, presses real keys for all three modes and checks the text; macOS CI launches the app and the card | `.github/workflows/desktop.yml` |
| Test suite | **115** Node tests, **15** browser tests | `npm test`, `npm run test:ui` |

## 🔒 Private by design

- The engine works **without a network**. Your text goes nowhere.
- *While typing* keeps only the current word and a few before it in memory, forgets them on every Enter, click or shortcut, and writes nothing to disk or logs. On a Mac, password fields are protected by the system.
- Nothing goes to an AI until **you** agree. Double Ctrl asks once; the editor’s assistant waits for your click; “Tips after a pause” is a separate switch, off by default.
- Your API key is encrypted by the OS (Keychain or Windows DPAPI). It never appears in local storage, logs or test reports.
- Update checks talk only to GitHub.

Details in [docs/PRIVACY.md](docs/PRIVACY.md).

## 🚀 Install

- 🪟 **Windows 10/11 x64**: `MovaFlip-0.6.2-win-x64-setup.exe` from [Releases](https://github.com/Regors/movaflip/releases). One click, no admin rights.
- 🍎 **macOS, Apple Silicon**: `MovaFlip-0.6.2-mac-arm64.dmg`, drag MovaFlip to Applications. On first launch macOS asks for Accessibility access, which MovaFlip needs to replace text in other windows.
- 🌐 **Just looking**: `MovaFlip-0.6.2-demo.html` in the release opens the editor in your browser. One minute, and you’ll feel how MovaFlip doubts.

> [!WARNING]
> Builds are **not signed yet**. Windows SmartScreen will say “Unknown publisher” → “More info” → “Run anyway”. On a Mac: System Settings → Privacy & Security → “Open Anyway”. Signing is on the way.

## 🧪 Status

Version **0.6.2**, open beta: everything is free.

- ✅ Real Windows in CI: Notepad, *select and press* on `Ghbdsn zr cghfdb` → «Привіт як справи»; physical keys `ghbdsn` + space → «привіт»; `Дякую, пропаную дагавар` + two real Ctrl taps → «Дякую, пропоную договір».
- ✅ Real macOS in CI: the app starts, the system module loads, the card answers. Text replacement can’t be tested there, because CI can’t grant Accessibility.
- ⚠️ Not yet checked by hand: Word, Excel, Chrome, Telegram, a live Mac with permissions, real OpenRouter sign-in, and AI proofreading quality on real texts. That’s next, and your reports matter most here.

Found a word MovaFlip fixed for nothing, or missed? [Tell us](https://github.com/Regors/movaflip/issues/new/choose). It’s the most valuable help there is. 🙌

## 🛠️ Development

Node.js 24 and npm.

```sh
npm ci
npm test
npm start
```

`npm run dev` runs only the interface in a browser (no global shortcut, no cloud). Browser tests:

```sh
npx playwright install chromium
npm run build
npm run test:ui
```

Platform builds:

```sh
npm run package -- win32 x64
npm run package -- darwin arm64
```

The engine, the model and the benchmarks are explained in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). How to help: [CONTRIBUTING.md](CONTRIBUTING.md).

## 📜 Data and licences

Word frequencies come from [wordfreq 3.1.1](https://github.com/rspeer/wordfreq) (CC BY-SA 4.0). Every form of every word comes from the LibreOffice Hunspell dictionaries: ru_RU by Alexander Lebedev (BSD-style), uk_UA from [dict_uk](https://github.com/brown-uk/dict_uk) (MPL 1.1) and en_US from SCOWL. Fonts: Inter and Playfair Display (OFL 1.1). Icons: Lucide (ISC). Details in [NOTICES.md](NOTICES.md) and [licenses/](licenses/).

---

<p align="center">
  <img src="assets/logo.svg" width="40" alt=""><br>
  <sub><b>MovaFlip</b> · <i>mova</i> is Ukrainian for “language”; <i>flip</i> is what it does to the wrong one.<br>Made with ☕ and the right keyboard layout. Mostly.</sub>
</p>
