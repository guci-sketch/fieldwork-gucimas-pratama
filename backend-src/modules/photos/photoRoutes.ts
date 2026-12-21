import { Router } from 'express';
import { query } from '../../db/pool.js';
import { asyncHandler, HttpError } from '../../utils/asyncHandler.js';
import { requireAuth, withTenant } from '../../middleware/auth.js';
import { assertOwnerOrAdmin } from '../workReports/reportMapper.js';
import { readPhoto, isEvidenceObjectKey } from './storage.js';
import { uuidParam } from '../../utils/validate.js';

export const photoRouter = Router();
photoRouter.use(requireAuth, withTenant);
photoRouter.param('id', uuidParam);

/**
 * Evidence photos are never served from a public bucket (PRD Section 50).
 * Every request is authenticated and checked against the owning work report
 * before the file is streamed back — the same access rule a Supabase
 * signed-URL policy would enforce in production.
 */
photoRouter.get(
  '/:id/file',
  asyncHandler(async (req, res) => {
    const rows = await query(
      `select dp.storage_path, dp.purged_at, wr.executor_id, wr.team_members, u.role as executor_role, u.is_active as executor_is_active from documentation_photos dp
       join work_reports wr on wr.id = dp.work_report_id
       join projects p on p.id = wr.project_id and p.company_id = wr.company_id
       left join users u on u.id = wr.executor_id and u.company_id = wr.company_id
       where dp.id = $1 and wr.company_id = $2`,
      [req.params.id, req.user!.companyId]
    );
    const photo = rows[0];
    if (!photo) throw new HttpError(404, 'Foto tidak ditemukan.');
    assertOwnerOrAdmin(req.user!, photo);
    if (photo.purged_at) {
      // 410 Gone: the record still exists (see /admin/photos/purge) — only
      // the file was removed by the retention job. Distinct from 404 so the
      // frontend can show "purged" instead of a generic broken-image state.
      throw new HttpError(410, 'File foto ini telah dihapus sesuai kebijakan retensi penyimpanan.');
    }

    const encoded = typeof photo.storage_path === 'string'
      ? /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(photo.storage_path)
      : null;
    if (!encoded && !isEvidenceObjectKey(photo.storage_path)) {
      throw new HttpError(410, 'Format atau isi foto tidak tersedia.');
    }
    const buffer = encoded ? Buffer.from(encoded[2], 'base64') : await readPhoto(photo.storage_path);
    const contentType = encoded?.[1] ?? (/\.webp$/i.test(photo.storage_path) ? 'image/webp' : /\.png$/i.test(photo.storage_path) ? 'image/png' : 'image/jpeg');
    res.setHeader('Content-Type', contentType);
    // Cegah browser menebak tipe konten dari byte (file diunggah pengguna).
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buffer);
  })
);
