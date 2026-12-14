import type {Suggestion} from './engine.ts'
import './assistant.css'
import {t,locale} from './i18n/index.ts'
import {targets,target} from './translate.ts'
import openai from '../assets/openai.svg'
import claude from '../assets/claude.svg'
import gemini from '../assets/googlegemini.svg'
import mark from '../assets/logo.svg'

type Provider = 'openai'|'claude'|'gemini'
type Via = 'router'|'direct'
type Account = {id:Provider,via:Via}
type Status = {account:Account|null,unreadable?:boolean,error?:string,cloud?:boolean}
type Task = 'layout'|'check'|'shorten'|'soften'|'translate'
type Job = {task:Task,text:string,auto:boolean,language:string,options?:string[],before?:string,after?:string,target?:string}
export type Assistant = {
  status:()=>Promise<Status>
  connect:(id:Provider,via:Via,key?:string)=>Promise<Status>
  portal:(id:Provider)=>Promise<{error?:string}>
  disconnect:()=>Promise<Status>
  cancel:()=>Promise<void>
  ask:(job:Job)=>Promise<{result?:{text:string,reason:string}|null,error?:string}>
}
const names={openai:'OpenAI',claude:'Claude',gemini:'Gemini'}
const logos={openai,claude,gemini}
const errors=['pro','storage','network','model','auth','cancelled','service','credit','limit','format','input'] as const
type Code=typeof errors[number]
const $ = <T extends HTMLElement=HTMLButtonElement>(id:string)=>document.getElementById(id) as T

