import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizedReviewNotes, hasCommittedReview, MAX_REVIEW_NOTES } from './adminReviewReceipt';

test('review notes are trimmed, required and bounded to server limit', () => {
  assert.equal(normalizedReviewNotes('   '), null);
  assert.equal(normalizedReviewNotes('  Sudah diperiksa  '), 'Sudah diperiksa');
  assert.equal(normalizedReviewNotes('a'.repeat(MAX_REVIEW_NOTES)), 'a'.repeat(MAX_REVIEW_NOTES));
  assert.equal(normalizedReviewNotes('a'.repeat(MAX_REVIEW_NOTES + 1)), null);
});
test('review receipt requires exact report, status, authenticated reviewer, timestamp and submitted notes', () => {
  const expected = { id: 'report-a', reviewerId: 'admin-a', notes: 'Sudah diperiksa' };
  const committed = { id: expected.id, status: 'REVIEWED' as const, reviewedBy: expected.reviewerId,
    reviewNotes: expected.notes, reviewedAt: '2026-12-21T00:00:00Z' };
  assert.ok(hasCommittedReview(committed, expected));
  for (const invalid of [
    {...committed, id: 'other'},
    {...committed, status: 'FLAGGED' as const},
    {...committed, reviewedBy: 'other'},
    {...committed, reviewedAt: null},
    {...committed, reviewedAt: 'invalid'},
    {...committed, reviewNotes: null},
    {...committed, reviewNotes: 'not submitted'},
  ]) assert.ok(!hasCommittedReview(invalid, expected));
});
