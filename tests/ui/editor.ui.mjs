// Browser tests for the built editor (dist/). They drive real keystrokes in
// Chromium with a simulated Electron bridge and simulated model answers.
// Run: npm run build && npm run test:ui   (needs `npx playwright install chromium` once)
import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname,join} from 'node:path'
import {chromium} from 'playwright'

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2'}
let server,browser,base
before(async()=>{
  server=createServer(async(req,res)=>{
    const path=decodeURIComponent(req.url.split('?')[0])
    try{
      const file=join('dist',path==='/'?'index.html':path)
      res.writeHead(200,{'content-type':types[extname(file)]??'application/octet-stream'}).end(await readFile(file))
    }catch{res.writeHead(404).end()}
  }).listen(0)
  base='http://127.0.0.1:'+server.address().port+'/'
  browser=await chromium.launch()
})
after(async()=>{await browser?.close();server?.close()})

// A minimal stand-in for desktop/preload.cjs. Answers are slow on purpose so
// that tests can edit the text while a request is in flight.
const bridge=`
window.__asked=[]
window.movaflip={key:'Ctrl + Shift + Space',enable:async()=>true,receive(){},ai:{
  status:async()=>({account:{id:'claude',via:'router'}}),connect:async()=>({}),portal:async()=>({}),
  disconnect:async()=>({account:null}),cancel:async()=>{},
  ask:async job=>{window.__asked.push(job);await new Promise(r=>setTimeout(r,250));
    return {result:{text:job.task==='layout'?job.options[0]:'Готовый текст.',reason:'Проверено'}}}}}
localStorage.setItem('welcomeDone','true')`

async function open(options={}) {
  const context=await browser.newContext({locale:options.locale??'uk-UA'})
  const page=await context.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  if(options.desktop)await page.addInitScript(bridge)
  if(options.automatic)await page.addInitScript(()=>localStorage.setItem('automatic','true'))
  await page.goto(base)
  await page.click('#clear')
  page.errors=errors
  return page
}
const value=page=>page.$eval('textarea',t=>t.value)
const marks=page=>page.$$eval('#mirror mark',m=>m.map(x=>x.textContent))
const advice=page=>page.waitForTimeout(40).then(()=>page.$eval('#advice',a=>a.classList.contains('clean')?null:document.querySelector('#correct').textContent))
const type=(page,text)=>page.keyboard.type(text,{delay:15})

test('the word being typed is not judged until it is finished',async()=>{
  const page=await open()
  await page.focus('textarea')
  await type(page,'Ghbdtn')
  assert.deepEqual(await marks(page),[])
  assert.equal(await advice(page),null)
  await type(page,' ')
  assert.deepEqual(await marks(page),['Ghbdtn'])
  assert.equal(await advice(page),'Привет')
  await type(page,'rfr')
  assert.deepEqual(await marks(page),['Ghbdtn'],'the next word waits again')
  await page.keyboard.press('ArrowLeft')
  assert.deepEqual(await marks(page),['Ghbdtn rfr'],'moving the caret finishes the word')
  assert.deepEqual(page.errors,[])
})

test('Tab applies the suggestion at the caret, undo restores it in one step',async()=>{
  const page=await open()
  await page.focus('textarea')
  await type(page,'Привет, Ghbdtn ')
  await page.keyboard.press('Tab')
  assert.equal(await value(page),'Привет, Привет ')
  assert.equal(await page.evaluate(()=>document.activeElement.tagName),'TEXTAREA','focus stays in the text')
  await page.keyboard.press('Control+z')
  assert.equal(await value(page),'Привет, Ghbdtn ')
  await page.keyboard.press('Control+Shift+z')
  assert.equal(await value(page),'Привет, Привет ')
})

test('undo goes back by words, not by letters',async()=>{
  const page=await open()
  await page.focus('textarea')
  await type(page,'один два три')
  await page.keyboard.press('Control+z')
  assert.equal(await value(page),'один два ')
  await page.keyboard.press('Control+z')
  assert.equal(await value(page),'один ')
})

