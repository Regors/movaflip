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

// Skipped suggestions are remembered by position and text. Move them along
// with the edits around them; an edit inside the word forgets it. A word that
// grows ("ghbd" → "ghbdtn") no longer matches its text and is judged afresh.
export function follow(skipped: Map<number,string>, before: string, after: string) {
  if (before === after) return
  const {start, removed, delta} = edit(before, after)
  const moved: [number,string][] = []
  for (const [at, text] of skipped) {
    if (at + text.length <= start) moved.push([at, text])
    else if (at >= start + removed) moved.push([at + delta, text])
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

// Undo steps follow words rather than keystrokes: a new step starts with the
// first letter after a space, after a pause, or when typing turns into deleting.
export type Rhythm = {kind: string, at: number, space: boolean}
export function boundary(kind: string, data: string|null, last: Rhythm, now: number) {
  const group = kind.startsWith('delete') ? 'delete' : kind === 'insertText' ? 'insert' : kind
  const space = /^\s+$/u.test(data ?? '')
  const split = group !== last.kind || now - last.at > 1200 ||
    (group !== 'insert' && group !== 'delete') || (group === 'insert' && last.space && !space)
  last.kind = group
  last.at = now
  last.space = space
  return split
}
