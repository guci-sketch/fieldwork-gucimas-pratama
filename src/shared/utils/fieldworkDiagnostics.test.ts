import test from 'node:test';
import assert from 'node:assert/strict';
import { reportFailure } from './fieldworkDiagnostics';
test('diagnostics correlate safe code with user error and redact raw error and payload',()=>{
 const logs:unknown[][]=[]; const original=console.error; console.error=(...args)=>{logs.push(args)};
 try{
  const error={code:'42501',status:403,name:'ApiError',message:'secret@example.invalid TOKEN-SENSITIVE',details:'data:image/png;base64,SECRET'};
  const result=reportFailure('QA_STAGE',error,'Gagal.');
  assert.match(result.message,/Akses tidak tersedia/); assert.ok(result.message.includes(result.code));
  const chained=reportFailure('QA_UI',new Error(result.message),'Gagal kembali.');
  assert.equal(chained.code,result.code);
  const serialized=JSON.stringify(logs);
  assert.match(serialized,/42501/); assert.match(serialized,/QA_STAGE/); assert.ok(!serialized.includes('TOKEN-SENSITIVE')); assert.ok(!serialized.includes('secret@example')); assert.ok(!serialized.includes('base64'));
 }finally{console.error=original;}
});
