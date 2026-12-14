# 🗒️ Changelog

Free-form, but honest. Only measured numbers.

## 0.6.2 · 14 December 2026 · “Ы or І”

A tester typed «мы выезжаем завтра с утра» with the Ukrainian layout on and got `мі віезжаем завтра с утра`. The two Cyrillic layouts differ only in ы/і, э/є, ъ/ї and ё/', so MovaFlip saw the mistake but only hinted at it, and Double Ctrl even made it worse.

### 🐞 Fixed
- ⌃⌃ **Double Ctrl no longer re-“corrects” a word the layout fix chose.** `віезжаем` became «выезжаем» and then «выезжает», because the shorter spelling list lacked that form. Now the whole phrase comes out as «мы выезжаем завтра с утра».
- 🔁 **Short neighbours across the two Cyrillic layouts.** Like `vs dct ghbikb` → «мы все пришли», `мі віезжаем` now becomes «мы выезжаем» as one hint. A short word is still never replaced on its own.

### ✨ New
- ⌨️ **Russian on the Ukrainian layout and Ukrainian on the Russian one are fixed as you type.** `віезжаем` → «выезжаем», `программі` → «программы», `першы` → «перші». Only when what you typed is a word in no dictionary and no list of written forms, and the result is a word people write. Russian misspellings such as `хорошый` or `проэкты` stay as typed.
- 🤖 **Clearer AI prompts for “Shorter”, “Softer” and the layout choice.** Checked on the live server: “Shorter” used to return the text unchanged; now «Я хотел бы сказать, что, по моему мнению, встреча будет перенесена на пятницу…» → «По-моему, встречу перенесут на пятницу из-за болезни начальника.»; «я вчуся в `irjks`» → «школі», «вчера я был около `irjks`» → «школы».

### 📏 Measured
`node tools/lexicon.mjs`, every wordfreq form with the differing letters (20,000 per language), typed on the other Cyrillic layout:

| | 0.6.1 | 0.6.2 |
| --- | ---: | ---: |
| Russian on the Ukrainian layout: hint is right | 46.2% | 46.2% |
| … fixed on its own while typing | 0% | **41.4%** |
| Ukrainian on the Russian layout: hint is right | 79.8% | 79.8% |
| … fixed on its own while typing | 0% | **56.2%** |
| Wrong automatic fixes | 0 | **0** |

The rest are honest ambiguity: `біла`, `школі`, `стороні` are real Ukrainian words, so they stay unless a neighbour shows the mistake. On every wordfreq token typed correctly, automatic replacements went from 0 to 14 Ukrainian (all Russian typed on the Ukrainian layout, e.g. `программі`, `войні`) and 10 Russian (8 Ukrainian typed on the Russian layout, e.g. `першы`, `працы`; 2 doubtful: `нычка`, `потык`), out of 396,133 and 657,441. Single words, phrases and spelling benchmarks are unchanged; 115 Node tests.

## 0.6.1 · 14 December 2026 · “Every word”

The first thing people did with 0.6.0 was type a word it didn’t know. `pfgecnb`, meant as «запусти», stayed `pfgecnb`. The layout engine knew only the 45,000 most frequent words per language, and imperatives, rarer cases and longer verbs didn’t make the cut. Now it knows every form of every word. The story is on the [blog](docs/blog/2026-12-14-every-word.md).

### ✨ New
- 📚 **Full dictionaries for all three languages.** Every form of every word from the open LibreOffice Hunspell dictionaries: **1,420,058** Russian, **3,149,231** Ukrainian and **77,976** English forms, packed as a minimal automaton: 3.5 MB in the app, a lookup takes under a microsecond. `pfgecnb` → «запусти», `gthtpfuhepb` → «перезагрузи», `pfntktajyeq` → «зателефонуй», `pfdfynf;` → «завантаж», `j,yjdb` → «обнови».
- ⌨️ **Fixed as you type, too.** Such a word is replaced on its own after the space only when the Latin letters are clearly not English, the result reads clearly as Russian or Ukrainian, and the typed text isn’t a word in any of the three dictionaries. Otherwise it is a hint.
- 🇺🇦 **The Ukrainian apostrophe.** `` g`znybwz `` → «п'ятниця», `` v`zcj `` → «м'ясо». Backticks around code are left alone.
- 🔤 **Letters on punctuation keys.** Words with х, ж, б, ю, э, є, ї typed on `[ ; , . '` can now be fixed while typing: `cj[hfyb` → «сохрани».

