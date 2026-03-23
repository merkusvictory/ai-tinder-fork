'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, db } = require('./helpers');

// ---------------------------------------------------------------------------
// Oracle 2: State Transition — does state change correctly?
// Plan tests #4, #6, #32
// ---------------------------------------------------------------------------

describe('Write-then-read consistency', () => {
  it('after POST swipe, GET /api/swipes includes that swipe (#4)', async () => {
    const created = await request('POST', '/api/swipes', {
      profileId: 'p_abc',
      profileName: 'Alex',
      action: 'like',
    });

    const res = await request('GET', '/api/swipes');
    const found = res.body.swipes.find(s => s.id === created.body.id);
    assert.ok(found, 'The just-created swipe should appear in GET results');
    assert.equal(found.profileId, 'p_abc');
    assert.equal(found.profileName, 'Alex');
    assert.equal(found.action, 'like');
  });

  it('after POST swipe, GET /api/swipes/stats total increments by 1 (#5 variant)', async () => {
    const before = await request('GET', '/api/swipes/stats');
    await request('POST', '/api/swipes', {
      profileId: 'p_inc',
      profileName: 'Test',
      action: 'nope',
    });
    const after = await request('GET', '/api/swipes/stats');
    assert.equal(after.body.total, before.body.total + 1);
    assert.equal(after.body.nope, before.body.nope + 1);
  });
});

describe('Push subscription persistence', () => {
  beforeEach(() => db.exec('DELETE FROM push_subscriptions'));

  it('POST push subscribe stores the subscription in the DB (#6)', async () => {
    await request('POST', '/api/push/subscribe', {
      userId: 'u_verify',
      subscription: {
        endpoint: 'https://example.com/push/verify',
        keys: { p256dh: 'testkey', auth: 'testauth' },
      },
    });

    // Verify directly in the DB
    const row = db.prepare(
      'SELECT subscription FROM push_subscriptions WHERE user_id = ?'
    ).get('u_verify');
    assert.ok(row, 'Subscription row should exist in DB');
    const parsed = JSON.parse(row.subscription);
    assert.equal(parsed.endpoint, 'https://example.com/push/verify');
    assert.equal(parsed.keys.p256dh, 'testkey');
    assert.equal(parsed.keys.auth, 'testauth');
  });
});

describe('Swipe ordering', () => {
  it('swipes are returned newest-first (descending by id) (#32)', async () => {
    const ids = [];
    for (let i = 0; i < 5; i++) {
      const res = await request('POST', '/api/swipes', {
        profileId: `p_order_${i}`,
        profileName: `User${i}`,
        action: 'like',
      });
      ids.push(res.body.id);
    }

    const res = await request('GET', '/api/swipes');
    const returnedIds = res.body.swipes.map(s => s.id);
    // Should be newest first — reversed order of creation
    assert.deepEqual(returnedIds, [...ids].reverse());
  });
});
