'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { request } = require('./helpers');

// ---------------------------------------------------------------------------
// Data integrity (Oracle 7)
// ---------------------------------------------------------------------------

describe('Data integrity', () => {
  it('swipedAt is a valid ISO 8601 timestamp', async () => {
    const res = await request('POST', '/api/swipes', {
      profileId: 'p_ts',
      profileName: 'Test',
      action: 'like',
    });
    const date = new Date(res.body.swipedAt);
    assert.ok(!isNaN(date.getTime()), 'swipedAt should be a valid date');
    // ISO format includes T and Z
    assert.ok(res.body.swipedAt.includes('T'), 'should contain T separator');
  });

  it('swipe IDs are sequential integers', async () => {
    const res1 = await request('POST', '/api/swipes', { profileId: 'p_1', profileName: 'A', action: 'like' });
    const res2 = await request('POST', '/api/swipes', { profileId: 'p_2', profileName: 'B', action: 'nope' });
    assert.equal(typeof res1.body.id, 'number');
    assert.ok(res2.body.id > res1.body.id, 'second id should be greater than first');
  });

  it('duplicate swipes are both stored (no deduplication)', async () => {
    const payload = { profileId: 'p_dup', profileName: 'Dup', action: 'like' };
    await request('POST', '/api/swipes', payload);
    await request('POST', '/api/swipes', payload);
    const res = await request('GET', '/api/swipes');
    const dupes = res.body.swipes.filter(s => s.profileId === 'p_dup');
    assert.equal(dupes.length, 2);
  });
});
