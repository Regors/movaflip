// Run with the same Python dependency as tools/train.py.
import {execFileSync} from 'node:child_process'
import './dictionaries.mjs'
import {analyze,convert,languages} from '../src/engine.ts'
import data from '../src/model.json' with {type:'json'}

const unseen = JSON.parse(execFileSync(process.env.PYTHON || 'python3', ['-c',`
import json,wordfreq,re,itertools
model=json.load(open("src/model.json",encoding="utf-8"))
cases={}
for lang,alphabet in {"en":"a-z","ru":"а-яё","uk":"а-щьюяієїґ"}.items():
    words = (w for w in wordfreq.iter_wordlist(lang)
             if w not in model[lang]["words"] and re.fullmatch(f"[{alphabet}]{{3,20}}",w))
    cases[lang]=list(itertools.islice(words,10000))
print(json.dumps(cases))
`],{maxBuffer:8_000_000,encoding:'utf8'}))

for (const lang of languages) {
  const tips = unseen[lang].flatMap(word=>analyze(word))
  const samples = Object.keys(data[lang].words).filter(w=>w.length>=5).slice(0,1500)
  let correct=0, wrong=0, automatic=0, incorrectAuto=0
  for (const word of samples) {
    const typed = convert(word,lang,lang==='en'?'ru':'en')
    const tip=analyze(typed)[0]
    if (!tip)continue
    if (tip.replacement===word)correct++
    else wrong++
    if (tip.safe) {
      automatic++
      if(tip.replacement!==word)incorrectAuto++
    }
  }
  console.log(lang, {unseenWords:unseen[lang].length, suggestions:tips.length,
    eligible:tips.filter(t=>t.safe).length, simulatedErrors:samples.length,
    correct,wrong,skipped:samples.length-correct-wrong,automatic,incorrectAuto})
}
