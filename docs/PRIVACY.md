# 🔒 Privacy and the AI assistant

In short: **MovaFlip sends nothing until you clearly ask it to.** The details below are for those who read the fine print (thank you, you’re our kind of people).

## The local engine

Layout fixes, highlighting, spelling, the dictionary and undo all run entirely on your computer, without a network. Settings and the dictionary live in the window’s localStorage. The editor’s text and up to 80 undo steps live only in memory and disappear with the window.

## Working in other apps

**Select and press.** Only when you press Ctrl+Shift+Space (⌘+Shift+Space): MovaFlip saves the clipboard, copies the selection (or the word before the caret), shows the card, and after your choice pastes the result and restores the clipboard exactly as it was, every format included. The text doesn’t leave your computer. If you changed something or switched windows while the card was open, nothing is pasted.

**Double Ctrl on a selection.** Only the selected text goes to the AI (after the same one-time “yes”), and the card shows its suggestion; nothing changes until you press Tab.

**Double Ctrl.** Only when you tap Ctrl twice: MovaFlip selects the field’s text, copies it, fixes it and pastes it back in one undo step, restoring the clipboard. Without AI the fix happens on your computer. With AI, MovaFlip asks once, in the card, whether it may send the field’s text (up to 4,000 characters): to your own AI service if you connected one, otherwise to **MovaFlip AI**. You can say “On this computer only” and change your mind in settings. If the field or the window changed while it was working, nothing is pasted.

**While typing** (on by default; one switch in settings or the tray turns it off). To fix words in any app, MovaFlip listens to the keyboard system-wide, just like Punto Switcher. What happens with that:

- only the word you’re typing and up to six words before it are kept in memory, as context;
- all of it is forgotten on every Enter, Tab, mouse click or Ctrl/Alt/⌘ shortcut;
- nothing is written to disk, logs or the network; keystrokes aren’t sent even to the AI assistant;
- a fix happens only after the space. Passwords are usually confirmed with Enter, so they aren’t touched. On a Mac, password fields turn on secure input and MovaFlip can’t see them at all;
- you can turn it off in settings or in the tray icon’s menu.

On macOS these modes need Accessibility permission (and typing mode also needs Input Monitoring). macOS asks for it the first time.

## MovaFlip AI

For people without an AI account of their own, MovaFlip has its own: the MovaFlip server (a Cloudflare Worker) passes the text to OpenAI with the project’s key and returns the answer. It is used only after your “yes” for Double Ctrl, when you press an editor button (“Check”, “Shorter”, “Softer”, “Translate”; the first press asks once whether the fragment may go there), or when you choose “Translate”.

- The server doesn’t store the text or the answer. It keeps only daily counters for the free allowance: a hash of the device, a salted hash of the network address, the number of characters and requests.
- OpenAI processes the text under its API terms (API data isn’t used for training by default).
- The key lives only in the server’s secrets. It isn’t in the app or in this repository.

## Connecting a service

In the desktop app you can connect OpenAI (GPT-5.4 mini), Claude (Haiku 4.5) or Gemini (3.5 Flash). The HTML version and `npm run dev` have no cloud at all.

- **Through the browser.** Uses [OpenRouter PKCE](https://openrouter.ai/docs/use-cases/oauth-pkce). MovaFlip opens the system browser, waits up to three minutes for a code on a one-time 127.0.0.1 address, exchanges it for a key and checks access. Requests go through OpenRouter and the model provider it picks. Routing sets `data_collection=deny`, so the choice of models may be narrower.
- **Your own API key.** MovaFlip opens the provider’s keys page, you paste the key, and the app checks access to the model’s metadata. The editor’s content takes no part in the check.
- **There is no sign-in through ChatGPT, Claude or Gemini subscriptions.** A chat subscription doesn’t pay for the API. Check your balance and limits in the service’s dashboard.

The configuration is kept in one file, `assistant.bin`, in the app’s data folder, encrypted with safeStorage (Keychain on Mac, DPAPI on Windows). The disconnect button deletes the local copy. To revoke the key itself, do it in the service’s dashboard.

## What exactly is sent

- **“Check”, “Shorter”, “Softer”**: the selected fragment up to 320 characters, or the phrase at the caret. For layout checks, also the candidate fixes and up to 80 characters of context on each side within the line. The model may decline to choose, and that’s fine.
- **“Tips after a pause”** (off by default): after a 1.5 s pause, up to 160 characters of text; for layout, also up to 160 characters of context and the candidates. At most one request every five seconds.
- **Double Ctrl**, only after your one-time “yes”: the field’s text, up to 4,000 characters, to your service or to MovaFlip AI.
- **Text from other apps** never goes to the cloud on its own.

In the editor, any cloud edit is applied **only after your click**. If you edit the text while the model is thinking, the late answer is discarded. But text already sent may have been processed and billed by the service.

## Sensitive data filter

For automatic “Tips after a pause”, MovaFlip won’t send a fragment that contains `@`, a link or a domain, long numbers (like a card or a phone), long key-like strings, code, or words like “password”, “token”, “verification code”. It’s a heuristic, not a guarantee of anonymity. When you press “Check” yourself, the fragment is sent as is, because you can see it. For confidential text, just don’t turn on the cloud assistant.

## Translation

- In the editor, translation runs on your click, through the service you connected. The limit is 4,000 characters at a time.
- In other apps, “Translate” appears in the card only after a separate switch in settings. Text goes to the cloud only when you choose it.
- Without your own key, translation goes through MovaFlip AI (the MovaFlip server on Cloudflare, then OpenAI). The server counts only characters per day for the limit. It doesn’t store the text or the translation.

## Updates and licence

- Update checks are a request to api.github.com once every 6 hours. Nothing about you is sent beyond an ordinary HTTP request.
- The licence (once it’s turned on) is tied to a hash of the computer’s ID mixed with the MovaFlip name. The ID itself is never sent. The server keeps the key, the computer hash and the date of the last check.

## What MovaFlip doesn’t do

- doesn’t record keystrokes on your system;
- doesn’t switch the OS language behind your back (only in typing mode, after a fix, to the language you were writing in);
- doesn’t read the clipboard without your command;
- has no analytics, telemetry or “experience improvement”. We don’t even know you downloaded us 🙈
