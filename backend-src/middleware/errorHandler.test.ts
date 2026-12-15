import test from 'node:test';
import assert from 'node:assert/strict';
import type { NextFunction, Request, Response } from 'express';
import { errorHandler } from './errorHandler.js';
import { HttpError } from '../utils/asyncHandler.js';

function responseFor(err: unknown, env: string | undefined) {
  const previous = process.env.NODE_ENV;
  if (env === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = env;
  let status = 0;
  let body: Record<string, unknown> = {};
  const res = {
    status(code: number) { status = code; return this; },
    json(value: Record<string, unknown>) { body = value; return this; },
  } as unknown as Response;
  const req = { body: { confidential: 'fixture-pic-note' }, headers: { authorization: 'fixture-auth' } } as Request;
  try {
    errorHandler(err, req, res, (() => {}) as NextFunction);
    return { status, body };
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
}

test('production unhandled DB errors have generic body and allowlisted log only', t => {
  const log = t.mock.method(console, 'error', () => {});
  const err = Object.assign(new Error('fixture-private-message'), {
    name: 'DatabaseError', code: '23505', detail: 'fixture-private-db-row',
    hint: 'fixture-private-hint', query: 'fixture-private-query',
  });
  const result = responseFor(err, 'production');
  assert.deepEqual(result, { status: 500, body: { error: 'Terjadi kesalahan pada server. Coba lagi sebentar lagi.' } });
  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, [
    '[error]', { event: 'server_error', status: 500, errorType: 'DatabaseError', code: '23505' },
  ]);
});

test('unknown or unset deployment environment fails closed; arbitrary fields and thrown strings stay out of logs', t => {
  const log = t.mock.method(console, 'error', () => {});
  const hostile = Object.assign(new Error('fixture-message'), {
    name: 'fixture-private-name', code: 'fixture-private-code', type: 'fixture-private-type',
  });
  for (const env of [undefined, 'staging']) {
    const result = responseFor(hostile, env);
    assert.equal(result.status, 500);
    assert.deepEqual(Object.keys(result.body), ['error']);
  }
  responseFor('fixture-thrown-secret', 'production');
  assert.deepEqual(log.mock.calls.map(call => call.arguments), [
    ['[error]', { event: 'server_error', status: 500, errorType: 'Error' }],
    ['[error]', { event: 'server_error', status: 500, errorType: 'Error' }],
    ['[error]', { event: 'server_error', status: 500, errorType: 'UnknownError' }],
  ]);
});

test('explicit development/test retains response diagnostics but never raw console objects', t => {
  const log = t.mock.method(console, 'error', () => {});
  const err = new TypeError('fixture-dev-error');
  for (const env of ['development', 'test']) {
    const { status, body } = responseFor(err, env);
    assert.equal(status, 500);
    assert.equal(body.details, err.message);
    assert.equal(body.stack, err.stack);
  }
  assert.deepEqual(log.mock.calls.map(call => call.arguments), [
    ['[error]', { event: 'server_error', status: 500, errorType: 'TypeError' }],
    ['[error]', { event: 'server_error', status: 500, errorType: 'TypeError' }],
  ]);
});

test('known HttpError and mapped upload, parse, DB format, locked-project errors preserve response contracts', t => {
  const log = t.mock.method(console, 'error', () => {});
  const cases: Array<[unknown, number, string]> = [
    [new HttpError(403, 'Anda tidak memiliki akses.'), 403, 'Anda tidak memiliki akses.'],
    [new HttpError(503, 'Layanan belum tersedia.'), 503, 'Layanan belum tersedia.'],
    [{ name: 'MulterError', code: 'LIMIT_FILE_SIZE', detail: 'fixture' }, 413, 'Ukuran foto terlalu besar. Kecilkan resolusi lalu coba lagi.'],
    [{ name: 'MulterError', code: 'LIMIT_UNEXPECTED_FILE' }, 400, 'Unggahan file tidak valid.'],
    [{ type: 'entity.too.large' }, 413, 'Data yang dikirim terlalu besar.'],
    [{ type: 'entity.parse.failed', body: 'fixture' }, 400, 'Format data (JSON) tidak valid.'],
    [{ code: '22P02', detail: 'fixture' }, 400, 'Format data yang dikirim tidak valid.'],
    [{ code: '22007' }, 400, 'Format data yang dikirim tidak valid.'],
    [{ code: '22008' }, 400, 'Format data yang dikirim tidak valid.'],
    [new Error('PROJECT_LOCKED fixture'), 409, 'Proyek sudah terkunci sejak check-in pertama dan tidak dapat diubah.'],
  ];
  for (const [err, status, message] of cases) {
    assert.deepEqual(responseFor(err, 'production'), { status, body: { error: message } });
  }
  assert.equal(log.mock.callCount(), 0);
});
