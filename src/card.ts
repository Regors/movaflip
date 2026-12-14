// The card near the caret in other applications. The main process sends the
// selected text; this page decides what to offer, reports its size, and
// answers with the chosen text. Keys arrive from the main process, because
// the card never takes focus away from the application being typed in.
import '@fontsource-variable/inter/index.css'
import './card.css'
import {proposals, type Proposal} from './everywhere.ts'
import type {Language} from './engine.ts'
import {t, translate, type Key} from './i18n/index.ts'
import {targets} from './translate.ts'
import {Typist, type Key as Press, type Action} from './typing.ts'
import {fix, useKnown, warm} from './spell.ts'
import {useDictionaries} from './dictionaries.ts'
import ru from './known/ru.txt?raw'
import uk from './known/uk.txt?raw'
import en from './known/en.txt?raw'
import ruFull from './lexicon/ru.txt?raw'
import ukFull from './lexicon/uk.txt?raw'
import enFull from './lexicon/en.txt?raw'

type Show = {mode: 'ask', text: string} | {mode: 'consent', via?: string} | {mode: 'improve', text: string, reason?: string} | {mode: 'notice', code: string, values?: Record<string, number>}
declare global {
  interface Window {
    card: {
      onShow: (callback: (job: Show) => void) => void,
      onKey: (callback: (key: 'up'|'down'|'apply') => void) => void,
      ready: (size: {width: number, height: number, count: number}) => void,
      choose: (text: string | {translate: string} | null) => void,
      onFix: (callback: (text: string) => ReturnType<typeof fix> | null) => void,
      onTyping: (callback: (key: Press, layout: Language | null) => Action | null) => void
    }
  }
}

translate()
const card = document.querySelector<HTMLElement>('#card')!
type Option = Proposal | {kind: 'translate', text: string, label: string, to: string} | {kind: 'consent', text: string, label: string, to: string} | {kind: 'improve', text: string, label: string, to: string}
let list: Option[] = []
let on = 0

function settings() {
  const prefer = (localStorage.getItem('prefer') || 'uk') as Language
  const ignored = new Set<string>(JSON.parse(localStorage.getItem('ignored') || '[]'))
  return {prefer, ignored}
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text) node.textContent = text
  return node
}

function highlight(index: number) {
  on = (index + list.length) % list.length
  card.querySelectorAll('.option').forEach((node, i) => {
    node.classList.toggle('on', i === on)
    node.setAttribute('aria-selected', String(i === on))
  })
}

function report() {
  card.hidden = false
  const box = document.body.getBoundingClientRect()
  window.card.ready({width: Math.ceil(box.width), height: Math.ceil(box.height), count: list.length})
}

function ask(text: string, consent: false | string = false) {
  const {prefer, ignored} = settings()
  list = consent ? [
    {kind: 'consent', text: 'ai', label: t('card.consent.ai'), to: t('card.consent.ai.note')},
    {kind: 'consent', text: 'local', label: t('card.consent.local'), to: t('card.consent.local.note')}
  ] : proposals(text, prefer, ignored)
  // Translation is a cloud request: offered only once switched on in settings.
  const to = localStorage.getItem('translateTo') ?? ''
  if (!consent && localStorage.getItem('translateApps') === 'true' && to in targets)
    list.push({kind: 'translate', text: to, label: t('card.translate'), to: targets[to as keyof typeof targets]})
  card.replaceChildren()
  if (consent) card.append(el('div', 'notice calm', t(consent === 'movaflip' ? 'card.consent.cloud' : 'card.consent')))
  if (!list.length) return notice('nothing', true)
  list.forEach((p, i) => {
    const option = el('button', 'option')
    option.setAttribute('role', 'option')
    option.append(el('span', '', p.label), el('small', '', p.kind === 'flip' ? t('card.flip') + ' → ' + p.to : p.kind === 'translate' ? '→ ' + p.to : p.to), el('kbd', '', 'Tab'))
    if (p.kind === 'translate') option.classList.add('cloud')
    option.onmouseenter = () => highlight(i)
    option.onclick = () => choose(i)
    card.append(option)
  })
  const foot = el('div', 'foot')
  const keep = el('span'); keep.append(el('kbd', '', 'Esc'), t('card.keep'))
  const move = el('span'); move.append(el('kbd', '', '↑↓'), t('card.move'))
  foot.append(move, keep)
  card.append(foot)
  highlight(0)
  report()
}

// Double Ctrl on a selection: the AI's better wording and why. Tab takes it.
function improve(text: string, reason = '') {
  list = [{kind: 'improve', text, label: text, to: ''}]
  card.replaceChildren()
  const head = el('div', 'notice calm', t('card.improve'))
  card.append(head)
  if (reason) card.append(el('div', 'why', reason))
  const option = el('button', 'option long on')
  option.setAttribute('role', 'option')
  option.append(el('span', '', text), el('kbd', '', 'Tab'))
  option.onclick = () => choose(0)
  card.append(option)
  const foot = el('div', 'foot')
  const keep = el('span'); keep.append(el('kbd', '', 'Esc'), t('card.keep'))
  foot.append(el('span'), keep)
  card.append(foot)
  on = 0
  report()
}

function choose(index: number) {
  const p = list[index]
  window.card.choose(p.kind === 'translate' ? {translate: p.text} : p.text)
}

function notice(code: string, calm = false, values?: Record<string, number | string>) {
  list = []
  const row = el('div', 'notice' + (calm ? ' calm' : ''), t(('notice.' + code) as Key, values))
  row.setAttribute('role', 'status')
  card.replaceChildren(row)
  report()
}

const undo = navigator.platform.startsWith('Mac') ? '⌘Z' : 'Ctrl+Z'
window.card.onShow(job => job.mode === 'ask' ? ask(job.text) : job.mode === 'consent' ? ask('', job.via ?? 'own') : job.mode === 'improve' ? improve(job.text, job.reason)
  : notice(job.code, job.code === 'clean' || job.code === 'fixed', {...job.values, undo}))
window.card.onKey(key => {
  if (!list.length) return
  if (key === 'apply') choose(on)
  else highlight(on + (key === 'down' ? 1 : -1))
})

// Correction while typing in other applications: decisions only, in memory.
const typist = new Typist(settings)
window.card.onTyping((key, layout) => typist.key(key, layout))

// Double Ctrl in other applications: spelling, layout and the unfinished last
// word, all on this device. The dictionaries load once; the spelling index is
// built while nobody waits.
useKnown(useDictionaries({ru: ruFull, uk: ukFull, en: enFull}, {ru, uk, en}))
window.card.onFix(text => {
  const {prefer, ignored} = settings()
  try { return fix(text, prefer, ignored) } catch { return null }
})
setTimeout(warm, 1500)
