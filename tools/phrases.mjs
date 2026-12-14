// Phrase-level check without Python: deterministic pseudo-random phrases from
// the bundled model. Measures whole-phrase recovery for text typed in the wrong
// layout, and suggestions on correct mixed RU/UK/EN text (false alarms).
import './dictionaries.mjs'
import {analyze,convert,languages} from '../src/engine.ts'
import data from '../src/model.json' with {type:'json'}

let seed=7
const random=()=>(seed=(seed*16807)%2147483647)/2147483647
const top=Object.fromEntries(languages.map(l=>[l,Object.keys(data[l].words).slice(0,3000)]))
const pick=lang=>top[lang][Math.floor(random()**2*top[lang].length)]
const phrase=(lang,n)=>Array.from({length:n},()=>pick(lang)).join(' ')
const fix=text=>analyze(text).reverse().reduce((s,t)=>s.slice(0,t.start)+t.replacement+s.slice(t.end),text)

const rows=[]
for (const lang of languages) {
  let whole=0,words=0,total=0,wrongWords=0,auto=0
  for (let i=0;i<1000;i++) {
    const text=phrase(lang,3+Math.floor(random()*4))
    const typed=convert(text,lang,lang==='en'?'ru':'en')
    const result=fix(typed)
    if (result===text) whole++
    const a=result.split(' '),b=text.split(' '),c=typed.split(' ')
    a.forEach((w,k)=>{total++; if(w===b[k])words++; else if(w!==c[k])wrongWords++})
    auto+=analyze(typed).filter(t=>t.safe&&t.replacement!==b.join(' ').slice(t.start,t.end)).length
  }
  let alarms=0,lines=0
  for (let i=0;i<1000;i++) {
    const other=languages[(languages.indexOf(lang)+1+Math.floor(random()*2))%3]
    const text=phrase(lang,3)+' '+phrase(other,1+Math.floor(random()*2))+' '+phrase(lang,2)
    const found=analyze(text)
    alarms+=found.length; if(found.length)lines++
  }
  rows.push({lang,phrasesFixed:whole/10+'%',wordsFixed:(100*words/total).toFixed(1)+'%',
    wordsMadeWrong:wrongWords,wrongAuto:auto,cleanLinesWithAlarm:lines/10+'%',alarms})
}
console.table(rows)
