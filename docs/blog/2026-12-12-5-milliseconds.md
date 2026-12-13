# ⚡ 5 milliseconds: where the time hid between a key press and a letter

*12 December 2026 · an engineering post*

An assistant that stutters on every key press isn’t an assistant, it’s a speed bump. So before the release we took a stopwatch (well, Chromium and `performance.now()`) and measured what one letter costs.

## 🔍 Before

| Text | One key press |
| --- | ---: |
| Short | 1.6 ms |
| 12,000 characters | 12.5 ms, and 24 ms at worst |

For long text that’s already noticeable. At 60 frames per second a frame has 16 ms, and we were taking almost all of it.

The reason turned out to be mundane: on every letter MovaKey re-parsed the **whole** text and rebuilt the **whole** highlighting. You changed one letter in the last paragraph, and we re-read *War and Peace*.

## 🧩 What we changed

**1. Analysis by line.** Words don’t affect each other across a line break. So each line can be parsed separately and the result remembered. One line changed, one line re-analysed. A separate test compares this result with the full analysis on hundreds of random texts, so the cache never “makes things up”.

**2. Highlighting by line.** The yellow marks live in a transparent “mirror” under the input field. Now the mirror redraws only the changed lines and leaves the rest alone.

**3. Memory for words.** Checked words without candidates are remembered as “quiet”, so their trigrams aren’t counted every time.

**4. A card without jerks.** The hint card moves only via `transform` in `requestAnimationFrame`. The browser doesn’t have to re-lay out the page, just shift an already painted layer.

## 📏 After

| Text | Median | p95 |
| --- | ---: | ---: |
| Short | 1.4 ms | 1.7 ms |
| 12,000 characters in paragraphs | **5.0 ms** | 6.4 ms |
| One 12,000-character paragraph | 11.1 ms | 18.3 ms |

Now the interesting part: an empty input field **without MovaKey** spends 3.0 ms on the same 12,000 characters in paragraphs. So of the five milliseconds, three are the browser itself just showing your text. MovaKey adds two.

One giant paragraph without a single line break is still slower: there’s nothing to cache, it’s one line. If you write 12,000 characters without pressing Enter, we respect you, but we’re a little worried too 😅

## 🎯 And quality didn’t suffer

The biggest fear in optimisation is making wrong answers faster. So after every step we ran the evaluation on 3,000 phrases: the results matched to the digit, with false hints and wrong auto-fixes still at 0.

*Measured in headless Chromium on Linux. On your computer the numbers will differ, but the proportions will be similar.*
