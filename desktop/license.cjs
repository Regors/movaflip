// Licences. A licence is a token signed with the owner's Ed25519 key:
//   MK1.<payload base64url>.<signature base64url>
// The app holds only the public key, so it can check a token offline but
// cannot make one. The private key lives with the owner (tools/admin.mjs)
// and on the licence server (server/), never in this repository.
//
// Payload: {v:1, id, plan:'pro'|'gift'|'owner', name, issued, expires|null,
//           device|null, renew|null}
//   device — bound to one computer by the server; null for owner-made keys.
//   renew  — when a server-bound token should be refreshed; it stays valid
//            until expires, so MovaFlip keeps working offline meanwhile.
//
// Without a public key in license-config.json the app is in open beta and
// everything is unlocked. Honest limit: a client check can be patched out of
// any program; what cannot be faked is the signature and the server side
// (cloud translation for licence holders).
const crypto = require('node:crypto')
const fs = require('node:fs')

const day = 86400000
const plans = ['pro', 'gift', 'owner']
// What a licence unlocks. The rest of MovaFlip is free.
const features = ['typing', 'translate', 'cloud']

function publicKeyFrom(text) {
  if (!text) return null
  try { return crypto.createPublicKey({key: {kty: 'OKP', crv: 'Ed25519', x: text}, format: 'jwk'}) }
  catch { return null }
}

// Check a token: signature, shape, device and dates. Returns the payload or
// a reason why not.
function check(token, key, device, now) {
  if (typeof token !== 'string' || token.length > 2048) return {error: 'format'}
  const [tag, body, signature] = token.trim().split('.')
  if (tag !== 'MK1' || !body || !signature) return {error: 'format'}
  let good = false
  try { good = crypto.verify(null, Buffer.from('MK1.' + body), key, Buffer.from(signature, 'base64url')) } catch {}
  if (!good) return {error: 'signature'}
  let data
  try { data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) } catch { return {error: 'format'} }
  if (data?.v !== 1 || !plans.includes(data.plan) || typeof data.id !== 'string') return {error: 'format'}
  if (data.device && data.device !== device) return {error: 'device'}
  if (data.expires && now > data.expires) return {error: 'expired', data}
  return {data}
}