- 🤖 **The editor’s AI buttons work out of the box.** “Check”, “Shorter”, “Softer” and “Tips after a pause” used to need an AI account of your own; now they go through MovaFlip AI like Double Ctrl and translation. The first press asks once whether the fragment may be sent; your own OpenAI, Claude or Gemini stays an option in settings (“Your own AI”). The welcome dialog asking to connect a service no longer opens on first launch. The server has a new `/v1/edit`; with a server from before it, “Check” falls back to proofreading and “Shorter”/“Softer” to a better wording.

### 📏 Measured
`node tools/lexicon.mjs`: 20,000 real forms per language that wordfreq has seen but the 45,000-word model lacks, typed in the wrong layout.

| | 0.6.0 | 0.6.1 |
| --- | ---: | ---: |
| Recognised, RU | 2.6% | **95.7%** |
| Recognised, UK | 3.6% | **93.3%** |
| Recognised, EN | 0% | **97.7%** |
| Replaced on their own while typing, RU / UK | 0.1% / 0.2% | **77.0% / 75.7%** |
| Wrong automatic replacements, RU / UK / EN | 5 / 32 / 0 | **0 / 0 / 0** |

On every wordfreq token of 4–20 letters typed correctly (657,441 RU, 396,133 UK, 276,580 EN), hints went from 141 / 71 / 62 to 168 / 44 / 65. Many of the Russian ones are Ukrainian typed on a Russian keyboard (`мовы` → «мові»). One English token is replaced on its own: `tujhe` → «егору», which really is «егору» typed in the wrong layout. Everything else is unchanged: `tools/evaluate.mjs` 4,482 of 4,500 right and 0 wrong auto-fixes (automatic RU 1,292 → 1,283 and UK 1,296 → 1,284, because a rarer Ukrainian reading now offers a choice), `tools/phrases.mjs` and `tools/spelling.mjs` the same, 0 false hints on the live phrases. A 12,000-character text analysed from scratch: 25 → 38 ms; a key press re-reads only its line.

### 🧪 Tested
- 114 Node tests (new: the editor through MovaFlip AI with no account, /v1/edit and the fallback for an older server, the automaton finds every form and nothing else, the reported words are recognised and fixed while typing, real words, names and code stay as typed, the apostrophe) and 15 browser tests. The engine tests now run with the dictionaries, as the app does.

## 0.6.0 · 14 December 2026 · “MovaFlip”

MovaKey is now **MovaFlip**: the old name was taken in the App Store. Same mark, same engine, same people. Settings, the dictionary and the licence move over by themselves on first launch; a saved AI key of your own needs signing in again (the OS key store is tied to the app’s name).

### ✨ New
- ⌨️ **Fixing as you type is on by default.** Type `ghbdsn` and a space, get «привіт». One switch in settings or the tray turns it off. On a Mac it starts once access is granted, without a surprise prompt.
- ✍️ **Select a sentence, tap Ctrl twice: say it better.** The selection is fixed on your computer, then the AI suggests a clearer, more literate wording with a one-line why. Tab takes it, Esc keeps yours, and only the selection changes. A code editor’s whole-line copy isn’t mistaken for a selection.
- 🤖 **MovaFlip AI, built in.** Double Ctrl and translation now use AI with no account of your own: the MovaFlip server passes the text to OpenAI with the project’s key. The key lives only in the server’s secrets, never in the app, so it can’t be pulled out of the installer.
- 🤝 **The device drafts, the AI polishes.** Double Ctrl first fixes layout and sound-alike spelling on your computer, then the AI fixes what’s left: commas, agreement, English. On the live server: `Вчера мы ходили в кино фильм был интиресный но длиный` → «Вчера мы ходили в кино, фильм был интересный, но длинный»; `i think its a good idea lets do it tomorow` → «i think it's a good idea; let's do it tomorrow». Each took 1.4–2.2 s. Without the local draft, the model left «Пропаную вам дагавар» as is and turned `Ghbdtn, rfr ltkf?` into Ukrainian, so the order matters.
- 🧾 **Fair limits.** Without a licence: a free daily allowance per device and per network address; with a licence, its own allowance; and a daily ceiling for everyone together that keeps the bill bounded.

### 🐞 Fixed
- Switching off “While typing” or “Double Ctrl” in settings didn’t reach the app until a restart. Now it stops at once.

### 🔒 Caution
- Consent is still asked once, and the card names where the text goes: “your AI” or “MovaFlip AI (OpenAI)”.
- The server keeps no text, only daily counters (device hash, salted address hash, characters, requests).
- The consent card no longer offers “Translate”.

