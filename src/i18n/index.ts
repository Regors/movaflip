import {uk, type Key} from './uk.ts'

// Interface languages. Add a file with the same keys and list it here.
const catalogs: Record<string, Record<Key,string>> = {uk}
export const locale = 'uk'
const strings = catalogs[locale]
const plural = new Intl.PluralRules(locale)

// "{name}" inserts a value; "{n|one|few|many}" picks a plural form for n.
export function t(key: Key, values: Record<string,string|number> = {}) {
  return strings[key].replace(/\{(\w+)(?:\|([^}]*))?\}/g, (_, name: string, forms?: string) => {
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
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-title]')) el.title = t(el.dataset.tTitle as Key)
  for (const el of root.querySelectorAll<HTMLElement>('[data-t-label]')) el.setAttribute('aria-label', t(el.dataset.tLabel as Key))
}
export type {Key}
