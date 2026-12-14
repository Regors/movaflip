// Words of the main process (tray menu). The window and the card have their
// own catalogs in src/i18n/; keep the language list the same.
const strings = {
  uk: {open: 'Відкрити MovaFlip', fix: 'Виправити виділене', check: 'Перевірити скопійоване', typing: 'Виправляти під час набору', double: 'Подвійний Ctrl — виправити',
    login: 'Запускати разом із системою', update: 'Перевірити оновлення', restart: 'Перезапустити й оновити', quit: 'Вийти з MovaFlip'},
  en: {open: 'Open MovaFlip', fix: 'Fix selection', check: 'Check copied text', typing: 'Fix while typing', double: 'Double Ctrl — fix text',
    login: 'Open at login', update: 'Check for updates', restart: 'Restart to update', quit: 'Quit MovaFlip'},
  ru: {open: 'Открыть MovaFlip', fix: 'Исправить выделенное', check: 'Проверить скопированное', typing: 'Исправлять при наборе', double: 'Двойной Ctrl — исправить',
    login: 'Запускать вместе с системой', update: 'Проверить обновления', restart: 'Перезапустить и обновить', quit: 'Выйти из MovaFlip'},
  kk: {open: 'MovaFlip ашу', fix: 'Белгіленгенді түзету', check: 'Көшірілгенді тексеру', typing: 'Теру кезінде түзету', double: 'Екі рет Ctrl — түзету',
    login: 'Жүйемен бірге іске қосу', update: 'Жаңартуларды тексеру', restart: 'Қайта іске қосып жаңарту', quit: 'MovaFlip-ден шығу'}
}
const pick = code => strings[code] ?? strings[String(code).split('-')[0]] ?? strings.en
module.exports = {strings, pick}
