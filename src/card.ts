// The card near the caret in other applications. The main process sends the
// selected text; this page decides what to offer, reports its size, and
// answers with the chosen text. Keys arrive from the main process, because
// the card never takes focus away from the application being typed in.
import '@fontsource-variable/inter/index.css'
import './card.css'
import {proposals, type Proposal} from './everywhere.ts'
import type {Language} from './engine.ts'
import {t, translate, type Key} from './i18n/index.ts'
import {Typist, type Key as Press, type Action} from './typing.ts'

type Show = {mode: 'ask', text: string} | {mode: 'notice', code: string}
declare global {
  interface Window {
    card: {
      onShow: (callback: (job: Show) => void) => void,
      onKey: (callback: (key: 'up'|'down'|'apply') => void) => void,
      ready: (size: {width: number, height: number, count: number}) => void,
      choose: (text: string | null) => void,
      onTyping: (callback: (key: Press, layout: Language | null) => Action | null) => void
    }
  }
}

translate()
const card = document.querySelector<HTMLElement>('#card')!
let list: Proposal[] = []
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

function ask(text: string) {
  const {prefer, ignored} = settings()
  list = proposals(text, prefer, ignored)
  card.replaceChildren()
  if (!list.length) return notice('nothing', true)
  list.forEach((p, i) => {
    const option = el('button', 'option')
    option.setAttribute('role', 'option')
    option.append(el('span', '', p.label), el('small', '', p.kind === 'flip' ? t('card.flip') + ' → ' + p.to : p.to), el('kbd', '', 'Tab'))
    option.onmouseenter = () => highlight(i)
    option.onclick = () => window.card.choose(list[i].text)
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

function notice(code: string, calm = false) {
  list = []
  const row = el('div', 'notice' + (calm ? ' calm' : ''), t(('notice.' + code) as Key))
  row.setAttribute('role', 'status')
  card.replaceChildren(row)
  report()
}

window.card.onShow(job => job.mode === 'ask' ? ask(job.text) : notice(job.code))
window.card.onKey(key => {
  if (!list.length) return
  if (key === 'apply') window.card.choose(list[on].text)
  else highlight(on + (key === 'down' ? 1 : -1))
})

// Correction while typing in other applications: decisions only, in memory.
const typist = new Typist(settings)
window.card.onTyping((key, layout) => typist.key(key, layout))
