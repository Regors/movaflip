# Full word-form dictionaries for the layout engine: every form of every word
# in the LibreOffice Hunspell dictionaries (ru_RU, uk_UA, en_US), expanded from
# their affix rules and packed as a minimal automaton (DAWG). 1.4 million
# Russian and 3.1 million Ukrainian forms fit in about a megabyte each.
#   python3 tools/lexicon.py            (downloads the pinned dictionaries)
#   python3 tools/lexicon.py --check    (also checks 1,500 forms per language
#                                        against Hunspell itself: pip install spylls)
#
# Output src/lexicon/<lang>.txt: the alphabet on the first line, then base64 of
# little-endian 32-bit edges. An edge is letter << 26 | last << 25 | final << 24
# | first edge of the target node (0 when the target has no edges). The root's
# edges start at 0. See src/lexicon.ts.
import base64, pathlib, random, re, struct, sys, urllib.request

COMMIT = '79195b017e6d70151337856c59e7d13d311d6630'  # LibreOffice/dictionaries
SOURCES = {'ru': 'ru_RU/ru_RU', 'uk': 'uk_UA/uk_UA', 'en': 'en/en_US'}
PATTERNS = {'ru': r'[а-яё]+', 'uk': r"[а-щьюяєіїґ']+", 'en': r'[a-z]+'}
ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / 'node_modules' / '.cache' / 'hunspell'


def fetch(path):
    local = CACHE / pathlib.Path(path).name
    if not local.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        url = f'https://raw.githubusercontent.com/LibreOffice/dictionaries/{COMMIT}/{path}'
        local.write_bytes(urllib.request.urlopen(url).read())
    return local.read_text(encoding='utf-8')


def affixes(text):
    rules, lines, i = {}, text.split('\n'), 0
    while i < len(lines):
        p = lines[i].split()
        if len(p) >= 4 and p[0] in ('SFX', 'PFX') and p[2] in 'YN' and p[3].isdigit():
            kind, flag, cross, n = p[0], p[1], p[2] == 'Y', int(p[3])
            items = []
            for q in (lines[i + j].split() for j in range(1, n + 1)):
                strip = '' if q[2] == '0' else q[2]
                add, _, cont = q[3].partition('/')
                cond = q[4] if len(q) > 4 else '.'
                rx = None if cond == '.' else re.compile(cond + '$' if kind == 'SFX' else '^' + cond)
                items.append((strip, '' if add == '0' else add, cont, rx))
            rules.setdefault(flag, [kind, cross, []])[2].extend(items)
            i += n + 1
        else:
            i += 1
    return rules


def suffix(word, rule):
    strip, add, _, rx = rule
    if (rx is None or rx.search(word)) and word.endswith(strip):
        return word[:len(word) - len(strip)] + add


def expand(word, flags, rules):
    out, suffixed = {word}, []
    for f in flags:
        r = rules.get(f)
        if not r or r[0] != 'SFX':
            continue
        for rule in r[2]:
            s = suffix(word, rule)
            if s is None:
                continue
            out.add(s)
            suffixed.append((s, r[1]))
            for c in rule[2]:  # twofold suffixes
                r2 = rules.get(c)
                if r2 and r2[0] == 'SFX':
                    out.update(x for x in (suffix(s, x) for x in r2[2]) if x is not None)
    for f in flags:
        r = rules.get(f)
        if not r or r[0] != 'PFX':
            continue
        bases = [word] + [s for s, cross in suffixed if r[1] and cross]
        for strip, add, _, rx in r[2]:
            out.update(add + b[len(strip):] for b in bases
                       if (rx is None or rx.search(b)) and b.startswith(strip))
    return out


def forms(lang):
    path = SOURCES[lang]
    rules = affixes(fetch(path + '.aff'))
    words = set()
    for line in fetch(path + '.dic').split('\n')[1:]:
        if line.strip():
            word, _, flags = line.split()[0].partition('/')
            words |= expand(word, flags, rules)
    pattern = re.compile(PATTERNS[lang])
    return sorted(w for w in words if pattern.fullmatch(w))


class Node:
    __slots__ = ('edges', 'final')

    def __init__(self):
        self.edges, self.final = {}, False


def automaton(words):
    """Minimal acyclic automaton from sorted words (Daciuk et al., 2000)."""
    register, root, prev = {}, Node(), ''
    stack = [root]

    def minimize(depth):
        while len(stack) - 1 > depth:
            child = stack.pop()
            key = (child.final, tuple((c, id(n)) for c, n in sorted(child.edges.items())))
            if key in register:
                stack[-1].edges[prev[len(stack) - 1]] = register[key]
            else:
                register[key] = child
    for word in words:
        k = 0
        while k < min(len(word), len(prev)) and word[k] == prev[k]:
            k += 1
        minimize(k)
        for ch in word[k:]:
            node = Node()
            stack[-1].edges[ch] = node
            stack.append(node)
        stack[-1].final = True
        prev = word
    minimize(0)
    return root


def pack(root, alphabet):
    index, order, start, size = {}, [], {}, 0
    todo = [root]
    while todo:  # give every node with edges a contiguous block
        node = todo.pop()
        if id(node) in start or not node.edges:
            continue
        start[id(node)] = size
        size += len(node.edges)
        order.append(node)
        todo.extend(reversed(list(node.edges.values())))
    edges = []
    for node in order:
        items = sorted(node.edges.items())
        for i, (ch, target) in enumerate(items):
            edges.append(alphabet.index(ch) << 26 | (i == len(items) - 1) << 25 |
                         target.final << 24 | start.get(id(target), 0))
    assert size < 1 << 24 and len(alphabet) < 64
    return struct.pack(f'<{len(edges)}I', *edges)


def check(lang, words):
    from spylls.hunspell import Dictionary
    CACHE.joinpath('check').mkdir(exist_ok=True)
    for ext in ('dic', 'aff'):
        CACHE.joinpath('check', f'{lang}.{ext}').write_text(fetch(f'{SOURCES[lang]}.{ext}'), encoding='utf-8')
    d = Dictionary.from_files(str(CACHE / 'check' / lang))
    sample = random.Random(1).sample(words, 1500)
    bad = [w for w in sample if not d.lookup(w)]
    print(lang, 'forms Hunspell rejects:', len(bad), bad[:10])


out = ROOT / 'src' / 'lexicon'
out.mkdir(exist_ok=True)
for lang in SOURCES:
    words = forms(lang)
    if '--check' in sys.argv:
        check(lang, words)
    alphabet = ''.join(sorted({c for w in words for c in w}))
    data = pack(automaton(words), alphabet)
    (out / f'{lang}.txt').write_text(alphabet + '\n' + base64.b64encode(data).decode() + '\n', encoding='utf-8')
    print(lang, len(words), 'forms,', len(data) // 4, 'edges')
