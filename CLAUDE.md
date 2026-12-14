# MovaFlip 0.6.2 · project handoff

The product was called Luma until 0.2.1 and MovaKey until 0.6.0 (renamed because the MovaKey name was taken in the App Store). The desktop app moves settings and the dictionary from the old MovaKey or Luma data folder once. A saved cloud key is not moved, because the OS store is tied to the old name; the person has to sign in again.

Reply to the owner in Russian. The interface defaults to Ukrainian; there are en, ru and kk catalogs in src/i18n/ (system language, chosen in settings), and a test checks that every catalog has the same keys and placeholders. The tray menu is desktop/strings.cjs. Work in the folder with this file and package.json. This is a standalone desktop app; all MovaFlip code is here. The repository is public: github.com/Regors/movaflip. **Everything in the repository is in English**: README.md, docs/, the blog in docs/blog/, release notes in docs/releases/, the history in CHANGELOG.md, issue templates and CI step names. The brand voice is confident and warm (MovaFlip is unique: one engine for layout, spelling and unfinished words across UK/RU/EN), but every claim is honest and every number measured. The owner publishes releases on GitHub (Releases → Draft a new release, tag v<version>, text from docs/releases/v<version>.md, whose `title:` line is appended to “MovaFlip <version>”); the “Windows and macOS” workflow builds on real OSes, runs the self-test and attaches the .exe and .dmg installers, the demo HTML and SHA256SUMS. Never publish releases or push tags from a cloud session (the proxy refuses tag pushes with 403; the owner publishes by hand). **While the owner is testing, don't make a release out of every fix** (owner's request, 14 Dec 2026): collect changes on main under the next version in CHANGELOG.md marked “unreleased”, don't bump the version or write release notes per fix, and prepare a release only when the owner asks. For testing, every push to main builds installers in the “Windows and macOS” workflow: Actions → the run → Artifacts → movaflip-win32-x64 (a zip with the .exe), kept 90 days. Write new blog posts in English, lively, with emoji and light humour, but no exaggeration: only measured numbers.

## Why we make MovaFlip

The owner wants to beat Punto Switcher and Caramba Switcher at understanding what the person meant. In the owner’s words: “an assistant that understands the user’s intent, knows when to doubt, and doesn’t get in the way of typing”.

People write in Russian, Ukrainian and English, often in one message. A wrong automatic fix costs more than a missed hint. When in doubt, offer a choice or hold back. For example, `irjks` may mean «школы» or «школі». In «вчера я был около irjks» Russian wins, in «учні цієї irjks» Ukrainian. Either way, keeping the original must be possible.

The interface follows Apple’s calm and Anthropic’s warm restraint. The MovaFlip mark is a graphite square with a serif “M” and two dots, blue `#6AB7F3` and yellow `#F7D858`. Interface colours come from the mark: cream background `#F8F5F0`, graphite `#0D0E16` for text and main buttons. Blue marks action and state: switches, caret, focus. Yellow marks a layout mistake in the text. Serif Playfair Display is used only in the MovaFlip wordmark; other text is the system font on Mac and Inter on Windows. Light and dark themes follow the system; everything works from the keyboard. A hint is a small floating card under the word inside the editor; it appears only when there’s something to say and never takes focus. Don’t add decorative gradients, illustrations or marketing headlines to the app UI (the README hero, docs/assets/hero.svg, is the brand’s one animated piece). Current screenshots are in docs/screenshots/. A late AI answer must never change text the person has already edited.

“Don’t get in the way of typing” rules from 0.2.1
- The word under the caret isn’t judged while it’s being typed. The hint appears after the space or a caret move. The start of the phrase before it is highlighted as usual.
- Tab applies the hint at the caret, not the first one in the document. Escape and “Keep” remember the choice, and it survives edits around the word.
- Undo works by words, not letters. Undoing an auto-fix means “I meant it”, so the word isn’t highlighted again.
- A short word that is ambiguous on its own is fixed only next to a neighbour with an obvious mistake: in `vs dct ghbikb`, `vs` becomes «мы». Such edits are never applied automatically.
- “Fix all” applies only unambiguous hints, in one undo step.

## Starting from scratch

You need Node.js 24 and npm. In the project root run, in order:

```sh
npm ci
npm test
npm run build
```

For the desktop app run `npm start` on a machine with a graphical session. For interface-only work, `npm run dev`. Without Electron there’s no system shortcut, no sign-in and no cloud commands. The model is already in the repo. Python with `wordfreq==3.1.1` is needed only for retraining and evaluation. Per-OS builds, text-transfer modes and licences are described in README.md and NOTICES.md.

