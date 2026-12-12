"""Run from the project root with wordfreq==3.1.1. No user input is used for training."""
import json
import math
import re
from collections import Counter
from pathlib import Path
from wordfreq import iter_wordlist, zipf_frequency

ALPHABETS = {"en": "a-z", "ru": "а-яё", "uk": "а-щьюяієїґ"}
model = {}
for lang, letters in ALPHABETS.items():
    words = {}
    triples, pairs = Counter(), Counter()
    for word in iter_wordlist(lang):
        if not re.fullmatch(f"[{letters}]{{1,24}}", word):
            continue
        freq = zipf_frequency(word, lang)
        if freq < 2.6 or len(words) >= 45000:
            break
        words[word] = round(freq * 10)
        padded = "^^" + word + "$"
        for i in range(2, len(padded)):
            weight = 10 ** ((freq - 3) / 4)
            triples[padded[i-2:i+1]] += weight
            pairs[padded[i-2:i]] += weight
    # Log probabilities P(letter | previous two), with additive smoothing.
    probs = {t: round(10 * math.log((n + .1) / (pairs[t[:2]] + 3.5)))
             for t, n in triples.items()}
    model[lang] = {"words": words, "grams": probs}
    print(lang, len(words), len(probs))
Path("src/model.json").write_text(json.dumps(model, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
