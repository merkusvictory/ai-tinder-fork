'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, db } = require('./helpers');

// ---------------------------------------------------------------------------
// These tests expose inconsistencies in input sanitization.
// profileId and profileName are trimmed, but other fields are not.
// They all FAIL against the current implementation.
// ---------------------------------------------------------------------------

describe('Action field trimming', () => {
  it('should trim whitespace from the action field', async () => {
    // profileId and profileName are both trimmed before validation,
    // but action is validated raw. A user sending ' like ' gets 400
    // even though the intent is clear. This is inconsistent.
    const res = await request('POST', '/api/swipes', {
      profileId: 'p_1',
      profileName: 'Alex',
      action: ' like ',
    });

    // FAILS: returns 400 because ' like ' doesn't match 'like' in VALID_ACTIONS
    assert.equal(res.status, 201,
      'Action should be trimmed like profileId and profileName are');
    assert.equal(res.body.action, 'like');
  });

  it('should be case-insensitive for action matching', async () => {
    // Users or clients might send 'Like' or 'SUPERLIKE' — a robust API
    // should normalize case, not reject valid intent.
    const res = await request('POST', '/api/swipes', {
      profileId: 'p_1',
      profileName: 'Alex',
      action: 'Like',
    });

    // FAILS: action matching is case-sensitive, 'Like' is not in VALID_ACTIONS
    assert.equal(res.status, 201,
      'Action should be case-insensitive');
    assert.equal(res.body.action, 'like');
  });
});

describe('Push subscription created_at update on upsert', () => {
  it('should update created_at when re-subscribing', async () => {
    beforeEach(() => db.exec('DELETE FROM push_subscriptions'));

    // First subscription
    await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: { endpoint: 'https://example.com/push/v1' },
    });

    const firstRow = db.prepare(
      'SELECT created_at FROM push_subscriptions WHERE user_id = ?'
    ).get('u_test_1');

    // Wait a tick so timestamps differ
    await new Promise(r => setTimeout(r, 50));

    // Re-subscribe with new subscription
    await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: { endpoint: 'https://example.com/push/v2' },
    });

    const secondRow = db.prepare(
      'SELECT created_at FROM push_subscriptions WHERE user_id = ?'
    ).get('u_test_1');

    // FAILS: the ON CONFLICT clause only updates subscription, not created_at.
    // SQL: DO UPDATE SET subscription = excluded.subscription
    // It should also set: created_at = excluded.created_at
    assert.notEqual(firstRow.created_at, secondRow.created_at,
      'created_at should be updated when subscription is replaced');
  });
});

describe('Subscription validation depth', () => {
  it('should reject subscription without keys.p256dh', async () => {
    // The W3C Push API requires keys.p256dh and keys.auth for encryption.
    // The server only checks for endpoint — it will store a subscription
    // that can never actually receive encrypted push messages.
    const res = await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: {
        endpoint: 'https://example.com/push',
        // missing keys entirely
      },
    });

    // FAILS: returns 201 because only endpoint is validated
    assert.equal(res.status, 400,
      'Should reject subscription missing encryption keys');
  });

  it('should reject subscription without keys.auth', async () => {
    const res = await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: {
        endpoint: 'https://example.com/push',
        keys: { p256dh: 'validkey' },
        // missing keys.auth
      },
    });

    // FAILS: returns 201 because server doesn't validate keys depth
    assert.equal(res.status, 400,
      'Should reject subscription missing auth key');
  });

  it('should validate that endpoint is a valid URL', async () => {
    // The server only checks that endpoint exists and is truthy,
    // but doesn't validate it's actually a URL. This could store
    // garbage that will fail silently when a push is attempted.
    const res = await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: {
        endpoint: 'not-a-url',
        keys: { p256dh: 'a', auth: 'b' },
      },
    });

    // FAILS: returns 201 because any truthy string passes the endpoint check
    assert.equal(res.status, 400,
      'Should reject subscriptions with invalid endpoint URLs');
  });
});
