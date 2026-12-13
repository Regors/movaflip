// Double Ctrl benchmark: one vowel or voicing slip in 1 000 common words per
// language (ranks 500–3 500, 5+ letters), and the same words spelt right.
// right = fixed back, wrong = another word, none = left alone; falsefix = a
// correct word changed. node tools/spelling.mjs
import fs from 'node:fs'
import {lexicon} from '../src/known.ts'
import {useKnown} from '../src/spell.ts'
useKnown(['ru','uk','en'].map(l => lexicon(fs.readFileSync(new URL(`../src/known/${l}.txt`, import.meta.url), 'utf8'))))
import {fix} from '../src/spell.ts'
import model from '../src/model.json' with {type:'json'}
let seed=7; const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648
const swap={ru:{о:'а',а:'о',е:'и',и:'е',д:'т',т:'д'},uk:{о:'а',а:'о',е:'и',и:'е',д:'т',т:'д'},en:{a:'e',e:'a',i:'e',o:'a'}}
for (const lang of ['uk','ru','en']) {
  const words=Object.entries(model[lang].words).sort((a,b)=>b[1]-a[1]).map(e=>e[0]).filter(w=>w.length>=5&&/^\p{L}+$/u.test(w)).slice(500,3500)
  let right=0,wrong=0,none=0,n=0,falsefix=0,times=[]
  for (let i=0;i<1000;i++){
    const w=words[Math.floor(rnd()*words.length)]
    const pos=[...w].map((c,j)=>swap[lang][c]&&j>0?j:-1).filter(j=>j>=0)
    if(!pos.length)continue
    const j=pos[Math.floor(rnd()*pos.length)]
    const bad=w.slice(0,j)+swap[lang][w[j]]+w.slice(j+1)
    if (fix(bad,lang).text===bad && model[lang].words[bad]) continue // typo is itself a word
    n++
    const t=performance.now(); const out=fix(bad+'.',lang).text.slice(0,-1); times.push(performance.now()-t)
    if(out===w)right++; else if(out===bad)none++; else wrong++
    if(fix(w+'.',lang).text!==w+'.')falsefix++
  }
  times.sort((a,b)=>a-b)
  console.log(lang,{n,right,wrong,none,falsefix,median:times[times.length>>1].toFixed(2),p95:times[Math.floor(times.length*.95)].toFixed(2)})
}
