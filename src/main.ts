import '@fontsource-variable/inter/index.css'
import '@fontsource/playfair-display/latin-700.css'
import './style.css'
import {createIcons,createElement,ShieldCheck,Languages,ChevronDown,Undo2,Redo2,Trash2,Clipboard,Copy,Sparkles,ArrowRight,X,ExternalLink} from 'lucide'
import {installAssistant,type Assistant} from './assistant.ts'
import {analyze,type Target,type Suggestion} from './engine.ts'
import {boundary,choose,follow,pending} from './editing.ts'

declare global {
  interface Window {
    movakey?: {
      ai:Assistant
      key: string, enable: (on:boolean)=>Promise<boolean>,
      receive:(callback:(text:string)=>void)=>void
    }
  }
}
const $ = <T extends HTMLElement=HTMLElement>(selector:string) => document.querySelector<T>(selector)!
const button = (id:string)=>$<HTMLButtonElement>('#'+id)
const check = (id:string)=>$<HTMLInputElement>('#'+id)
const input = $('textarea') as HTMLTextAreaElement
const mirror = $('#mirror')
const menu = $('#menu')
const settings = localStorage
const ignored = new Set<string>(JSON.parse(settings.getItem('ignored') || '[]'))
const initial = 'Привет! Я уже на месте.\nRfr ltkf?'
const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'
let target:Target='auto'
let tip:Suggestion|undefined
// Unambiguous suggestions that "Исправить все" may apply together.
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
  editor:['Редактор',''],
  dictionary:['Словарь','Слова, которые MovaKey оставляет как есть.'],
  settings:['Настройки','Как MovaKey помогает при наборе.']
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
  document.title='MovaKey · '+pages[page][0]
}
document.querySelectorAll<HTMLButtonElement>('[data-page]').forEach(el=>el.onclick=()=>navigate(el.dataset.page as keyof typeof pages))
const about=$<HTMLDialogElement>('dialog')
$('#privacy').onclick=()=>about.showModal()
$('dialog button').onclick=()=>about.close()
about.onclick=e=>{if(e.target===about)about.close()}

function draw() {
  clearAI?.()
  const value=input.value
  const caret=input.selectionEnd
  let tips=analyze(value,target,ignored)
  // The word under the caret waits; words before it in the same phrase do not.
  const open=pending(value,caret,typing) ? tips.find(t=>t.end===caret) : undefined
  if(open) {
    const word=value.slice(0,caret).search(/\S+$/u)
    tips=tips.filter(t=>t!==open)
    if(open.start<word) tips.push(...analyze(value.slice(0,word),target,ignored).filter(t=>t.start>=open.start))
    tips.sort((a,b)=>a.start-b.start)
  }
  tips=tips.filter(t=>skipped.get(t.start)!==t.original)
  tip=choose(tips,caret)
  certain=tips.filter(t=>t.alternatives.length===1)
  button('all').hidden=certain.length<2
  button('all').textContent='Исправить все · '+certain.length
  mirror.replaceChildren()
  let pos=0
  if(check('highlight').checked) for(const item of tips) {
    const mark=document.createElement('mark')
    mark.textContent=item.original
    mirror.append(value.slice(pos,item.start),mark)
    pos=item.end
  }
  mirror.append(value.slice(pos)+'\n')
  mirror.scrollTop=input.scrollTop
  const count=Array.from(value).length
  const form=new Intl.PluralRules('ru').select(count)
  $('#count').textContent=count+' '+(form==='one'?'символ':form==='few'?'символа':'символов')
  button('clear').disabled=button('copy').disabled=!value
  button('undo').disabled=!past.length
  button('redo').disabled=!future.length
  $('.advice').classList.toggle('clean',!tip)
  $('#note').textContent=!tip?'':tip.alternatives.length>1?'Возможно, другая раскладка — выберите вариант':
    tips.length>1?'Похоже, другая раскладка · ещё '+(tips.length-1):'Похоже, другая раскладка'
  $('#direction').textContent=tip?(tip.from+' → '+tip.to).toUpperCase():''
  $('#wrong').textContent=tip?.original||''
  $('#correct').textContent=tip?.replacement||''
  $('#alternatives').replaceChildren()
  for (const item of tip?.alternatives.slice(1) || []) {
    const alternative=document.createElement('button')
    const lang=document.createElement('small')
    lang.textContent=item.to.toUpperCase()
    alternative.append(item.text,lang)
    alternative.title='Заменить на «'+item.text+'»'
    alternative.onclick=()=>apply(item.text)
    $('#alternatives').append(alternative)
  }
}

