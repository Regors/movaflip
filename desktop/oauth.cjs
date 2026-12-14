const { randomBytes, createHash } = require('node:crypto')
const { createServer } = require('node:http')

// A one-use callback path carries the nonce even on providers that don't echo state.
async function authorize(openExternal, signal, request = fetch) {
  signal.throwIfAborted()
  const verifier = randomBytes(48).toString('base64url')
  const path = '/movaflip/' + randomBytes(24).toString('hex')
  const {promise, resolve, reject} = Promise.withResolvers()
  const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, (req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Content-Type','text/plain; charset=utf-8')
    if(req.method!=='GET' || req.headers.host!=='127.0.0.1:'+server.address()?.port ||
       req.url.split('?')[0]!==path) {
      res.writeHead(404).end()
      return
    }
    const query = new URL(req.url,'http://127.0.0.1').searchParams
    const code = query.get('code')
    if(!code || code.length>2048 || query.has('error')){
      res.writeHead(400).end('Вхід скасовано. Поверніться до MovaFlip.')
      reject(new Error('cancelled'))
      return
    }
    res.end('Код отримано. Поверніться до MovaFlip, щоб перевірити підключення. Цю вкладку можна закрити.')
    resolve(code)
  })
  const cancel = ()=>reject(new Error('cancelled'))
  signal.addEventListener('abort',cancel,{once:true})
  server.on('error',reject)
  server.listen(0,'127.0.0.1',()=>{
    const auth = new URL('https://openrouter.ai/auth')
    auth.searchParams.set('callback_url','http://127.0.0.1:'+server.address().port+path)
    auth.searchParams.set('code_challenge',createHash('sha256').update(verifier).digest('base64url'))
    auth.searchParams.set('code_challenge_method','S256')
    openExternal(auth.href).catch(reject)
  })
  let code
  try {
    code = await promise
  } finally {
    signal.removeEventListener('abort',cancel)
    server.close()
    server.closeAllConnections()
  }
  signal.throwIfAborted()
  const response = await request('https://openrouter.ai/api/v1/auth/keys',{
    method:'POST',redirect:'error',signal,
    headers:{'Content-Type':'application/json'},
    body: JSON.stringify({code,code_verifier:verifier,code_challenge_method:'S256'})
  })
  if(!response.ok)throw new Error('auth')
  return (await response.json()).key
}
module.exports = {authorize}
