// Reads the desktop self-test result and fails CI when a step went wrong.
import {readFileSync} from 'node:fs'
const result = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const {steps, platform} = result
const fail = message => { console.error('✗', message); process.exitCode = 1 }
if (steps.error) fail('error: ' + steps.error)
if (steps.native !== true) fail('native module did not load')
if (steps.card !== 'Привіт') fail(`card answered ${JSON.stringify(steps.card)}`)
if (platform === 'win32') {
  if (steps.app !== 'notepad.exe') fail(`the program in front reads as ${JSON.stringify(steps.app)}`)
  if (steps.flow !== 'replaced') fail(`flow ended with ${JSON.stringify(steps.flow)}`)
  if (steps.notepad?.trim() !== 'Привіт як справи') fail(`Notepad holds ${JSON.stringify(steps.notepad)}`)
  if (steps.typing?.trim() !== 'привіт') fail(`typing left ${JSON.stringify(steps.typing)} in Notepad`)
  if (steps.double !== 'fixed') fail(`double Ctrl ended with ${JSON.stringify(steps.double)}`)
  if (steps.doubleText?.trim() !== 'Дякую, пропоную договір') fail(`double Ctrl left ${JSON.stringify(steps.doubleText)} in Notepad`)
}
if (!process.exitCode) console.log('✓ self-test passed on', platform)
