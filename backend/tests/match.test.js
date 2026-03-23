'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { request } = require('./helpers');

// ---------------------------------------------------------------------------
// Match logic (Oracle 5: Purpose / Business Logic)
// ---------------------------------------------------------------------------

describe('Match logic', () => {
  it('nope swipes never produce a match', async () => {
    const results = [];
    for (let i = 0; i < 50; i++) {
      const res = await request('POST', '/api/swipes', {
        profileId: `p_nope_${i}`,
        profileName: 'Test',
        action: 'nope',
      });
      results.push(res.body.matched);
    }
    const matches = results.filter(Boolean).length;
    assert.equal(matches, 0, 'nope should never match');
  });

  it('like swipes produce matches at roughly 30% rate', async () => {
    const results = [];
    for (let i = 0; i < 200; i++) {
      const res = await request('POST', '/api/swipes', {
        profileId: `p_like_${i}`,
        profileName: 'Test',
        action: 'like',
      });
      results.push(res.body.matched);
    }
    const matchRate = results.filter(Boolean).length / results.length;
    // Allow wide margin: 10%-50% (statistically almost impossible to fall outside)
    assert.ok(matchRate >= 0.10, `like match rate too low: ${matchRate}`);
    assert.ok(matchRate <= 0.50, `like match rate too high: ${matchRate}`);
  });

  it('superlike swipes produce matches at roughly 60% rate', async () => {
    const results = [];
    for (let i = 0; i < 200; i++) {
      const res = await request('POST', '/api/swipes', {
        profileId: `p_super_${i}`,
        profileName: 'Test',
        action: 'superlike',
      });
      results.push(res.body.matched);
    }
    const matchRate = results.filter(Boolean).length / results.length;
    // Allow wide margin: 40%-80%
    assert.ok(matchRate >= 0.40, `superlike match rate too low: ${matchRate}`);
    assert.ok(matchRate <= 0.80, `superlike match rate too high: ${matchRate}`);
  });

  it('swipe response always includes matched boolean', async () => {
    const res = await request('POST', '/api/swipes', {
      profileId: 'p_check',
      profileName: 'Test',
      action: 'like',
    });
    assert.equal(typeof res.body.matched, 'boolean');
  });
});
