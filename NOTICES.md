# MovaFlip data and third-party notices

The language data and derived statistical tables in src/model.json (included in the compiled renderer) are adapted from [wordfreq 3.1.1](https://github.com/rspeer/wordfreq), by Robyn Speer and contributors. These data, including MovaFlip's changes, are distributed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). MovaFlip filters the English, Russian and Ukrainian lists by script, frequency and length, rounds frequencies and estimates character trigram log probabilities. The word lists in src/known/ (forms with Zipf frequency 1.7 or more, used so the spelling fix never "corrects" a real word) are derived from the same wordfreq 3.1.1 data under the same licence; see tools/known.py. See tools/train.py and licenses/wordfreq.md for attribution, sources and citations.

The full word-form dictionaries in src/lexicon/ (every form of every word, used to recognise rarer words typed in the wrong layout) are modified versions of the LibreOffice Hunspell dictionaries: ru_RU by Alexander I. Lebedev (BSD-style licence), uk_UA from the dict_uk project by Andriy Rysin and contributors (Mozilla Public License 1.1; src/lexicon/uk.txt stays under it) and en_US from SCOWL by Kevin Atkinson (permissive licence). tools/lexicon.py expands their affix rules and packs the forms as a minimal automaton. See licenses/hunspell.md for the original notices and what was changed.

The MovaFlip wordmark is set in Playfair Display by Claus Eggers Sørensen and the Playfair Display Project Authors, under the SIL Open Font License 1.1 (licenses/PlayfairDisplay.txt). The interface uses Inter (licenses/Inter.txt) and Lucide icons (licenses/Lucide.txt).

Inter is by the Inter Project Authors (SIL Open Font License 1.1). Icons by Lucide and Feather contributors (ISC and MIT). See licenses/. Electron notices accompany the desktop binaries.

The OpenAI, Claude and Google Gemini icons are from Simple Icons 13.21.0 (CC0 1.0, https://simpleicons.org/). Product names and marks belong to their respective owners.

The desktop app calls the operating system (synthetic copy and paste, caret position) through [Koffi](https://koffi.dev/) by Niels Martignène, under the MIT License (included with the module in the app). Installers are built with electron-builder (MIT).
