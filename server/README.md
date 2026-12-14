# MovaFlip licence server 🔑

A small Cloudflare Worker with a D1 database. It runs **MovaFlip AI**: Double Ctrl, the editor’s AI buttons and translation for everyone who downloaded MovaFlip, with the owner’s OpenAI key, which stays in the Worker’s secrets and never reaches the app. It also issues licence keys after payment, binds them to computers and lets the owner hand out gift keys. On Cloudflare’s free tier this is enough for thousands of people.

## How it fits together

```
Paddle ──webhook──▶ Worker ──▶ D1 (licenses, activations, usage)
                       ▲
MovaFlip ──MOVA-XXXX…───┘  ◀── MK1… token signed with Ed25519
```

- **Key** (`MOVA-XXXX-XXXX-XXXX-XXXX`): what a person pastes into MovaFlip.
- **Token** (`MK1.…`): the server’s answer: plan, name, expiry and computer hash, signed with the owner’s private key. The app holds only the public key. It checks the token offline but can’t forge one.
- A token lasts 45 days and is refreshed weekly. MovaFlip works offline, and a revoked key stops working within days.
- A key can be activated on N computers (3 by default). `reset` frees the seats.
- **MovaFlip AI** (`/v1/proofread` for Double Ctrl, `/v1/improve` for Double Ctrl on a selection, `/v1/edit` for the editor’s Check, Shorter, Softer and layout choice, `/v1/translate`) calls OpenAI with `OPENAI_API_KEY` (or Anthropic with `ANTHROPIC_API_KEY` if there’s no OpenAI key). The app never sees the key, so it can’t be pulled out of the installer.
- **Who may use it, and how much** (all in `wrangler.toml`):
  - without a licence, the free tier: `FREE_CHARS` per device per day (20,000 by default, about five full fields) and `FREE_REQUESTS` requests; the same network address gets three times that, however many devices it claims; `FREE_CHARS = "0"` turns the free tier off;
  - with a licence: `DAILY_CHARS` per licence per day (200,000);
  - `GLOBAL_CHARS` is the ceiling for the whole day, everyone together (2,000,000 by default). It bounds your bill whatever happens. Raise it as you see real usage, and set a monthly budget limit in the OpenAI dashboard too.
  - The server keeps only daily counters: device hash, a salted hash of the network address, characters and requests. Never the text.

### Honestly, about protection

Any check inside an app on the user’s computer can be cut out by someone determined enough. So protection comes in layers, each making a crack harder:

1. Ed25519 signature. A key can’t be generated without the private key.
2. Binding to the computer. A copied token doesn’t work on another machine.
3. Electron fuses and an `app.asar` integrity check. A modified app file won’t start. This is at full strength together with code signing.
4. Value on the server: MovaFlip AI checks the licence and the limits where the code can’t be reached.
5. **The code is public for now.** Anyone who can build Electron can build MovaFlip without the check. Before selling, we recommend making the main repository private and keeping a public one for releases, issues and the blog.

## Turning on MovaFlip AI in the browser, no terminal (~15 minutes)

1. Sign up at dash.cloudflare.com (free).
2. **Storage & Databases → D1 → Create database**, name `movaflip`. Open it → **Console**, paste the contents of `schema.sql`, run.
3. **Workers & Pages → Create → Start with Hello World**, name `movaflip`, **Deploy**. Then **Edit code**, replace everything with the contents of `worker.js`, **Deploy**.
4. The Worker → **Settings → Bindings → Add → D1 database**: variable name `DB`, database `movaflip`.
5. **Settings → Variables and Secrets → Add**, type **Secret**, name `OPENAI_API_KEY`, value: your OpenAI key. **Deploy**.
6. Copy the Worker’s address (`https://movaflip.<name>.workers.dev`) into `desktop/license-config.json` → `server` and release.

Without variables the defaults apply: 20,000 free characters per device per day, 2,000,000 for everyone together.

## Turning on MovaFlip AI for everyone (once, ~10 minutes)

You need a Cloudflare account (free), Node.js and an OpenAI API key. **Never put the key in the code, in `wrangler.toml` or in a commit.** It goes only into the Worker’s secrets:

```bash
cd server
npx wrangler login
npx wrangler d1 create movaflip
```

Put the `database_id` from the answer into `wrangler.toml`, then:

