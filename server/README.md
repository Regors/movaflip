# MovaKey licence server 🔑

A small Cloudflare Worker with a D1 database. It issues keys after payment, binds them to computers, and lets the owner hand out gift keys. For licence holders it also translates through the cloud. On Cloudflare’s free tier this is enough for thousands of people.

## How it fits together

```
Paddle ──webhook──▶ Worker ──▶ D1 (licenses, activations, usage)
                       ▲
MovaKey ──MOVA-XXXX…───┘  ◀── MK1… token signed with Ed25519
```

- **Key** (`MOVA-XXXX-XXXX-XXXX-XXXX`): what a person pastes into MovaKey.
- **Token** (`MK1.…`): the server’s answer: plan, name, expiry and computer hash, signed with the owner’s private key. The app holds only the public key. It checks the token offline but can’t forge one.
- A token lasts 45 days and is refreshed weekly. MovaKey works offline, and a revoked key stops working within days.
- A key can be activated on N computers (3 by default). `reset` frees the seats.
- Cloud translation for licence holders goes through the Worker with the owner’s Anthropic key. The limit is 200,000 characters per day per licence. This part can’t be “cracked” in the app, because the server checks it.

### Honestly, about protection

Any check inside an app on the user’s computer can be cut out by someone determined enough. So protection comes in layers, each making a crack harder:

1. Ed25519 signature. A key can’t be generated without the private key.
2. Binding to the computer. A copied token doesn’t work on another machine.
3. Electron fuses and an `app.asar` integrity check. A modified app file won’t start. This is at full strength together with code signing.
4. Value on the server: cloud translation checks the licence where the code can’t be reached.
5. **The code is public for now.** Anyone who can build Electron can build MovaKey without the check. Before selling, we recommend making the main repository private and keeping a public one for releases, issues and the blog.

## Deploying (once, ~15 minutes)

You need a Cloudflare account (free) and Node.js.

```bash
node tools/admin.mjs keygen
```

This creates a private key in `~/.movakey-admin/license-private.jwk` and writes the public one to `desktop/license-config.json`. Back up the private key (in a password manager, for example). If it’s lost, every issued key must be reissued.

```bash
cd server
npx wrangler login
npx wrangler d1 create movakey
```

Put the `database_id` from the answer into `wrangler.toml`, then:

```bash
npx wrangler d1 execute movakey --remote --file schema.sql
npx wrangler secret put LICENSE_PRIVATE_KEY < ~/.movakey-admin/license-private.jwk
openssl rand -hex 32 | tee ~/.movakey-admin/admin-token | npx wrangler secret put ADMIN_TOKEN
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler deploy
```

Write the address from `deploy` (e.g. `https://movakey-license.<name>.workers.dev`) to `desktop/license-config.json` → `server`, and commit `license-config.json`. From the next release on, MovaKey checks licences: a 14-day trial, then the free version.

To sign updates too, add the same private key in GitHub → Settings → Secrets → Actions as `MOVAKEY_SIGNING_KEY`.

## Gifts, your own key and discounts

```bash
export MOVAKEY_ADMIN_TOKEN=$(cat ~/.movakey-admin/admin-token)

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

1. A “MovaKey Pro” product with two prices: yearly (subscription) and lifetime (one-time).
2. Notifications → New destination → URL `https://…workers.dev/v1/paddle`, events `transaction.completed`, `subscription.canceled`, `adjustment.created`. Store the secret with `npx wrangler secret put PADDLE_WEBHOOK_SECRET`.
3. Checkout success URL: `https://…workers.dev/thanks?txn={transaction_id}`. The page shows the key.
4. Put the payment link into `desktop/license-config.json` → `buy`. A “Buy” button appears in MovaKey.

## Free vs Pro

The line is one `features` list in `desktop/license.cjs`.

- **Free forever:** the editor, layout highlighting and fixes, select and press in any app, Double Ctrl, the dictionary, your own AI key for checking text.
- **Pro:** fixing while typing, the translator (with your key or through the MovaKey cloud) and cloud features.
