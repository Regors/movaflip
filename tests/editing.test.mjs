import {test} from 'node:test'
import assert from 'node:assert/strict'
import {edit,follow,pending,choose,boundary} from '../src/editing.ts'

test('edit finds the changed region',()=>{
  assert.deepEqual(edit('abc','abXc'),{start:2,removed:0,delta:1})
  assert.deepEqual(edit('hello world','hello'),{start:5,removed:6,delta:-6})
  assert.deepEqual(edit('aaa','aaaa'),{start:3,removed:0,delta:1})
})

test('skipped words move with the text and survive a following space',()=>{
  const skipped=new Map([[6,'ghbdtn']])
  follow(skipped,'Hello ghbdtn','Hello ghbdtn ')
  assert.deepEqual([...skipped],[[6,'ghbdtn']])
  follow(skipped,'Hello ghbdtn ','Oh, Hello ghbdtn ')
  assert.deepEqual([...skipped],[[10,'ghbdtn']])
  follow(skipped,'Oh, Hello ghbdtn ','Oh, Hello ghbdtnx ')
  assert.deepEqual([...skipped],[[10,'ghbdtn']],'kept, but no longer matches the longer word')
  const other=new Map([[0,'rfr']])
  follow(other,'rfr ltkf','rfr  ltkf')
  assert.deepEqual([...other],[[0,'rfr']])
  follow(other,'rfr  ltkf','rf  ltkf')
  assert.deepEqual([...other],[],'editing inside the word forgets the skip')
})

test('the word being typed waits, a finished word does not',()=>{
  assert.equal(pending('Привет ghbd',11,true),true)
  assert.equal(pending('Привет ghbd',11,false),false)
  assert.equal(pending('Привет ghbd ',12,true),false)
  assert.equal(pending('ghbd rfr',4,true),true)
})

test('the suggestion at or before the caret is offered first',()=>{
  const tip=(start,end)=>({start,end})
  const tips=[tip(0,3),tip(10,14),tip(20,24)]
  assert.equal(choose(tips,12),tips[1])
  assert.equal(choose(tips,17),tips[1])
  assert.equal(choose(tips,1),tips[0])
  assert.equal(choose([tip(20,24)],2).start,20)
  assert.equal(choose([],2),undefined)
})

test('undo steps group words, not keystrokes',()=>{
  const last={kind:'',at:0,space:false}
  const steps=[...'hi there'].map((c,i)=>boundary('insertText',c,last,i*100))
  assert.deepEqual(steps,[true,false,false,true,false,false,false,false])
  assert.equal(boundary('deleteContentBackward',null,last,900),true)
  assert.equal(boundary('deleteContentBackward',null,last,1000),false)
  assert.equal(boundary('insertText','x',last,5000),true)
  assert.equal(boundary('insertText','y',last,9000),true,'a pause starts a new step')
  assert.equal(boundary('insertFromPaste','text',last,9100),true)
  assert.equal(boundary('insertFromPaste','text',last,9200),true,'each paste is its own step')
})
test('a space typed just before a skipped word keeps it',()=>{
  const skipped=new Map([[0,'rfr']])
  follow(skipped,'rfr','Ok rfr')
  assert.deepEqual([...skipped],[[3,'rfr']])
  follow(skipped,'Ok rfr','Ok xrfr')
  assert.deepEqual([...skipped],[[4,'rfr']],'kept by position; "xrfr" is a different word')
})
