import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {migrate} from '../desktop/migrate.cjs'

test('settings move from Luma to MovaKey once, the cloud key does not',()=>{
  const root=mkdtempSync(join(tmpdir(),'movakey-'))
  const legacy=join(root,'Luma'), target=join(root,'MovaKey')
  mkdirSync(join(legacy,'Local Storage','leveldb'),{recursive:true})
  writeFileSync(join(legacy,'Local Storage','leveldb','000003.log'),'ignored=["олег"]')
  writeFileSync(join(legacy,'assistant.bin'),'secret')
  writeFileSync(join(legacy,'SingletonLock'),'')
  mkdirSync(target)
  assert.equal(migrate(legacy,target),true)
  assert.equal(readFileSync(join(target,'Local Storage','leveldb','000003.log'),'utf8'),'ignored=["олег"]')
  assert.equal(existsSync(join(target,'assistant.bin')),false)
  assert.equal(existsSync(join(target,'SingletonLock')),false)
  writeFileSync(join(legacy,'Local Storage','leveldb','000003.log'),'newer')
  assert.equal(migrate(legacy,target),false,'never twice, never over new data')
  assert.equal(readFileSync(join(target,'Local Storage','leveldb','000003.log'),'utf8'),'ignored=["олег"]')
  assert.equal(migrate(join(root,'none'),join(root,'fresh')),false)
})
