// Independent, hand-written chat samples. Not drawn from the training lists.
import '../tools/dictionaries.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analyze} from '../src/engine.ts'

const fix=text=>analyze(text).reverse().reduce((s,t)=>s.slice(0,t.start)+t.replacement+s.slice(t.end),text)

const clean=`ок, понял, щас гляну|лол, ну ты даёшь|хз, мб завтра|спс, норм|го в кино?|кек|ага, давай в пт
Привет, Олег! Как там Київ?|Встречаемся у ТЦ Галерея в 19:00|Скинь pdf в телегу|Я в Zoom, позвоню позже
Залей на гит и кинь PR|Ну это ж баг в проде, а не фича|Мені треба в АТБ по хліб|Шо там по дедлайну?
Дякую, гарно вийшло|Ти де? Я вже біля метро|ok, cool, see you tomorrow|lol that's wild|brb, grabbing coffee
idk tbh, maybe|lgtm, ship it|gonna be late, sorry|Tbilisi, Batumi and Kutaisi|Let's sync on Figma
I use npm, yarn and pnpm|the API returns JSON via REST|OMG this is sooo good|yep yep|nah|hmm ok|Ну ок|Окей, бро
Харків, Львів, Одеса, Дніпро|iPhone, MacBook, AirPods|Хочу кофе с овсяным молоком|Пиши в личку
Вова, Саша, Женя, Ксюша|Жесть, капец, блин|ну нафиг|мда|ыыы|ахаха|ммм|ой всё|кринж|изи|рофл|вайб|юзай
Mykola, Oleksandr, Bohdan, Taras|Sasha, Natasha, Dasha|borscht and varenyky|sudo apt install|git commit -m fix
NYC, LA, SF|xoxo|haha|lmao|wtf|fyi|asap|ty|np|gg|rn|ngl|omw|zzz|vs code|ns ult`.split(/[|\n]/)

test('no suggestions in ordinary RU, UK and EN chat',()=>{
  for (const line of clean) assert.deepEqual(analyze(line),[],line)
})

test('whole phrases are recovered, including short words vouched for by neighbours',()=>{
  for (const [typed,meant] of [
    ['Ghbdtn, rfr ltkf?','Привет, как дела?'],['Ckfdf Erhf]ys!','Слава Україні!'],
    ['vs dct ghbikb','мы все пришли'],['z gjpdjy. gjp;t','я позвоню позже'],
    ['Ghjcnb, z yt pyf.','Прости, я не знаю'],['Yfgbib vyt','Напиши мне'],
    ['ырщц ьу','show me'],['ок, ltkfq','ок, делай'],['Lzre.','Дякую']]) {
    assert.equal(fix(typed),meant,typed)
  }
})

test('short words alone stay untouched, and vouched words are never automatic',()=>{
  assert.deepEqual(analyze('zr lf jr'),[])
  assert.deepEqual(analyze('vs'),[])
  for (const t of analyze('vs dct ghbikb z gjpdjy')) assert.equal(t.safe,false)
})
