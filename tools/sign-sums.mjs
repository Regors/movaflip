// CI: sign SHA256SUMS.txt with the owner's key (secret MOVAFLIP_SIGNING_KEY,
// the JWK from tools/admin.mjs keygen), so updates can be verified.
import crypto from 'node:crypto'
import fs from 'node:fs'
const [file] = process.argv.slice(2)
const key = crypto.createPrivateKey({key: JSON.parse(process.env.MOVAFLIP_SIGNING_KEY), format: 'jwk'})
fs.writeFileSync(file + '.sig', crypto.sign(null, fs.readFileSync(file), key).toString('base64url') + '\n')
console.log('signed', file)
