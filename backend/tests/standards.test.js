'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { request, rawRequest, db } = require('./helpers');

// ---------------------------------------------------------------------------
// Oracle 4: Standards Compliance — HTTP/REST conventions
// Plan tests #10, #20, #21, #23, #39
// ---------------------------------------------------------------------------

describe('Content-Type headers', () => {
  it('GET /health returns Content-Type application/json (#20)', async () => {
    const res = await rawRequest('GET', '/health');
    assert.equal(res.status, 200);
    assert.ok(res.headers['content-type'].includes('application/json'),
      `Expected application/json, got: ${res.headers['content-type']}`);
  });

  it('POST /api/swipes response has Content-Type application/json', async () => {
    const res = await rawRequest('POST', '/api/swipes', {
      body: { profileId: 'p_ct', profileName: 'Test', action: 'like' },
      contentType: 'application/json',
    });
    assert.equal(res.status, 201);
    assert.ok(res.headers['content-type'].includes('application/json'));
  });

  it('404 response has Content-Type application/json', async () => {
    const res = await rawRequest('GET', '/api/nonexistent');
    assert.equal(res.status, 404);
    assert.ok(res.headers['content-type'].includes('application/json'));
  });
});

describe('CORS headers', () => {
  it('responses include Access-Control-Allow-Origin header (#23)', async () => {
    const res = await rawRequest('GET', '/health');
    assert.ok(res.headers['access-control-allow-origin'],
      'CORS header should be present');
    assert.equal(res.headers['access-control-allow-origin'], '*');
  });

  it('POST responses include CORS headers', async () => {
    const res = await rawRequest('POST', '/api/swipes', {
      body: { profileId: 'p_cors', profileName: 'Test', action: 'like' },
      contentType: 'application/json',
    });
    assert.ok(res.headers['access-control-allow-origin']);
  });
});

describe('Status codes', () => {
  it('POST /api/swipes returns 201 for creation, not 200 (#21)', async () => {
    const res = await request('POST', '/api/swipes', {
      profileId: 'p_201',
      profileName: 'Test',
      action: 'like',
    });
    assert.equal(res.status, 201, 'Should use 201 Created, not 200 OK');
  });
});

describe('Empty/missing body handling', () => {
  it('POST /api/swipes with empty body returns 400 (#10)', async () => {
    const res = await rawRequest('POST', '/api/swipes', {
      body: '{}',
      contentType: 'application/json',
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  it('POST /api/swipes with no body at all returns 400', async () => {
    const res = await rawRequest('POST', '/api/swipes', {
      contentType: 'application/json',
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });
});

describe('Data trimming in DB', () => {
  it('profileId and profileName are trimmed in the DB (#39)', async () => {
    await request('POST', '/api/swipes', {
      profileId: '  p_trim  ',
      profileName: '  Trimmed Name  ',
      action: 'like',
    });

    // Verify via GET that trimmed values are returned
    const res = await request('GET', '/api/swipes');
    const swipe = res.body.swipes[0];
    assert.equal(swipe.profileId, 'p_trim', 'profileId should have no leading/trailing spaces');
    assert.equal(swipe.profileName, 'Trimmed Name', 'profileName should have no leading/trailing spaces');

    // Also verify directly in DB
    const row = db.prepare('SELECT profile_id, profile_name FROM swipes ORDER BY id DESC LIMIT 1').get();
    assert.equal(row.profile_id, 'p_trim');
    assert.equal(row.profile_name, 'Trimmed Name');
  });
});
