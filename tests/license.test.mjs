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
  const e = {...env(), DAILY_CHARS: '10', ANTHROPIC_API_KEY: 'test'}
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

test('server: Double Ctrl proofreading for everyone, within free daily limits, through OpenAI', async () => {
  const e = {...env(), OPENAI_API_KEY: 'sk-test', FREE_CHARS: '30', FREE_REQUESTS: '5', GLOBAL_CHARS: '50'}
  const now = 1e12, clock = () => now
  const seen = []
  const fetcher = async (url, options) => {
    seen.push({url, auth: options.headers.Authorization, body: JSON.parse(options.body)})
    return Response.json({choices: [{message: {content: 'Пропоную вам договір'}}]})
  }
  const ask = (body, ip = '1.1.1.1') => handle(new Request('https://x/v1/proofread', {method: 'POST', headers: {'CF-Connecting-IP': ip}, body: JSON.stringify(body)}), e, {now, fetcher})
  const one = 'a'.repeat(20) + '-device-one', two = 'b'.repeat(20) + '-device-two'
  // The app, without a licence or an AI account of its own.
  const l = licensing({file: temp(), config: {publicKey: '', server: 'https://x'}, device: one, now: clock,
    request: async (url, options) => handle(new Request(url, {...options, headers: {...options.headers, 'CF-Connecting-IP': '1.1.1.1'}}), e, {now, fetcher})})
  assert.equal(l.cloud(), true)
  assert.equal(await l.proofread('Пропаную вам дагавар'), 'Пропоную вам договір')
  assert.equal(seen[0].url, 'https://api.openai.com/v1/chat/completions')
  assert.equal(seen[0].auth, 'Bearer sk-test')
  assert.equal(seen[0].body.messages[1].content, 'Пропаную вам дагавар')
  assert.match(seen[0].body.messages[0].content, /never russify Ukrainian/)
  // 20 of 30 characters used on this device: the next 20 don't fit.
  assert.equal((await ask({device: one, text: 'x'.repeat(20)})).status, 429)
  await assert.rejects(l.proofread('x'.repeat(20)), /limit/)
  // Another device on another network still can, until the day's ceiling.
  assert.equal((await ask({device: two, text: 'x'.repeat(25)}, '2.2.2.2')).status, 200)
  assert.equal((await ask({device: two, text: 'x'.repeat(6)}, '2.2.2.2')).status, 429, 'over the global ceiling of 50')
  // No device, bad input, no free tier: refused before any model call.
  const calls = seen.length
  assert.equal((await ask({text: 'hi'})).status, 403)
  assert.equal((await ask({device: two, text: 'x'.repeat(4001)})).status, 400)
  assert.equal((await handle(new Request('https://x/v1/proofread', {method: 'POST', body: JSON.stringify({device: two, text: 'hi'})}), {...e, FREE_CHARS: '0'}, {now, fetcher})).status, 403)
  assert.equal(seen.length, calls)
  // Network addresses are kept only as a hash.
  const keys = (await e.DB.prepare('SELECT key FROM usage').all()).results.map(r => r.key)
  assert.ok(keys.some(k => k.startsWith('ip:')) && !keys.some(k => k.includes('1.1.1.1')))
})

test('server: a better wording for a selection, with a short why; odd answers are refused', async () => {
  const e = {...env(), OPENAI_API_KEY: 'sk-test'}
  let answer = '{"text": "Я пропоную зустрітися завтра.", "reason": "Кома й велика літера"}', seen
  const fetcher = async (url, options) => { seen = JSON.parse(options.body); return Response.json({choices: [{message: {content: answer}}]}) }
  const l = licensing({file: temp(), config: {publicKey: '', server: 'https://x'}, device, now: () => 1e12,
    request: async (url, options) => handle(new Request(url, options), e, {now: 1e12, fetcher})})
  assert.deepEqual(await l.improve('я пропоную зустрітись завтра', 'ru'), {text: 'Я пропоную зустрітися завтра.', reason: 'Кома й велика літера'})
  assert.deepEqual(seen.response_format, {type: 'json_object'})
  assert.equal(seen.store, false)
  assert.match(seen.messages[0].content, /in Russian/)
  assert.match(seen.messages[0].content, /never russify Ukrainian/)
  answer = 'Sure! Here is a better version: ...'
  await assert.rejects(l.improve('я пропоную зустрітись завтра', 'uk'), /server/)
})

