# 📚 Every word: why «запусти» didn’t work, and now does

*14 December 2026*

A few hours after 0.6.0 went out, the first tester typed «Запусти» with the English layout on. The screen said `Pfgecnb`. And MovaFlip… just looked at it. 🫠

Not a bug, exactly. A blind spot.

## 🔍 Where the words went missing

MovaFlip’s layout engine had a vocabulary of the **45,000 most frequent words** per language, taken from wordfreq. That sounds like a lot until you remember what Ukrainian and Russian do to a word: one verb has dozens of forms. «Запустить» made the list. «Запусти», the imperative you type when you ask someone to run something, didn’t. Neither did «перезагрузи», «скачай», «зателефонуй» or «завантаж».

We measured it. We took 20,000 real words per language that people do write (wordfreq has seen them) but the old vocabulary lacked, typed each in the wrong layout, and asked MovaFlip what it saw:

| | Recognised in 0.6.0 |
| --- | ---: |
| Russian | 2.6% |
| Ukrainian | 3.6% |
| English | 0% |

Ouch. 🙈

## 📖 The fix: every form of every word

Open spell-checking dictionaries already know the whole language. LibreOffice ships Hunspell dictionaries for Russian (by Alexander Lebedev), Ukrainian (from the dict_uk project) and English (SCOWL). They store each word once, with rules for its endings. We unfold those rules into every form:

- 🇷🇺 **1,420,058** Russian forms
- 🇺🇦 **3,149,231** Ukrainian forms
- 🇬🇧 **77,976** English forms

As plain text that’s over 110 MB. Too much for an app that brags about milliseconds. So we fold it back up into a *minimal automaton*: words that share a beginning share a path, and words that share an ending share it too. «запусти», «запустите» and «запустила» walk the same road most of the way. All three languages fit in **3.5 MB**, load in about 30 ms and answer “is this a word?” in **under a microsecond**. Before shipping, we checked 4,500 random forms against Hunspell itself: it accepted every one.

## 🤔 Knowing more words is the easy part

A bigger dictionary is also a bigger temptation. With 3 million Ukrainian forms, some English-looking string will always turn into *something* in Cyrillic. MovaFlip’s rule is still that a wrong automatic fix costs more than a missed hint, so a rarer word is replaced on its own only when all of this holds:

1. what you typed is not a word in **any** of the three dictionaries;
2. the Latin letters look nothing like English;
3. the result reads clearly as Russian or Ukrainian;
4. there is only one reading. If Russian and Ukrainian disagree, you get a choice.

Anything less certain becomes a hint you can take with Tab, or ignore.

## 📏 After

Same 20,000 words per language:

| | 0.6.0 | 0.6.1 |
| --- | ---: | ---: |
| Recognised, Russian | 2.6% | **95.7%** |
| Recognised, Ukrainian | 3.6% | **93.3%** |
| Recognised, English | 0% | **97.7%** |
| Fixed on their own while typing, RU / UK | 0.1% / 0.2% | **77.0% / 75.7%** |
| Wrong automatic fixes, RU / UK | 5 / 32 | **0 / 0** |

And the other side: we fed MovaFlip every token wordfreq has, typed correctly. That’s 657,441 Russian, 396,133 Ukrainian and 276,580 English strings, slang and names and typos included. It replaced exactly one on its own: `tujhe` → «егору». Which, if you look at your keyboard, really is «егору» in the wrong layout. 😄 Hints on correct text went from 274 to 277 in total, out of 1.33 million.

The old tests didn’t move: single words, whole phrases, spelling, and zero false hints on our ~90 live chat phrases.

## ✨ Two small extras

- 🇺🇦 **The apostrophe.** On a Ukrainian keyboard it sits on the `` ` `` key, so `` g`znybwz `` is «п'ятниця». MovaFlip used to treat that backtick as code. Now it reads it as a letter, but still leaves `` `npm test` `` alone.
- 🔤 **Letters on punctuation keys.** х, ж, б, ю live on `[ ; , .`, so «сохрани» is `cj[hfyb`. Such words can now be fixed while typing too.

## 🙏 Thank you

To the tester who typed «Запусти» on day one and told us. And to the people behind the open dictionaries: Alexander Lebedev, the dict_uk team, Kevin Atkinson and SCOWL. Without them MovaFlip would still be squinting at `pfgecnb`.

Found a word MovaFlip still doesn’t know? [Tell us](https://github.com/Regors/movaflip/issues/new?template=2-missed.yml). We’ll find out why. 🔎
