import { test } from 'node:test';
import assert from 'node:assert/strict';
import { receive } from '../src/lib/inbox-transfer.ts';

test('only requests a well-formed ticket and returns a preview',async()=>{
  const ticket = crypto.randomUUID();
  const hash = '#pride='+'a'.repeat(32)+'.'+ticket;
  let count = 0;
  const runtime = {async sendMessage(id:string,request:unknown) {
    count++;
    assert.equal(id,'a'.repeat(32));
    assert.deepEqual(request,{type:'openpride.capture',ticket});
    return {kind:'invite',value:'Concert'};
  }};
  await assert.rejects(receive(hash+'?other',runtime));
  assert.deepEqual(await receive(hash,runtime),{image:'',text:'Concert'});
  assert.equal(count,1);
  for (const value of [null,{kind:'poster',value:'data:text/html,hi'},{kind:'link',value:'javascript:void(0)'}])
    await assert.rejects(receive(hash,{sendMessage:async()=>value}));
});
