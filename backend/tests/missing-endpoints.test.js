'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, db } = require('./helpers');

// ---------------------------------------------------------------------------
// These tests expect endpoints that a Tinder-like app should have
// but that don't exist. They all FAIL against the current implementation.
// ---------------------------------------------------------------------------

describe('GET /api/swipes/:id — single swipe retrieval', () => {
  it('should return a single swipe by id', async () => {
    const created = await request('POST', '/api/swipes', {
      profileId: 'p_1',
      profileName: 'Alex',
      action: 'like',
    });

    // FAILS: no route for /api/swipes/:id — returns 404
    const res = await request('GET', `/api/swipes/${created.body.id}`);
    assert.equal(res.status, 200, 'Should return 200 for a valid swipe id');
    assert.equal(res.body.profileId, 'p_1');
    assert.equal(res.body.profileName, 'Alex');
  });

  it('should return 404 for a non-existent swipe id', async () => {
    const res = await request('GET', '/api/swipes/99999');

    // FAILS: the route doesn't exist, so this hits the catch-all 404,
    // but for the wrong reason — it should be "swipe not found",
    // not "route not found"
    assert.equal(res.status, 404);
    assert.ok(res.body.error.toLowerCase().includes('swipe'),
      'Error message should mention swipe, not just generic "Not found"');
  });
});

describe('DELETE /api/swipes/:id — undo a swipe', () => {
  it('should delete a swipe and return 200', async () => {
    const created = await request('POST', '/api/swipes', {
      profileId: 'p_1',
      profileName: 'Alex',
      action: 'like',
    });

    // FAILS: no DELETE endpoint for swipes
    const res = await request('DELETE', `/api/swipes/${created.body.id}`);
    assert.equal(res.status, 200, 'Should return 200 after successful deletion');

    // Verify it's actually gone
    const all = await request('GET', '/api/swipes');
    assert.equal(all.body.swipes.length, 0, 'Swipe should be removed from the list');
  });

  it('should decrement stats after deleting a swipe', async () => {
    const created = await request('POST', '/api/swipes', {
      profileId: 'p_1',
      profileName: 'Alex',
      action: 'like',
    });

    await request('DELETE', `/api/swipes/${created.body.id}`);

    // FAILS: can't delete swipes, so stats still show the original count
    const stats = await request('GET', '/api/swipes/stats');
    assert.equal(stats.body.like, 0, 'Stats should reflect the deletion');
    assert.equal(stats.body.total, 0);
  });
});

describe('GET /api/matches — view matched profiles', () => {
  it('should return only swipes that resulted in a match', async () => {
    // In a real Tinder app, users need to see their matches separately.
    // Seed enough swipes that some will probabilistically match.
    for (let i = 0; i < 30; i++) {
      await request('POST', '/api/swipes', {
        profileId: `p_${i}`,
        profileName: `User${i}`,
        action: 'superlike', // 60% match rate
      });
    }

    // FAILS: no /api/matches endpoint exists at all
    const res = await request('GET', '/api/matches');
    assert.equal(res.status, 200, 'Should have a matches endpoint');
    assert.ok(Array.isArray(res.body.matches), 'Should return a matches array');
    assert.ok(res.body.matches.length > 0, 'Some superlikes should have matched');
  });
});

describe('PATCH /api/swipes/:id — change a swipe action', () => {
  it('should allow changing a nope to a like (undo rejection)', async () => {
    const created = await request('POST', '/api/swipes', {
      profileId: 'p_1',
      profileName: 'Alex',
      action: 'nope',
    });

    // FAILS: no PATCH endpoint exists
    const res = await request('PATCH', `/api/swipes/${created.body.id}`, {
      action: 'like',
    });
    assert.equal(res.status, 200, 'Should allow updating a swipe action');
    assert.equal(res.body.action, 'like');
  });
});
