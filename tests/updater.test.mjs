import {test} from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {updater, newer, choose} from '../desktop/updater.cjs'

test('versions: prereleases, patches, equal', () => {
  assert.ok(newer('0.3.1', '0.3.0'))
  assert.ok(newer('0.4.0-beta.2', '0.3.9'))
  assert.ok(newer('0.4.0', '0.4.0-beta.2'))
  assert.ok(newer('0.4.0-beta.10', '0.4.0-beta.9'))
  assert.ok(!newer('0.3.0', '0.3.0'))
  assert.ok(!newer('v0.2.9', '0.3.0'))
})

const installer = Buffer.from('MZ pretend installer')
const hash = crypto.createHash('sha256').update(installer).digest('hex')
function github({sums = `${hash}  MovaFlip-0.4.0-win-x64-setup.exe\n`, sig = null, body = installer} = {}) {
  const release = {tag_name: 'v0.4.0', html_url: 'https://github.com/Regors/movaflip/releases/tag/v0.4.0', assets: [
    {name: 'MovaFlip-0.4.0-win-x64-setup.exe', browser_download_url: 'https://x/exe', size: body.length},
    {name: 'MovaFlip-0.4.0-mac-arm64.dmg', browser_download_url: 'https://x/dmg'},
    {name: 'SHA256SUMS.txt', browser_download_url: 'https://x/sums'},
    ...(sig ? [{name: 'SHA256SUMS.txt.sig', browser_download_url: 'https://x/sig'}] : [])]}
  return async url => {
    if (url.includes('api.github.com')) return Response.json([{tag_name: 'v0.3.0', assets: []}, release])
    if (url === 'https://x/sums') return new Response(sums)
    if (url === 'https://x/sig') return new Response(sig)
    if (url === 'https://x/exe') return new Response(body, {headers: {'content-length': String(body.length)}})
    return new Response('', {status: 404})
  }
}
const app = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mk-up-'))
  return {getVersion: () => '0.3.0', getPath: () => dir, isPackaged: false}
}

test('picks the newest release with a file for this computer', () => {
  const releases = [{tag_name: 'v0.5.0', assets: [{name: 'MovaFlip-0.5.0-mac-arm64.dmg'}]}, {tag_name: 'v0.4.0', assets: [{name: 'MovaFlip-0.4.0-win-x64-setup.exe'}, {name: 'SHA256SUMS.txt'}]}]
  assert.equal(choose(releases, '0.3.0', 'win32', 'x64').version, '0.4.0')
  assert.equal(choose(releases, '0.4.0', 'win32', 'x64'), null)
})

test('Windows: downloads, verifies, installs silently and restarts', async () => {
  const spawned = []
  const u = updater({app: app(), shell: {}, platform: 'win32', arch: 'x64', request: github(),
    spawn: (file, args) => { spawned.push([path.basename(file), args]); return {unref() {}} }})
  const state = await u.check({manual: true})
  assert.equal(state.status, 'ready')
  assert.equal(state.version, '0.4.0')
  assert.ok(u.install())
  assert.deepEqual(spawned, [['MovaFlip-0.4.0-win-x64-setup.exe', ['/S', '--force-run']]])
})

test('a file that does not match its hash is thrown away', async () => {
  const u = updater({app: app(), shell: {}, platform: 'win32', arch: 'x64', request: github({body: Buffer.from('tampered')})})
  const state = await u.check({manual: true})
  assert.equal(state.status, 'error')
  assert.equal(state.error, 'verify')
  assert.ok(!u.install())
})

test('with a signing key the hash list must be signed by the owner', async () => {
  const {privateKey, publicKey} = crypto.generateKeyPairSync('ed25519')
  const sums = `${hash}  MovaFlip-0.4.0-win-x64-setup.exe\n`
  const good = crypto.sign(null, Buffer.from(sums), privateKey).toString('base64url')
  const forged = crypto.sign(null, Buffer.from(sums), crypto.generateKeyPairSync('ed25519').privateKey).toString('base64url')
  const ok = await updater({app: app(), shell: {}, platform: 'win32', arch: 'x64', publicKey, request: github({sig: good})}).check({manual: true})
  assert.equal(ok.status, 'ready')
  const bad = await updater({app: app(), shell: {}, platform: 'win32', arch: 'x64', publicKey, request: github({sig: forged})}).check({manual: true})
  assert.equal(bad.error, 'verify')
  const missing = await updater({app: app(), shell: {}, platform: 'win32', arch: 'x64', publicKey, request: github()}).check({manual: true})
  assert.equal(missing.error, 'verify')
})

test('macOS: offers the new DMG; up to date says so', async () => {
  const mac = await updater({app: app(), shell: {}, platform: 'darwin', arch: 'arm64', request: github()}).check({manual: true})
  assert.equal(mac.status, 'available')
  assert.equal(mac.url, 'https://x/dmg')
  const latest = await updater({app: {...app(), getVersion: () => '0.4.0'}, shell: {}, platform: 'win32', arch: 'x64', request: github()}).check({manual: true})
  assert.equal(latest.status, 'latest')
})
