// A front-coded word list (tools/known.py) searched in place: block heads
// for a binary search, then at most 64 short lines decoded. A few
// milliseconds to index, no big arrays of strings.
export function lexicon(text: string) {
  // A Windows checkout may turn the line ends into CRLF.
  if (text.includes('\r')) text = text.replace(/\r/g, '')
  if (!text.endsWith('\n')) text += '\n'
  const heads = [0]
  for (let line = 1, at = text.indexOf('\n'); at >= 0 && at + 1 < text.length; line++, at = text.indexOf('\n', at + 1)) {
    if (line % 64 === 0) heads.push(at + 1)
  }
  const head = (i: number) => text.slice(heads[i] + 1, text.indexOf('\n', heads[i]))
  return (word: string) => {
    let lo = 0, hi = heads.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (head(mid) <= word) lo = mid; else hi = mid - 1
    }
    let at = heads[lo], prev = ''
    for (let i = 0; i < 64 && at < text.length; i++) {
      const end = text.indexOf('\n', at)
      const current = prev.slice(0, text.charCodeAt(at) - 48) + text.slice(at + 1, end)
      if (current === word) return true
      if (current > word) return false
      prev = current
      at = end + 1
    }
    return false
  }
}
