const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_jwt_secret_for_unit_tests';

// In-memory store for mocked Knex DB
const store = {
  users: [],
  documents: [
    {
      id: 'doc-1',
      filename: 'receipt.png',
      storage_key: 'nonexistent-file.png',
      status: 'completed',
      uploaded_by: 'user-1',
    },
  ],
  extracted_fields: [],
  review_actions: [],
};

// Minimal Knex query builder mock
function createDbMock() {
  const db = (table) => {
    let whereClause = {};
    let whereInClause = null;

    const builder = {
      where(cond) {
        whereClause = { ...whereClause, ...cond };
        return builder;
      },
      whereIn(col, vals) {
        whereInClause = { col, vals };
        return builder;
      },
      orderBy() {
        return builder;
      },
      async first() {
        const rows = store[table] || [];
        return rows.find((r) =>
          Object.entries(whereClause).every(([k, v]) => r[k] === v)
        );
      },
      insert(data) {
        const items = Array.isArray(data) ? data : [data];
        const inserted = items.map((item, idx) => ({
          id: item.id || `${table}-${store[table].length + idx + 1}`,
          ...item,
        }));
        store[table].push(...inserted);
        return {
          returning: async () => inserted,
          then: (resolve) => resolve(inserted),
        };
      },
      async update(fields) {
        const rows = store[table] || [];
        let count = 0;
        for (const r of rows) {
          if (Object.entries(whereClause).every(([k, v]) => r[k] === v)) {
            Object.assign(r, fields);
            count++;
          }
        }
        return count;
      },
      async del() {
        const rows = store[table] || [];
        const beforeLen = rows.length;
        store[table] = rows.filter(
          (r) => !Object.entries(whereClause).every(([k, v]) => r[k] === v)
        );
        return beforeLen - store[table].length;
      },
      then(resolve) {
        let rows = store[table] || [];
        rows = rows.filter((r) =>
          Object.entries(whereClause).every(([k, v]) => r[k] === v)
        );
        if (whereInClause) {
          rows = rows.filter((r) => whereInClause.vals.includes(r[whereInClause.col]));
        }
        resolve(rows);
      },
    };
    return builder;
  };

  db.transaction = async () => {
    const trx = (table) => db(table);
    trx.commit = async () => {};
    trx.rollback = async () => {};
    return trx;
  };

  return db;
}

// Stub db, queue, and email service in require.cache before loading app
const dbPath = require.resolve('../src/db/connection');
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: createDbMock(),
};

const queuePath = require.resolve('../src/workers/queue');
require.cache[queuePath] = {
  id: queuePath,
  filename: queuePath,
  loaded: true,
  exports: {
    documentQueue: { add: async () => ({ id: 'mock-job-1' }) },
    connection: {},
  },
};

const emailPath = require.resolve('../src/services/email.service');
require.cache[emailPath] = {
  id: emailPath,
  filename: emailPath,
  loaded: true,
  exports: { sendVerificationEmail: async () => null },
};

const app = require('../src/index');
const { validateFields, REQUIRED_FIELDS } = require('../src/services/validation.service');
const { getJwtSecret } = require('../src/config/env');

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

describe('Auth & Security', () => {
  it('forces role="user" even if role="admin" is sent on /api/auth/register', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'newuser@example.com',
        password: 'password123',
        role: 'admin',
      }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.data.user.role, 'user');
  });

  it('throws in production if JWT_SECRET is missing', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.JWT_SECRET;
      assert.throws(() => getJwtSecret(), /JWT_SECRET/);
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.JWT_SECRET = prevSecret;
    }
  });
});

describe('Documents Ownership, DELETE, and Validation', () => {
  const ownerToken = jwt.sign({ id: 'user-1', email: 'u1@example.com', role: 'user' }, process.env.JWT_SECRET);
  const otherToken = jwt.sign({ id: 'user-2', email: 'u2@example.com', role: 'user' }, process.env.JWT_SECRET);

  it('rejects unauthenticated requests with 401', async () => {
    const res = await fetch(`${baseUrl}/api/documents`);
    assert.equal(res.status, 401);
  });

  it('rejects invalid PATCH /api/documents/:id/fields payload via Zod', async () => {
    const res = await fetch(`${baseUrl}/api/documents/doc-1/fields`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ updates: [{ field_name: '', new_value: '10.00' }] }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  });

  it('accepts valid PATCH /api/documents/:id/fields payload', async () => {
    const res = await fetch(`${baseUrl}/api/documents/doc-1/fields`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
      },
      body: JSON.stringify({ updates: [{ field_name: 'total_amount', new_value: '25.50' }] }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
  });

  it('prevents non-owner from deleting another user document', async () => {
    const res = await fetch(`${baseUrl}/api/documents/doc-1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    assert.equal(res.status, 404);
  });

  it('allows owner to delete their own document', async () => {
    const res = await fetch(`${baseUrl}/api/documents/doc-1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
  });
});

describe('Validation Service (CORD receipt rules)', () => {
  it('requires only total_amount and does not flag missing merchant/invoice fields', () => {
    assert.deepEqual(REQUIRED_FIELDS, ['total_amount']);
    const result = validateFields({
      total_amount: { value: '15.00', confidence: 0.95, source: 'layoutlmv3_cord_easyocr' },
    });
    assert.equal(result.needsReview, false);
    assert.deepEqual(result.flags, []);
  });

  it('flags missing total_amount, low confidence, and arithmetic mismatch', () => {
    const missing = validateFields({});
    assert.equal(missing.needsReview, true);
    assert.ok(missing.flags.includes('total_amount_missing'));

    const mismatch = validateFields({
      subtotal: { value: '10.00', confidence: 0.92 },
      tax: { value: '1.00', confidence: 0.70 },
      total_amount: { value: '15.00', confidence: 0.95 },
    });
    assert.equal(mismatch.needsReview, true);
    assert.ok(mismatch.flags.includes('tax_low_confidence'));
    assert.ok(mismatch.flags.includes('arithmetic_mismatch'));
  });
});
