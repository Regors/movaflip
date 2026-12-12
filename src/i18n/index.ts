import {uk, type Key} from './uk.ts'
import {en} from './en.ts'
import {ru} from './ru.ts'
import {kk} from './kk.ts'

// Interface languages. Add a file with the same keys and list it here; the
// type check makes sure no key is missing.
export const catalogs: Record<string, Record<Key,string>> = {uk, en, ru, kk}
export const languages: Record<string,string> = {uk:'Українська', en:'English', ru:'Русский', kk:'Қазақша'}

// The saved choice, else the system language when we have it, else English.
export function pick(saved: string | null, system: readonly string[]): string {
  if (saved && saved in catalogs) return saved
  for (const tag of system) {
    const base = tag.toLowerCase().split('-')[0]
    if (base in catalogs) return base
  }
  return 'en'
}
const stored = typeof localStorage === 'undefined' ? null : localStorage.getItem('locale')
const system = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language]
export const locale = pick(stored, system)

// "{name}" inserts a value; "{n|one|few|many}" picks a plural form for n.
export function t(key: Key, values: Record<string,string|number> = {}) {
  return say(locale, key, values)
}
export function say(code: string, key: Key, values: Record<string,string|number> = {}) {
  const plural = new Intl.PluralRules(code)
  return catalogs[code][key].replace(/\{(\w+)(?:\|([^}]*))?\}/g, (_, name: string, forms?: string) => {
    const value = values[name]
    if (forms === undefined) return String(value ?? '')
    const [one, few, many = few] = forms.split('|')
    const form = plural.select(Number(value))
    return form === 'one' ? one : form === 'few' ? few : many
  })
}

// Markup carries keys, not text: data-t (text), data-t-placeholder, data-t-title,
// data-t-label (aria-label).
export function translate(root: ParentNode = document) {
  document.documentElement.lang = locale
  for (const el of root.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = t(el.dataset.t as Key)
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-placeholder]')) el.setAttribute('placeholder', t(el.dataset.tPlaceholder as Key))
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-title]')) el.setAttribute('title', t(el.dataset.tTitle as Key))
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel as Key))
}
export type {Key}
