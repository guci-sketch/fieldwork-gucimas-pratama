import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPicFeedback, hasValidPicFeedback, canOpenPicEvaluation } from './picReviewIntegrity';
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';
test('evaluation gate requires name, adequate stroke and PNG signature data',()=>{
 assert.ok(!canOpenPicEvaluation('',15,png)); assert.ok(!canOpenPicEvaluation('QA PIC',0,png));
 assert.ok(!canOpenPicEvaluation('QA PIC',15,'data:image/svg+xml;base64,abc'));
 assert.ok(canOpenPicEvaluation('QA PIC',15,png));
});
test('rating must be integer 1–5 and feedback is bounded/private payload',()=>{
 for(const rating of [0,-1,6,1.5,NaN]) assert.throws(()=>buildPicFeedback(rating,'',[],''));
 for(const rating of [1,2,3,4,5]) assert.ok(hasValidPicFeedback(buildPicFeedback(rating,'PIC',['Petugas Ramah','x','Petugas Ramah'],'ok')));
 assert.equal(hasValidPicFeedback('[STRICT_BLIND_PIC_REVIEW] [Rating: 0/5]'),false);
 assert.equal(hasValidPicFeedback('Rating 5'),false);
 assert.ok(buildPicFeedback(4,'x'.repeat(500),[],'x'.repeat(2000)).length<1250);
});