### 🧪 Tested
- 5 phrases through the deployed server, all fixed right (a small check, not a benchmark).
- 107 Node tests and 15 browser tests (new: a selection improved and only it replaced, Esc keeps it, no AI fixes on the device, a whole-line copy isn’t a selection, the server’s improve answer and its refusals, MovaKey → MovaFlip migration). 101 of them before: proofreading through OpenAI with the key sent only by the server, per-device, per-address and global limits, refusals before any model call, addresses stored only as hashes.

## 0.5.0 · 13 December 2026 · “Double Ctrl”

Typing fast without looking at the words? Tap Ctrl twice, and MovaKey tidies up. The story is on the [blog](docs/blog/2026-12-13-double-ctrl.md).

### ✨ New
- ⌃⌃ **Double Ctrl fixes the text.** Select nothing: tap Ctrl twice quickly in any app, and MovaKey takes **the whole text in the field**:
  - fixes spelling: `Правед` → «Привет», `Дагавар` → «Договір», `Плащадка` → «Площадка», `Пропаную` → «Пропоную»;
  - fixes the layout: `Ghbdtn, rfr ltkf` → «Привет, как дела»;
  - finishes the unfinished last word: `Вчера я был в шко` → «Вчера я был в школе».
- 🤖 **More precise through your AI.** If an AI service is connected, the first Double Ctrl shows a card asking “Send the field’s text to your AI?”. After “yes”, the model checks the text (up to 4,000 characters): spelling, grammar, punctuation, layout, with no rephrasing and no “russifying” Ukrainian. No network, or no answer within 20 s? MovaKey fixes it on your computer. The “Check through AI” switch is in settings.
- 🧭 **The language comes from context.** `Олег прислал дагавар` → «договор», `Пропаную вам дагавар` → «договір».
- ↩️ **Ctrl+Z in the app itself undoes it all in one step.** A note flashes at the caret: “Fixed 2 words · Ctrl+Z to undo” or “No mistakes found ✓”.
- ⚙️ **A switch in settings and in the tray menu.** The feature is free and on from the start on Windows. On a Mac it turns on after Accessibility and Input Monitoring are granted.

### 🔒 Caution
- Without your consent the text goes nowhere: without AI everything runs on your computer, offline. Consent is asked once; “Only on this computer” is remembered too.
- A word isn’t “fixed” if it’s among the 660,000 known forms (wordfreq, Zipf ≥ 1.7). Names mid-sentence, abbreviations, links, e-mail, `snake_case`, `CamelCase` and words from your dictionary are left alone too.
- Held Ctrl, Ctrl+C, Ctrl+click and slow presses don’t trigger it.
- Password fields and keys still held down: unchanged, as before.

### 🧪 Tested
- `node tools/spelling.mjs`: in each language we took ~940 frequent words and put one mistake in each (a vowel, or a voiced/voiceless consonant).

  | Language | Fixed right | Another word | Left alone | False fixes on correct words | Median |
  | --- | ---: | ---: | ---: | ---: | ---: |
  | UK | 92.4% | 2.8% | 4.8% | 0 of 933 | 1.4 ms |
  | RU | 92.6% | 3.1% | 4.3% | 0 of 937 | 1.4 ms |
  | EN | 95.5% | 1.5% | 3.1% | 0 of 950 | 0.4 ms |

- On ~70 live phrases with slang, names and commands (`tests/phrases.test.mjs`): 0 changes.
- 99 Node tests (new: spelling, the Double Ctrl detector, the paste flow, AI and its fallback) and 15 browser tests. CI self-test on Windows: real Ctrl presses in Notepad, `Дякую, пропаную дагавар` → «Дякую, пропоную договір».
- Not tested yet: Word, Excel, browsers and Telegram by hand, and a live Mac.

## 0.4.0 · 12 December 2026 · “In your language”

We read what people complain about in Punto, Caramba and other switchers, and fixed it in ours. The story is on the [blog](docs/blog/2026-12-12-your-language.md), the research in [docs/research](docs/research/2026-12-reviews.md).

### ✨ New
- 🌍 **A translator for 24 languages.** The editor has a “Translate” button with a language picker. In other apps the card gets “Translate → English” once you turn it on. Natural translation, same tone, same paragraphs, up to 4,000 characters at a time.
- 🗣️ **The interface in four languages**: Ukrainian, English, Russian, Kazakh. The system language by default. The tray menu and the card are translated too.
- 👋 **A tour on first launch**: six frames about what matters. Replay it from settings.
- 🔄 **Auto-updates.** MovaKey downloads the new version in the background, checks the checksum and installs quietly on restart (Windows). On a Mac it offers the new DMG until the app is signed.
- 🙅 **Typing exceptions.** In terminals, password managers and remote desktops, fixing while typing never fires. Add your own apps in settings.
- 🔑 **Licences** (off for now, open beta): Ed25519-signed keys, binding to the computer, a 14-day trial, gift and owner keys, a licence server on Cloudflare.

