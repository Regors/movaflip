import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analyze,analyzeText} from '../src/engine.ts'
import {t} from '../src/i18n/index.ts'
import {uk} from '../src/i18n/uk.ts'
import {suggest} from '../desktop/providers.cjs'

test('Ukrainian plural forms',()=>{
  assert.equal(t('count',{n:1}),'1 символ')
  assert.equal(t('count',{n:3}),'3 символи')
  assert.equal(t('count',{n:5}),'5 символів')
  assert.equal(t('count',{n:21}),'21 символ')
  assert.equal(t('count',{n:12}),'12 символів')
})

test('the catalog is Ukrainian, with no Russian-only letters',()=>{
  for (const [key,text] of Object.entries(uk)) {
    if (key==='editor.demo') continue
    assert.doesNotMatch(text,/[ыэъё]/i,key)
  }
})

test('the preferred language breaks ties, context still wins',()=>{
  assert.equal(analyze('irjks','auto',new Set(),'uk')[0].replacement,'школі')
  assert.equal(analyze('irjks','auto',new Set(),'ru')[0].replacement,'школы')
  assert.equal(analyze('вчера я был около irjks','auto',new Set(),'uk')[0].replacement,'школы')
  assert.equal(analyze('учні цієї irjks','auto',new Set(),'ru')[0].replacement,'школі')
})

test('line-by-line analysis matches the whole-text analysis',()=>{
  const lines=['Ghbdtn, rfr ltkf?','','Учні цієї irjks','vs dct ghbikb z gjpdjy.','ok, cool 👋 Ckfdf Erhf]ys!','Звичайний текст.']
  let seed=3
  for (let i=0;i<200;i++) {
    const text=Array.from({length:1+i%7},()=>lines[(seed=(seed*48271)%2147483647)%lines.length]).join('\n')
    for (const prefer of ['uk','ru',undefined]) {
      const strip=list=>list.map(({start,end,replacement,safe,alternatives})=>({start,end,replacement,safe,n:alternatives.length}))
      assert.deepEqual(strip(analyzeText(text,'auto',new Set(),prefer)),strip(analyze(text,'auto',new Set(),prefer)),text)
    }
  }
})

test('the model explains in the interface language',async()=>{
  let system
  const request=async(url,init)=>{
    system=JSON.parse(init.body).messages[0].content
    return Response.json({choices:[{message:{content:'{"text":"Привіт","reason":"ok"}'}}]})
  }
  await suggest({id:'openai',via:'direct',key:'fixture-not-a-real-credential'},{task:'check',text:'Ghbdsn',language:'uk'},undefined,request)
  assert.match(system,/explanation in Ukrainian/)
  await suggest({id:'openai',via:'direct',key:'fixture-not-a-real-credential'},{task:'check',text:'Ghbdsn'},undefined,request)
  assert.match(system,/explanation in Ukrainian/,'Ukrainian is the default')
})