```bash
npx wrangler d1 execute movaflip --remote --file schema.sql
npx wrangler secret put OPENAI_API_KEY
npx wrangler deploy
```

`secret put` asks for the key and sends it straight to Cloudflare: paste it there, not into a file. Write the address from `deploy` (e.g. `https://movaflip-license.<name>.workers.dev`) to `desktop/license-config.json` → `server`, commit, and release. From that version on, Double Ctrl asks people once whether it may use MovaFlip AI, and translation works without an AI account of their own.

To change the key later, run `npx wrangler secret put OPENAI_API_KEY` again. If a key ever leaks, revoke it in the OpenAI dashboard first.

## Licences (when you start selling, ~15 minutes)

Licences are optional for MovaFlip AI. To turn them on:

```bash
node tools/admin.mjs keygen
```

This creates a private key in `~/.movaflip-admin/license-private.jwk` and writes the public one to `desktop/license-config.json`. Back up the private key (in a password manager, for example). If it’s lost, every issued key must be reissued.

```bash
cd server
npx wrangler secret put LICENSE_PRIVATE_KEY < ~/.movaflip-admin/license-private.jwk
openssl rand -hex 32 | tee ~/.movaflip-admin/admin-token | npx wrangler secret put ADMIN_TOKEN
npx wrangler deploy
```

Commit `license-config.json` (it now holds the public key). From the next release on, MovaFlip checks licences: a 14-day trial, then the free version.

To sign updates too, add the same private key in GitHub → Settings → Secrets → Actions as `MOVAFLIP_SIGNING_KEY`.

## Gifts, your own key and discounts

```bash
export MOVAFLIP_ADMIN_TOKEN=$(cat ~/.movaflip-admin/admin-token)

# Your own key, forever, no server
node tools/admin.mjs issue --plan owner --name "Author"

# A gift for a friend: one year, 2 computers (through the server)
node tools/admin.mjs gift --name "Olena" --days 365 --devices 2

# A gift without the server (works at once, but no computer limit)
node tools/admin.mjs issue --plan gift --name "Tester" --days 90

node tools/admin.mjs list
node tools/admin.mjs revoke MOVA-XXXX-XXXX-XXXX-XXXX
node tools/admin.mjs reset  MOVA-XXXX-XXXX-XXXX-XXXX
```

Discount codes are created in Paddle, because its checkout applies them:

```bash
export PADDLE_API_KEY=...
node tools/admin.mjs discount --code SPRING25 --percent 25 --uses 100 --days 30
```

## Payments (once there’s a registered business)

We recommend a **Merchant of Record**: it takes cards, pays VAT in every country and pays out your revenue. You don’t need accounts in each country.

- **Paddle** works with Ukraine (except occupied regions) and pays out via SWIFT or Payoneer. The server already accepts its webhooks ([founderpayouts](https://founderpayouts.com/provider/paddle/)).
- **Lemon Squeezy** is closing to new sellers ([dev.to](https://dev.to/panchei/lemon-squeezy-is-shutting-down-what-should-you-switch-to-by-country-and-by-what-you-sell-3egb)).
- **Polar** doesn’t pay out to Ukraine ([agentaos](https://agentaos.ai/paddle-vs-lemon-squeezy-vs-polar)).

Check Paddle’s seller requirements before signing up: the rules change.

What to set up in Paddle:

1. A “MovaFlip Pro” product with two prices: yearly (subscription) and lifetime (one-time).
2. Notifications → New destination → URL `https://…workers.dev/v1/paddle`, events `transaction.completed`, `subscription.canceled`, `adjustment.created`. Store the secret with `npx wrangler secret put PADDLE_WEBHOOK_SECRET`.
3. Checkout success URL: `https://…workers.dev/thanks?txn={transaction_id}`. The page shows the key.
4. Put the payment link into `desktop/license-config.json` → `buy`. A “Buy” button appears in MovaFlip.

## Free vs Pro

The line is one `features` list in `desktop/license.cjs`.

- **Free forever:** the editor, layout highlighting and fixes, select and press in any app, Double Ctrl (with MovaFlip AI within the free daily allowance), the dictionary, your own AI key for checking text.
- **Pro:** fixing while typing, the translator (with your key or through the MovaFlip cloud) and cloud features.
