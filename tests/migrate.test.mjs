import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {migrate} from '../desktop/migrate.cjs'

test('settings move from MovaKey to MovaFlip, and MovaKey wins over an older Luma',()=>{
  const root=mkdtempSync(join(tmpdir(),'movaflip-'))
  const target=join(root,'MovaFlip')
  for(const [name,words] of [['MovaKey','["новіше"]'],['Luma','["старе"]']]){
    mkdirSync(join(root,name,'Local Storage','leveldb'),{recursive:true})
    writeFileSync(join(root,name,'Local Storage','leveldb','000003.log'),'ignored='+words)
  }
  for(const old of ['MovaKey','Luma'])if(migrate(join(root,old),target))break
  assert.equal(readFileSync(join(target,'Local Storage','leveldb','000003.log'),'utf8'),'ignored=["новіше"]')
  assert.equal(migrate(join(root,'Luma'),target),false)
})

test('settings move from Luma to MovaFlip once, the cloud key does not',()=>{
  const root=mkdtempSync(join(tmpdir(),'movaflip-'))
  const legacy=join(root,'Luma'), target=join(root,'MovaFlip')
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