test('Escape keeps the original, and it stays kept while typing on',async()=>{
  const page=await open()
  await page.focus('textarea')
  await type(page,'Ckjdj ')
  assert.equal(await advice(page),'Слово')
  await page.keyboard.press('Escape')
  assert.equal(await advice(page),null)
  await type(page,'is here. Ok')
  await page.keyboard.press('Home')
  await type(page,'Hi ')
  assert.deepEqual(await marks(page),[],'the kept word moved with the text and stayed kept')
})

test('ambiguous words offer a choice and are never replaced on their own',async()=>{
  const page=await open({automatic:true})
  await page.focus('textarea')
  await type(page,'учні цієї irjks ')
  assert.equal(await value(page),'учні цієї irjks ')
  assert.equal(await advice(page),'школі')
  assert.deepEqual(await page.$$eval('#alternatives button',b=>b.map(x=>x.firstChild.textContent)),['школы'])
  await page.click('#alternatives button')
  assert.equal(await value(page),'учні цієї школы ')
})

test('automatic correction is undone with one keystroke and then respected',async()=>{
  const page=await open({automatic:true})
  await page.focus('textarea')
  await type(page,'ghbdtn ')
  assert.equal(await value(page),'привет ')
  assert.match(await page.textContent('#toast'),/ghbdtn → привет/)
  await page.keyboard.press('Control+z')
  assert.equal(await value(page),'ghbdtn ')
  assert.deepEqual(await marks(page),[],'undoing says "I meant it"')
  await type(page,'vbh ')
  assert.equal(await value(page),'ghbdtn vbh ','short words are never automatic')
})

test('a late model answer never touches text edited in the meantime',async()=>{
  const page=await open({desktop:true})
  await page.focus('textarea')
  await type(page,'Ну и как там дела')
  await page.click('#ask')
  await page.focus('textarea')
  await type(page,'?')
  await page.waitForTimeout(400)
  assert.equal(await page.isHidden('#response'),true)
  assert.equal(await value(page),'Ну и как там дела?')
  await page.click('#ask')
  await page.waitForSelector('#use:not([hidden])')
  await page.click('#use')
  assert.equal(await value(page),'Готовый текст.')
  await page.keyboard.press('Control+z')
  assert.equal(await value(page),'Ну и как там дела?')
  assert.deepEqual(page.errors,[])
})

test('the dictionary silences a word everywhere',async()=>{
  const page=await open()
  await page.click('[data-page=dictionary]')
  await page.fill('#exception','Ghbdtn')
  await page.keyboard.press('Enter')
  assert.deepEqual(await page.$$eval('#entries button',b=>b.map(x=>x.textContent)),['ghbdtn'])
  await page.click('[data-page=editor]')
  await page.focus('textarea')
  await type(page,'ghbdtn ')
  assert.equal(await advice(page),null)
})

test('"fix all" applies only unambiguous suggestions, as one undo step',async()=>{
  const page=await open()
  await page.focus('textarea')
  await type(page,'Ghbdtn, rfr ltkf? Вчера я был около irjks ')
  assert.equal(await page.textContent('#all'),'Виправити все · 2')
  await page.click('#all')
  assert.equal(await value(page),'Привет, как дела? Вчера я был около irjks ')
  await page.keyboard.press('Control+z')
  assert.equal(await value(page),'Ghbdtn, rfr ltkf? Вчера я был около irjks ')
})

test('the bubble floats just under its word and never covers the word being typed',async()=>{
  const page=await open()
  await page.focus('textarea')
  await type(page,'Ну що, ghbdsn')
  assert.equal(await advice(page),null)
  await type(page,' ')
  assert.equal(await advice(page),'привіт')
  const [word,bubble]=await page.evaluate(()=>[document.querySelector('#mirror mark.current'),document.querySelector('#advice')]
    .map(el=>{const r=el.getBoundingClientRect();return {left:r.left,top:r.top,bottom:r.bottom}}))
  assert.ok(bubble.top>=word.bottom && bubble.top-word.bottom<16,'directly below the word')
  assert.ok(Math.abs(bubble.left-word.left)<24,'aligned with the word')
  assert.equal(await page.evaluate(()=>document.activeElement.tagName),'TEXTAREA')
  await page.click('#apply')
  assert.equal(await value(page),'Ну що, привіт ')
  assert.equal(await page.evaluate(()=>document.activeElement.tagName),'TEXTAREA','clicking the bubble keeps the caret in the text')
})

