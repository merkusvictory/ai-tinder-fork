'use strict';

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, db } = require('./helpers');

// ---------------------------------------------------------------------------
// POST /api/push/subscribe
// ---------------------------------------------------------------------------

describe('POST /api/push/subscribe', () => {
  beforeEach(() => db.exec('DELETE FROM push_subscriptions'));

  it('subscribes a user and returns 201', async () => {
    const res = await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: { endpoint: 'https://example.com/push', keys: { p256dh: 'a', auth: 'b' } },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.message, 'Subscribed successfully.');
  });

  it('returns 400 when userId is missing', async () => {
    const res = await request('POST', '/api/push/subscribe', {
      subscription: { endpoint: 'https://example.com/push' },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  it('returns 400 when userId is empty whitespace', async () => {
    const res = await request('POST', '/api/push/subscribe', {
      userId: '   ',
      subscription: { endpoint: 'https://example.com/push' },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  it('returns 400 when subscription is missing', async () => {
    const res = await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  it('returns 400 when subscription has no endpoint', async () => {
    const res = await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: { keys: { p256dh: 'a', auth: 'b' } },
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  it('returns 400 when subscription is a string instead of object', async () => {
    const res = await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: 'not-an-object',
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  it('upserts subscription when same userId subscribes twice', async () => {
    await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: { endpoint: 'https://example.com/push/v1' },
    });
    const res = await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: { endpoint: 'https://example.com/push/v2' },
    });
    assert.equal(res.status, 201);
    // Verify only one row exists
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE user_id = ?').get('u_test_1');
    assert.equal(row.cnt, 1);
    // Verify it's the updated subscription
    const sub = db.prepare('SELECT subscription FROM push_subscriptions WHERE user_id = ?').get('u_test_1');
    const parsed = JSON.parse(sub.subscription);
    assert.equal(parsed.endpoint, 'https://example.com/push/v2');
  });
});

// ---------------------------------------------------------------------------
// DELETE /api/push/subscribe
// ---------------------------------------------------------------------------

describe('DELETE /api/push/subscribe', () => {
  beforeEach(() => db.exec('DELETE FROM push_subscriptions'));

  it('unsubscribes a user and returns 200', async () => {
    await request('POST', '/api/push/subscribe', {
      userId: 'u_test_1',
      subscription: { endpoint: 'https://example.com/push' },
    });
    const res = await request('DELETE', '/api/push/subscribe', {
      userId: 'u_test_1',
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.message, 'Unsubscribed successfully.');
    // Verify row is deleted
    const row = db.prepare('SELECT COUNT(*) AS cnt FROM push_subscriptions WHERE user_id = ?').get('u_test_1');
    assert.equal(row.cnt, 0);
  });

  it('returns 400 when userId is missing', async () => {
    const res = await request('DELETE', '/api/push/subscribe', {});
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  it('returns 200 for non-existent userId (no-op)', async () => {
    const res = await request('DELETE', '/api/push/subscribe', {
      userId: 'u_does_not_exist',
    });
    assert.equal(res.status, 200);
  });
});

// ---------------------------------------------------------------------------
// GET /api/push/vapid-public-key
// ---------------------------------------------------------------------------

describe('GET /api/push/vapid-public-key', () => {
  it('returns 200 with a publicKey string', async () => {
    const res = await request('GET', '/api/push/vapid-public-key');
    assert.equal(res.status, 200);
    assert.equal(typeof res.body.publicKey, 'string');
    assert.ok(res.body.publicKey.length > 0);
  });

  it('publicKey is valid base64url format', async () => {
    const res = await request('GET', '/api/push/vapid-public-key');
    assert.ok(/^[A-Za-z0-9\-_]+=*$/.test(res.body.publicKey));
  });
});
