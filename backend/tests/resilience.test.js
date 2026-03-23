'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, rawRequest, db } = require('./helpers');

// ---------------------------------------------------------------------------
// Oracle 6: Error Handling / Resilience
// Plan tests #29, #30, #33, #34, #35, #36
// ---------------------------------------------------------------------------

describe('Invalid JSON body', () => {
  it('returns 400 for malformed JSON, not 500 (#35)', async () => {
    const res = await rawRequest('POST', '/api/swipes', {
      body: '{ invalid json !!!',
      contentType: 'application/json',
    });
    // Express's built-in JSON parser should catch this and return 400
    assert.ok(res.status === 400, `Expected 400, got ${res.status}`);
  });

  it('returns 400 for empty string body with JSON content-type', async () => {
    const res = await rawRequest('POST', '/api/swipes', {
      body: '',
      contentType: 'application/json',
    });
    assert.ok(res.status === 400, `Expected 400, got ${res.status}`);
  });
});

describe('Global error handler', () => {
  it('404 responses return structured JSON error, not HTML (#36)', async () => {
    const res = await rawRequest('GET', '/api/does-not-exist');
    assert.equal(res.status, 404);
    assert.equal(typeof res.body, 'object', 'Response should be JSON, not HTML or text');
    assert.ok(res.body.error, 'Should include error field');
    assert.equal(typeof res.body.error, 'string');
  });
});

describe('Push notification fire-and-forget', () => {
  beforeEach(() => {
    db.exec('DELETE FROM push_subscriptions');
    db.exec('DELETE FROM swipes');
  });

  it('swipe response returns promptly even when notification is attempted (#34)', async () => {
    // Subscribe with a fake endpoint that will fail
    await request('POST', '/api/push/subscribe', {
      userId: 'u_timing',
      subscription: {
        endpoint: 'https://fake-push-service.invalid/push',
        keys: { p256dh: 'fakekey123', auth: 'fakeauth123' },
      },
    });

    // Make many like swipes — some will match and trigger notification attempts.
    // The notification will fail (fake endpoint) but should NOT block the response.
    const start = Date.now();
    for (let i = 0; i < 10; i++) {
      const res = await request('POST', '/api/swipes', {
        profileId: `p_timing_${i}`,
        profileName: 'SpeedTest',
        action: 'superlike', // 60% match rate to trigger more notification attempts
        userId: 'u_timing',
      });
      assert.equal(res.status, 201, 'Each swipe should still return 201');
    }
    const elapsed = Date.now() - start;

    // 10 swipes should complete quickly — if notifications blocked,
    // each failed push would add seconds of timeout
    assert.ok(elapsed < 5000,
      `10 swipes took ${elapsed}ms — notifications may be blocking the response`);
  });

  it('match with userId and subscription does not crash the server (#29)', async () => {
    // Subscribe a user
    await request('POST', '/api/push/subscribe', {
      userId: 'u_match_test',
      subscription: {
        endpoint: 'https://fake-push-service.invalid/push',
        keys: { p256dh: 'key123', auth: 'auth123' },
      },
    });

    // Make superlikes until we get a match (very likely within 20 attempts at 60%)
    let gotMatch = false;
    for (let i = 0; i < 20; i++) {
      const res = await request('POST', '/api/swipes', {
        profileId: `p_match_${i}`,
        profileName: 'MatchTarget',
        action: 'superlike',
        userId: 'u_match_test',
      });
      assert.equal(res.status, 201, 'Server should not crash on notification attempt');
      if (res.body.matched) gotMatch = true;
    }
    assert.ok(gotMatch, 'At least one superlike should have matched within 20 tries');

    // Server should still be responsive after notification attempts
    const health = await request('GET', '/health');
    assert.equal(health.status, 200);
  });

  it('swipe without userId does not attempt notification (#30)', async () => {
    // Subscribe a user but DON'T send userId with the swipe
    await request('POST', '/api/push/subscribe', {
      userId: 'u_no_notify',
      subscription: {
        endpoint: 'https://fake-push-service.invalid/push',
        keys: { p256dh: 'key123', auth: 'auth123' },
      },
    });

    // Swipe without userId — should work fine, no notification attempted
    const res = await request('POST', '/api/swipes', {
      profileId: 'p_no_user',
      profileName: 'NoNotify',
      action: 'superlike',
      // no userId field
    });
    assert.equal(res.status, 201);

    // Subscription should remain untouched (no failed notification to clean it up)
    const row = db.prepare(
      'SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE user_id = ?'
    ).get('u_no_notify');
    assert.equal(row.cnt, 1, 'Subscription should not be affected by swipes without userId');
  });
});

describe('Expired push subscription cleanup', () => {
  beforeEach(() => {
    db.exec('DELETE FROM push_subscriptions');
    db.exec('DELETE FROM swipes');
  });

  it('subscription remains in DB after non-404/410 push failure (#33 partial)', async () => {
    // Insert subscription with fake endpoint — push will fail but NOT with 404/410,
    // so subscription should remain (only 404/410 triggers cleanup)
    await request('POST', '/api/push/subscribe', {
      userId: 'u_expire_test',
      subscription: {
        endpoint: 'https://fake-push-service.invalid/push',
        keys: { p256dh: 'key', auth: 'auth' },
      },
    });

    // Force matches by sending many superlikes
    for (let i = 0; i < 20; i++) {
      await request('POST', '/api/swipes', {
        profileId: `p_exp_${i}`,
        profileName: 'ExpireTest',
        action: 'superlike',
        userId: 'u_expire_test',
      });
    }

    // Give fire-and-forget a moment to settle
    await new Promise(r => setTimeout(r, 200));

    // Subscription should still exist — network errors don't trigger cleanup
    const row = db.prepare(
      'SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE user_id = ?'
    ).get('u_expire_test');
    assert.equal(row.cnt, 1,
      'Subscription should remain after non-404/410 push failures');
  });
});