test('"I mostly write in" settles words that read in two languages',async()=>{
  const page=await open()
  await page.focus('textarea')
  await type(page,'irjks ')
  assert.equal(await advice(page),'школі','Ukrainian by default')
  await page.click('[data-page=settings]')
  await page.click('[data-prefer=ru]')
  assert.equal(await page.getAttribute('[data-prefer=ru]','aria-checked'),'true')
  await page.click('[data-page=editor]')
  assert.equal(await advice(page),'школы')
  await page.reload()
  await page.click('[data-page=settings]')
  assert.equal(await page.getAttribute('[data-prefer=ru]','aria-checked'),'true','remembered')
})

test('the interface speaks Ukrainian everywhere',async()=>{
  const page=await open({desktop:true})
  assert.equal(await page.getAttribute('html','lang'),'uk')
  for (const section of ['editor','dictionary','settings']) {
    await page.click(`[data-page=${section}]`)
    const text=await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>el.checkVisibility?.())
      .map(el=>[el.childNodes].flatMap(n=>[...n]).filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ')+' '+(el.getAttribute('placeholder')??'')+' '+(el.getAttribute('aria-label')??'')+' '+(el.title??'')).join(' '))
    assert.doesNotMatch(text,/[ыэъё]/i,section+': no Russian-only letters')
    assert.doesNotMatch(text,/Настройки|Словарь|Скопировать|Исправить|Оставить/,section)
  }
  assert.deepEqual(page.errors,[])
})

test('installed MovaFlip works in other apps from the start, with plain settings',async()=>{
  const page=await open({desktop:true})
  await page.addInitScript(()=>{
    const m=window.movaflip
    window.__calls=[]
    m.enable=async on=>{window.__calls.push(['enable',on]);return true}
    m.system=async()=>({everywhere:true,typing:true,trusted:window.__trusted??false,login:false,mac:true})
    m.typing=async on=>{window.__calls.push(['typing',on]);return on}
    m.login=async on=>{window.__calls.push(['login',on]);return on}
    m.access=async()=>{window.__calls.push(['access']);window.__trusted=true;return true}
  })
  await page.reload()
  await page.click('[data-page=settings]')
  assert.equal(await page.textContent('#shortcutTitle'),'Працювати в інших програмах')
  assert.match(await page.textContent('#shortcutInfo'),/Word, Excel/)
  assert.equal(await page.isChecked('#shortcut'),true,'on by default')
  assert.equal(await page.isVisible('#accessRow'),true,'macOS asks for Accessibility')
  await page.click('#access')
  await page.waitForFunction(()=>document.querySelector('#accessRow').hidden)
  assert.equal(await page.isVisible('#typingRow'),true)
  assert.equal(await page.isChecked('#typing'),true,'typing correction is on by default')
  await page.click('#typingRow')
  assert.equal(await page.isChecked('#typing'),false)
  assert.equal(await page.evaluate(()=>localStorage.getItem('typing')),'false','switching off is remembered')
  assert.match(await page.textContent('#typingRow'),/ніде не записуються/)
  assert.match(await page.textContent('#loginInfo'),/рядку меню/)
  await page.click('#loginRow')
  assert.equal(await page.isChecked('#login'),true)
  await page.click('#shortcutRow')
  assert.equal(await page.evaluate(()=>localStorage.getItem('shortcut')),'false','switching off is remembered')
  assert.deepEqual(await page.evaluate(()=>window.__calls),[['enable',true],['typing',true],['access'],['typing',false],['login',true],['enable',false]])
  assert.deepEqual(page.errors,[])
})

test('interface language follows the system and can be changed',async()=>{
  const page=await open({locale:'en-US'})
  assert.equal(await page.getAttribute('html','lang'),'en')
  assert.equal(await page.locator('textarea').getAttribute('placeholder'),'Start typing or paste text…')
  await page.evaluate(()=>{localStorage.setItem('locale','kk')})
  await page.reload()
  assert.equal(await page.getAttribute('html','lang'),'kk')
  assert.equal(await page.locator('textarea').getAttribute('placeholder'),'Теруді бастаңыз немесе мәтінді қойыңыз…')
  await page.evaluate(()=>{localStorage.setItem('locale','uk')})
  await page.reload()
  assert.equal(await page.getAttribute('html','lang'),'uk')
  assert.deepEqual(page.errors,[])
  await page.context().close()
})

