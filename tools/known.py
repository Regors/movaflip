# Words MovaFlip's spelling fix must never "correct": every form wordfreq 3.1.1
# has seen often enough (Zipf >= 1.7), front-coded in blocks of 64 so the app
# can binary-search the text without unpacking 600 000 strings.
#   pip install wordfreq==3.1.1 && python tools/known.py
# Line format: one character chr(48 + shared prefix length) + the rest of the
# word; every 64th line starts fresh (prefix 0).
import re, pathlib, wordfreq
patterns = {'ru': r'^[а-яё]+$', 'uk': r"^[а-щьюяєіїґ']+$", 'en': r'^[a-z]+$'}
out = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'known'
for lang, pattern in patterns.items():
    words = sorted({w for w in wordfreq.top_n_list(lang, 10**6)
                    if re.match(pattern, w) and wordfreq.zipf_frequency(w, lang) >= 1.7})
    lines, prev = [], ''
    for i, w in enumerate(words):
        k = 0
        if i % 64:
            while k < min(len(w), len(prev), 70) and w[k] == prev[k]: k += 1
        lines.append(chr(48 + k) + w[k:])
        prev = w
    (out / f'{lang}.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(lang, len(words))
