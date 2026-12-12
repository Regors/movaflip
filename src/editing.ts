// Pure editor rules, kept apart from the DOM so they can be tested in Node.
import type {Suggestion} from './engine.ts'

// The region that changed between two versions of a text: everything outside
// [start, start+removed) in the old text is preserved, shifted by delta.
export function edit(before: string, after: string) {
  let start = 0
  const limit = Math.min(before.length, after.length)
  while (start < limit && before.charCodeAt(start) === after.charCodeAt(start)) start++
  let tail = 0
  while (tail < limit - start &&
    before.charCodeAt(before.length - 1 - tail) === after.charCodeAt(after.length - 1 - tail)) tail++
  return {start, removed: before.length - start - tail, delta: after.length - before.length}
}

// Skipped suggestions are remembered by position. Move them along with the
// text, and forget the ones whose word was edited.
export function follow(skipped: Map<number,string>, before: string, after: string) {
  if (before === after) return
  const {start, removed, delta} = edit(before, after)
  const moved: [number,string][] = []
  for (const [at, text] of skipped) {
    const end = at + text.length
    // Typing right after the word only continues it if a letter follows.
    if (end < start || end === start && !/[\p{L}\p{N}'’-]/u.test(after[start] ?? '')) moved.push([at, text])
    else if (at > start + removed || at === start + removed && delta > -removed &&
      !/[\p{L}\p{N}'’-]/u.test(after[at + delta - 1] ?? '')) moved.push([at + delta, text])
  }
  skipped.clear()
  for (const [at, text] of moved) if (after.startsWith(text, at)) skipped.set(at, text)
}

// The word under the caret while it is still being typed. Judging it now
// would flash a highlight at every letter, so it waits for a space or a move.
export function pending(value: string, caret: number, typing: boolean) {
  return typing && !/\S/u.test(value[caret] ?? '') && /\S/u.test(value[caret - 1] ?? '')
}

// Offer the suggestion the person is looking at: the one at the caret, then
// the nearest before it, then the first after it.
export function choose(tips: Suggestion[], caret: number) {
  return tips.find(t => t.start <= caret && caret <= t.end) ??
    tips.findLast(t => t.end < caret) ?? tips[0]
}

// Undo steps follow words rather than keystrokes: a new step starts after a
// pause, at a word boundary, or when typing turns into deleting.
export function boundary(kind: string, data: string|null, last: {kind: string, at: number}, now: number) {
  const group = kind.startsWith('delete') ? 'delete' : kind === 'insertText' ? 'insert' : kind
  const split = group !== last.kind || now - last.at > 1200 || group === kind && group !== 'insert' && group !== 'delete' ||
    (group === 'insert' && /^\s$/u.test(data ?? ''))
  last.kind = group
  last.at = now
  return split
}
