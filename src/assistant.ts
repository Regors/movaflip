import type {Suggestion} from './engine.ts'
import './assistant.css'
import openai from '../assets/openai.svg'
import claude from '../assets/claude.svg'
import gemini from '../assets/googlegemini.svg'
import mark from '../assets/logo.svg'

type Provider = 'openai'|'claude'|'gemini'
type Via = 'router'|'direct'
type Account = {id:Provider,via:Via}
type Status = {account:Account|null,unreadable?:boolean,error?:string}
type Task = 'layout'|'check'|'shorten'|'soften'
type Job = {task:Task,text:string,auto:boolean,options?:string[],before?:string,after?:string}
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
const errors:Record<string,string>={
  storage:'Системное хранилище ключей недоступно. Проверьте доступ к нему и повторите попытку.',
  network:'Нет ответа от сервиса. Проверьте подключение и попробуйте снова.',
  model:'Модель недоступна. Попробуйте другой вариант.',
  auth:'Проверьте ключ или повторите вход в браузере.',
  cancelled:'Вход отменён или время ожидания истекло.',
  service:'Сервис временно недоступен.',
  credit:'Недостаточно средств на балансе сервиса.',
  limit:'Лимит запросов исчерпан. Повторите позже.',
  format:'Не удалось прочитать ответ. Текст остался без изменений.',
  input:'Для проверки выделите фрагмент до 320 символов.'
}
const $ = <T extends HTMLElement=HTMLButtonElement>(id:string)=>document.getElementById(id) as T

export function installAssistant(ai:Assistant,input:HTMLTextAreaElement,getTip:()=>Suggestion|undefined,
  change:(text:string,pos:number)=>void,toast:(message:string)=>void) {
  const dialog=$<HTMLDialogElement>('welcome')
  const key=$<HTMLInputElement>('apiKey')
  const live=$<HTMLInputElement>('live')
  const choices=document.querySelectorAll<HTMLButtonElement>('[data-model]')
  let account:Account|null=null
  let id:Provider='openai',via:Via='router'
  let authenticating=false,loginId=0,revision=0,timer=0,busy=false
  const error=(code:string)=>errors[code]??errors.network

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
  function paint(){
    const name=account?names[account.id]:'ИИ-помощник'
    $('accountRow').hidden=false
    $('autoRow').hidden=!account
    $('accountTitle').textContent=name
    $<HTMLImageElement>('accountLogo').src=account?logos[account.id]:mark
    $<HTMLImageElement>('replyLogo').src=account?logos[account.id]:mark
    $('accountLogo').classList.toggle('glyph',!!account)
    $('accountInfo').textContent=account?(account.via==='router'?'Через OpenRouter':'Через API')+' · '+(live.checked?'После паузы':'По запросу'):'Облачные подсказки отключены'
    $('manage').textContent=account?'Изменить':'Подключить'
    $('aiActions').hidden=!account
    $('count').hidden=!!account
    $('privacy').lastElementChild!.textContent=account?name+(live.checked?' · советы':' · по запросу'):'Всё локально'
    $('privacy').classList.toggle('connected',!!account)
    $('privacy').title=account?'Настроить ИИ':'Выбрать ИИ-помощника'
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
    $('disclosure').textContent=(router
      ?'Вход через OpenRouter. Сервис передаёт запросы модели '+names[id]+'. '
      :'Запросы идут напрямую в '+names[id]+'. Ключ шифруется на устройстве. ')+
      'Оплата API отдельно от подписок на чаты. Фрагменты отправляются по вашей команде.'
    $('connectLabel').textContent=reuse?'Выбрать '+names[id]:router?'Войти через OpenRouter':'Проверить и подключить'
    $('connect').classList.toggle('browserLogin',router&&!reuse)
    $('connect').disabled=!!(reuse && account?.id===id) || (!router && !key.value.trim())
    $('connection').hidden=authenticating
    $('waiting').hidden=!authenticating
    $('offline').hidden=authenticating
    $('offline').textContent=account?'Отключить и удалить ключ с устройства':'Продолжить без облака'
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
    localStorage.setItem('live',String(live.checked))
    paint()
  }
  function update(status:Status){
    if(status.error){
      $('authError').textContent=error(status.error)
      return
    }
    account=status.account
    live.checked=false
    live.onchange?.(new Event('change'))
    close()
    toast(account?'Подключено · '+names[account.id]+' · По запросу':'Включена локальная проверка')
  }
  $('offline').onclick=async()=>{if(account)update(await ai.disconnect());else close()}
  $('connect').onclick=async()=>{
    const attempt=++loginId
    authenticating=true
    $('waitText').textContent=via==='direct'||account?.via==='router'?'Проверяем доступ…':'Завершите вход в открывшемся браузере'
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
    live.checked=!!account && localStorage.getItem('live')==='true'
    paint()
    if(status.unreadable || (!account&&!localStorage.getItem('welcomeDone'))) open()
    if(status.unreadable)$('authError').textContent=errors.storage
  })

  function fragment(task:Task,auto:boolean){
    const text=input.value
    let start=input.selectionStart,end=input.selectionEnd
    const tip=getTip()
    if(task==='check'&&start===end&&tip && (!auto|| (tip.start<=start && tip.end>=start-80))){
      start=tip.start
      end=tip.end
      const job:Job={task:'layout',auto,text:tip.original,options:tip.alternatives.map(t=>t.text),
        before:text.slice(Math.max(0,start-80),start).split('\n').at(-1),
        after:text.slice(end,end+80).split('\n')[0]}
      return {job,start,end}
    }
    if(start===end){
      const left=text.slice(0,start).replace(/[.!?]\s*$/u,'')
      start=Math.max(left.lastIndexOf('\n'),left.lastIndexOf('. '),left.lastIndexOf('? '),left.lastIndexOf('! '))+1
      const rest=text.slice(end).match(/^[^\n.!?]*[.!?]?/u)?.[0]??''
      if(!/[.!?]\s*$/u.test(text.slice(0,end)))end+=rest.length
    }
    const part=text.slice(start,end)
    start+=part.length-part.trimStart().length
    const job:Job={task,auto,text:part.trim()}
    return {job,start,end:start+job.text.length}
  }
  async function ask(task:Task,auto=false){
    reset()
    if(!account||dialog.open||$('editor').hidden)return
    const {job,start,end}=fragment(task,auto)
    if(!job.text || job.text.length>320){
      if(!auto)toast(errors.input)
      return
    }
    if(auto && job.task!=='layout' && (job.text.length>160||job.text.split(/\s+/).length<3))return
    const snapshot=input.value
    const seq=revision
    const name=names[account.id]
    const view=$('response')
    $('use').hidden=true
    $('replyTitle').textContent=name+' проверяет фрагмент…'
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
        toast(error(answer.error)+' Автосоветы отключены.')
      }
      return
    }
    const result=answer.result
    if(!result){
      view.hidden=true
      if(!auto)toast('Можно оставить как есть')
      return
    }
    if(job.task==='layout'&&auto&&result.text===getTip()?.replacement)return
    view.hidden=false
    $('replyTitle').textContent=name+' · '+({layout:'По контексту',check:'Проверка',shorten:'Короче',soften:'Мягче'}[job.task])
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
