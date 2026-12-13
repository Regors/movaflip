# 🪄 Now everywhere: MovaKey steps out of its own window

*12 December 2026 · MovaKey 0.3.0*

The first version of MovaKey had one odd quirk: to fix text, you had to bring it to MovaKey. Copy, paste, fix, copy back. Like having a brilliant editor who works only in their own office and never goes out for lunch.

As of today, they go out 🚪

## ✌️ Two ways, both honest

**1. Select and press.** You’re in Word, Excel, Chrome or Telegram. You spot `Zr cghfdb?`, select it (or just put the caret right after the word) and press **Ctrl+Shift+Space**. A familiar card appears at the caret:

![The MovaKey card over a document](../screenshots/card.png)

Tab, and the text is replaced in place. Esc, and nothing happened. Use the arrows to pick another option if the word is ambiguous, like our favourite `irjks`.

Under the hood it’s a small ballet: save your clipboard, copy the selection, show the card, paste the result, and restore the clipboard exactly as it was, with images, formatting, everything. You won’t even notice we peeked.

**2. While typing.** For those used to Punto. One switch in settings. Type `ghbdsn`, press space, get «привіт», and the layout switches to Ukrainian by itself so the next word comes out right.

But with MovaKey’s character:

- **only confident words** are fixed, the same ones the editor would fix on its own. `irjks` will wait for your decision;
- **only after the space**. Never on Enter, because Enter is what people press after a password 🔐;
- **Backspace right after a fix** puts it all back. And MovaKey remembers: you want this word exactly like that.

## 🫣 Most important: what MovaKey doesn’t do

An app that presses keys for you has to be very well-mannered. So:

- **if you typed something or switched windows while the card was open**, MovaKey pastes nothing. Before pasting it checks once more that the selection is exactly what it fixed;
- **the card never takes focus**. The caret and selection stay in Word, and MovaKey “borrows” Tab and Esc only while the card is on screen;
- **typing mode records nothing**. Only the current word and a few before it live in memory for context, and it’s all forgotten on every Enter, click or shortcut. No disk, no logs, no network.

## 🧪 How we tested it

We want to be extra honest here, because “works everywhere” is a big claim.

On every change GitHub spins up a real Windows. There MovaKey itself:

1. opens Notepad with `Ghbdsn zr cghfdb`, selects it, calls itself, accepts the card, and checks that Notepad now says «Привіт як справи»;
2. opens an empty Notepad, turns on typing mode and types `ghbdsn` and a space with **physical keys** in the English layout, and checks that it got «привіт».

Both pass ✅

On real macOS in CI the app starts, the system module loads and the card answers. But text replacement itself can’t be checked there: macOS doesn’t grant robots Accessibility. Quite right too 🤖🚫

What we **haven’t checked yet**: Word, Excel, Chrome, Telegram and a live Mac with permissions. Apps treat the clipboard and keys differently, and one of them will surely surprise us. That’s why:

## 🙏 Install it and try to break it

[The Windows installer and the Mac DMG](https://github.com/Regors/movakey/releases) are waiting. They’re not signed by a publisher yet, so Windows and macOS will warn you; the [README](../../README.md#-install) explains how to get past that.

If MovaKey:

- 😬 fixed something for nothing, [tell us](https://github.com/Regors/movakey/issues/new?template=1-false-fix.yml), it matters most;
- 🙈 missed something, [tell us too](https://github.com/Regors/movakey/issues/new?template=2-missed.yml);
- 🐞 behaved oddly in a particular app, [say which one](https://github.com/Regors/movakey/issues/new?template=3-bug.yml).

Next stop: signed builds, so the systems stop squinting, and hands-on checks in the most popular apps. Every step, here 👋
