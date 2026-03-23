'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { request } = require('./helpers');

// ---------------------------------------------------------------------------
// These tests expose the lack of pagination and filtering on GET endpoints.
// Returning unbounded result sets is a scalability and performance risk.
// They all FAIL against the current implementation.
// ---------------------------------------------------------------------------

describe('GET /api/swipes pagination', () => {
  it('should support a limit query parameter', async () => {
    for (let i = 0; i < 5; i++) {
      await request('POST', '/api/swipes', {
        profileId: `p_${i}`, profileName: `User${i}`, action: 'like',
      });
    }

    // FAILS: the endpoint ignores query parameters and returns all rows
    const res = await request('GET', '/api/swipes?limit=2');
    assert.equal(res.status, 200);
    assert.equal(res.body.swipes.length, 2,
      'Should only return the number of swipes specified by limit');
  });

  it('should support an offset query parameter for paging', async () => {
    for (let i = 0; i < 5; i++) {
      await request('POST', '/api/swipes', {
        profileId: `p_${i}`, profileName: `User${i}`, action: 'like',
      });
    }

    const page1 = await request('GET', '/api/swipes?limit=2&offset=0');
    const page2 = await request('GET', '/api/swipes?limit=2&offset=2');

    // FAILS: no pagination support — both return all 5 swipes
    assert.equal(page1.body.swipes.length, 2);
    assert.equal(page2.body.swipes.length, 2);

    // Pages should not overlap
    const page1Ids = page1.body.swipes.map(s => s.id);
    const page2Ids = page2.body.swipes.map(s => s.id);
    const overlap = page1Ids.filter(id => page2Ids.includes(id));
    assert.equal(overlap.length, 0, 'Pages should contain different swipes');
  });

  it('should include total count in paginated response', async () => {
    for (let i = 0; i < 5; i++) {
      await request('POST', '/api/swipes', {
        profileId: `p_${i}`, profileName: `User${i}`, action: 'like',
      });
    }

    const res = await request('GET', '/api/swipes?limit=2');

    // FAILS: response has no total field
    assert.equal(typeof res.body.total, 'number',
      'Paginated response should include total count for UI to show page numbers');
    assert.equal(res.body.total, 5);
  });
});

describe('GET /api/swipes filtering', () => {
  it('should support filtering by action type', async () => {
    await request('POST', '/api/swipes', { profileId: 'p_1', profileName: 'A', action: 'like' });
    await request('POST', '/api/swipes', { profileId: 'p_2', profileName: 'B', action: 'nope' });
    await request('POST', '/api/swipes', { profileId: 'p_3', profileName: 'C', action: 'like' });

    // FAILS: no query parameter filtering support
    const res = await request('GET', '/api/swipes?action=like');
    assert.equal(res.body.swipes.length, 2,
      'Should only return swipes with the specified action');
    assert.ok(res.body.swipes.every(s => s.action === 'like'));
  });

  it('should support filtering by profileId', async () => {
    await request('POST', '/api/swipes', { profileId: 'p_1', profileName: 'A', action: 'like' });
    await request('POST', '/api/swipes', { profileId: 'p_2', profileName: 'B', action: 'nope' });

    // FAILS: no filtering support
    const res = await request('GET', '/api/swipes?profileId=p_1');
    assert.equal(res.body.swipes.length, 1);
    assert.equal(res.body.swipes[0].profileId, 'p_1');
  });
});

describe('GET /api/swipes/stats filtering', () => {
  it('should support stats filtered by userId', async () => {
    await request('POST', '/api/swipes', {
      profileId: 'p_1', profileName: 'A', action: 'like', userId: 'u_alice',
    });
    await request('POST', '/api/swipes', {
      profileId: 'p_2', profileName: 'B', action: 'nope', userId: 'u_bob',
    });

    // FAILS: stats are global, no per-user filtering
    // (also userId isn't stored, so this is doubly broken)
    const res = await request('GET', '/api/swipes/stats?userId=u_alice');
    assert.equal(res.body.total, 1,
      'Stats should be filterable by user');
    assert.equal(res.body.like, 1);
    assert.equal(res.body.nope, 0);
  });
});
