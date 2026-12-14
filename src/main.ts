import '@fontsource-variable/inter/index.css'
import '@fontsource/playfair-display/latin-700.css'
import './style.css'
import {createIcons,createElement,ShieldCheck,Languages,ChevronDown,Undo2,Redo2,Trash2,Clipboard,Copy,Sparkles,ArrowRight,X,ExternalLink} from 'lucide'
import {installAssistant,type Assistant} from './assistant.ts'
import {analyzeText,type Language,type Target,type Suggestion} from './engine.ts'
import {boundary,choose,follow,pending} from './editing.ts'
import {t,translate,locale,languages} from './i18n/index.ts'
import {installTour} from './tour.ts'
import {useDictionaries} from './dictionaries.ts'
import ru from './known/ru.txt?raw'
import uk from './known/uk.txt?raw'
import en from './known/en.txt?raw'
import ruFull from './lexicon/ru.txt?raw'
import ukFull from './lexicon/uk.txt?raw'
import enFull from './lexicon/en.txt?raw'

// Every form of every word, so a rarer form such as «запусти» is recognised.
useDictionaries({ru: ruFull, uk: ukFull, en: enFull}, {ru, uk, en})

declare global {
  interface Window {
    movaflip?: {
      ai:Assistant
      key: string, enable: (on:boolean)=>Promise<boolean>,
      receive:(callback:(text:string)=>void)=>void,
      system?: ()=>Promise<{everywhere:boolean,typing:boolean,double?:boolean,trusted:boolean,login:boolean,mac:boolean}|null>,
      double?: (on:boolean,ask?:boolean)=>Promise<boolean>,
      onDouble?: (callback:(on:boolean)=>void)=>void,
      doubleAI?: (mode:'ask'|'on'|'off')=>Promise<string>,
      onDoubleAI?: (callback:(mode:'ask'|'on'|'off')=>void)=>void,
      typing?: (on:boolean,ask?:boolean)=>Promise<boolean>,
      onTyping?: (callback:(on:boolean)=>void)=>void,
      login?: (on:boolean)=>Promise<boolean>,
      access?: ()=>Promise<boolean>,
      locale?: (code:string)=>Promise<void>,
      license?: (action:'status'|'activate'|'remove'|'buy',value?:string)=>Promise<License|null>,
      exclude?: (list:string[])=>Promise<boolean>,
      update?: (action:'state'|'check'|'install'|'open'|'auto',value?:boolean)=>Promise<Update|null>,
      onUpdate?: (callback:(state:Update)=>void)=>void
    }
  }
}
type Update = {status:string,current:string,version?:string,progress?:number,error?:string|null}
type License = {state:string,pro:boolean,name?:string,expires?:number|null,days?:number,buy?:string,error?:string}
translate()
const $ = <T extends HTMLElement=HTMLElement>(selector:string) => document.querySelector<T>(selector)!
const button = (id:string)=>$<HTMLButtonElement>('#'+id)
const check = (id:string)=>$<HTMLInputElement>('#'+id)
const input = $('textarea') as HTMLTextAreaElement
const mirror = $('#mirror')
const writing = $('.writing')
const bubble = $('#advice')
const menu = $('#menu')
const settings = localStorage
const ignored = new Set<string>(JSON.parse(settings.getItem('ignored') || '[]'))
const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'
let target:Target='auto'
let prefer=(['uk','en','ru'].includes(settings.getItem('prefer')??'') ? settings.getItem('prefer') : 'uk') as Language
let tip:Suggestion|undefined
// Unambiguous suggestions that "Виправити все" may apply together.
let certain:Suggestion[]=[]
const skipped = new Map<number,string>()
let toastTimer:number
let showingDemo = true
let clearAI: (()=>void)|undefined
// True while letters are arriving at the caret; cleared when the caret moves.
let typing=false
// The last automatic correction, so that undoing it is understood as "keep my word".
let corrected:{value:string,start:number,original:string}|undefined
function toast(message:string) {
  const el=$('#toast')
  el.textContent=message
  el.hidden=false
  clearTimeout(toastTimer)
  toastTimer=window.setTimeout(()=>el.hidden=true,2600)
}

