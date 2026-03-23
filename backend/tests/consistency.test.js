'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { request } = require('./helpers');

// ---------------------------------------------------------------------------
// Cross-endpoint consistency (Oracle 1)
// ---------------------------------------------------------------------------

describe('Cross-endpoint consistency', () => {
  it('stats total matches the number of swipes returned by GET /api/swipes', async () => {
    await request('POST', '/api/swipes', { profileId: 'p_1', profileName: 'A', action: 'like' });
    await request('POST', '/api/swipes', { profileId: 'p_2', profileName: 'B', action: 'nope' });
    await request('POST', '/api/swipes', { profileId: 'p_3', profileName: 'C', action: 'superlike' });

    const swipesRes = await request('GET', '/api/swipes');
    const statsRes = await request('GET', '/api/swipes/stats');

    assert.equal(swipesRes.body.swipes.length, statsRes.body.total);
  });

  it('stats breakdown sums to total', async () => {
    await request('POST', '/api/swipes', { profileId: 'p_1', profileName: 'A', action: 'like' });
    await request('POST', '/api/swipes', { profileId: 'p_2', profileName: 'B', action: 'nope' });
    await request('POST', '/api/swipes', { profileId: 'p_3', profileName: 'C', action: 'superlike' });
    await request('POST', '/api/swipes', { profileId: 'p_4', profileName: 'D', action: 'like' });

    const res = await request('GET', '/api/swipes/stats');
    assert.equal(res.body.like + res.body.nope + res.body.superlike, res.body.total);
  });

  it('GET /api/swipes returns consistent ordering across multiple calls', async () => {
    await request('POST', '/api/swipes', { profileId: 'p_1', profileName: 'A', action: 'like' });
    await request('POST', '/api/swipes', { profileId: 'p_2', profileName: 'B', action: 'nope' });
    await request('POST', '/api/swipes', { profileId: 'p_3', profileName: 'C', action: 'superlike' });

    const res1 = await request('GET', '/api/swipes');
    const res2 = await request('GET', '/api/swipes');
    assert.deepEqual(res1.body.swipes, res2.body.swipes);
  });
});
