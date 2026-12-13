# 👋 Hello, not Ghbdsn: MovaKey 0.2.1 is out

*12 December 2026*

Everyone who writes in more than one language has their own `Ghbdsn`. You type, you think about what you’re saying, you look up, and there’s gibberish, because the layout stayed English. Worse is when an app “helps” and turns `vs code` into «мі сщву». You didn’t ask. It insisted.

MovaKey is our attempt at an assistant that behaves like an attentive colleague, not an overeager intern.

## 🤷 The big idea: knowing when to doubt

Take `irjks`. Is it «школі» in Ukrainian or «школы» in Russian? Both are correct, and guessing at random is a bad idea. So MovaKey looks at the neighbours:

- «учні цієї irjks» → **школі**;
- «вчера я был около irjks» → **школы**;
- just `irjks`, no context → shows both and waits for you.

And if there’s too much doubt, MovaKey stays quiet. A missed hint costs you a second. A wrong auto-fix costs you an explanation to a colleague.

## 🫣 Not getting in the way of typing

A few rules we consider obvious, yet somehow have to explain to software:

1. **Don’t judge a word while it’s being typed.** You’re still thinking, so MovaKey waits for the space too.
2. **Tab is for the hint at the caret**, not the first one in the document.
3. **Esc means “no”**, and MovaKey remembers it, even if you edit the text nearby later.
4. **Undo by words.** Ctrl+Z brings back the whole word. And an undone auto-fix means “I meant it”, so the word isn’t highlighted again.

## 🇺🇦 In Ukrainian

The interface is now fully in Ukrainian, from the buttons to the page you see after signing in through the browser. Even the AI assistant explains its edits in Ukrainian. More interface languages will come; the strings already live separately.

For words that read in two languages there’s an **“I mostly write in”** setting. It nudges the choice a little, but the phrase’s context still matters more. Because even if you mostly write in Ukrainian, «вчера я был около школы» is definitely not Ukrainian.

## 📊 Numbers

We run 3,000 phrases typed in the wrong layout, plus 1,000 correct mixed phrases:

- phrases fixed entirely: EN **92%**, RU **85.6%**, UK **83.9%** (the previous version had 72%, 60% and 51.2%);
- false hints on correct text: **0**;
- wrong auto-fixes: **0**.

Honestly: the phrases are built from the model’s vocabulary, so this is a test on familiar words. On ~90 live phrases with slang, brands and commands there are zero false hints too. But real chat is always trickier than tests, and that’s where your help comes in.

## 🙏 What we need from you

Install MovaKey for [Windows or macOS](https://github.com/Regors/movakey/releases) and type as usual. Want to just look first? The release has a demo HTML that opens in the browser. And when MovaKey:

- fixes something it shouldn’t, 😬
- or misses the obvious, 🙈

[tell us](https://github.com/Regors/movakey/issues/new/choose). One real phrase is worth more than a thousand synthetic ones.

Next comes the big one: MovaKey has to work right where you type. In Word, Excel, the browser, a messenger, with no copying and a hint at the caret. We’re already on it, and we’ll tell you about every step here.

See you in issues! 👋
