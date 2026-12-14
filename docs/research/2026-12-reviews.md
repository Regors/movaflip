# What people say about layout switchers 🔎

*December 2026. Reviews, forums, the App Store and GitHub over recent years: Punto Switcher, Caramba Switcher, UaSwitch, TypeSwitcher, Keyboop, Lang Switcher, LangOver and others. What hurts, and what MovaFlip does about it.*

## Key findings

1. **Punto Switcher is ageing.** The last release on Yandex’s site is from March 2018 ([vc.ru](https://vc.ru/40834-chto-sluchilos-s-punto-switcher)). On macOS it doesn’t work on Sonoma/Sequoia or Apple Silicon ([Boomkey](https://boomkey.pro/blog/punto-switcher-dlia-mac-alternatyvy), [Unfumble](https://unfumble.app/guides/punto-switcher-for-mac)). On Windows 11 it stops responding to Break (“Undo impossible”), doesn’t start with the system, won’t install, conflicts with antivirus and freezes in Firefox ([puntos.ru forum](https://puntos.ru/forum/viewtopic.php?t=32), [4PDA](https://4pda.to/forum/index.php?showtopic=5579&st=260)).
2. **Caramba doesn’t speak Ukrainian.** It supports only English, Russian and German ([vc.ru](https://vc.ru/40834-chto-sluchilos-s-punto-switcher), [pontyk](https://pontyk.com.ua/uk/zametki-uk/yaki-ye-analogi-punto-switcher/)). Reviews complain about the subscription, bugs on recent macOS (blocks shutdown, converts text in Spotlight) and weak support ([App Store](https://apps.apple.com/ru/app/caramba-switcher-%D0%BA%D0%B0%D1%80%D0%B0%D0%BC%D0%B1%D0%B0/id1565826179?mt=12&see-all=reviews&platform=mac)). The Windows version has no per-app exceptions ([Otzovik](https://otzovik.com/reviews/caramba_switcher-programma_dlya_windows/)). Some people reported copied text being replaced ([same source](https://otzovik.com/reviews/caramba_switcher-programma_dlya_windows/), a single review). The app sends exception words to the developer ([puntos.ru](https://puntos.ru/news/9-obzor-programmy-caramba-switcher.html)).
3. **Ukrainians build their own.** UaSwitch, ВАЛЄРА, TypeSwitcher, punto-rs, MegaLayoutSwitcher, Lang Switcher ([GitHub topic](https://github.com/topics/punto-switcher-alternative), [pontyk](https://pontyk.com.ua/uk/zametki-uk/yaki-ye-analogi-punto-switcher/)). Mostly free one-person projects, often for one OS, unsigned (antivirus doesn’t trust them, [UaSwitch](https://github.com/uaswitch/UaSwitch)), with only two layouts.
4. **Hebrew, Greek and other languages share the same pain** ([HeSwitch](https://github.com/dboriska/HeSwitch), [SwitchLang](https://github.com/Bumblebee621/SwitchLang), [K-Switch](https://k-switch.app/)). Short words in two languages often coincide, and that’s the main source of false fixes ([K-Switch](https://k-switch.app/)).
5. **Privacy.** “Punto Switcher logs everything by default. That’s a security hole” ([IT Apteka](https://it-apteka.com/punto-switcher-i-analogi-dlja-windows-macos-i-linux/)). New projects sell “no telemetry” outright ([TypeSwitcher](https://typeswitcher.com/)).

## What we did about it

| Pain | In MovaFlip |
| --- | --- |
| No Ukrainian (Caramba) | 🇺🇦 Ukrainian, English and Russian in one text, chosen by context |
| Punto is dead on new macOS | Modern Electron, built and tested on macOS and Windows in CI |
| Fixes in terminals and passwords | 0.4: exceptions for terminals, password managers, RDP and your own apps; password fields skipped on Mac |
| Break stops working | Undo is Backspace right after a fix, no separate key |
| Doesn’t start with Windows | Electron’s system autostart, a switch in settings and the tray |
| Clipboard replaced | The clipboard is saved with every format and restored; paste only after checking the window and selection are the same |
| “Logs everything” | Nothing is recorded; only the current word and up to six words of context in memory |
| Sends words to the developer | The dictionary stays on the device |
| The subscription annoys | The licence server supports both lifetime and yearly keys; the free version stays useful |
| No translator | 0.4: translation into 24 languages in the editor and the card in any app |
| Antivirus doesn’t trust it | Code signing and notarisation are next (certificates needed) |
| False fixes on short words | Automatic only for unambiguous words of five letters or more; the rest are suggestions |
| Typos, not just layout (0.5) | Double Ctrl: spelling, layout and the unfinished word for the whole field |

## Who needs MovaFlip

The pain appears wherever people write in two alphabets every day: Cyrillic (or another non-Latin script) plus English.

| Market | Why | What MovaFlip has now |
| --- | --- | --- |
| 🇺🇦 Ukraine and the diaspora (Poland, Germany, Czechia…) | Ukrainian + English, often Russian too; Caramba doesn’t support Ukrainian | Fully: layouts and interface |
| 🇰🇿 Kazakhstan | Kazakh, Russian and English daily | Interface in Kazakh and Russian; the Kazakh layout is planned |
| Russian speakers in Israel, the Baltics, Europe | Russian + the local language + English | Interface in Russian; Hebrew is planned |
| 🇧🇬 🇷🇸 🇲🇰 Bulgaria, Serbia, North Macedonia | Cyrillic + Latin | Planned: new layouts in the model |
| 🇬🇪 🇦🇲 🇬🇷 🇮🇱 Georgia, Armenia, Greece, Israel | Their own alphabet + English | Planned |

Conclusion: first polish Ukrainian, Russian and English to a shine, since these languages are already in the model and there are many Ukrainians worldwide. The interface already speaks four languages. Then add language models in this order: Kazakh, Hebrew, Bulgarian and Serbian, Georgian, Greek. Each new language needs word frequencies (wordfreq) and its own quality evaluation, like our three.

## Asked for, not done yet

- Code signing and notarisation: without them SmartScreen and Gatekeeper scare people.
- The caret on Mac through Accessibility: right now the card appears near the pointer.
- Transliteration (privet → привіт) and case changes (cAPS lOCK) on command.
- A sound or indicator when the layout switches.
- Dictionary sync between computers, encrypted on the device.