test('licence: trial, a wrong key, an owner key; the editor through MovaFlip AI',async()=>{
  const page=await open({desktop:true})
  await page.addInitScript(()=>{
    const m=window.movaflip
    let state={state:'trial',pro:true,days:9,buy:'https://example.com/buy'}
    m.license=async(action,value)=>{
      if(action==='activate')return value.startsWith('MK1.')?(state={state:'owner',pro:true,name:'Автор',expires:null}):{...state,error:'format'}
      if(action==='remove')state={state:'free',pro:false}
      return state
    }
    m.ai.status=async()=>({account:null,cloud:true})
    window.__update=[]
    m.update=async(action,value)=>{window.__update.push(action);return {status:'ready',current:'0.4.0',version:'0.4.1'}}
    m.onUpdate=()=>{}
  })
  await page.reload()
  await page.click('[data-page=settings]')
  assert.equal(await page.textContent('#licState'),'Пробний період')
  assert.equal(await page.textContent('#upVersion'),'MovaFlip 0.4.0')
  assert.equal(await page.textContent('#upState'),'Версія 0.4.1 готова — встановиться під час перезапуску')
  await page.click('#upAction')
  await page.waitForFunction(()=>window.__update.includes('install'))
  assert.equal(await page.textContent('#licNote'),'Ще 9 днів з усіма можливостями.')
  assert.equal(await page.isVisible('#licBuy'),true)
  await page.fill('#licKey','hello')
  await page.click('#licActivate')
  await page.waitForSelector('text=Це не схоже на ключ MovaFlip')
  await page.fill('#licKey','MK1.abc.def')
  await page.click('#licActivate')
  await page.waitForFunction(()=>document.querySelector('#licState').textContent==='MovaFlip Pro · власник')
  assert.equal(await page.textContent('#licNote'),'Автор · назавжди')
  assert.equal(await page.isVisible('#licForm'),false)
  await page.click('#licRemove')
  await page.waitForFunction(()=>document.querySelector('#licState').textContent==='Безкоштовна версія')
  // No own AI account: MovaFlip AI is built in, so every button is there.
  // The first request asks once whether the fragment may go to the cloud.
  await page.click('[data-page=editor]')
  assert.equal(await page.isVisible('#translate'),true)
  assert.equal(await page.isVisible('#ask'),true)
  assert.equal(await page.isVisible('#shorten'),true)
  assert.equal(await page.textContent('#privacy'),'ШІ MovaFlip · на запит')
  const dialogs=[]
  page.on('dialog',d=>{dialogs.push(d.message());void (dialogs.length===1?d.dismiss():d.accept())})
  await page.fill('textarea','Я пропаную зустрітися завтра.')
  await page.click('#ask')
  await page.waitForTimeout(100)
  assert.equal(await page.evaluate(()=>window.__asked.length),0,'declined: nothing sent')
  await page.click('#ask')
  await page.waitForSelector('#response:not([hidden])')
  assert.equal(await page.evaluate(()=>window.__asked.at(-1).task),'check')
  assert.equal(dialogs.length,2)
  assert.match(dialogs[0],/ШІ MovaFlip \(OpenAI\)/)
  await page.click('[data-page=settings]')
  assert.equal(await page.textContent('#accountTitle'),'ШІ MovaFlip')
  assert.equal(await page.textContent('#manage'),'Свій ШІ')
  await page.click('[data-page=editor]')
  await page.fill('textarea','Добрий день')
  await page.click('#translate')
  await page.waitForSelector('#response:not([hidden])')
  assert.equal(await page.evaluate(()=>window.__asked.at(-1).task),'translate')
  assert.equal(await page.evaluate(()=>window.__asked.at(-1).target),'en')
  assert.deepEqual(page.errors,[])
  await page.context().close()
})