test('server: one person per network address, however many devices they claim', async () => {
  const e = {...env(), OPENAI_API_KEY: 'sk-test', FREE_CHARS: '10', FREE_IP_CHARS: '25'}
  const fetcher = async () => Response.json({choices: [{message: {content: 'ok'}}]})
  const ask = n => handle(new Request('https://x/v1/translate', {method: 'POST', headers: {'CF-Connecting-IP': '3.3.3.3'},
    body: JSON.stringify({device: String(n).repeat(16), text: 'x'.repeat(10), target: 'en'})}), e, {now: 1e12, fetcher})
  assert.deepEqual([(await ask(1)).status, (await ask(2)).status, (await ask(3)).status], [200, 200, 429])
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

test('server: the editor buttons through MovaFlip AI, for everyone; an older server falls back', async () => {
  const e = {...env(), OPENAI_API_KEY: 'sk-test'}
  let answer, seen
  const fetcher = async (url, options) => { seen = JSON.parse(options.body); return Response.json({choices: [{message: {content: answer}}]}) }
  let old = false
  const l = licensing({file: temp(), config: {publicKey: '', server: 'https://x'}, device, now: () => 1e12,
    request: async (url, options) => old && url.endsWith('/v1/edit') ? Response.json({error: 'route'}, {status: 404})
      : handle(new Request(url, options), e, {now: 1e12, fetcher})})
  answer = '{"text": "Я пропоную зустрітися завтра", "reason": "Дієслово"}'
  assert.deepEqual(await l.edit({task: 'check', text: 'Я пропаную зустрітися завтра', language: 'uk'}), {text: 'Я пропоную зустрітися завтра', reason: 'Дієслово'})
  assert.match(seen.messages[0].content, /Fix clear typos/)
  assert.deepEqual(JSON.parse(seen.messages[1].content), {text: 'Я пропаную зустрітися завтра'})
  answer = '{"text": "Коротше", "reason": ""}'
  assert.equal((await l.edit({task: 'shorten', text: 'Дуже довгий текст', language: 'uk'})).text, 'Коротше')
  assert.match(seen.messages[0].content, /shorter/)
  // The layout choice comes back as one of the options, never anything else.
  answer = '{"choice": 2, "reason": "контекст"}'
  const layout = {task: 'layout', text: 'irjks', before: 'вчера я был около', after: '', options: ['школі', 'школы'], language: 'ru'}
  assert.deepEqual(await l.edit(layout), {text: 'школы', reason: 'контекст'})
  answer = '{"choice": 7}'
  await assert.rejects(l.edit(layout), /server/)
  await assert.rejects(l.edit({task: 'translate', text: 'hi'}), /server/)
  await assert.rejects(l.edit({task: 'check', text: 'x'.repeat(321)}), /server/)
  // A server from before /v1/edit: check becomes proofreading, shorten a better wording.
  old = true
  answer = 'Я пропоную'
  assert.deepEqual(await l.edit({task: 'check', text: 'Я пропаную', language: 'uk'}), {text: 'Я пропоную', reason: ''})
  assert.equal(await l.edit(layout), null)
})

test('the editor uses MovaFlip AI with no account of its own', async () => {
  const {assistant} = await import('../desktop/assistant.cjs')
  const handlers = {}, frame = {}, jobs = []
  const lic = {cloud: () => true, allowed: () => true, edit: async job => { jobs.push(job); return {text: 'Я пропоную', reason: 'Опечатка'} }}
  assistant({app: {getPath: () => os.tmpdir() + '/movaflip-none-' + Date.now()}, safeStorage: {isEncryptionAvailable: () => false},
    shell: {}, ipcMain: {handle: (name, fn) => { handlers[name] = fn }}}, () => ({webContents: {mainFrame: frame}}), lic)
  const ask = job => handlers['ai:ask']({senderFrame: frame}, job)
  assert.equal((await handlers['ai:status']({senderFrame: frame})).cloud, true)
  assert.deepEqual(await ask({task: 'check', text: 'Я пропаную', auto: false, language: 'uk'}), {result: {text: 'Я пропоную', reason: 'Опечатка'}})
  assert.equal(jobs[0].task, 'check')
  // Automatic tips never send private-looking text, even to MovaFlip AI.
  assert.deepEqual(await ask({task: 'check', text: 'мій пароль qwerty123', auto: true, language: 'uk'}), {error: 'private'})
  assert.equal(jobs.length, 1)
})
