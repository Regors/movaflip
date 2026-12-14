const {authorize}=require('./oauth.cjs')
const {providers,verify,suggest,validateJob}=require('./providers.cjs')
const fs=require('node:fs')
const path=require('node:path')

function assistant({app,safeStorage,shell,ipcMain},window,lic=null) {
  const file=path.join(app.getPath('userData'),'assistant.bin')
  let account,login,active,unreadable=false,lastAuto=0
  function encrypted(){
    return safeStorage.isEncryptionAvailable() &&
      (process.platform!=='linux' || safeStorage.getSelectedStorageBackend()!=='basic_text')
  }
  if(fs.existsSync(file)){
    try{
      if(!encrypted())throw new Error('storage')
      const saved=JSON.parse(safeStorage.decryptString(fs.readFileSync(file)))
      if(!Object.hasOwn(providers,saved.id)||!['direct','router'].includes(saved.via)||!saved.key)throw new Error('storage')
      account=saved
    }catch{unreadable=true}
  }
  function status(){
    return {account:account?{id:account.id,via:account.via}:null,unreadable,cloud:!!lic?.cloud()}
  }
  function stop(){
    login?.abort()
    active?.abort()
  }
  function handle(name,action) {
    ipcMain.handle('ai:'+name,async(event,...args)=>{
      if(!window() || event.senderFrame!==window().webContents.mainFrame)return {error:'access'}
      try{return await action(...args)}
      catch(e){
        const codes=['pro','private','auth','cancelled','storage','model','limit','credit','service','format','input','slow']
        return {error:codes.includes(e.message)?e.message:'network'}
      }
    })
  }
  handle('status',status)
  handle('portal',async id=>{
    if(!Object.hasOwn(providers,id))throw new Error('auth')
    await shell.openExternal(providers[id].portal)
    return {}
  })
  handle('cancel',()=>{stop();return {}})
  handle('disconnect',()=>{
    stop()
    try{fs.rmSync(file,{force:true})}catch{throw new Error('storage')}
    account=undefined
    unreadable=false
    return status()
  })
  handle('connect',async(id,via,key)=>{
    if(!Object.hasOwn(providers,id)||!['router','direct'].includes(via))throw new Error('auth')
    if(!encrypted())throw new Error('storage')
    stop()
    const attempt=login=new AbortController()
    const signal=AbortSignal.any([attempt.signal,AbortSignal.timeout(180000)])
    try{
      if(via==='router')key=account?.via==='router'?account.key:await authorize(url=>shell.openExternal(url),signal)
      const next={id,via,key}
      await verify(next,AbortSignal.any([signal,AbortSignal.timeout(12000)]))
      signal.throwIfAborted()
      try{
        fs.writeFileSync(file+'.tmp',safeStorage.encryptString(JSON.stringify(next)),{mode:0o600})
        fs.renameSync(file+'.tmp',file)
      }catch{
        fs.rmSync(file+'.tmp',{force:true})
        throw new Error('storage')
      }
      account=next
      unreadable=false
      if(window()){window().show();window().focus()}
      return status()
    }finally{if(login===attempt)login=undefined}
  })
  handle('ask',async job=>{
    if(job?.task==='translate'){
      if(lic&&!lic.allowed('translate'))throw new Error('pro')
      if(!account&&lic?.cloud())return {result:await cloudTranslate(job.text,job.target)}
    }
    if(!account&&!lic?.cloud())throw new Error('auth')
    if(job?.auto && Date.now()-lastAuto<5000)throw new Error('slow')
    if(!account){
      // MovaFlip AI: the same checks as for the person's own service (length,
      // private data in automatic tips), then the server.
      if(!['check','shorten','soften','layout'].includes(job?.task))throw new Error('input')
      validateJob(job)
      if(job.auto)lastAuto=Date.now()
      const out=await lic.edit(job)
      const text=out?.text?.trim()
      if(!text||text===job.text.trim())return {result:null}
      if(job.task==='layout'&&!job.options.includes(text))throw new Error('format')
      return {result:{text,reason:out.reason??''}}
    }
    if(job?.auto)lastAuto=Date.now()
    active?.abort()
    const task=active=new AbortController()
    try{
      const result=await suggest(account,job,AbortSignal.any([task.signal,AbortSignal.timeout(job?.task==='translate'?45000:18000)]))
      task.signal.throwIfAborted()
      return {result}
    }finally{if(active===task)active=undefined}
  })
  // Translation for the card in other applications. Same account, same
  // limits; the card asks only after the person chose "Translate".
  async function cloudTranslate(text,target){
    const result=await lic.translate(text,target)
    return result&&result.trim()!==text.trim()?{text:result.trim(),reason:''}:null
  }
  async function translate(text,target){
    if(lic&&!lic.allowed('translate'))throw new Error('pro')
    if(!account&&lic?.cloud())return (await cloudTranslate(text,target))?.text??null
    if(!account)throw new Error('auth')
    active?.abort()
    const task=active=new AbortController()
    try{
      const result=await suggest(account,{task:'translate',text,target,auto:false,language:'uk'},
        AbortSignal.any([task.signal,AbortSignal.timeout(45000)]))
      return result?.text??null
    }finally{if(active===task)active=undefined}
  }
  // Double Ctrl with the person's consent: the whole field, proofread.
  // Undefined when no service is connected, so the caller fixes locally.
  async function proofread(text){
    if(!account)return lic?.cloud()?lic.proofread(text):undefined
    active?.abort()
    const task=active=new AbortController()
    try{
      const result=await suggest(account,{task:'proofread',text,auto:false,language:'uk'},
        AbortSignal.any([task.signal,AbortSignal.timeout(20000)]))
      return result?.text??null
    }finally{if(active===task)active=undefined}
  }
  // Double Ctrl on a selection: a better wording, {text, reason}. Undefined
  // with no AI at all; null when it reads well already.
  async function improve(text,language){
    let out
    if(!account){
      if(!lic?.cloud())return undefined
      out=await lic.improve(text,language)
    }else{
      active?.abort()
      const task=active=new AbortController()
      try{
        out=await suggest(account,{task:'improve',text,auto:false,language},AbortSignal.any([task.signal,AbortSignal.timeout(25000)]))
      }finally{if(active===task)active=undefined}
    }
    if(!out?.text?.trim()||out.text.trim()===text.trim())return null
    return {text:out.text.trim(),reason:out.reason??''}
  }
  // Where Double Ctrl's AI runs: the person's own service, MovaFlip's cloud,
  // or nowhere (fix on the device).
  const via=()=>account?'own':lic?.cloud()?'movaflip':null
  return {stop,translate,proofread,improve,via,get connected(){return !!via()}}
}
module.exports={assistant}