const pages = {
  editor:[t('nav.editor'),''],
  dictionary:[t('nav.dictionary'),t('page.dictionary.subtitle')],
  settings:[t('nav.settings'),t('page.settings.subtitle')]
}
function navigate(page:keyof typeof pages) {
  clearAI?.()
  for (const key of Object.keys(pages)) {
    $('#'+key).hidden=key!==page
    const tab=$('[data-page="'+key+'"]')
    tab.classList.toggle('selected',key===page)
    tab.setAttribute('aria-current',key===page?'page':'false')
  }
  $('h1').textContent=pages[page][0]
  $('#subtitle').textContent=pages[page][1]
  $('.heading').classList.toggle('quiet',page==='editor')
  document.title='MovaFlip · '+pages[page][0]
  if(page==='editor')place()
}
document.querySelectorAll<HTMLButtonElement>('[data-page]').forEach(el=>el.onclick=()=>navigate(el.dataset.page as keyof typeof pages))
const about=$<HTMLDialogElement>('dialog')
$('#privacy').onclick=()=>about.showModal()
$('dialog button').onclick=()=>about.close()
about.onclick=e=>{if(e.target===about)about.close()}

// Everything the person sees depends on one pass over the text. It runs
// synchronously on input so marks never lag behind the letters; analysis is
// cached per line, so a keystroke only re-reads the line it changed.
const analyse=(text:string)=>analyzeText(text,target,ignored,prefer)
function draw() {
  clearAI?.()
  const value=input.value
  const caret=input.selectionEnd
  let tips=analyse(value)
  // The word under the caret waits; words before it in the same phrase do not.
  const open=pending(value,caret,typing) ? tips.find(t=>t.end===caret) : undefined
  if(open) {
    const word=value.slice(0,caret).search(/\S+$/u)
    tips=tips.filter(t=>t!==open)
    if(open.start<word) tips.push(...analyse(value.slice(0,word)).filter(t=>t.start>=open.start))
    tips.sort((a,b)=>a.start-b.start)
  }
  tips=tips.filter(t=>skipped.get(t.start)!==t.original)
  const previous=tip
  tip=choose(tips,caret)
  certain=tips.filter(t=>t.alternatives.length===1)
  button('all').hidden=certain.length<2
  button('all').textContent=t('tip.all',{n:certain.length})

  paint(value,tips)
  mirror.scrollTop=input.scrollTop

  const pairs=value.match(/[\uD800-\uDBFF]/g)?.length ?? 0
  $('#count').textContent=t('count',{n:value.length-pairs})
  button('clear').disabled=button('copy').disabled=!value
  button('undo').disabled=!past.length
  button('redo').disabled=!future.length

  const same=previous && tip && previous.original===tip.original && previous.replacement===tip.replacement &&
    previous.alternatives.length===tip.alternatives.length
  if(!same) {
    $('#correct').textContent=tip?.replacement??''
    $('#direction').textContent=tip?tip.to.toUpperCase():''
    const alternatives=$('#alternatives')
    alternatives.replaceChildren()
    for (const item of tip?.alternatives.slice(1) ?? []) {
      const choice=document.createElement('button')
      choice.className='choice'
      const lang=document.createElement('small')
      lang.textContent=item.to.toUpperCase()
      choice.append(item.text,lang)
      choice.title=t('tip.alternative',{text:item.text})
      choice.onclick=()=>apply(item.text)
      alternatives.append(choice)
    }
    $('#announce').textContent=tip?t('tip.announce',{from:tip.original,to:tip.replacement}):''
    bubble.classList.remove('enter')
  }
  place()
}

// The mirror under the textarea holds one block per line. Only lines whose
// text or marks changed are rebuilt, so the browser re-lays out one paragraph
// per keystroke instead of the whole document.
const painted:string[]=[]
function paint(value:string,tips:Suggestion[]) {
  const lines=value.split('\n')
  let offset=0, k=0
  lines.forEach((line,i)=>{
    const end=offset+line.length
    const own:Suggestion[]=[]
    while(k<tips.length && tips[k].start<=end) own.push(tips[k++])
    const sign=line+'\u0001'+own.map(t=>(t.start-offset)+'-'+(t.end-offset)+(t===tip?'*':'')).join(',')
    let block=mirror.children[i] as HTMLElement|undefined
    if(!block) mirror.append(block=document.createElement('div'))
    if(painted[i]!==sign) {
      painted[i]=sign
      const parts=document.createDocumentFragment()
      let pos=offset
      for(const item of own) {
        const mark=document.createElement('mark')
        mark.textContent=item.original
        if(item===tip)mark.className='current'
        parts.append(value.slice(pos,item.start),mark)
        pos=item.end
      }
      parts.append(value.slice(pos,end)||'\u200b')
      block.replaceChildren(parts)
    }
    offset=end+1
  })
  while(mirror.children.length>lines.length) mirror.lastElementChild!.remove()
  painted.length=lines.length
}