### 🔒 Caution
- The translator in other apps is off until you turn it on. Text goes to the cloud only after you choose “Translate”.
- The app file is protected by Electron fuses and an `app.asar` integrity check.
- An update won’t install if the file doesn’t match its checksum. Once there’s a signing key, the author’s signature is checked too.

### 🧪 Tested
- 81 Node tests and 15 browser tests. New tests cover translation, languages, licences and the server (on real SQLite), updates and exceptions.
- In CI on real Windows and macOS: the app with fuses starts, the self-test passes, and on Windows the foreground app is detected as `notepad.exe`.
- Not tested yet: a deployed licence server, payments, a silent update install on live Windows.

## 0.3.0 · 12 December 2026 · “Now everywhere”

MovaKey steps out of its own window. The story is on the [blog](docs/blog/2026-12-12-now-everywhere.md).

### ✨ New
- 🪄 **Select and press in any app.** Ctrl+Shift+Space (⌘+Shift+Space) next to a selection or after a word, and a card with options appears at the caret. Tab replaces the text in place, Esc keeps it. The clipboard comes back in full, every format included.
- ⌨️ **Fixing while typing**, like Punto, but more careful: only confident words, only after the space, the layout switches itself. Backspace right after puts it back. Off until you turn it on.
- 🧩 When MovaKey recognises nothing, the card offers to convert the whole selection to the other layout.
- 🫥 **Runs in the background**: an icon in the tray (Windows) or the menu bar (Mac), starts with the system. Closing the window doesn’t stop the help.
- 📦 **Installers**: a one-click `.exe` for Windows without admin rights, and a `.dmg` for Mac.

### 🔒 Caution
- Nothing is pasted if the text changed or you switched windows while the card was open.
- The card never takes focus from the app you’re writing in.
- Password fields on a Mac are never touched; on Windows a fix happens only after the space, not on Enter.

### 🧪 Tested
- Real Windows in CI: Notepad, selection → card → replace, and typing with physical keys → fix.
- Real macOS in CI: launch, the system module, the card.
- 63 Node tests and 13 browser tests.

## 0.2.1 · 12 December 2026 · “Hello, not Ghbdsn”

The first public release. The story is on the [blog](docs/blog/2026-12-12-hello-not-ghbdsn.md).

### ✨ New
- 🏷️ **A new name and mark.** Luma is now MovaKey. The desktop app moves settings and the dictionary from the old folder once. The cloud key doesn’t move, because the OS store is tied to the old name, so you’ll need to sign in again.
- 🇺🇦 **The interface fully in Ukrainian**, including errors, the welcome and the browser sign-in pages. The AI assistant explains its edits in Ukrainian too.
- 💬 **A floating hint card** right under the word: the main option with Tab, other options marked with their language, “Keep” with Esc. Never takes focus.
- ⚙️ **New settings** in four clear groups, and an “I mostly write in” switch.
- 🧹 **“Fix all”**: only unambiguous hints, in one undo step.
- 🌗 Dark theme following the system.

### 🧠 Smarter
- The word you’re still typing isn’t judged. The hint appears after the space.
- Tab applies the hint at the caret, not the first one in the document.
- Undo by words. An undone auto-fix means “I meant it”, and the word isn’t highlighted again.
- “Keep” remembers your choice even when you edit the text around it.
- Short words (`vs`, `z`) are fixed by their neighbours: `vs dct ghbikb` → «мы все пришли». Never automatically.
- Stretched letters (`ыыы`, `ааа`) are no longer “fixed”.
- Whole phrases are fixed noticeably better: EN 72% → 92%, RU 60% → 85.6%, UK 51.2% → 83.9%. False hints on correct text: still 0.

### ⚡ Faster
- Analysis and highlighting by line with a cache: a 12,000-character text takes 5.0 ms per key press instead of 12.5 ms.

### 🔒 More reliable
- Only one running instance of the app.
- The automatic tips filter now also drops card numbers, phone numbers and verification codes.
- 31 Node tests and 12 browser tests that type with real key presses.

## 0.2.0 · Luma

An internal version: the editor, the local engine, the dictionary, the AI assistant through OpenRouter or your own key.
