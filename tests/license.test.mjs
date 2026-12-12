import {test} from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {licensing, check, publicKeyFrom} from '../desktop/license.cjs'
import {handle, paddleSigned} from '../server/worker.js'
import {sign} from '../tools/admin.mjs'

const day = 86400000
const {privateKey} = crypto.generateKeyPairSync('ed25519')
const jwk = privateKey.export({format: 'jwk'})
const temp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mk-')), 'license.json')
const device = 'device-0123456789abcdef'

// D1 on node:sqlite: prepare().bind().first()/all()/run().
function d1() {
  const db = new DatabaseSync(':memory:')
  db.exec(fs.readFileSync(new URL('../server/schema.sql', import.meta.url), 'utf8'))
  return {prepare: sql => {
    let args = []
    const statement = {
      bind: (...values) => { args = values.map(v => v === undefined ? null : v); return statement },
      first: async () => db.prepare(sql).get(...args) ?? null,
      all: async () => ({results: db.prepare(sql).all(...args)}),
      run: async () => db.prepare(sql).run(...args)
    }
    return statement
  }}
}
const env = () => ({DB: d1(), LICENSE_PRIVATE_KEY: JSON.stringify(jwk), ADMIN_TOKEN: 'a'.repeat(40), DEVICES: '2', PADDLE_WEBHOOK_SECRET: 'whsec'})
const call = (e, clock) => async (url, options) => handle(new Request(url, options), e, {now: clock(), fetcher: async () => Response.json({content: [{type: 'text', text: 'Hello'}]})})
const admin = (e, body) => handle(new Request('https://x/v1/admin/licenses', {method: 'POST', headers: {Authorization: 'Bearer ' + 'a'.repeat(40)}, body: JSON.stringify(body)}), e).then(r => r.json())

test('no public key: open beta, everything unlocked', () => {
  const l = licensing({file: temp(), config: {publicKey: ''}, device})
  assert.equal(l.status().state, 'beta')
  assert.ok(l.allowed('typing'))
})

test('trial, then free: the core stays, Pro features lock', () => {
  let now = 1e12
  const file = temp()
  const config = {publicKey: jwk.x, trialDays: 14}
  const l = licensing({file, config, device, now: () => now})
  assert.equal(l.status().state, 'trial')
  assert.equal(l.status().days, 14)
  now += 15 * day
  const later = licensing({file, config, device, now: () => now})
  assert.equal(later.status().state, 'free')
  assert.ok(!later.allowed('typing'))
  assert.ok(later.allowed('everywhere'), 'select-and-press stays free')
})

test('owner and gift keys made offline; tampering and other keys fail', async () => {
  const now = 1e12
  const l = licensing({file: temp(), config: {publicKey: jwk.x}, device, now: () => now})
  const owner = sign(jwk, {v: 1, id: 'own', plan: 'owner', name: 'Автор', issued: now, expires: null, device: null, renew: null})
  assert.equal((await l.activate(owner)).state, 'owner')
  const [tag, body, sig] = owner.split('.')
  const forged = Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(body, 'base64url')), plan: 'owner', name: 'Хтось'})).toString('base64url')
  assert.equal(check(`${tag}.${forged}.${sig}`, publicKeyFrom(jwk.x), device, now).error, 'signature')
  const other = crypto.generateKeyPairSync('ed25519').privateKey.export({format: 'jwk'})
  await assert.rejects(l.activate(sign(other, {v: 1, id: 'x', plan: 'owner', issued: now, expires: null})), /signature/)
  const gift = sign(jwk, {v: 1, id: 'g', plan: 'gift', name: 'Олена', issued: now, expires: now + 30 * day})
  const g = licensing({file: temp(), config: {publicKey: jwk.x}, device, now: () => now + 31 * day})
  await assert.rejects(g.activate(gift), /expired/)
})

