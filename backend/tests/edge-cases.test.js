'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { request } = require('./helpers');

// ---------------------------------------------------------------------------
// Error handling & edge cases (Oracle 3 + Oracle 6)
// ---------------------------------------------------------------------------

describe('Error handling & edge cases', () => {
  it('POST /api/swipes with action in wrong case returns 400', async () => {
    const res = await request('POST', '/api/swipes', {
      profileId: 'p_case',
      profileName: 'Test',
      action: 'LIKE',
    });
    assert.equal(res.status, 400);
  });

  it('POST /api/swipes with extra fields still succeeds', async () => {
    const res = await request('POST', '/api/swipes', {
      profileId: 'p_extra',
      profileName: 'Test',
      action: 'like',
      extraField: 'ignored',
      anotherField: 42,
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.profileId, 'p_extra');
  });

  it('POST /api/swipes with numeric profileId returns 400', async () => {
    const res = await request('POST', '/api/swipes', {
      profileId: 123,
      profileName: 'Test',
      action: 'like',
    });
    assert.equal(res.status, 400);
  });

  it('404 response includes JSON error field', async () => {
    const res = await request('GET', '/api/nonexistent');
    assert.equal(res.status, 404);
    assert.ok(res.body.error);
    assert.equal(typeof res.body.error, 'string');
  });

  it('PUT /api/swipes returns 404 (unsupported method)', async () => {
    const res = await request('PUT', '/api/swipes', {
      profileId: 'p_put',
      profileName: 'Test',
      action: 'like',
    });
    assert.equal(res.status, 404);
  });

  it('POST /api/swipes with very long profileName succeeds', async () => {
    const longName = 'A'.repeat(10000);
    const res = await request('POST', '/api/swipes', {
      profileId: 'p_long',
      profileName: longName,
      action: 'like',
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.profileName, longName);
  });

  it('accumulating many swipes reflects correctly in stats', async () => {
    for (let i = 0; i < 10; i++) {
      await request('POST', '/api/swipes', { profileId: `p_vol_${i}`, profileName: 'V', action: 'like' });
    }
    const res = await request('GET', '/api/swipes/stats');
    assert.equal(res.body.like, 10);
    assert.equal(res.body.total, 10);
  });
});
