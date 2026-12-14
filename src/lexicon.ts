// Every form of every word from the LibreOffice Hunspell dictionaries, packed
// by tools/lexicon.py as a minimal automaton. A lookup walks one edge list per
// letter: microseconds, and the whole Ukrainian dictionary (3.1 million forms)
// is a 1.6 MB array.
const decode = (text: string) => {
  if (typeof atob === 'function') {
    const bytes = atob(text)
    const out = new Uint8Array(bytes.length)
    for (let i = 0; i < bytes.length; i++) out[i] = bytes.charCodeAt(i)
    return out
  }
  return new Uint8Array((globalThis as any).Buffer.from(text, 'base64'))
}

export function automaton(text: string) {
  const at = text.indexOf('\n')
  const alphabet = text.slice(0, at).trim()
  const bytes = decode(text.slice(at + 1).replace(/\s+/g, ''))
  const edges = new Uint32Array(bytes.buffer, bytes.byteOffset, bytes.length >> 2)
  const letter = new Map([...alphabet].map((c, i) => [c, i]))
  return (word: string) => {
    let node = 0, final = false, first = true
    for (const ch of word) {
      // Edge lists start at 0 only for the root; elsewhere 0 means no edges.
      if (node === 0 && !first) return false
      first = false
      const want = letter.get(ch)
      if (want === undefined) return false
      for (let i = node; ; i++) {
        const edge = edges[i]
        if (edge >>> 26 === want) {
          final = (edge & 1 << 24) !== 0
          node = edge & 0xffffff
          break
        }
        if (edge & 1 << 25) return false
      }
    }
    return final
  }
}
