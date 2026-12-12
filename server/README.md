# Сервер ліцензій MovaKey 🔑

Маленький Cloudflare Worker із базою D1. Він видає ключі після оплати й прив’язує їх до комп’ютерів, а власнику дає подарункові ключі. Для власників ліцензії він ще й перекладає через хмару. На безкоштовному тарифі Cloudflare цього вистачить на тисячі людей.

## Як це влаштовано

```
Paddle ──webhook──▶ Worker ──▶ D1 (licenses, activations, usage)
                       ▲
MovaKey ──MOVA-XXXX…───┘  ◀── токен MK1… з підписом Ed25519
```

- **Ключ** (`MOVA-XXXX-XXXX-XXXX-XXXX`) — те, що людина вставляє в MovaKey.
- **Токен** (`MK1.…`) — відповідь сервера: план, ім’я, строк і хеш комп’ютера, підписані приватним ключем власника. Застосунок має лише публічний ключ. Він перевіряє токен без мережі, але підробити його не може.
- Токен діє 45 днів і оновлюється раз на тиждень. MovaKey працює офлайн, а відкликаний ключ перестає діяти за кілька днів.
- Ключ можна активувати на N комп’ютерах (за замовчуванням 3). `reset` звільняє місця.
- Хмарний переклад для власників ліцензії йде через Worker із ключем Anthropic власника. Ліміт — 200 000 символів на день на ліцензію. Цю частину неможливо «зламати» в застосунку, бо її перевіряє сервер.

### Чесно про захист

Будь-яку перевірку в програмі на комп’ютері користувача можна вирізати, якщо дуже захотіти. Тому захист складається з кількох шарів, і кожен ускладнює злам:

1. Підпис Ed25519. Ключ неможливо згенерувати без приватного ключа.
2. Прив’язка до комп’ютера. Скопійований токен на іншій машині не діє.
3. Electron fuses і перевірка цілісності `app.asar`. Змінений файл застосунку не запуститься. Повну силу це має разом із підписом коду.
4. Цінне на сервері: хмарний переклад перевіряє ліцензію там, де до коду немає доступу.
5. **Код зараз публічний.** Хто вміє збирати Electron, збере MovaKey без перевірки. Перед продажем радимо зробити основний репозиторій приватним, а публічним лишити репозиторій для релізів, issues і блогу.

## Розгортання (один раз, ~15 хвилин)

Потрібні обліковий запис Cloudflare (безкоштовний) і Node.js.

```bash
node tools/admin.mjs keygen
```

Команда створить приватний ключ у `~/.movakey-admin/license-private.jwk` і запише публічний у `desktop/license-config.json`. Зробіть резервну копію приватного ключа (наприклад, у менеджері паролів). Якщо його втратити, усі видані ключі доведеться перевидати.

```bash
cd server
npx wrangler login
npx wrangler d1 create movakey
```

Вставте `database_id` з відповіді у `wrangler.toml`, потім:

```bash
npx wrangler d1 execute movakey --remote --file schema.sql
npx wrangler secret put LICENSE_PRIVATE_KEY < ~/.movakey-admin/license-private.jwk
openssl rand -hex 32 | tee ~/.movakey-admin/admin-token | npx wrangler secret put ADMIN_TOKEN
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler deploy
```

Адресу з `deploy` (наприклад, `https://movakey-license.<ім’я>.workers.dev`) запишіть у `desktop/license-config.json` → `server`. Закомітьте `license-config.json`. Після наступного релізу MovaKey почне перевіряти ліцензії: 14 днів пробного періоду, далі безкоштовна версія.

Щоб оновлення теж були підписані, додайте той самий приватний ключ у GitHub → Settings → Secrets → Actions як `MOVAKEY_SIGNING_KEY`.

## Подарунки, власний ключ і знижки

```bash
export MOVAKEY_ADMIN_TOKEN=$(cat ~/.movakey-admin/admin-token)

# Ваш власний ключ, назавжди, без сервера
node tools/admin.mjs issue --plan owner --name "Автор"

# Подарунок другу на рік, на 2 комп'ютери (через сервер)
node tools/admin.mjs gift --name "Олена" --days 365 --devices 2

# Подарунок без сервера (працює одразу, але без ліміту комп'ютерів)
node tools/admin.mjs issue --plan gift --name "Тестувальник" --days 90

node tools/admin.mjs list
node tools/admin.mjs revoke MOVA-XXXX-XXXX-XXXX-XXXX
node tools/admin.mjs reset  MOVA-XXXX-XXXX-XXXX-XXXX
```

Промокоди на знижку створюються в Paddle, бо знижку застосовує його кошик:

```bash
export PADDLE_API_KEY=...
node tools/admin.mjs discount --code SPRING25 --percent 25 --uses 100 --days 30
```

## Оплата (коли буде ФОП)

Радимо **Merchant of Record**: він сам приймає картки, сплачує ПДВ у всіх країнах і виплачує вам дохід. Вам не потрібні рахунки в кожній країні.

- **Paddle** працює з Україною (крім окупованих регіонів) і виплачує через SWIFT або Payoneer. Сервер уже вміє приймати його вебхуки ([founderpayouts](https://founderpayouts.com/provider/paddle/)).
- **Lemon Squeezy** закривається для нових продавців ([dev.to](https://dev.to/panchei/lemon-squeezy-is-shutting-down-what-should-you-switch-to-by-country-and-by-what-you-sell-3egb)).
- **Polar** не підтримує виплати в Україну ([agentaos](https://agentaos.ai/paddle-vs-lemon-squeezy-vs-polar)).

Перед реєстрацією перевірте вимоги Paddle до продавців-ФОП: правила змінюються.

Що налаштувати в Paddle:

1. Product «MovaKey Pro» з двома цінами: річна (subscription) і довічна (one-time).
2. Notifications → New destination → URL `https://…workers.dev/v1/paddle`, події `transaction.completed`, `subscription.canceled`, `adjustment.created`. Секрет запишіть через `npx wrangler secret put PADDLE_WEBHOOK_SECRET`.
3. Success URL у checkout: `https://…workers.dev/thanks?txn={transaction_id}`. Сторінка покаже ключ.
4. Посилання на оплату вставте в `desktop/license-config.json` → `buy`. У MovaKey з’явиться кнопка «Придбати».

## Що безкоштовно, а що в Pro

Межа задається одним списком `features` у `desktop/license.cjs`.

- **Безкоштовно назавжди:** редактор, підсвічування й виправлення розкладки, «виділи й натисни» в будь-якій програмі, словник, свій ШІ-ключ для перевірки тексту.
- **Pro:** виправлення під час набору, перекладач (своїм ключем або через хмару MovaKey) і хмарні можливості.