export function installAssistant(ai:Assistant,input:HTMLTextAreaElement,getTip:()=>Suggestion|undefined,
  change:(text:string,pos:number)=>void,toast:(message:string)=>void) {
  const dialog=$<HTMLDialogElement>('welcome')
  const key=$<HTMLInputElement>('apiKey')
  const live=$<HTMLInputElement>('live')
  const apps=$<HTMLInputElement>('appsTranslate')
  apps.checked=localStorage.getItem('translateApps')==='true'
  apps.onchange=()=>paint()
  window.addEventListener('movaflip:system',()=>paint())
  window.addEventListener('movaflip:license',()=>void ai.status().then(status=>{cloud=!!status.cloud;paint()}))
  const choices=document.querySelectorAll<HTMLButtonElement>('[data-model]')
  let account:Account|null=null
  // MovaFlip Cloud: translation through the licence server, no own account.
  let cloud=false
  let id:Provider='openai',via:Via='router'
  let authenticating=false,loginId=0,revision=0,timer=0,busy=false
  const error=(code:string)=>t(('err.'+((errors as readonly string[]).includes(code)?code:'network')) as `err.${Code}`)

  function reset(){
    revision++
    clearTimeout(timer)
    if(busy)void ai.cancel()
    busy=false
    $('response').hidden=true
    $('use').onclick=null
    $('replyText').textContent=''
    $('reason').textContent=''
  }
  // MovaFlip AI is built in: with no account of one's own, the editor's
  // buttons go through the MovaFlip server. The first time, the person is
  // asked once whether the fragment may be sent there.
  const service=()=>!!account||cloud
  const serviceName=()=>account?names[account.id]:t('set.ai.cloud')
  function agreed(){
    if(account||localStorage.getItem('cloudConsent')==='true')return true
    if(!confirm(t('editor.consent.cloud')))return false
    localStorage.setItem('cloudConsent','true')
    return true
  }
  function paint(){
    const name=account?names[account.id]:''
    $('autoRow').hidden=!service()
    // Translation in other applications: only with a service and the desktop
    // integration, and only once the person switches it on.
    $('appsRow').hidden=!(account||cloud)||document.documentElement.dataset.everywhere!=='true'
    if(!account&&!cloud)apps.checked=false
    localStorage.setItem('translateApps',String(apps.checked))
    $('appsInfo').textContent=t('set.apps.translate.note',{name:name||'MovaFlip',language:targets[to.value as keyof typeof targets]??''})
    $('accountTitle').textContent=account?name:cloud?t('set.ai.cloud'):t('set.ai.none')
    $<HTMLImageElement>('accountLogo').src=account?logos[account.id]:mark
    $<HTMLImageElement>('replyLogo').src=account?logos[account.id]:mark
    $('accountLogo').classList.toggle('glyph',!!account)
    $('accountInfo').textContent=account?t(account.via==='router'?'set.ai.router':'set.ai.direct'):cloud?t('set.ai.cloudNote'):t('set.ai.noneNote')
    $('manage').textContent=t(account?'set.ai.change':cloud?'set.ai.own':'set.ai.connect')
    $('manage').classList.toggle('primary',!service())
    $('aiActions').hidden=!service()
    for(const id of ['ask','shorten','soften'])$(id).hidden=!service()
    $('count').hidden=service()
    $('privacy').lastElementChild!.textContent=service()?t(live.checked?'status.live':'status.request',{name:serviceName()}):t('status.local')
    $('privacy').classList.toggle('connected',service())
    $('privacy').title=t(service()?'status.tip.manage':'status.tip.connect')
  }
  function selection(){
    choices.forEach(c=>{
      c.setAttribute('aria-pressed',String(c.dataset.model===id))
      c.disabled=authenticating
    })
    const router=via==='router'
    const reuse=router && account?.via==='router'
    $('credentials').hidden=router
    $('router').setAttribute('aria-pressed',String(router))
    $('direct').setAttribute('aria-pressed',String(!router))
    $('disclosure').textContent=t(router?'welcome.viaRouter':'welcome.viaDirect',{name:names[id]})+t('welcome.billing')
    $('connectLabel').textContent=reuse?t('welcome.pick',{name:names[id]}):t(router?'welcome.login':'welcome.verify')
    $('connect').classList.toggle('browserLogin',router&&!reuse)
    $('connect').disabled=!!(reuse && account?.id===id) || (!router && !key.value.trim())
    $('connection').hidden=authenticating
    $('waiting').hidden=!authenticating
    $('offline').hidden=authenticating
    $('offline').textContent=t(account?'welcome.disconnect':'welcome.offline')
  }
  function pick(provider:Provider,method:Via){
    id=provider
    via=method
    key.value=''
    $('authError').textContent=''
    selection()
  }
  function open(){
    reset()
    pick(account?.id??'openai',account?.via??'router')
    dialog.showModal()
    choices.forEach(c=>{if(c.dataset.model===id)c.focus({preventScroll:true})})
  }
  function cancel(){
    loginId++
    if(authenticating)void ai.cancel()
    authenticating=false
    key.value=''
    selection()
  }
  function close(){
    cancel()
    localStorage.setItem('welcomeDone','true')
    dialog.close()
  }
  choices.forEach(c=>c.onclick=()=>pick(c.dataset.model as Provider,via))
  $('router').onclick=()=>pick(id,'router')
  $('direct').onclick=()=>pick(id,'direct')
  key.oninput=selection
  key.onkeydown=e=>{if(e.key==='Enter')$('connect').click()}
  $('portal').onclick=async()=>{
    const status=await ai.portal(id)
    if(status.error)$('authError').textContent=error(status.error)
  }
  $('closeWelcome').onclick=close
  dialog.oncancel=e=>{e.preventDefault();close()}
  $('abort').onclick=cancel
  $('manage').onclick=$('privacy').onclick=open
  live.onchange=()=>{
    reset()
    if(live.checked&&!agreed())live.checked=false
    localStorage.setItem('live',String(live.checked))
    paint()
  }
  function update(status:Status){
    if(status.error){
      $('authError').textContent=error(status.error)
      return
    }
    account=status.account
    cloud=status.cloud??cloud
    live.checked=false
    live.onchange?.(new Event('change'))
    close()
    toast(account?t('toast.connected',{name:names[account.id]}):t('toast.local'))
  }
  $('offline').onclick=async()=>{if(account)update(await ai.disconnect());else close()}
  $('connect').onclick=async()=>{
    const attempt=++loginId
    authenticating=true
    $('waitText').textContent=t(via==='direct'||account?.via==='router'?'welcome.checking':'welcome.browserWait')
    $('authError').textContent=''
    const credential=key.value.trim()
    key.value=''
    selection()
    const result=await ai.connect(id,via,via==='direct'?credential:undefined)
    if(attempt!==loginId)return
    authenticating=false
    selection()
    update(result)
  }
  void ai.status().then(status=>{
    account=status.account
    cloud=!!status.cloud
    live.checked=service() && localStorage.getItem('live')==='true' && (!!account||localStorage.getItem('cloudConsent')==='true')
    paint()
    // With MovaFlip AI built in there is nothing to set up on first launch.
    if(status.unreadable || (!account&&!cloud&&!localStorage.getItem('welcomeDone'))) open()
    if(status.unreadable)$('authError').textContent=t('err.storage')
  })

  function fragment(task:Task,auto:boolean){
    const text=input.value
    let start=input.selectionStart,end=input.selectionEnd
    const tip=getTip()
    if(task==='check'&&start===end&&tip && (!auto|| (tip.start<=start && tip.end>=start-80))){
      start=tip.start
      end=tip.end
      const job:Job={task:'layout',auto,language:locale,text:tip.original,options:tip.alternatives.map(t=>t.text),
        before:text.slice(Math.max(0,start-80),start).split('\n').at(-1),
        after:text.slice(end,end+80).split('\n')[0]}
      return {job,start,end}
    }
    if(task==='translate'){
      if(start===end){start=0;end=text.length}
      const part=text.slice(start,end)
      const lead=part.length-part.trimStart().length
      const job:Job={task,auto,language:locale,text:part.trim(),target:to.value}
      return {job,start:start+lead,end:start+lead+job.text.length}
    }
    if(start===end){
      const left=text.slice(0,start).replace(/[.!?]\s*$/u,'')
      start=Math.max(left.lastIndexOf('\n'),left.lastIndexOf('. '),left.lastIndexOf('? '),left.lastIndexOf('! '))+1
      const rest=text.slice(end).match(/^[^\n.!?]*[.!?]?/u)?.[0]??''
      if(!/[.!?]\s*$/u.test(text.slice(0,end)))end+=rest.length
    }
    const part=text.slice(start,end)
    start+=part.length-part.trimStart().length
    const job:Job={task,auto,language:locale,text:part.trim()}
    return {job,start,end:start+job.text.length}
  }
  async function ask(task:Task,auto=false){
    reset()
    if(!service()||dialog.open||$('editor').hidden)return
    const {job,start,end}=fragment(task,auto)
    if(!job.text || job.text.length>(task==='translate'?4000:320)){
      if(!auto)toast(t('err.input'))
      return
    }
    if(auto && job.task!=='layout' && (job.text.length>160||job.text.split(/\s+/).length<3))return
    if(!auto&&!agreed())return
    const snapshot=input.value
    const seq=revision
    const name=serviceName()
    const view=$('response')
    $('use').hidden=true
    $('replyTitle').textContent=t('reply.thinking',{name})
    view.hidden=auto
    busy=true
    const answer=await ai.ask(job)
    if(seq!==revision||input.value!==snapshot)return
    busy=false
    if(answer.error){
      view.hidden=true
      if(!auto)toast(error(answer.error))
      else if(['auth','limit','credit','model'].includes(answer.error)){
        live.checked=false
        live.onchange?.(new Event('change'))
        toast(t('toast.liveOff',{error:error(answer.error)}))
      }
      return
    }
    const result=answer.result
    if(!result){
      view.hidden=true
      if(!auto)toast(t('toast.fine'))
      return
    }
    if(job.task==='layout'&&auto&&result.text===getTip()?.replacement)return
    view.hidden=false
    $('replyTitle').textContent=name+' · '+t(`reply.${job.task}`)
    $('replyText').textContent=result.text
    $('reason').textContent=result.reason
    $('use').hidden=false
    view.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
    $('use').onclick=()=>{
      if(seq!==revision||input.value!==snapshot)return reset()
      change(snapshot.slice(0,start)+result.text+snapshot.slice(end),start+result.text.length)
    }
  }
  $('ask').onclick=()=>void ask('check')
  $('shorten').onclick=()=>void ask('shorten')
  $('soften').onclick=()=>void ask('soften')
  const to=$<HTMLSelectElement>('translateTo')
  for(const [code,name] of Object.entries(targets))to.add(new Option(name,code))
  to.value=target(input.value,localStorage.getItem('translateTo'),locale)
  to.onchange=()=>{localStorage.setItem('translateTo',to.value);paint();void ask('translate')}
  localStorage.setItem('translateTo',to.value)
  $('translate').onclick=()=>void ask('translate')
  $('dismiss').onclick=reset
  input.addEventListener('input',event=>{
    const edit=event as InputEvent
    reset()
    if(!live.checked||edit.isComposing||edit.inputType!=='insertText'||!input.value.trim())return
    timer=window.setTimeout(()=>{if(document.hasFocus()&&input===document.activeElement &&
      input.selectionStart===input.selectionEnd)void ask('check',true)},1500)
  })
  return reset
}