type Frame={value:string, start:number,end:number}
const past:Frame[]=[], future:Frame[]=[]
const snapshot=():Frame=>({value:input.value,start:input.selectionStart,end:input.selectionEnd})
input.value=initial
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
  if(value.length>input.maxLength) return toast('Максимальная длина — 12 000 символов')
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
    const word=analyze(input.value).find(t=>t.safe && skipped.get(t.start)!==t.original &&
      !ignored.has(t.original.toLowerCase()) && (target==='auto'||target===t.to) &&
      t.end===input.selectionStart-1)
    if(word) {
      tip=word
      apply()
      corrected={value:input.value,start:word.start,original:word.original}
      toast('Исправлено: '+word.original+' → '+word.replacement+' · '+mod+'Z — вернуть')
      return
    }
  }
  draw()
}
input.onscroll=()=>mirror.scrollTop=input.scrollTop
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
$('#apply').onclick=()=>apply()
$('#all').onclick=()=>{
  if(certain.length<2)return
  let value=input.value
  for(const t of [...certain].reverse()) value=value.slice(0,t.start)+t.replacement+value.slice(t.end)
  change(value,input.selectionStart+value.length-input.value.length)
  toast('Исправлено: '+certain.length+' · '+mod+'Z — вернуть')
}
$('#skip').onclick=()=>{if(tip)skipped.set(tip.start,tip.original);draw();input.focus()}
$('#undo').onclick=()=>travel(true)
$('#redo').onclick=()=>travel(false)
$('#clear').onclick=()=>change('')
$('#copy').onclick=async()=>{
  try{await navigator.clipboard.writeText(input.value);toast('Текст скопирован')}
  catch{toast('Нет доступа к буферу обмена. Скопируйте текст вручную.')}
}
$('#paste').onclick=async()=>{
  try{
    const text=await navigator.clipboard.readText()
    if(!text)return toast('В буфере нет текста')
    if(showingDemo) change(text)
    else change(input.value.slice(0,input.selectionStart)+text+input.value.slice(input.selectionEnd),input.selectionStart+text.length)
  }catch{toast('Вставьте текст сочетанием Ctrl+V или ⌘V')}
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
    item.title='Удалить из словаря'
    item.onclick=()=>{ignored.delete(word);saveDictionary()}
    area.append(item)
  }
  if(!ignored.size){
    const empty=document.createElement('span')
    empty.className='empty'
    empty.textContent='Пока пусто. Нажмите «Оставить» под подсказкой или добавьте слово здесь.'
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
  if(!word||/\s/.test(word))return toast('Введите одно слово')
  ignored.add(word)
  check('exception').value=''
  saveDictionary()
}
for(const key of ['automatic','highlight']){
  const control=check(key)
  control.checked=(settings.getItem(key)??String(key==='highlight'))==='true'
  control.onchange=()=>{settings.setItem(key,String(control.checked));draw()}
}
const native=window.movakey
$('#shortcutRow').hidden=!native
if(native) {
  clearAI=installAssistant(native.ai,input,()=>tip,change,toast)
  const shortcut=check('shortcut')
  $('#shortcutInfo').textContent='Скопируйте текст и нажмите '+native.key+', чтобы открыть его в MovaKey. Предыдущий текст можно вернуть кнопкой отмены.'
  const setShortcut=async(on:boolean)=>{
    const ok=await native.enable(on)
    shortcut.checked=ok&&on
    if(!ok)toast('Сочетание клавиш недоступно')
    settings.setItem('shortcut',String(shortcut.checked))
  }
  shortcut.onchange=()=>void setShortcut(shortcut.checked)
  if(settings.getItem('shortcut')==='true')void setShortcut(true)
  native.receive(text=>{
    navigate('editor')
    if(!text)return toast('В буфере нет текста')
    change(text)
  })
}
entries()
draw()
document.querySelectorAll('.mod').forEach(el=>el.textContent=mod)
createIcons({icons:{ShieldCheck,Languages,ChevronDown,Undo2,Redo2,Trash2,Clipboard,Copy,Sparkles,ArrowRight,X,ExternalLink}})
