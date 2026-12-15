import { NextFunction, Request, Response } from 'express';
import { HttpError } from '../utils/asyncHandler.js';

interface KnownErrorShape {
  name?: unknown;
  code?: unknown;
  type?: unknown;
}

// Only stable diagnostic categories/codes, never arbitrary properties of an
// upstream error (SQL detail, request body, credentials, GPS, or PIC data).
const SAFE_ERROR_TYPES = new Set([
  'Error', 'TypeError', 'RangeError', 'SyntaxError', 'ReferenceError', 'AbortError',
  'AggregateError', 'DatabaseError', 'ZodError', 'AuthApiError', 'MulterError',
]);
const SAFE_ERROR_CODES = new Set([
  '22P02', '22007', '22008', '22023', '23502', '23503', '23505', '23514',
  '40001', '40P01', '42501', '42P01', '42703', '42883', '55P03', '57014',
  'P0001', 'PGRST116', 'PGRST202', 'PGRST204', 'ECONNRESET', 'ECONNREFUSED',
  'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'EPIPE',
]);

function safeServerError(err: unknown) {
  const e = err && typeof err === 'object' ? err as KnownErrorShape : {};
  const errorType = typeof e.name === 'string' && SAFE_ERROR_TYPES.has(e.name)
    ? e.name : err instanceof Error ? 'Error' : 'UnknownError';
  const code = typeof e.code === 'string' && SAFE_ERROR_CODES.has(e.code) ? e.code : undefined;
  return { event: 'server_error', status: 500, errorType, ...(code ? { code } : {}) };
}

/**
 * Pemetaan error → respons HTTP.
 *
 * Error tak terduga: production tidak mengirim pesan internal, SQL detail,
 * atau stack. Log server berisi metadata yang diizinkan, bukan error mentah.
 * Detail dan stack hanya pada mode development/test yang disebutkan secara
 * eksplisit; konfigurasi kosong fail closed. HttpError adalah kontrak pesan
 * publik dari route: jangan memasukkan pesan mentah upstream ke dalamnya.
 */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }

  const e = (err ?? {}) as KnownErrorShape;
  const message = err instanceof Error ? err.message : 'Unknown error';

  // multer (upload foto)
  if (e.name === 'MulterError') {
    if (e.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Ukuran foto terlalu besar. Kecilkan resolusi lalu coba lagi.' });
    }
    return res.status(400).json({ error: 'Unggahan file tidak valid.' });
  }

  // body-parser (express.json)
  if (e.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Data yang dikirim terlalu besar.' });
  }
  if (e.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Format data (JSON) tidak valid.' });
  }

  // PostgreSQL: invalid_text_representation (mis. UUID/enum/tanggal tidak valid dari input klien)
  if (e.code === '22P02' || e.code === '22007' || e.code === '22008') {
    return res.status(400).json({ error: 'Format data yang dikirim tidak valid.' });
  }

  // Trigger database: proyek terkunci setelah check-in pertama
  if (message.startsWith('PROJECT_LOCKED')) {
    return res.status(409).json({
      error: 'Proyek sudah terkunci sejak check-in pertama dan tidak dapat diubah.',
    });
  }

  console.error('[error]', safeServerError(err));
  const body: Record<string, unknown> = {
    error: 'Terjadi kesalahan pada server. Coba lagi sebentar lagi.',
  };
  if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') {
    body.details = message;
    body.stack = err instanceof Error ? err.stack : undefined;
  }
  return res.status(500).json(body);
}
