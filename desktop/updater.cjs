// Updates from GitHub Releases. MovaFlip checks quietly, downloads the new
// installer in the background, verifies it and installs on restart — or
// when the person quits. Every file is checked against SHA256SUMS.txt from
// the same release; once the owner has a signing key (license-config.json
// publicKey), that list must also carry the owner's Ed25519 signature
// (SHA256SUMS.txt.sig, made in CI from the MOVAFLIP_SIGNING_KEY secret).
//
// Windows: the one-click installer runs silently (/S) and starts MovaFlip
// again (--force-run). macOS: without Apple signing an app cannot replace
// itself safely, so MovaFlip offers the new DMG instead.
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const repo = 'Regors/movaflip'

// 0.3.0 < 0.3.1 < 0.4.0-beta.1 < 0.4.0
function newer(a, b) {
  const parse = v => {
    const [core, pre = ''] = String(v).replace(/^v/, '').split('-')
    return {core: core.split('.').map(n => Number(n) || 0), pre}
  }
  const x = parse(a), y = parse(b)
  for (let i = 0; i < 3; i++) if ((x.core[i] ?? 0) !== (y.core[i] ?? 0)) return (x.core[i] ?? 0) > (y.core[i] ?? 0)
  if (x.pre === y.pre) return false
  if (!x.pre) return true
  if (!y.pre) return false
  return x.pre.localeCompare(y.pre, 'en', {numeric: true}) > 0
}

const assetName = (version, platform, arch) =>
  platform === 'win32' ? `MovaFlip-${version}-win-${arch}-setup.exe` : platform === 'darwin' ? `MovaFlip-${version}-mac-${arch}.dmg` : null

// The newest release with a file for this computer.
function choose(releases, current, platform, arch) {
  for (const release of releases) {
    if (release.draft) continue
    const version = String(release.tag_name).replace(/^v/, '')
    if (!newer(version, current)) continue
    const name = assetName(version, platform, arch)
    const file = release.assets?.find(a => a.name === name)
    const sums = release.assets?.find(a => a.name === 'SHA256SUMS.txt')
    if (file && sums) return {version, file, sums, sig: release.assets.find(a => a.name === 'SHA256SUMS.txt.sig'), page: release.html_url}
  }
  return null
}

// SHA256SUMS.txt → the expected hash of one file, with the signature checked
// when there is a key.
function expected(sums, name, signature, publicKey) {
  if (publicKey) {
    let good = false
    try { good = crypto.verify(null, Buffer.from(sums), publicKey, Buffer.from(String(signature ?? '').trim(), 'base64url')) } catch {}
    if (!good) throw new Error('signature')
  }
  const line = sums.split('\n').find(l => l.trim().split(/\s+\*?/)[1] === name)
  const hash = line?.trim().split(/\s+/)[0]
  if (!/^[a-f0-9]{64}$/.test(hash ?? '')) throw new Error('sums')
  return hash
}

function updater({app, shell, spawn = require('node:child_process').spawn, request = globalThis.fetch,
  platform = process.platform, arch = process.arch, publicKey = null, onChange = () => {}}) {
  const dir = path.join(app.getPath('userData'), 'updates')
  let state = {status: 'idle', current: app.getVersion()}
  let checking = null, auto = true
  const set = next => { state = {...state, ...next}; onChange(state); return state }

  async function get(url, type = 'json') {
    const response = await request(url, {headers: {Accept: type === 'json' ? 'application/vnd.github+json' : 'application/octet-stream', 'User-Agent': 'MovaFlip'},
      signal: AbortSignal.timeout(type === 'file' ? 15 * 60000 : 20000)})
    if (!response.ok) throw new Error('network')
    return type === 'json' ? response.json() : type === 'text' ? response.text() : response
  }

  async function download(found) {
    const sums = await get(found.sums.browser_download_url, 'text')
    const sig = found.sig ? await get(found.sig.browser_download_url, 'text') : ''
    const hash = expected(sums, found.file.name, sig, publicKey)
    fs.mkdirSync(dir, {recursive: true})
    const target = path.join(dir, found.file.name)
    // Already here from an earlier session?
    if (fs.existsSync(target) && crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex') === hash) return target
    const response = await get(found.file.browser_download_url, 'file')
    const total = Number(response.headers.get('content-length')) || found.file.size || 0
    const digest = crypto.createHash('sha256')
    const out = fs.createWriteStream(target + '.part')
    let got = 0, shown = 0
    for await (const chunk of response.body) {
      digest.update(chunk)
      got += chunk.length
      if (!out.write(chunk)) await new Promise(r => out.once('drain', r))
      const percent = total ? Math.floor(got / total * 100) : 0
      if (percent >= shown + 5) { shown = percent; set({progress: percent}) }
    }
    await new Promise((resolve, reject) => out.end(error => error ? reject(error) : resolve()))
    if (digest.digest('hex') !== hash) { fs.rmSync(target + '.part', {force: true}); throw new Error('hash') }
    fs.renameSync(target + '.part', target)
    return target
  }

  async function check({manual = false} = {}) {
    if (checking) return checking
    checking = (async () => {
      if (!['win32', 'darwin'].includes(platform)) return set({status: 'unsupported'})
      if (!manual && !auto) return state
      try {
        set({status: 'checking', error: null})
        const found = choose(await get(`https://api.github.com/repos/${repo}/releases?per_page=10`), state.current, platform, arch)
        if (!found) return set({status: 'latest', checked: Date.now()})
        if (platform !== 'win32') return set({status: 'available', version: found.version, page: found.page, url: found.file.browser_download_url})
        set({status: 'downloading', version: found.version, progress: 0, page: found.page})
        const file = await download(found)
        set({status: 'ready', file})
      } catch (error) {
        set({status: 'error', error: ['signature', 'hash', 'sums'].includes(error.message) ? 'verify' : 'network'})
      }
      return state
    })().finally(() => { checking = null })
    return checking
  }

  // Windows: silent install, then MovaFlip starts again by itself.
  function install({restart = true} = {}) {
    if (state.status !== 'ready' || !state.file || !fs.existsSync(state.file)) return false
    spawn(state.file, ['/S', ...(restart ? ['--force-run'] : [])], {detached: true, stdio: 'ignore'}).unref()
    state = {...state, status: 'installing'}
    return true
  }

  function open() {
    if (state.url) void shell.openExternal(state.url)
  }

  function start(enabled) {
    auto = enabled
    if (!app.isPackaged) return
    setTimeout(() => void check(), 30000).unref?.()
    setInterval(() => void check(), 6 * 3600000).unref?.()
  }

  return {check, install, open, start, setAuto: on => { auto = on }, get state() { return state }}
}

module.exports = {updater, newer, choose, expected, assetName}
