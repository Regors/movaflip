# ⌃⌃ Double Ctrl: how we taught MovaKey to understand «дагавар»

*13 December 2026 · MovaKey 0.5.0*

Sometimes you type fast, your mind already in the next sentence, and the screen is left with `Пропаную вам дагавар`. A layout switcher is powerless here: the layout is right, your fingers were just in a hurry. Now all it takes is tapping Ctrl twice. No selecting: MovaKey takes the whole text in the field.

```
Пропаную вам дагавар      ⌃⌃  →  Пропоную вам договір
Правед, как дила?         ⌃⌃  →  Привет, как дела?
Вчера я был в шко         ⌃⌃  →  Вчера я был в школе
Ghbdtn, rfr ltkf          ⌃⌃  →  Привет, как дела
```

## 🦴 A word’s skeleton

We looked at how exactly people make mistakes when they hurry. Most often they mix up unstressed vowels (а/о, е/и), voiced and voiceless consonants (д/т, з/с), and drop soft signs and doubled letters. So every dictionary word gets a “skeleton”: vowels become `V`, voiced consonants become voiceless, soft signs and doubles disappear.

```
договір  →  тVкVфVр
договор  →  тVкVфVр
дагавар  →  тVкVфVр   ← the same skeleton!
```

To find a word, MovaKey looks up the skeleton in a dictionary of 45,000 words per language. For consonants that “slipped” (`сылку` → «ссылку») it also tries skeletons with one letter changed. There are few candidates, so each one can be weighed:

- 🎯 **the cost of the mistake**. Mixing а/о is cheap (0.5), voiced with voiceless even cheaper (0.35), neighbouring keys 0.7, an entirely different letter 1;
- 📈 **word frequency**: «договір» is more common than «договорювати»;
- 🧭 **the language of the rest of the text**: in `Олег прислал дагавар` «договор» wins, in `Пропаную вам дагавар` «договір» does.

The first letter has to match. Without that rule, «проде» in «баг в проде» became «проще», and we laughed, but not for long 😅

## 🙅 Above all, don’t break what’s right

A wrong edit annoys more than a missed one. So MovaKey leaves alone:

- 📚 any of the **662,039** known words in three languages (wordfreq, rare forms included);
- 👤 names mid-sentence, abbreviations, links, e-mail, `snake_case` and `CamelCase`;
- ✂️ two-letter words and very short “guesses”: `Как у тебя де` stays as it is;
- 📖 words from your dictionary.

An unfinished word is completed only when the text doesn’t end with punctuation and there’s context before it. Otherwise `Дагав` could become «Давав», and MovaKey has the right to doubt.

## 📏 What we measured

`node tools/spelling.mjs` takes frequent words (5+ letters) in each language and puts one mistake in each: a vowel, or a voiced/voiceless consonant.

| Language | Fixed right | Another word | Left alone | Correct words broken | Median |
| --- | ---: | ---: | ---: | ---: | ---: |
| 🇺🇦 UK | 92.4% | 2.8% | 4.8% | 0 of 933 | 1.4 ms |
| 🇷🇺 RU | 92.6% | 3.1% | 4.3% | 0 of 937 | 1.4 ms |
| 🇬🇧 EN | 95.5% | 1.5% | 3.1% | 0 of 950 | 0.4 ms |

On ~70 live phrases with slang, brands and commands from our tests, not a single word changed. Honestly, about the limits: artificial mistakes aren’t live chat. “Another word” happens when the mistake turns one real word into another real word. That’s why after every fix a note flashes at the caret: “Fixed 2 words · Ctrl+Z to undo”.

## ⌨️ Why Double Ctrl

Ctrl is always under your finger anyway. But people press it in Ctrl+C, in Ctrl+click, and simply hold it while thinking. So only two clean short presses count (up to 300 ms each) with a gap of up to 400 ms, and no other key or click in between. In CI on real Windows the self-test opens Notepad with `Дякую, пропаную дагавар`, taps Ctrl twice and checks that it now says «Дякую, пропоную договір» ✅

## 🤖 And if an AI is connected

Then it’s even more precise. On the first Double Ctrl the card asks “Double Ctrl: send the field’s text to your AI?” **Tab** means yes. “Only on this computer”, and MovaKey won’t ask again. **Esc**: locally this time, and we’ll ask next time. After “yes”, the field’s text (up to 4,000 characters) is checked by the model you connected. We asked it to fix only mistakes: no rephrasing, no translating and no “russifying” Ukrainian. While the model thinks, “Checking…” shows at the caret. If there’s no network or the service doesn’t answer within 20 seconds, MovaKey quietly fixes everything itself, on your computer. Honestly: we haven’t measured the AI path’s quality yet, so the table above is about the local engine.

Without your “yes”, not a single character goes anywhere.

Found a word MovaKey fixed for nothing? [Tell us](https://github.com/Regors/movakey/issues/new?template=1-false-fix.yml): every such report makes “doubting” a little smarter 💛
