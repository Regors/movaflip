# 🙌 How to help

Right now the most valuable thing isn’t code, it’s **your examples**. MovaFlip learns caution from real mistakes.

## 🐞 Found a problem

[Open an issue](https://github.com/Regors/movaflip/issues/new/choose) and pick a template:

- **“MovaFlip fixed it for nothing”**: the most important kind. A false hint is worse than a missed one.
- **“MovaFlip missed it”**: a word was typed in the wrong layout or misspelled, and nothing happened.
- **Bug**: something broke, froze or looks odd.
- **Idea**: something you miss.

Please **don’t paste anything personal**: passwords, addresses, numbers, work mail. A phrase that reproduces the problem is enough. Swap names for made-up ones, MovaFlip won’t mind.

## 🧑‍💻 Code

```sh
npm ci
npm test
npm run build && npm run test:ui
```

- Keep the main rule: **a wrong automatic fix costs more than a missed hint**. An engine change that adds even one false hint in `tests/phrases.test.mjs` won’t go in.
- For engine changes, show `node tools/phrases.mjs` (and `node tools/spelling.mjs` for Double Ctrl) before and after.
- Interface text goes only through `src/i18n/*.ts`, never as strings in the code. Every catalog has the same keys; a test checks it.
- The interface is calm: no gradients, illustrations or marketing headlines. Like this page, minus the emoji 😉
- API keys never go into code, localStorage, logs or tests.

How it all fits together: [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