## Source map

| File | Role |
| --- | --- |
| index.html, src/style.css, src/assistant.css, assets/ | Markup, look and icons. assets/logo.svg is the MovaFlip mark; icon.ico and icon.icns are built from it. Plain TypeScript UI, no React |
| docs/assets/hero.svg | Animated README hero (CSS keyframes, honours prefers-reduced-motion). Its three examples are real outputs of spell.ts |
| src/engine.ts | Pure functions convert, analyze and analyzeText (by line with a cache, same result as analyze). Output: UTF-16 positions, source, candidates and a safe flag. useLexicon() adds the full dictionaries: a rarer form (not in the model) is a candidate only if the dictionary has it, the typed text is a word in no dictionary or known list, ≥5 letters and n-gram gain ≥8; it is safe (auto while typing) only through sure(): Latin source, English likelihood < -50, target likelihood > -30, one reading |
| src/lexicon.ts, src/lexicon/*.txt, src/dictionaries.ts, tools/lexicon.py | Every form of every word from the LibreOffice Hunspell dictionaries (ru 1,420,058, uk 3,149,231, en 77,976 forms; commit pinned in lexicon.py), expanded by affix rules and packed as a minimal automaton (base64 u32 edges, 3.5 MB); lookup < 1 µs. useDictionaries() loads them with src/known/ in main.ts and card.ts; tools/dictionaries.mjs does it for Node tests and benchmarks (MOVAFLIP_MODEL_ONLY=1 skips them). Licences: licenses/hunspell.md (uk_UA is MPL 1.1) |
| src/model.json | Frequencies of 45,000 words per language and letter-trigram probabilities. Large generated file; for the format see tools/train.py |
| src/i18n/ | String catalogs and t() with plurals. In markup, keys go in data-t, data-t-placeholder, data-t-title, data-t-label |
| src/everywhere.ts | Options for text from another app: the fix, other readings, the whole text in the other layout |
| src/spell.ts, src/known.ts, src/known/*.txt | Double Ctrl: spelling by word “skeleton” (vowels → V, voiced → voiceless, no ь or doubles) + weighted Damerau–Levenshtein + frequency + context language; layout through analyze; finishing the last word. known/*.txt holds 662k wordfreq forms (Zipf ≥ 1.7, front-coded in blocks of 64, tools/known.py) so real words are never “fixed”. Benchmark: tools/spelling.mjs |
| src/typing.ts | Fixing while typing (like Punto): physical keys → “fix / put back” decision. Only safe words, only after the space; Backspace right after puts it back |
| src/card.ts, card.html | The card over other apps; also hosts the Typist; “Translate” item when the setting is on |
| src/translate.ts | 24 translation languages (endonyms), default language choice |
| src/tour.ts, src/tour/*.webp | First-launch tour: six photos from the owner’s marketing cards (docs/marketing/ru) |
| desktop/license.cjs, desktop/license-config.json | Licences: MK1 tokens with Ed25519 signatures, offline check, machine binding, 14-day trial, free/pro. Empty publicKey means open beta, everything unlocked |
| server/ | Cloudflare Worker + D1: MovaFlip AI (/v1/proofread for Double Ctrl, /v1/translate) with the owner’s OPENAI_API_KEY in Worker secrets (Anthropic fallback), free daily allowance per device and per hashed IP, per licence, and a GLOBAL_CHARS ceiling; activation with a device limit, token refresh, revocation, gift keys, Paddle webhook. Guide: server/README.md |
| tools/admin.mjs, tools/sign-sums.mjs | Owner tools: keygen, issue (owner/gift offline), gift/list/revoke/reset through the server, Paddle discount codes; signing SHA256SUMS in CI |
| desktop/updater.cjs | Auto-update from GitHub Releases: SHA256SUMS (+ the owner’s signature if there’s a key); Windows installs silently with /S --force-run on restart or quit; Mac offers the DMG |
| src/main.ts | Input, hint markup, history, exceptions, local auto-fix, Tab, Escape and “Fix all” |
| src/editing.ts | Pure editor rules without DOM: unfinished word, picking the hint at the caret, carrying skips across edits, undo step boundaries |
| src/assistant.ts | Choosing the service, fragment and action, the typing pause, cancelling stale answers, confirmation |
| desktop/main.cjs, desktop/preload.cjs, desktop/migrate.cjs | Electron, window, global shortcut, the limited window.movaflip bridge between processes, one-time migration from MovaKey or Luma |
| desktop/system.cjs | koffi: Ctrl+A/C/V on the user’s behalf, held keys, window and caret, the layout and switching it, Unicode typing. user32 on Windows, CoreGraphics/Carbon on Mac. The clipboard in Electron 45 is async (ClipboardItem) |
| desktop/everywhere.cjs | Select and press (run): take the selection or the word before the caret, ask, re-check, paste, restore the clipboard. fix(): Double Ctrl, the whole field text (selectAll, no selection needed); proofread through the person’s AI with consent (main.cjs: aiFix ask/on/off, one-time consent card, proofread task in providers.cjs, up to 4,000 characters, 20 s), otherwise or on error card.fix locally; paste in one undo step |
| desktop/card.cjs | The card window without focus; Tab/Enter/Esc/arrows as temporary global shortcuts |
| desktop/tap.cjs, desktop/hook.cjs | The Double Ctrl detector (two clean presses ≤300 ms with a gap ≤400 ms, no other keys or clicks) and one shared uiohook with a refcount for typing mode and Double Ctrl |
| desktop/live.cjs | Typing mode: uiohook-napi → typing.ts → erase and type. Inactive in terminals, password managers, RDP, apps from settings and macOS secure input |
| desktop/selftest.cjs, tools/selftest-check.mjs | End-to-end check on real OSes in CI (MOVAFLIP_SELFTEST) |
| desktop/assistant.cjs | IPC, storing one configuration through safeStorage, cancelling requests, timeouts |
| desktop/oauth.cjs | OpenRouter sign-in through the system browser, PKCE S256 and a one-time local address |
| desktop/providers.cjs | Models and URLs, validation, requests, model prompts and parsing answers |
| tests/*.test.mjs | Node tests: engine, live RU/UK/EN phrases, editor rules, OpenRouter sign-in and adapters with mocked answers |
| tests/ui/*.ui.mjs | Browser tests of the built dist/ in Chromium through Playwright with mocked Electron and model answers |
| tools/ | train.py builds the model, evaluate.mjs scores single words, lexicon.mjs scores rarer words and false alarms on every wordfreq token, phrases.mjs scores whole phrases without Python, package.mjs builds Electron, portable.mjs makes the standalone HTML |

## What works and where the limits are

- The editor has highlighting, language choice, alternatives, undo and redo, a personal dictionary. Local auto-fix is off by default. When on, it fires on a space at the end of the text for a limited set of confident candidates.
- The app lives in the tray / menu bar, closing the window doesn’t quit it, there’s autostart. Installers: NSIS (one click, no admin) and DMG, unsigned; CI ad-hoc signs on macOS.
- Two modes in other apps. “Select and press” (Ctrl+Shift+Space, on by default): selection or the word before the caret → card at the caret → replace in place; before pasting, the window and selection are re-checked and the clipboard is restored with every format. “While typing” (on by default since 0.6.0): a global keyboard hook, only the current word and up to 6 words of context in memory, reset on Enter/Tab/click/shortcut, action only after the space. Linux has no system adapter: the old “copy → open in the editor” path.
- “While typing” is ON by default since 0.6.0 (owner’s request); setTyping(on, ask=false) at start so a Mac doesn’t prompt by surprise; off is remembered.
- Double Ctrl with a selection (0.6.0): local fix of the selection, then improve() (own AI task 'improve' or /v1/improve) → card mode 'improve' with the better wording and a why; Tab replaces only the selection. A copy ending in a line break (code editors copy the whole line) isn’t a selection.
- “Double Ctrl” (on by default, free): the whole field text; with an AI connected, the card asks for consent once, then the AI; without AI, locally: spelling + layout + finishing the word, notice “Fixed N · Ctrl+Z”. On Mac it starts only if access is already granted; the request comes when the person turns the switch on. MovaFlip’s own synthetic Ctrl+C/V don’t trigger it: flow.busy and the “dirty” press.
- macOS needs Accessibility (and Input Monitoring for typing mode). Without it, a notice and the system prompt appear.
- The desktop app has “Check”, “Shorter”, “Softer” and optional “Tips after a pause”. Since 0.6.1 they work without an account of one's own through MovaFlip AI (assistant.cjs ask → lic.edit → server /v1/edit; an older Worker answers 404 "route" and license.cjs falls back to /v1/proofread or /v1/improve); src/assistant.ts asks once with confirm() (localStorage cloudConsent) before the first cloud request, and the welcome dialog no longer opens on first launch when cloud is available. The local engine works offline. For the layout choice the cloud model gets the options and may decline to choose. For phrase editing it may propose new text. The person confirms every cloud edit.
- The owner originally wanted browser sign-in through ChatGPT, Claude and Gemini. In 0.2, browser sign-in goes through a separate OpenRouter account. The second way is your own OpenAI, Anthropic or Google API key. Direct sign-in with consumer subscriptions isn’t implemented. Check current official auth methods and model availability before promising anything to users.
- MovaFlip AI is live at https://movakey.godovykha.workers.dev (Worker `movaflip`, made by hand in the Cloudflare dashboard, D1 `movaflip`, secret OPENAI_API_KEY; to update the Worker the owner pastes server/worker.js into the dashboard editor). Double Ctrl order: local spell.ts draft first, then the AI on the draft (measured: the model alone left «дагавар» and translated `Ghbdtn` into Ukrainian). The session environment `movaflip` allows api.cloudflare.com and that host.
- MovaFlip AI: the owner gave an OpenAI key for all users. It must live ONLY in the Worker’s secrets (`npx wrangler secret put OPENAI_API_KEY`), never in the app, the repo, CI or chat logs; the app reaches it through the server, whose address is `server` in desktop/license-config.json (empty until the owner deploys). desktop/license.cjs: cloud() = server configured; proofread()/translate() send the licence token if valid, else rely on the free tier. assistant.cjs via(): 'own' | 'movaflip' | null; the consent card names MovaFlip AI (OpenAI) when it is 'movaflip'.
- Keep explicit consent for sending text to the cloud. Never put keys in source, localStorage, logs or test reports. Sensitive-data filters are heuristic. Don’t turn on cloud tips for text from other apps by default.

## Typing speed

A key press in Chromium: short text 1.4 ms, 12,000 characters in paragraphs 5.0 ms (empty textarea 3.0 ms), one 12,000-character paragraph 11.1 ms. Keep the per-line analyzeText cache and the per-line mirror redraw.

## Tested on real OSes

In CI (`.github/workflows/desktop.yml`) on windows-latest the self-test opens Notepad: selection `Ghbdsn zr cghfdb` → card → «Привіт як справи»; then physical keys `ghbdsn` + space in typing mode → «привіт »; then `Дякую, пропаную дагавар` + two real Ctrl presses → «Дякую, пропоную договір». On macos-latest: launch, koffi, the card (replacement can’t be checked: no Accessibility). Word, Excel, browsers, Telegram and a live Mac haven’t been checked by hand.

## What’s tested

On Linux with Node 22: 115 Node tests (`npm test`), 15 browser tests (`npm run build && npm run test:ui`, once `npx playwright install chromium`) and the TypeScript/Vite build. Browser tests type with real key presses in Chromium, with mocked Electron and model answers: the unfinished word, card position, the “I mostly write in” setting, no Russian strings in the Ukrainian UI, Tab, Escape, undo by words, auto-fix and its undo, ambiguous words, “Fix all”, a late AI answer, the dictionary. The standalone MovaFlip.html opens from a file without errors. Electron hasn’t been run on the target OSes by hand. Real sign-in, saving the key in the OS and paid generation aren’t tested.

Double Ctrl (`node tools/spelling.mjs`, one vowel or voiced/voiceless mistake in ~940 frequent words per language): right UK 92.4%, RU 92.6%, EN 95.5%; another word 2.8% / 3.1% / 1.5%; 0 false fixes on the same words without mistakes; median 0.4–1.4 ms, the first call builds the index in ~350 ms (card.ts calls warm in advance). On clean phrases in tests/phrases.test.mjs: 0 changes. The edit-cost thresholds by length (allowed in spell.ts) are tuned to this; run both sets after changing them.

Single-word evaluation (`node tools/evaluate.mjs`, wordfreq 3.1.1) is unchanged since 0.2.0: 4,482 right first options of 4,500, 0 wrong auto-fixes. Hints on 30,000 out-of-dictionary words: 45, down from 47.

Rarer words (`node tools/lexicon.mjs`, 0.6.1): 20,000 real forms per language that wordfreq has seen, the model lacks and the dictionary has, typed in the wrong layout. Recognised RU 2.6% → 95.7%, UK 3.6% → 93.3%, EN 0% → 97.7%; replaced automatically RU 0.1% → 77.0%, UK 0.2% → 75.7%; wrong automatic replacements 5 / 32 → 0 / 0. On every wordfreq token of 4–20 letters typed correctly (657,441 RU, 396,133 UK, 276,580 EN) hints 141 / 71 / 62 → 168 / 44 / 65, automatic 1 (`tujhe` → «егору», a real layout mistake). With dictionaries evaluate.mjs automatic RU 1,283, UK 1,284 (a rarer Ukrainian reading offers a choice). UK↔RU (0.6.2): engine.ts between() makes a Cyrillic-to-Cyrillic reading safe when the typed text is real in no dictionary/known list, the result is in the target dictionary and in the model or known list, and for ru→uk also in the uk model and not a Russian misspelling (ы→и, э→е gives a Russian word). Russian on the uk layout auto 0% → 41.4%, Ukrainian on the ru layout 0% → 56.2%, 0 wrong; on correct tokens 14 UK and 10 RU automatic (2 doubtful: нычка, потык). neighbour() now works across the two Cyrillic layouts (мі віезжаем → мы выезжаем, as a hint). spell.ts fix() never re-spells a word the layout fix chose (віезжаем → выезжаем, not выезжает). Adding the full dictionaries to spell.ts known() was tried and lowered Double Ctrl spelling (UK right 862 → 839), so spell.ts still uses only src/known/.

Phrase evaluation (`node tools/phrases.mjs`, 1,000 phrases of 3–6 frequent words per language typed in the wrong layout, and 1,000 correct mixed phrases)

| Language | Phrase fixed entirely, 0.2.0 → 0.2.1 | Words | False hints on correct text | Wrong auto-fixes |
| --- | ---: | ---: | ---: | ---: |
| EN | 72% → 92% | 92.7% → 98.1% | 0 → 0 | 0 |
| RU | 60% → 85.6% | 88.8% → 96.4% | 0 → 0 | 0 |
| UK | 51.2% → 83.9% | 85.7% → 96.1% | 0 → 0 | 0 |

The phrases come from the model’s vocabulary: a test on familiar words, not live chat. tests/phrases.test.mjs holds about 90 independent live phrases with slang, names, brands and commands, with zero false hints.

## Commerce (0.4)

The owner wants to make MovaFlip paid. There’s no registered business (ФОП) or bank account yet. Licences are off for now (open beta). To turn them on, the owner runs `node tools/admin.mjs keygen`, deploys server/ and commits license-config.json. The private key never goes into the repo or CI logs. In CI it’s needed only as the MOVAFLIP_SIGNING_KEY secret for signing updates. Free forever: the editor, select and press, Double Ctrl, the dictionary, your own AI key. Pro: fixing while typing and translation. The line is the features list in license.cjs. Note: with public code the client check can be cut out. The owner was advised to make the main repo private before selling. Payment provider: Paddle (Merchant of Record, works with Ukraine). Lemon Squeezy is closing, Polar doesn’t pay out to Ukraine. Competitor review and market research: docs/research/2026-12-reviews.md. Business plan (Russian, Claude Doc): https://claude.ai/artifact/KDwSGCL4DQo996UAtXZ2wd.

## Next steps after 0.6.0

1. Hands-on checks of both modes in Word, Excel, Chrome/Edge, Telegram on Windows and on a live Mac with permissions. Especially: paste delay in Office (`settle` 450 ms), Excel outside cell edit mode, fields with autocomplete, emoji.
2. Signing: a Windows certificate and Developer ID + notarisation for macOS, otherwise SmartScreen and Gatekeeper scare users.
3. Caret on macOS through Accessibility (AXSelectedTextRange → bounds); for now the card is at the mouse pointer. On Windows the caret comes from GetGUIThreadInfo and isn’t available in every app (not in browsers).
4. Typing mode: detecting password fields on Windows through UI Automation (IsPassword), per-app exceptions, a sound/indicator on switching.
5. Auto-update on Mac after signing (Windows only for now). Verify the first real update on 0.4.0 → 0.4.1.
6. Double Ctrl: check in Word (Ctrl+A there is the whole document; the AI takes up to 4,000 characters), Telegram, browsers, Excel; measure the quality and latency of the AI check on live texts (not measured yet).
7. New languages in the model: Kazakh layout, Hebrew, Bulgarian/Serbian, Georgian, Greek (per the research).
8. MovaFlip AI (deployed; /v1/improve checked live on 14 Dec 2026: 3 of 3 sentences in UK/RU/EN improved sensibly in 2.9–3.9 s, why in the interface language). Release v0.6.0 published by the owner as a pre-release; the repo was renamed to Regors/movaflip. Measure real usage and tune FREE_CHARS / GLOBAL_CHARS and the OpenAI budget limit.
9. Once there’s a business: deploy the server, Paddle, turn on licences, make the code private.

If the owner sets a different task, follow it.