// A stable, private identifier of this computer: the OS machine id, hashed
// with an app-specific salt so it means nothing outside MovaFlip.
function machine(platform = process.platform, run = require('node:child_process').execFileSync) {
  let raw = ''
  try {
    if (platform === 'win32') raw = run('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], {encoding: 'utf8', windowsHide: true}).match(/MachineGuid\s+REG_SZ\s+(\S+)/)?.[1] ?? ''
    else if (platform === 'darwin') raw = run('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], {encoding: 'utf8'}).match(/"IOPlatformUUID" = "([^"]+)"/)?.[1] ?? ''
    else raw = fs.readFileSync('/etc/machine-id', 'utf8').trim()
  } catch {}
  return crypto.createHash('sha256').update('movaflip-device:' + (raw || require('node:os').hostname())).digest('base64url').slice(0, 32)
}

function licensing({file, config, device, now = Date.now, request = globalThis.fetch}) {
  const key = publicKeyFrom(config.publicKey)
  let saved = {}
  try { saved = JSON.parse(fs.readFileSync(file, 'utf8')) } catch {}
  if (!saved.firstRun) { saved.firstRun = now(); store() }

  function store() {
    try {
      fs.writeFileSync(file + '.tmp', JSON.stringify(saved), {mode: 0o600})
      fs.renameSync(file + '.tmp', file)
    } catch {}
  }

  function status() {
    if (!key) return {state: 'beta', pro: true, buy: ''}
    const base = {buy: config.buy || '', server: !!config.server}
    if (saved.token) {
      const {data, error} = check(saved.token, key, device, now())
      if (data && !error) return {...base, state: data.plan, pro: true, name: data.name || '', expires: data.expires || null, id: data.id}
      if (error === 'expired') return {...base, state: 'expired', pro: false, name: data.name || '', expires: data.expires}
    }
    const left = Math.ceil((saved.firstRun + (config.trialDays ?? 14) * day - now()) / day)
    if (left > 0) return {...base, state: 'trial', pro: true, days: left}
    return {...base, state: 'free', pro: false}
  }

  const allowed = feature => !features.includes(feature) || status().pro

  async function call(path, body, wait = 15000) {
    if (!config.server) throw new Error('server')
    let response
    try {
      response = await request(config.server.replace(/\/$/, '') + path, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(wait),
        headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
      })
    } catch { throw new Error('network') }
    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(['unknown', 'devices', 'revoked', 'expired', 'limit', 'pro', 'route'].includes(result.error) ? result.error : 'server')
    return result
  }

  // A signed key (MK1…) is checked here; a licence key (MOVA-…) goes to the
  // server, which answers with a token bound to this computer.
  async function activate(input) {
    if (!key) return status()
    const text = String(input ?? '').trim()
    let token = text
    if (!text.startsWith('MK1.')) {
      if (!/^MOVA(-[A-Z0-9]{4}){4}$/i.test(text)) throw new Error('format')
      token = (await call('/v1/activate', {key: text.toUpperCase(), device})).token
    }
    const {error} = check(token, key, device, now())
    if (error) throw new Error(error)
    saved.token = token
    store()
    return status()
  }

  // Refresh a server token before it runs out; offline is fine meanwhile.
  async function refresh() {
    if (!key || !saved.token || !config.server) return status()
    const {data} = check(saved.token, key, device, now())
    if (!data?.renew || now() < data.renew) return status()
    try {
      const {token} = await call('/v1/refresh', {token: saved.token, device})
      if (!check(token, key, device, now()).error) { saved.token = token; store() }
    } catch (error) {
      // Revoked on the server: forget it. Other failures wait for next time.
      if (['revoked', 'unknown'].includes(error.message)) { delete saved.token; store() }
    }
    return status()
  }

  function remove() {
    delete saved.token
    store()
    return status()
  }

  // MovaFlip's own cloud AI through the server, no AI account of one's own
  // needed: the owner's key stays in the server's secrets. A licence on this
  // computer brings its allowance; without one the server's small free daily
  // allowance applies (it answers "limit" or "pro" when there is none).
  const cloud = () => !!config.server
  const valid = () => key && saved.token && !check(saved.token, key, device, now()).error ? saved.token : undefined
  async function translate(text, target) {
    if (!cloud()) throw new Error('pro')
    return (await call('/v1/translate', {token: valid(), device, text, target}, 45000)).text ?? null
  }
  async function proofread(text) {
    if (!cloud()) throw new Error('server')
    return (await call('/v1/proofread', {token: valid(), device, text}, 20000)).text ?? null
  }
  // A selection rewritten to read better: {text, reason}.
  async function improve(text, language) {
    if (!cloud()) throw new Error('server')
    const {text: out, reason} = await call('/v1/improve', {token: valid(), device, text, language}, 25000)
    return typeof out === 'string' ? {text: out, reason: typeof reason === 'string' ? reason : ''} : null
  }

  // The editor's buttons (check, shorten, soften, layout): {text, reason},
  // text empty when nothing should change. A server from before /v1/edit
  // answers "route": check then falls back to proofreading, shorten and
  // soften to a better wording, the layout choice to nothing.
  async function edit(job) {
    if (!cloud()) throw new Error('server')
    const {task, text, language, options, before, after} = job
    try {
      const out = await call('/v1/edit', {token: valid(), device, task, text, language, options, before, after}, 20000)
      return typeof out.text === 'string' ? {text: out.text, reason: typeof out.reason === 'string' ? out.reason : ''} : null
    } catch (error) {
      if (error.message !== 'route') throw error
      if (task === 'check') { const fixed = await proofread(text); return fixed ? {text: fixed, reason: ''} : null }
      if (task === 'shorten' || task === 'soften') return improve(text, language)
      return null
    }
  }

  return {status, allowed, activate, refresh, remove, cloud, translate, proofread, improve, edit, token: () => saved.token ?? null}
}

module.exports = {licensing, check, machine, publicKeyFrom, features, day}
