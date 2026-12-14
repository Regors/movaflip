#!/usr/bin/env node
// MovaFlip owner tools. Run on your own computer, never in CI.
//
//   node tools/admin.mjs keygen                      one time: make the signing key
//   node tools/admin.mjs issue --plan owner --name "Автор"           offline key, forever
//   node tools/admin.mjs issue --plan gift --name "Олена" --days 365 offline gift key
//   node tools/admin.mjs gift --name "Олена" --days 365 --devices 2  server key MOVA-…
//   node tools/admin.mjs list | revoke MOVA-… | reset MOVA-…
//   node tools/admin.mjs discount --code SPRING25 --percent 25 --uses 100 --days 30
//
// The private key stays in ~/.movaflip-admin/ (or MOVAFLIP_KEY_FILE). The
// server commands need MOVAFLIP_ADMIN_TOKEN; discount needs PADDLE_API_KEY.
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const configFile = path.join(root, 'desktop/license-config.json')
const keyFile = process.env.MOVAFLIP_KEY_FILE || path.join(os.homedir(), '.movaflip-admin', 'license-private.jwk')
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'))
const [command, ...rest] = process.argv.slice(2)
const flags = {}
const words = []
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith('--')) flags[rest[i].slice(2)] = rest[i + 1]?.startsWith('--') || rest[i + 1] === undefined ? true : rest[++i]
  else words.push(rest[i])
}
const day = 86400000
const die = message => { console.error('✗ ' + message); process.exit(1) }

export function sign(jwk, payload) {
  const key = crypto.createPrivateKey({key: jwk, format: 'jwk'})
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `MK1.${body}.${crypto.sign(null, Buffer.from('MK1.' + body), key).toString('base64url')}`
}

async function server(route, body) {
  if (!config.server) die('Немає адреси сервера в desktop/license-config.json (server).')
  const token = process.env.MOVAFLIP_ADMIN_TOKEN
  if (!token) die('Задайте MOVAFLIP_ADMIN_TOKEN — той самий, що в wrangler secret ADMIN_TOKEN.')
  const response = await fetch(config.server.replace(/\/$/, '') + route, {
    method: body ? 'POST' : 'GET',
    headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
    body: body ? JSON.stringify(body) : undefined
  })
  const result = await response.json()
  if (!response.ok) die('Сервер відповів: ' + (result.error ?? response.status))
  return result
}

const commands = {
  keygen() {
    if (fs.existsSync(keyFile) && !flags.force) die(`Ключ уже є: ${keyFile}. Новий ключ зробить недійсними всі видані ліцензії (--force, якщо справді треба).`)
    const {privateKey} = crypto.generateKeyPairSync('ed25519')
    const jwk = privateKey.export({format: 'jwk'})
    fs.mkdirSync(path.dirname(keyFile), {recursive: true, mode: 0o700})
    fs.writeFileSync(keyFile, JSON.stringify(jwk), {mode: 0o600})
    config.publicKey = jwk.x
    fs.writeFileSync(configFile, JSON.stringify(config, null, 2) + '\n')
    console.log(`✓ Приватний ключ: ${keyFile}
  Зробіть резервну копію (наприклад, у менеджері паролів) і нікому не передавайте.
✓ Публічний ключ записано в desktop/license-config.json — закомітьте його.
  З наступного релізу MovaFlip почне перевіряти ліцензії (14 днів пробного періоду).
Для сервера: npx wrangler secret put LICENSE_PRIVATE_KEY < "${keyFile}"`)
  },
  issue() {
    if (!fs.existsSync(keyFile)) die('Спершу: node tools/admin.mjs keygen')
    const plan = flags.plan ?? 'gift'
    if (!['owner', 'gift', 'pro'].includes(plan)) die('--plan owner | gift | pro')
    const now = Date.now()
    const token = sign(JSON.parse(fs.readFileSync(keyFile, 'utf8')), {
      v: 1, id: crypto.randomBytes(6).toString('base64url'), plan, name: String(flags.name ?? ''),
      issued: now, expires: flags.days ? now + Number(flags.days) * day : null, device: null, renew: null
    })
    console.log(token)
    console.error(`✓ ${plan}${flags.days ? ', ' + flags.days + ' дн.' : ', назавжди'}. Вставте в MovaFlip → Налаштування → Ліцензія.`)
  },
  async gift() {
    const result = await server('/v1/admin/licenses', {plan: flags.plan ?? 'gift', name: flags.name, email: flags.email, days: flags.days, devices: flags.devices})
    console.log(result.key)
  },
  async list() {
    const {licenses} = await server('/v1/admin/licenses')
    for (const l of licenses) console.log([l.key, l.plan, l.name || l.email, `${l.used}/${l.devices}`,
      l.revoked ? 'відкликано' : l.expires ? 'до ' + new Date(l.expires).toISOString().slice(0, 10) : 'назавжди'].join('  '))
  },
  async revoke() { await server('/v1/admin/revoke', {key: words[0]}); console.log('✓ відкликано') },
  async reset() { await server('/v1/admin/reset', {key: words[0]}); console.log('✓ пристрої звільнено') },
  async discount() {
    // Paddle Billing: a discount code that the checkout accepts.
    const key = process.env.PADDLE_API_KEY
    if (!key) die('Задайте PADDLE_API_KEY (Paddle → Developer tools → Authentication).')
    if (!flags.code || !flags.percent) die('--code НАЗВА --percent 25 [--uses 100] [--days 30]')
    const base = key.includes('_sdbx_') ? 'https://sandbox-api.paddle.com' : 'https://api.paddle.com'
    const response = await fetch(base + '/discounts', {
      method: 'POST', headers: {Authorization: 'Bearer ' + key, 'Content-Type': 'application/json'},
      body: JSON.stringify({
        description: 'MovaFlip ' + flags.code, type: 'percentage', amount: String(flags.percent),
        code: String(flags.code).toUpperCase(), enabled_for_checkout: true,
        usage_limit: flags.uses ? Number(flags.uses) : null,
        expires_at: flags.days ? new Date(Date.now() + Number(flags.days) * day).toISOString() : null
      })
    })
    const result = await response.json()
    if (!response.ok) die('Paddle: ' + (result.error?.detail ?? response.status))
    console.log(`✓ Промокод ${result.data.code}: −${flags.percent}%`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!commands[command]) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 13).map(l => l.replace(/^\/\/ ?/, '')).join('\n'))
    process.exit(command ? 1 : 0)
  }
  await commands[command]()
}