test('server: activation, device limit, refresh, revoke', async () => {
  const e = env()
  let now = 1e12
  const clock = () => now
  const {key} = await admin(e, {plan: 'gift', name: 'Олена', days: 365, devices: 2})
  assert.match(key, /^MOVA(-[A-Z2-9]{4}){4}$/)
  const config = {publicKey: jwk.x, server: 'https://x'}
  const a = licensing({file: temp(), config, device, now: clock, request: call(e, clock)})
  assert.equal((await a.activate(key.toLowerCase())).state, 'gift')
  assert.equal(a.status().name, 'Олена')
  await licensing({file: temp(), config, device: 'device-second-computer01', now: clock, request: call(e, clock)}).activate(key)
  await assert.rejects(licensing({file: temp(), config, device: 'device-third-computer001', now: clock, request: call(e, clock)}).activate(key), /devices/)
  await assert.rejects(a.activate('MOVA-AAAA-BBBB-CCCC-DDDD'), /unknown/)
  // A copied token does not work on another computer.
  assert.equal(check(a.token(), publicKeyFrom(jwk.x), 'device-other-computer0001', now).error, 'device')
  // Offline for a month: still fine. After 8 days it refreshes.
  now += 8 * day
  const before = a.token()
  await a.refresh()
  assert.notEqual(a.token(), before)
  // Revoked: the next refresh forgets it.
  await handle(new Request('https://x/v1/admin/revoke', {method: 'POST', headers: {Authorization: 'Bearer ' + 'a'.repeat(40)}, body: JSON.stringify({key})}), e)
  now += 8 * day
  assert.equal((await a.refresh()).state, 'free')
})

test('server: admin needs the token; cloud translation needs a licence and has a daily limit', async () => {
  const e = {...env(), DAILY_CHARS: '10'}
  const denied = await handle(new Request('https://x/v1/admin/licenses', {method: 'POST', headers: {Authorization: 'Bearer wrong'}, body: '{}'}), e)
  assert.equal(denied.status, 401)
  const now = 1e12, clock = () => now
  const {key} = await admin(e, {plan: 'pro', devices: 1})
  const l = licensing({file: temp(), config: {publicKey: jwk.x, server: 'https://x'}, device, now: clock, request: call(e, clock)})
  await l.activate(key)
  const ask = (token, text) => call(e, clock)('https://x/v1/translate', {method: 'POST', body: JSON.stringify({token, device, text, target: 'en'})})
  assert.deepEqual(await (await ask(l.token(), 'Привіт')).json(), {text: 'Hello'})
  assert.equal((await ask(l.token(), 'Привіт ще раз')).status, 429)
  assert.equal((await ask('MK1.x.y', 'Привіт')).status, 403)
})

test('Paddle webhook: signed payment makes a licence; bad signature is refused', async () => {
  const e = env()
  const now = Date.now()
  const raw = JSON.stringify({event_type: 'transaction.completed', data: {id: 'txn_1', customer: {email: 'a@b.c'}}})
  const ts = Math.floor(now / 1000)
  const h1 = crypto.createHmac('sha256', 'whsec').update(ts + ':' + raw).digest('hex')
  assert.ok(await paddleSigned('whsec', `ts=${ts};h1=${h1}`, raw, now))
  assert.ok(!await paddleSigned('whsec', `ts=${ts};h1=${'0'.repeat(64)}`, raw, now))
  const bad = await handle(new Request('https://x/v1/paddle', {method: 'POST', headers: {'Paddle-Signature': 'ts=1;h1=00'}, body: raw}), e, {now})
  assert.equal(bad.status, 401)
  const good = await handle(new Request('https://x/v1/paddle', {method: 'POST', headers: {'Paddle-Signature': `ts=${ts};h1=${h1}`}, body: raw}), e, {now})
  assert.equal(good.status, 200)
  const page = await (await handle(new Request('https://x/thanks?txn=txn_1'), e, {now})).text()
  assert.match(page, /MOVA-[A-Z2-9-]{19}/)
})