// The suggestion floats under its word, like the macOS correction bubble.
// Reading layout is deferred to the next frame, once per frame at most.
let frame=0
function place() {
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{
    const mark=mirror.querySelector<HTMLElement>('mark.current')
    const rects=mark?.getClientRects()
    if(!tip || !rects?.length || $('#editor').hidden) return bubble.classList.add('clean')
    const box=writing.getBoundingClientRect()
    const first=rects[0], last=rects[rects.length-1]
    if(last.bottom<box.top+4 || first.top>box.bottom-4) return bubble.classList.add('clean')
    const showing=!bubble.classList.contains('clean')
    bubble.classList.remove('clean')
    const width=bubble.offsetWidth, height=bubble.offsetHeight
    const x=Math.max(-14,Math.min(last.left-box.left-10, box.width-width+14))
    let y=last.bottom-box.top+8
    if(y+height>box.height+48) y=first.top-box.top-height-8
    bubble.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px)`
    if(!showing || !bubble.classList.contains('enter')) {
      bubble.classList.remove('enter')
      void bubble.offsetWidth
      bubble.classList.add('enter')
    }
  })
}
new ResizeObserver(()=>place()).observe(writing)

type Frame={value:string, start:number,end:number}
const past:Frame[]=[], future:Frame[]=[]
const snapshot=():Frame=>({value:input.value,start:input.selectionStart,end:input.selectionEnd})
input.value=t('editor.demo')
let current=snapshot()
function remember(state:Frame) {
  if(past.at(-1)?.value!==state.value) past.push(state)
  if(past.length>80)past.shift()
  future.length=0
}
function restore(frame:Frame) {
  follow(skipped,input.value,frame.value)
  input.value=frame.value
  input.focus({preventScroll:true})
  input.setSelectionRange(frame.start,frame.end)
  typing=false
  showingDemo=false
  current=snapshot()
  draw()
}
function change(value:string, pos=value.length) {
  if(value.length>input.maxLength) return toast(t('toast.tooLong'))
  remember(snapshot())
  restore({value,start:pos,end:pos})
}
function travel(back:boolean) {
  const state=(back?past:future).pop()
  if (!state) return
  const undone=back && corrected?.value===input.value ? corrected : undefined
  ;(back?future:past).push(snapshot())
  restore(state)
  corrected=undefined
  if(undone && state.value.startsWith(undone.original,undone.start)) {
    skipped.set(undone.start,undone.original)
    draw()
  }
}
function apply(replacement=tip?.replacement) {
  if(!tip || !replacement)return
  const {start,end}=tip
  const pos=input.selectionStart
  const caret=pos<=start?pos:pos>=end?pos+replacement.length-(end-start):start+replacement.length
  change(input.value.slice(0,start)+replacement+input.value.slice(end),caret)
}
let composing=false
input.addEventListener('compositionstart',()=>composing=true)
input.addEventListener('compositionend',()=>{composing=false;draw()})
const last={kind:'',at:0,space:false}
input.onbeforeinput=e=>{
  if(e.inputType==='historyUndo'||e.inputType==='historyRedo'){
    e.preventDefault()
    travel(e.inputType==='historyUndo')
  } else current=snapshot()
}
input.oninput=e=>{
  const event=e as InputEvent
  if(input.value!==current.value) {
    if(boundary(event.inputType,event.data,last,performance.now()) || !past.length) remember(current)
    else future.length=0
    follow(skipped,current.value,input.value)
  }
  showingDemo=false
  typing=event.inputType==='insertText' || event.inputType==='insertCompositionText'
  current=snapshot()
  if(composing||event.isComposing)return
  if(check('automatic').checked && event.inputType==='insertText' && event.data===' ' &&
    input.selectionStart===input.value.length) {
    const word=analyse(input.value).find(t=>t.safe && skipped.get(t.start)!==t.original &&
      t.end===input.selectionStart-1)
    if(word) {
      tip=word
      apply()
      corrected={value:input.value,start:word.start,original:word.original}
      toast(t('toast.fixed',{from:word.original,to:word.replacement,mod}))
      return
    }
  }
  draw()
}
input.onscroll=()=>{mirror.scrollTop=input.scrollTop;place()}
// Moving the caret means the word is finished: judge it now.
const settle=()=>{if(typing){typing=false;last.kind='';draw()}}
input.addEventListener('pointerup',settle)
input.addEventListener('keyup',e=>{if(/^(Arrow|Home|End|Page)/.test(e.key))settle()})
input.onkeydown=e=>{
  if(composing||e.isComposing)return
  if((e.metaKey||e.ctrlKey)&&!e.altKey&&(e.code==='KeyZ'||e.code==='KeyY')) {
    e.preventDefault()
    travel(!e.shiftKey&&e.code==='KeyZ')
  } else if(e.key==='Tab' && !e.shiftKey && !e.ctrlKey && !e.metaKey && tip) {
    e.preventDefault()
    apply()
  } else if(e.key==='Escape'&&tip)button('skip').click()
}
// Buttons in the bubble must not take focus from the text.
bubble.addEventListener('pointerdown',e=>e.preventDefault())
$('#apply').onclick=()=>apply()
$('#all').onclick=()=>{
  if(certain.length<2)return
  let value=input.value
  for(const t of [...certain].reverse()) value=value.slice(0,t.start)+t.replacement+value.slice(t.end)
  const n=certain.length
  change(value,input.selectionStart+value.length-input.value.length)
  toast(t('toast.fixedAll',{n,mod}))
}
$('#skip').onclick=()=>{if(tip)skipped.set(tip.start,tip.original);draw();input.focus()}
$('#undo').onclick=()=>travel(true)
$('#redo').onclick=()=>travel(false)
$('#clear').onclick=()=>change('')
$('#copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(input.value);toast(t('toast.copied'))}
  catch{toast(t('toast.noClipboard'))}
}
$('#paste').onclick=async()=>{
  try{
    const text=await navigator.clipboard.readText()
    if(!text)return toast(t('toast.emptyClipboard'))
    if(showingDemo) change(text)
    else change(input.value.slice(0,input.selectionStart)+text+input.value.slice(input.selectionEnd),input.selectionStart+text.length)
  }catch{toast(t('toast.pasteHint'))}
}
document.querySelectorAll<HTMLButtonElement>('[data-sample]').forEach(el=>el.onclick=()=>{change(el.dataset.sample!);showingDemo=true})
function setMenu(open:boolean){
  menu.hidden=!open
  $('#target').setAttribute('aria-expanded',String(open))
}
$('#target').onclick=()=>setMenu(menu.hidden)
document.addEventListener('click',e=>{if(!(e.target as Element).closest('.picker'))setMenu(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')setMenu(false)})
document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach(el=>{
  el.classList.toggle('chosen',el.dataset.lang===target)
  el.onclick=()=>{
    target=el.dataset.lang as Target
    $('#target span').textContent=el.textContent
    menu.querySelector('.chosen')?.classList.remove('chosen')
    el.classList.add('chosen')
    setMenu(false)
    skipped.clear()
    draw()
  }
})

function entries(){
  const area=$('#entries')
  area.replaceChildren()
  for(const word of [...ignored].sort()){
    const item=document.createElement('button')
    item.append(word,createElement(X))
    item.title=t('dict.remove')
    item.onclick=()=>{ignored.delete(word);saveDictionary()}
    area.append(item)
  }
  if(!ignored.size){
    const empty=document.createElement('span')
    empty.className='empty'
    empty.textContent=t('dict.empty')
    area.append(empty)
  }
}
function saveDictionary(){
  settings.setItem('ignored',JSON.stringify([...ignored]))
  entries()
  draw()
}
$('form').onsubmit=e=>{
  e.preventDefault()
  const word=check('exception').value.trim().toLowerCase()
  if(!word||/\s/.test(word))return toast(t('dict.one'))
  ignored.add(word)
  check('exception').value=''
  saveDictionary()
}

// Settings
$('#automaticNote').textContent=t('set.automatic.note',{mod})
for(const key of ['automatic','highlight']){
  const control=check(key)
  control.checked=(settings.getItem(key)??String(key==='highlight'))==='true'
  control.onchange=()=>{settings.setItem(key,String(control.checked));paintHighlight();draw()}
}
function paintHighlight(){mirror.classList.toggle('plain',!check('highlight').checked)}
paintHighlight()
const segments=document.querySelectorAll<HTMLButtonElement>('[data-prefer]')
function paintPrefer(){segments.forEach(el=>el.setAttribute('aria-checked',String(el.dataset.prefer===prefer)))}
segments.forEach(el=>el.onclick=()=>{
  prefer=el.dataset.prefer as Language
  settings.setItem('prefer',prefer)
  paintPrefer()
  draw()
})
$('#prefer').onkeydown=e=>{
  const list=[...segments], i=list.findIndex(el=>el.dataset.prefer===prefer)
  const step=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0
  if(!step)return
  e.preventDefault()
  const next=list[(i+step+list.length)%list.length]
  next.click()
  next.focus()
}
paintPrefer()

const native=window.movaflip
$('#appsGroup').hidden=!native
if(native) {
  $('#aiGroup').hidden=false
  // First run: the introduction comes first, the AI dialog only on request.
  const tour=installTour({key:native.key,connect:()=>button('manage').click()})
  if(tour.first)localStorage.setItem('welcomeDone','true')
  $('#tourRow').hidden=false
  button('showTour').onclick=()=>tour.open()
  clearAI=installAssistant(native.ai,input,()=>tip,change,toast)
  if(tour.first)tour.open()
  const shortcut=check('shortcut')
  $('#shortcutInfo').textContent=t('set.shortcut.note',{key:native.key})
  const setShortcut=async(on:boolean)=>{
    const ok=await native.enable(on)
    shortcut.checked=ok&&on
    if(!ok)toast(t('toast.shortcutFail'))
    settings.setItem('shortcut',String(shortcut.checked))
  }
  shortcut.onchange=()=>void setShortcut(shortcut.checked)
  // Installed MovaFlip works in other applications from the start; switching
  // it off is remembered.
  if(settings.getItem('shortcut')!=='false')void setShortcut(true)
  void native.system?.().then(system=>{
    if(!system)return
    document.documentElement.dataset.everywhere=String(system.everywhere)
    window.dispatchEvent(new Event('movaflip:system'))
    if(system.everywhere){
      $('#shortcutTitle').textContent=t('set.everywhere')
      $('#shortcutInfo').textContent=t('set.everywhere.note',{key:native.key})
    }
    const access=$('#accessRow')
    access.hidden=!system.everywhere||system.trusted
    button('access').onclick=async()=>{access.hidden=await native.access!()}
    window.addEventListener('focus',()=>void native.system!().then(s=>{if(s)access.hidden=!s.everywhere||s.trusted}))
    // Double Ctrl: local spelling fix, on from the start. A Mac asks for
    // access only when the person switches it on themselves.
    const double=check('double')
    $('#doubleRow').hidden=!system.double
    const setDouble=async(on:boolean,ask=true)=>{
      const ok=await native.double!(on,ask)
      double.checked=on&&ok
      if(ask||double.checked)settings.setItem('double',String(double.checked))
    }
    double.onchange=()=>void setDouble(double.checked)
    // Through AI: asked once in the card, or switched here.
    const ai=check('doubleAI'),aiRow=$('#doubleAIRow')
    const mode=settings.getItem('doubleAI')
    ai.checked=mode==='on'
    void native.doubleAI?.(mode==='on'||mode==='off'?mode:'ask')
    ai.onchange=()=>{settings.setItem('doubleAI',ai.checked?'on':'off');void native.doubleAI?.(ai.checked?'on':'off')}
    native.onDoubleAI?.(m=>{settings.setItem('doubleAI',m);ai.checked=m==='on'})
    aiRow.hidden=!system.double
    native.onDouble?.(on=>{double.checked=on;settings.setItem('double',String(on))})
    if(system.double&&settings.getItem('double')!=='false')void setDouble(true,false)
    // Correction while typing: on by default, off with one switch. At start
    // it doesn't ask the system for access (Mac), and a refusal there isn't
    // remembered as "off".
    const typing=check('typing')
    $('#typingRow').hidden=!system.typing
    const setTyping=async(on:boolean,ask=true)=>{
      const ok=await native.typing!(on,ask)
      typing.checked=on&&ok
      if(ask||typing.checked)settings.setItem('typing',String(typing.checked))
    }
    typing.onchange=()=>{void setTyping(typing.checked);exclusions.hidden=!typing.checked||system.mac}
    // Per-program exclusions (Windows reports the program in front).
    const exclusions=$('#excludeRow'),field=check('exclude')
    field.value=settings.getItem('excludedApps')??''
    const sendList=()=>void native.exclude?.(field.value.split(/[,;\s]+/).filter(Boolean))
    field.onchange=()=>{settings.setItem('excludedApps',field.value);sendList()}
    sendList()
    native.onTyping?.(on=>{typing.checked=on;settings.setItem('typing',String(on));exclusions.hidden=!on||system.mac})
    if(system.typing&&settings.getItem('typing')!=='false')void setTyping(true,false).then(()=>{exclusions.hidden=!typing.checked||system.mac})
    const login=check('login')
    $('#loginRow').hidden=false
    $('#loginInfo').textContent=t(system.mac?'set.login.mac':'set.login.win')
    login.checked=system.login
    login.onchange=async()=>{login.checked=await native.login!(login.checked)}
  })
  // Licence: open beta until the owner publishes a signing key.
  if(native.license){
    const form=$<HTMLFormElement>('#licForm'),field=$<HTMLInputElement>('#licKey')
    const show=(l:License|null)=>{
      if(!l)return
      $('#licenseGroup').hidden=false
      const paid=['pro','gift','owner'].includes(l.state)
      const name=l.name?l.name+' · ':''
      $('#licState').textContent=t(({beta:'lic.beta',trial:'lic.trial',free:'lic.free',expired:'lic.expired',pro:'lic.pro',gift:'lic.gift',owner:'lic.owner'} as const)[l.state as 'beta']??'lic.free')
      $('#licNote').textContent=l.state==='beta'?t('lic.beta.note'):l.state==='trial'?t('lic.trial.note',{n:l.days??0}):
        l.state==='expired'?t('lic.expired.note'):paid?(l.expires?t('lic.until',{name,date:new Date(l.expires).toLocaleDateString(locale)}):t('lic.forever',{name})):t('lic.free.note')
      form.hidden=l.state==='beta'||paid
      $('#licRemoveRow').hidden=!paid
      $('#licBuy').hidden=!l.buy||paid
      window.dispatchEvent(new Event('movaflip:license'))
    }
    form.onsubmit=async e=>{
      e.preventDefault()
      if(!field.value.trim())return
      button('licActivate').disabled=true
      const l=await native.license!('activate',field.value)
      button('licActivate').disabled=false
      if(l?.error)return toast(t(('lic.err.'+(['format','signature','device','expired','devices','unknown','revoked','network'].includes(l.error)?l.error:'server')) as 'lic.err.server'))
      field.value=''
      show(l)
      toast(t('lic.done'))
    }
    button('licRemove').onclick=async()=>show(await native.license!('remove'))
    button('licBuy').onclick=async()=>show(await native.license!('buy'))
    void native.license('status').then(show)
  }
  // Updates: quiet by default; the settings show where things stand.
  if(native.update){
    const auto=check('upAuto'),action=button('upAction')
    const show=(u:Update|null)=>{
      if(!u)return
      $('#updateGroup').hidden=false
      $('#upVersion').textContent=t('up.version',{version:u.current})
      const key=u.status==='error'&&u.error==='verify'?'up.verify':('up.'+u.status) as 'up.latest'
      $('#upState').textContent=t(key,{version:u.version??'',progress:u.progress??0})
      const next=u.status==='ready'?'restart':u.status==='available'?'download':'check'
      action.textContent=t(('up.'+next) as 'up.check')
      action.classList.toggle('primary',next!=='check')
      action.disabled=['checking','downloading','installing','unsupported'].includes(u.status)
      action.onclick=async()=>show(await native.update!(next==='restart'?'install':next==='download'?'open':'check'))
    }
    auto.checked=settings.getItem('autoUpdate')!=='false'
    auto.onchange=async()=>{settings.setItem('autoUpdate',String(auto.checked));show(await native.update!('auto',auto.checked))}
    native.onUpdate?.(show)
    void native.update('auto',auto.checked).then(show)
  }
  native.receive(text=>{
    navigate('editor')
    if(!text)return toast(t('toast.emptyClipboard'))
    change(text)
  })
}
// Interface language: applies on reload, the tray follows through the bridge.
const uiLanguage=document.querySelector<HTMLSelectElement>('#uiLanguage')!
for(const [code,name] of Object.entries(languages))uiLanguage.add(new Option(name,code))
uiLanguage.value=locale
uiLanguage.onchange=()=>{
  localStorage.setItem('locale',uiLanguage.value)
  void native?.locale?.(uiLanguage.value)
  location.reload()
}
void native?.locale?.(locale)
entries()
draw()
createIcons({icons:{ShieldCheck,Languages,ChevronDown,Undo2,Redo2,Trash2,Clipboard,Copy,Sparkles,ArrowRight,X,ExternalLink}})
