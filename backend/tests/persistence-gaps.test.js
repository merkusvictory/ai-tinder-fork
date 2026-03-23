'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, db } = require('./helpers');

// ---------------------------------------------------------------------------
// These tests expose data that is computed but never persisted.
// They all FAIL against the current implementation.
// ---------------------------------------------------------------------------

describe('Match result persistence', () => {
  it('GET /api/swipes should include the matched field for each swipe', async () => {
    // POST returns matched:true/false, but GET doesn't — the matched field
    // is computed at swipe time and then thrown away, never stored in the DB.
    await request('POST', '/api/swipes', {
      profileId: 'p_1',
      profileName: 'Alex',
      action: 'like',
    });

    const res = await request('GET', '/api/swipes');
    const swipe = res.body.swipes[0];

    // FAILS: swipe.matched is undefined because the swipes table has no matched column
    assert.equal(typeof swipe.matched, 'boolean',
      'Each swipe should include whether it resulted in a match');
  });

  it('GET /api/swipes/stats should include a match count', async () => {
    // A Tinder-like app should track how many swipes resulted in matches.
    // Currently stats only counts like/nope/superlike — no match tracking.
    for (let i = 0; i < 50; i++) {
      await request('POST', '/api/swipes', {
        profileId: `p_${i}`,
        profileName: 'Test',
        action: 'like',
      });
    }

    const res = await request('GET', '/api/swipes/stats');

    // FAILS: res.body.matches is undefined — stats doesn't track matches at all
    assert.equal(typeof res.body.matches, 'number',
      'Stats should include a count of matches');
    assert.ok(res.body.matches >= 0, 'Match count should be non-negative');
  });
});

describe('User identity persistence', () => {
  it('userId should be stored with the swipe record', async () => {
    // The userId is sent with the swipe but only used for push notifications,
    // then discarded. It's never written to the swipes table. This means
    // there's no way to retrieve a specific user's swipe history.
    await request('POST', '/api/swipes', {
      profileId: 'p_1',
      profileName: 'Alex',
      action: 'like',
      userId: 'u_test_123',
    });

    const res = await request('GET', '/api/swipes');
    const swipe = res.body.swipes[0];

    // FAILS: swipe.userId is undefined — not in the DB schema
    assert.equal(swipe.userId, 'u_test_123',
      'Swipe should be associated with the user who made it');
  });

  it('should be able to filter swipes by userId', async () => {
    // Without userId stored, there's no way to get "my swipes" vs "all swipes"
    await request('POST', '/api/swipes', {
      profileId: 'p_1', profileName: 'A', action: 'like', userId: 'u_alice',
    });
    await request('POST', '/api/swipes', {
      profileId: 'p_2', profileName: 'B', action: 'nope', userId: 'u_bob',
    });

    // FAILS: the endpoint doesn't support query parameter filtering
    const res = await request('GET', '/api/swipes?userId=u_alice');
    assert.equal(res.body.swipes.length, 1,
      'Should only return swipes for the requested user');
    assert.equal(res.body.swipes[0].userId, 'u_alice');
  });
});
