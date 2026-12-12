// First-run introduction: six calm slides with real photos. Shown once,
// replayable from Settings. Keys: ←/→, Enter, Escape.
import {t, type Key} from './i18n/index.ts'
import morning from './tour/morning.webp'
import everywhere from './tour/everywhere.webp'
import typing from './tour/typing.webp'
import translate from './tour/translate.webp'
import privacy from './tour/private.webp'
import ready from './tour/ready.webp'

const slides = [
  {id: 'morning', photo: morning, focus: '50% 40%'},
  {id: 'everywhere', photo: everywhere, focus: '50% 35%'},
  {id: 'typing', photo: typing, focus: '50% 40%'},
  {id: 'translate', photo: translate, focus: '50% 45%'},
  {id: 'private', photo: privacy, focus: '50% 40%'},
  {id: 'ready', photo: ready, focus: '50% 60%'}
] as const

export function installTour({key, connect}: {key: string, connect: () => void}) {
  const dialog = document.createElement('dialog')
  dialog.id = 'tour'
  dialog.setAttribute('aria-label', t('tour.label'))
  dialog.innerHTML = `<div class="tourPhoto"></div><div class="tourText"><h2></h2><p></p></div>
<div class="tourFoot"><div class="dots" role="tablist"></div><span class="grow"></span><button class="quiet" data-act="skip"></button><button class="primary" data-act="next"></button></div>`
  document.body.append(dialog)
  const photo = dialog.querySelector<HTMLElement>('.tourPhoto')!
  const dots = dialog.querySelector<HTMLElement>('.dots')!
  const back = dialog.querySelector<HTMLButtonElement>('[data-act=skip]')!
  const next = dialog.querySelector<HTMLButtonElement>('[data-act=next]')!
  // All photos stacked; only the current one is visible, so changing slides
  // is a cross-fade with nothing to load.
  for (const s of slides) {
    const img = document.createElement('img')
    img.src = s.photo
    img.alt = ''
    img.decoding = 'async'
    img.style.objectPosition = s.focus
    photo.append(img)
    const dot = document.createElement('button')
    dot.setAttribute('role', 'tab')
    dot.setAttribute('aria-label', t(`tour.${s.id}.title` as Key))
    dots.append(dot)
  }
  let at = 0
  function show(index: number) {
    at = Math.max(0, Math.min(slides.length - 1, index))
    const s = slides[at]
    photo.querySelectorAll('img').forEach((img, i) => img.classList.toggle('on', i === at))
    dots.querySelectorAll('button').forEach((dot, i) => {
      dot.setAttribute('aria-selected', String(i === at))
      dot.onclick = () => show(i)
    })
    dialog.querySelector('h2')!.textContent = t(`tour.${s.id}.title` as Key)
    dialog.querySelector('p')!.textContent = t(`tour.${s.id}.text` as Key, {key})
    const last = at === slides.length - 1
    next.textContent = t(last ? 'tour.start' : 'tour.next')
    back.textContent = t(last ? 'tour.ai' : at ? 'tour.back' : 'tour.skip')
  }
  function close() {
    localStorage.setItem('tourDone', 'true')
    localStorage.setItem('welcomeDone', 'true')
    dialog.close()
  }
  next.onclick = () => at === slides.length - 1 ? close() : show(at + 1)
  back.onclick = () => {
    if (at === slides.length - 1) { close(); connect() }
    else if (at) show(at - 1)
    else close()
  }
  dialog.oncancel = e => { e.preventDefault(); close() }
  dialog.onkeydown = e => {
    if (e.key === 'ArrowRight') show(at + 1)
    if (e.key === 'ArrowLeft') show(at - 1)
  }
  function open() {
    show(0)
    dialog.showModal()
    next.focus()
  }
  return {open, first: !localStorage.getItem('tourDone') && !localStorage.getItem('welcomeDone')}
}
