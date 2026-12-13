# 🌍 In your language: what we learned from other people’s reviews

*12 December 2026 · MovaKey 0.4.0*

Before this release we did something developers usually avoid: we sat down and read what people complain about. Not about us, since hardly anyone has had the chance yet, but about Punto Switcher, Caramba, UaSwitch, TypeSwitcher and everyone else who has tried to take «Ghbdtn» out of our lives. Forums, the App Store, GitHub, 4PDA. The full notes are in [docs/research](../research/2026-12-reviews.md).

Here’s what hurts most often, and what we did about it.

## 😩 “It fixed my password”

The most popular complaint of all time. A switcher sees `rjirf` in a password field, quietly turns it into «кошка», and the login breaks. Same with the terminal: you type `ls -la` and get something Slavic.

In MovaKey 0.4, fixing while typing doesn’t work in terminals, password managers or remote desktops at all. On a Mac we skip password fields, because the system tells us about them. You can add your own apps in settings, for example `Code.exe` if you write code and don’t want surprises.

## 🇺🇦 “What about Ukrainian?”

Caramba, made by the author of Punto, knows English, Russian and German. No Ukrainian. Ukrainian enthusiasts have made several great free apps, but mostly for one OS and one language pair.

MovaKey has understood Ukrainian, Russian and English in one sentence from day one. As of this release the interface also speaks English, Russian and Kazakh. By default MovaKey uses the system language. We made the Kazakh translation with love, but not as native speakers, so corrections in [issues](https://github.com/Regors/movakey/issues/new/choose) are very welcome 🙏

## 🌍 A translator

This is what people asked for most. The editor now has a “Translate” button next to “Check”, with a list of 24 languages. Pick one and get a translation that reads as if a person wrote it: same tone, same paragraphs, names and numbers in place.

In other apps translation is a separate item in the card: select, press Ctrl+Shift+Space, choose “Translate → English”. This item is off until you turn it on, because text for translation goes to the cloud. We don’t want that to happen by accident.

## 👋 A tour

On first launch MovaKey now shows six frames about what matters. There’s morning coffee, a pool with flamingos and a person who has just been given a bonus.

![The MovaKey tour](../screenshots/tour.jpg)

## 🔄 “Download a new version again?”

Not anymore. MovaKey checks for updates itself, downloads them quietly in the background and verifies the checksum. The update installs when you restart or close the app. If the file differs by even a byte, we delete it and install nothing. On a Mac we offer the new DMG for now, because an unsigned app can’t safely replace itself. Once there’s an Apple signature, Mac updates will be automatic too.

An honest note: auto-update starts working with the version after 0.4.0. This one knows how to update, but there’s nothing to update to yet 😄

## 🔑 About money, honestly

MovaKey will be paid one day, because someone has to pay for the translation servers and the author’s coffee. We’ve already built in licences: digitally signed keys that can’t be forged, bound to the computer. There will be a 14-day trial and a free version that keeps the editor and select-and-press forever.

![Licence and updates in settings](../screenshots/settings-license.png)

All of this is off for now. While the beta runs, MovaKey is completely free.

## 🧪 What’s tested

- 81 Node tests and 15 browser tests: translation, languages, licences, the licence server on real SQLite, updates with a forged file, app exceptions.
- In CI on real Windows and macOS. The protected build starts; on Windows MovaKey correctly sees `notepad.exe` in the foreground.
- Not tested yet: a live update install and translation in Word. Again, we need you here.

Tell us what bugs you, [here](https://github.com/Regors/movakey/issues/new/choose). This release came from other people’s complaints. We’d like the next one to come from yours 💛
