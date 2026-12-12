// Translation targets, named in their own language so the list reads the same
// in every interface language. Keep in sync with desktop/providers.cjs.
export const targets = {
  uk:'Українська', en:'English', ru:'Русский', pl:'Polski', de:'Deutsch', fr:'Français', es:'Español',
  it:'Italiano', pt:'Português', cs:'Čeština', ro:'Română', tr:'Türkçe', kk:'Қазақша', be:'Беларуская',
  bg:'Български', sr:'Српски', ka:'ქართული', hy:'Հայերեն', he:'עברית', ar:'العربية', el:'Ελληνικά',
  ja:'日本語', zh:'中文', ko:'한국어'
} as const
export type Target = keyof typeof targets

// Where to translate to: the last choice, else English for text that is not
// English, else the interface language.
export function target(text: string, saved: string | null, locale: string): Target {
  if (saved && saved in targets) return saved as Target
  return /[a-z]/i.test(text) && !/[Ѐ-ӿ]/.test(text) ? (locale in targets ? locale as Target : 'uk') : 'en'
}
