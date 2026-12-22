import { checkOpenAccountResponsibilities } from '../../../src/shared/utils/accountWorkPreflight.js';
import { reportExportRows, reportRowsToCsv } from '../../../src/shared/utils/reportExportRows.js';
import { reportExecutorLabel } from '../../../src/shared/utils/reportPresentation.js';
import type { WorkReportListItem } from '../../../src/entities/types.js';
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../db/pool.js';
import { asyncHandler, HttpError } from '../../utils/asyncHandler.js';
import { requireAuth, requireRole, withTenant } from '../../middleware/auth.js';
import { ADMIN_ROLES } from '../../types.js';
import { getRiskConfig, updateRiskConfig, resetRiskConfig } from '../risk/riskConfigRepository.js';
import { logAction } from '../../utils/audit.js';
import { getReportOrThrow, mapReportFull } from '../workReports/reportMapper.js';
import { readPicFeedbackForCaller, getCallerClient } from '../../lib/callerSupabase.js';
import { previewPhotoPurge, purgeOldPhotos } from '../photos/retention.js';
import { uuidParam } from '../../utils/validate.js';
import { APP_TIMEZONE } from '../risk/riskEngine.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, withTenant, requireRole(...ADMIN_ROLES));
adminRouter.param('id', uuidParam);

// ==========================================
// USER MANAGEMENT ROUTES
// ==========================================

adminRouter.get('/users', asyncHandler(async (req, res) => {
  const rows = await query(
    "select id, name, email, nip, phone, role, is_active, created_at from users where company_id = $1 and role in ('ADMIN', 'TEKNISI_LAPANGAN') order by created_at desc",
    [req.user!.companyId]
  );
  res.json({ users: rows });
}));

// Old HTTP routes must use the same SQL authorization as the browser.
// Never bypass the same-tenant active ADMIN technician gate with a privileged UPDATE.
for(const [path,active] of [['suspend',false],['activate',true]] as const){
  adminRouter.post(`/users/:id/${path}`,asyncHandler(async(req,res)=>{
    res.set('Cache-Control','no-store');
    const caller=getCallerClient(req);
    if(!active) {
      const preflight=await checkOpenAccountResponsibilities(caller,req.user!.companyId!,req.params.id);
      if(preflight === 'UNKNOWN') throw new HttpError(409,'Status pekerjaan aktif belum dapat dipastikan.');
      if(preflight === 'OPEN') throw new HttpError(409,'Teknisi masih memiliki tanggung jawab pada tugas terbuka.');
    }
    const {error}=await caller.rpc('admin_set_user_active',{p_user_id:req.params.id,p_active:active});
    if(error?.code==='42501') throw new HttpError(403,'Akses untuk mengubah status akun ditolak.');
    if(error) throw new HttpError(503,'Status akun belum dapat diperbarui. Muat ulang daftar pengguna.');
    res.json({success:true});
  }));
}

// Preserve historical assignments, signatures and audit attribution. Disabling
// an account is reversible; permanent deletion requires a separate retention policy.
adminRouter.delete('/users/:id', (_req,res)=>{
  res.set('Cache-Control','no-store');
  res.status(409).json({error:'Nonaktifkan akun untuk mempertahankan riwayat pekerjaan.'});
});

// Creation is handled exclusively by accountRouter via service-only RUN-AB RPC.
adminRouter.get('/invites', asyncHandler(async (req, res) => {
  const companyId = req.user!.companyId!;
  const rows = await query<{ id: string; company_id: string; payload: any; created_at: string }>(
    'select id, company_id, payload, created_at from invites where company_id = $1 order by created_at desc',
    [companyId]
  );
  res.json({
    invites: rows.map(r => ({
      id: r.id,
      companyId: r.company_id,
      companyName: r.payload?.companyName || '',
      role: r.payload?.role || 'TEKNISI_LAPANGAN',
      createdBy: r.payload?.createdBy || '',
      createdAt: r.created_at,
      expiresAt: r.payload?.expiresAt || '',
      used: Boolean(r.payload?.used),
      usedBy: r.payload?.usedBy || null,
    })),
  });
}));

adminRouter.delete('/invites/:token', asyncHandler(async (req, res) => {
  const companyId = req.user!.companyId!;
  const { token } = req.params;
  await query('delete from invites where id = $1 and company_id = $2', [token, companyId]);
  res.json({ success: true });
}));

// ==========================================


const filterSchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  timeStart: z.string().optional(), // "HH:MM", applied to check_in_at's local time
  timeEnd: z.string().optional(),
  executorId: z.string().optional(),
  projectId: z.string().optional(),
  riskLevel: z.string().optional(),
  status: z.string().optional(),
  serviceType: z.string().optional(),
  search: z.string().optional(),
  page: z.coerce.number().min(1).optional(),
  limit: z.coerce.number().min(1).max(5000).optional(),
});

/**
 * PRD Section 28: filtering must happen in the database, not on data already
 * downloaded to the browser. Every clause below is optional and additive
 * (PRD Section 29 — filters combine with AND).
 */
function buildReportFilter(q: z.infer<typeof filterSchema>, companyId: string) {
  // SELALU dibatasi perusahaan: klausa pertama, tak bisa dilewati oleh filter lain.
  const clauses: string[] = ['wr.company_id = $1'];
  const params: unknown[] = [companyId];
  let i = 2;

  if (q.startDate) {
    clauses.push(`(wr.created_at at time zone $${i++})::date >= $${i++}::date`);
    params.push(APP_TIMEZONE, q.startDate);
  }
  if (q.endDate) {
    clauses.push(`(wr.created_at at time zone $${i++})::date <= $${i++}::date`);
    params.push(APP_TIMEZONE, q.endDate);
  }
  if (q.timeStart) {
    clauses.push(`(wr.check_in_at is null or (wr.check_in_at at time zone $${i++})::time >= $${i++}::time)`);
    params.push(APP_TIMEZONE, q.timeStart);
  }
  if (q.timeEnd) {
    clauses.push(`(wr.check_in_at is null or (wr.check_in_at at time zone $${i++})::time <= $${i++}::time)`);
    params.push(APP_TIMEZONE, q.timeEnd);
  }
  if (q.executorId && q.executorId !== 'ALL') {
    clauses.push(`wr.executor_id = $${i++}`);
    params.push(q.executorId);
  }
  if (q.projectId && q.projectId !== 'ALL') {
    clauses.push(`wr.project_id = $${i++}`);
    params.push(q.projectId);
  }
  if (q.riskLevel && q.riskLevel !== 'ALL') {
    clauses.push(`wr.risk_level = $${i++}`);
    params.push(q.riskLevel);
  }
  if (q.status === 'FINISHED') {
    clauses.push("wr.status in ('COMPLETED','REVIEWED','FLAGGED') and wr.check_out_at is not null");
  } else if (q.status && q.status !== 'ALL') {
    clauses.push(`wr.status = $${i++}`);
    params.push(q.status);
  }
  if (q.serviceType && q.serviceType !== 'ALL') {
    clauses.push(`p.service_type = $${i++}`);
    params.push(q.serviceType);
  }
  if (q.search && q.search.trim()) {
    clauses.push(`(p.project_name ilike $${i} or u.name ilike $${i})`);
    params.push(`%${q.search.trim()}%`);
    i++;
  }

  return { where: clauses.length ? `where ${clauses.join(' and ')}` : '', params };
}

const REPORT_LIST_SQL = `
  select wr.id, wr.status, wr.check_in_at, wr.check_out_at, wr.duration_seconds,
         wr.risk_score, wr.risk_level, wr.check_in_distance, wr.check_out_distance,
         wr.check_in_valid, wr.check_out_valid, wr.created_at,
         p.id as project_id, p.project_name, p.client_name, p.address, p.service_type, p.focus_target, p.target_focus,
         u.id as executor_id, wr.executor_id as assigned_executor_id, u.name as executor_name,
         tr.application_method, tr.chemical_name, tr.dosage
  from work_reports wr
  join projects p on p.id = wr.project_id and p.company_id = wr.company_id
  left join users u on u.id = wr.executor_id and u.company_id = wr.company_id
  left join treatment_records tr on tr.work_report_id = wr.id
`;

/** pg may return Date objects; never reinterpret zoneless or invalid strings. */
function recordedValue(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.valueOf()) ? value.toISOString() : null;
  return typeof value === 'string' ? value : null;
}

export function mapListRow(r: any): WorkReportListItem {
  return {
    id: r.id,
    status: r.status,
    checkInAt: recordedValue(r.check_in_at),
    checkOutAt: recordedValue(r.check_out_at),
    durationSeconds: r.duration_seconds,
    riskScore: r.risk_score,
    riskLevel: r.risk_level,
    checkInValid: r.check_in_valid,
    checkOutValid: r.check_out_valid,
    checkInDistance: r.check_in_distance,
    checkOutDistance: r.check_out_distance,
    createdAt: recordedValue(r.created_at) ?? '',
    project: { id: r.project_id, name: r.project_name, clientName: r.client_name, address: r.address, serviceType: r.service_type, focusTarget: r.focus_target, targetFocus: typeof r.target_focus === 'string' ? JSON.parse(r.target_focus) : (r.target_focus || []) },
    executor: { id: r.executor_id ?? '', name: reportExecutorLabel(r.assigned_executor_id, r.executor_name) },
    treatmentSummary: r.chemical_name ? { applicationMethod: r.application_method, chemicalName: r.chemical_name, dosage: r.dosage } : null,
  };
}

adminRouter.get(
  '/reports',
  asyncHandler(async (req, res) => {
    const parsed = filterSchema.safeParse(req.query);
    if (!parsed.success) throw new HttpError(400, 'Filter tidak valid.');
    const { where, params } = buildReportFilter(parsed.data, req.user!.companyId!);
    
    // Total count for pagination
    const countResult = await query(`select count(*) as total from work_reports wr join projects p on p.id = wr.project_id and p.company_id = wr.company_id left join users u on u.id = wr.executor_id and u.company_id = wr.company_id ${where}`, params);
    const totalCount = parseInt(countResult[0].total, 10);
    
    // Pagination parameters
    const page = parsed.data.page || 1;
    const limit = parsed.data.limit || 20;
    const offset = (page - 1) * limit;
    
    // Add offset and limit params
    const queryParams = [...params, limit, offset];
    const limitParamIdx = params.length + 1;
    const offsetParamIdx = params.length + 2;

    const rows = await query(`${REPORT_LIST_SQL} ${where} order by wr.created_at desc, wr.id desc limit $${limitParamIdx} offset $${offsetParamIdx}`, queryParams);
    res.json({ reports: rows.map(mapListRow), count: rows.length, totalCount, page, totalPages: Math.ceil(totalCount / limit) });
  })
);

// PENTING: rute statis ini HARUS didaftarkan sebelum '/reports/:id'.
adminRouter.get(
  '/reports/export.csv',
  asyncHandler(async (req, res) => {
    const parsed = filterSchema.safeParse(req.query);
    if (!parsed.success) throw new HttpError(400, 'Filter tidak valid.');
    const { where, params } = buildReportFilter(parsed.data, req.user!.companyId!);
    // Match the browser's sanitized export columns, strict WIB formatting and
    // formula-escaping. Fail closed instead of silently exporting a partial set.
    const rows = await query(`${REPORT_LIST_SQL} ${where} order by wr.created_at desc, wr.id desc limit 5001`, params);
    if (!rows.length) throw new HttpError(404, 'Tidak ada laporan untuk diekspor.');
    if (rows.length > 5000) throw new HttpError(409, 'Hasil ekspor terlalu banyak. Persempit filter laporan.');
    const csv = reportRowsToCsv(reportExportRows(rows.map(mapListRow)));

    await logAction(req.user!, 'EXPORT_REPORTS', 'system', null, `Mengekspor ${rows.length} laporan ke CSV.`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="fieldwork-reports-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send('\uFEFF' + csv);
  })
);

adminRouter.get(
  '/reports/:id',
  asyncHandler(async (req, res) => {
    const report = await getReportOrThrow(req.params.id, req.user!.companyId!);
    const workReport = await mapReportFull(report);
    res.json({ workReport: { ...workReport, customerFeedback: await readPicFeedbackForCaller(req, report.id) } });
  })
);

const summaryQuerySchema = z.object({
  days: z.coerce.number().int().min(7).max(90).optional(),
});

const CANONICAL_STATUSES = ['COMPLETED', 'REVIEWED', 'WORKING', 'READY', 'DRAFT', 'FLAGGED'] as const;

adminRouter.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const parsed = summaryQuerySchema.safeParse(req.query);
    if (!parsed.success) throw new HttpError(400, 'Parameter periode ringkasan tidak valid.');
    const windowDays = parsed.data.days ?? 30;
    const companyId = req.user!.companyId!;

    const [kpiRows, trendRows, statusRows, priorityRows] = await Promise.all([
      query<{
        total: string;
        completed: string;
        working: string;
        flagged: string;
        high_risk: string;
        priority_unique: string;
        avg_duration: string | null;
        avg_risk: string | null;
        period_start: string;
        period_end: string;
      }>(`
        with bounds as (
          select
            ((now() at time zone $2)::date - ($3::int - 1)) as start_date,
            (now() at time zone $2)::date as end_date
        )
        select
          count(*) as total,
          count(*) filter (where wr.status in ('COMPLETED','REVIEWED','FLAGGED') and wr.check_out_at is not null) as completed,
          count(*) filter (where wr.status = 'WORKING') as working,
          count(*) filter (where wr.status = 'FLAGGED') as flagged,
          count(*) filter (where wr.risk_level in ('HIGH_RISK','CRITICAL')) as high_risk,
          count(*) filter (where wr.status = 'FLAGGED' or wr.risk_level in ('HIGH_RISK','CRITICAL')) as priority_unique,
          avg(wr.duration_seconds) filter (where wr.status in ('COMPLETED','REVIEWED','FLAGGED') and wr.check_out_at is not null and isfinite(wr.check_out_at) and wr.duration_seconds >= 0) as avg_duration,
          avg(wr.risk_score) as avg_risk,
          (select start_date::text from bounds) as period_start,
          (select end_date::text from bounds) as period_end
        from work_reports wr
        cross join bounds b
        where wr.company_id = $1
          and (wr.created_at at time zone $2)::date between b.start_date and b.end_date
      `, [companyId, APP_TIMEZONE, windowDays]),

      query<{
        day: string;
        total: string;
        completed: string;
        flagged: string;
      }>(`
        with days as (
          select generate_series(
            (now() at time zone $2)::date - ($3::int - 1),
            (now() at time zone $2)::date,
            interval '1 day'
          )::date as d
        )
        select
          days.d::text as day,
          count(wr.id) as total,
          count(wr.id) filter (where wr.status in ('COMPLETED','REVIEWED','FLAGGED') and wr.check_out_at is not null) as completed,
          count(wr.id) filter (where wr.status = 'FLAGGED') as flagged
        from days
        left join work_reports wr
          on wr.company_id = $1
         and (wr.created_at at time zone $2)::date = days.d
        group by days.d
        order by days.d asc
      `, [companyId, APP_TIMEZONE, windowDays]),

      query<{ status: string; count: string }>(`
        with bounds as (
          select
            ((now() at time zone $2)::date - ($3::int - 1)) as start_date,
            (now() at time zone $2)::date as end_date
        )
        select wr.status, count(*)::text as count
        from work_reports wr
        cross join bounds b
        where wr.company_id = $1
          and (wr.created_at at time zone $2)::date between b.start_date and b.end_date
        group by wr.status
      `, [companyId, APP_TIMEZONE, windowDays]),

      query<{
        id: string;
        project_id: string;
        project_name: string;
        client_name: string;
        service_type: string;
        executor_name: string | null;
        assigned_executor_id: string | null;
        status: string;
        risk_score: number;
        risk_level: string;
        check_in_valid: boolean | null;
        check_in_distance: number | null;
        duration_seconds: number | null;
        created_at: string;
      }>(`
        with bounds as (
          select
            ((now() at time zone $2)::date - ($3::int - 1)) as start_date,
            (now() at time zone $2)::date as end_date
        )
        select
          wr.id,
          p.id as project_id,
          p.project_name,
          p.client_name,
          p.service_type,
          u.name as executor_name, wr.executor_id as assigned_executor_id,
          wr.status,
          wr.risk_score,
          wr.risk_level,
          wr.check_in_valid,
          wr.check_in_distance,
          wr.duration_seconds,
          wr.created_at
        from work_reports wr
        join projects p on p.id = wr.project_id and p.company_id = wr.company_id
        left join users u on u.id = wr.executor_id and u.company_id = wr.company_id
        cross join bounds b
        where wr.company_id = $1
          and (wr.created_at at time zone $2)::date between b.start_date and b.end_date
          and (wr.status = 'FLAGGED' or wr.risk_level in ('HIGH_RISK', 'CRITICAL'))
        order by
          (case when wr.risk_level = 'CRITICAL' then 40 when wr.risk_level = 'HIGH_RISK' then 30 else 0 end
           + case when wr.status = 'FLAGGED' then 25 else 0 end) desc,
          wr.risk_score desc,
          wr.created_at desc
        limit 5
      `, [companyId, APP_TIMEZONE, windowDays]),
    ]);

    const s = kpiRows[0] || {
      total: '0',
      completed: '0',
      working: '0',
      flagged: '0',
      high_risk: '0',
      priority_unique: '0',
      avg_duration: null,
      avg_risk: null,
      period_start: '',
      period_end: '',
    };

    const statusMap = new Map<string, number>();
    for (const r of statusRows) {
      statusMap.set(r.status, Number(r.count));
    }

    res.json({
      totalJobs: Number(s.total),
      completedJobs: Number(s.completed),
      workingJobs: Number(s.working),
      flaggedJobs: Number(s.flagged),
      highRiskCount: Number(s.high_risk),
      avgDurationMinutes: s.avg_duration != null ? Math.round(Number(s.avg_duration) / 60) : null,
      avgRiskScore: s.avg_risk ? Math.round(Number(s.avg_risk)) : 0,
      windowDays,
      periodStart: s.period_start,
      periodEnd: s.period_end,
      generatedAt: new Date().toISOString(),
      priorityUniqueCount: Number(s.priority_unique),
      dailyTrend: trendRows.map(r => ({
        date: r.day,
        total: Number(r.total),
        completed: Number(r.completed),
        flagged: Number(r.flagged),
      })),
      statusBreakdown: CANONICAL_STATUSES.map(status => ({
        status,
        count: statusMap.get(status) ?? 0,
      })),
      priorityReports: priorityRows.map(r => ({
        id: r.id,
        projectId: r.project_id,
        projectName: r.project_name,
        clientName: r.client_name,
        serviceType: r.service_type,
        executorName: reportExecutorLabel(r.assigned_executor_id, r.executor_name),
        status: r.status,
        riskScore: Number(r.risk_score ?? 0),
        riskLevel: r.risk_level,
        checkInValid: r.check_in_valid,
        checkInDistance: r.check_in_distance != null ? Number(r.check_in_distance) : null,
        durationSeconds: r.duration_seconds != null ? Number(r.duration_seconds) : null,
        createdAt: recordedValue(r.created_at) ?? '',
      })),
    });
  })
);

adminRouter.get(
  '/executors',
  asyncHandler(async (req, res) => {
    const rows = await query(`
      select u.id, u.name, u.email, u.nip, u.phone, u.is_active,
        count(wr.id) as total_jobs,
        count(wr.id) filter (where wr.status in ('COMPLETED','REVIEWED','FLAGGED') and wr.check_out_at is not null) as completed_jobs,
        count(wr.id) filter (where wr.risk_level in ('HIGH_RISK','CRITICAL')) as high_risk_jobs,
        avg(wr.duration_seconds) filter (where wr.duration_seconds is not null) as avg_duration
      from users u
      left join work_reports wr on wr.executor_id = u.id and wr.company_id = u.company_id
      where u.role = 'TEKNISI_LAPANGAN' and u.company_id = $1
      group by u.id
      order by u.name asc
    `, [req.user!.companyId]);
    res.json({
      executors: rows.map(r => ({
        id: r.id, name: r.name, email: r.email, nip: r.nip, phone: r.phone, isActive: r.is_active,
        totalJobs: Number(r.total_jobs), completedJobs: Number(r.completed_jobs),
        highRiskJobs: Number(r.high_risk_jobs),
        avgDurationMinutes: r.avg_duration ? Math.round(Number(r.avg_duration) / 60) : 0,
      })),
    });
  })
);

const projectFilterSchema = z.object({
  search: z.string().optional(),
  serviceType: z.string().optional(),
  status: z.string().optional(),
  page: z.coerce.number().min(1).optional(),
  limit: z.coerce.number().min(1).max(500).optional(),
});

adminRouter.get(
  '/projects',
  asyncHandler(async (req, res) => {
    const parsed = projectFilterSchema.safeParse(req.query);
    if (!parsed.success) throw new HttpError(400, 'Filter tidak valid.');
    const q = parsed.data;
    
    let where = 'where p.company_id = $1';
    const params: unknown[] = [req.user!.companyId];
    let i = 2;
    
    if (q.search) {
      where += " and (p.project_name ilike $" + i + " or p.client_name ilike $" + i + " or p.address ilike $" + i + " or u.name ilike $" + i + ")";
      params.push("%" + q.search + "%");
      i++;
    }
    if (q.serviceType && q.serviceType !== 'ALL') {
      where += " and p.service_type = $" + i;
      params.push(q.serviceType);
      i++;
    }
    if (q.status === 'LOCKED') {
      where += " and p.locked_at is not null";
    } else if (q.status === 'OPEN') {
      where += " and p.locked_at is null";
    }
    
    const countResult = await query("select count(*) as total from projects p left join users u on u.id = p.created_by and u.company_id = p.company_id " + where, params);
    const totalCount = parseInt(countResult[0].total, 10);
    
    const page = q.page || 1;
    const limit = q.limit || 8;
    const offset = (page - 1) * limit;
    
    const queryParams = [...params, limit, offset];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const rows = await query("select p.*, u.name as created_by_name from projects p left join users u on u.id = p.created_by and u.company_id = p.company_id " + where + " order by p.created_at desc limit $" + limitIdx + " offset $" + offsetIdx, queryParams);
    
    res.json({
      totalCount,
      page,
      totalPages: Math.ceil(totalCount / limit),
      projects: rows.map(r => ({
        id: r.id, projectName: r.project_name, clientName: r.client_name, address: r.address,
        latitude: Number(r.latitude), longitude: Number(r.longitude), radius: r.radius,
        workDate: r.work_date, workType: r.work_type, serviceType: r.service_type, focusTarget: r.focus_target, targetFocus: typeof r.target_focus === 'string' ? JSON.parse(r.target_focus) : (r.target_focus || []),
        buildingAreaSqm: r.building_area_sqm !== null ? Number(r.building_area_sqm) : null,
        contractType: r.contract_type, warrantyMonths: r.warranty_months, nextServiceDate: r.next_service_date,
        createdByName: r.created_by_name, createdAt: r.created_at, lockedAt: r.locked_at,
      })),
    });
  })
);

adminRouter.get(
  '/audit-logs',
  asyncHandler(async (req, res) => {
    const rows = await query('select * from audit_logs where company_id = $1 order by created_at desc limit 200', [req.user!.companyId]);
    res.json({
      auditLogs: rows.map(r => ({
        id: r.id, userName: r.user_name, userRole: r.user_role, action: r.action,
        entityType: r.entity_type, entityId: r.entity_id, details: r.details, createdAt: r.created_at,
      })),
    });
  })
);

adminRouter.get(
  '/risk-config',
  asyncHandler(async (req, res) => {
    res.json({ riskConfig: await getRiskConfig(req.user!.companyId!) });
  })
);

const riskConfigUpdateSchema = z.object({
  lateCheckinThresholdMinutes: z.number().int().min(0).optional(),
  lateCheckinPoints: z.number().int().min(0).optional(),
  outsideRadiusPoints: z.number().int().min(0).optional(),
  shortDurationCriticalMinutes: z.number().int().min(0).optional(),
  shortDurationCriticalPoints: z.number().int().min(0).optional(),
  shortDurationWarningMinutes: z.number().int().min(0).optional(),
  shortDurationWarningPoints: z.number().int().min(0).optional(),
  minTotalPhotos: z.number().int().min(0).optional(),
  minTotalPhotosPoints: z.number().int().min(0).optional(),
  requireProgressPhoto: z.boolean().optional(),
  noProgressPhotoPoints: z.number().int().min(0).optional(),
  locationDriftThresholdMeters: z.number().int().min(0).optional(),
  locationDriftPoints: z.number().int().min(0).optional(),
  missingTreatmentRecordPoints: z.number().int().min(0).optional(),
  fumigationMissingAerationPoints: z.number().int().min(0).optional(),
  reviewThreshold: z.number().int().min(0).max(200).optional(),
  highRiskThreshold: z.number().int().min(0).max(200).optional(),
  criticalThreshold: z.number().int().min(0).max(200).optional(),
  lowRiskThreshold: z.number().int().min(0).max(200).optional(),
});

adminRouter.delete(
  '/risk-config',
  asyncHandler(async (req, res) => {
    const config = await resetRiskConfig(req.user!.companyId!);
    await logAction(req.user!, 'UPDATE_RISK_CONFIG', 'risk_config', null, 'Aturan risiko dikembalikan ke nilai bawaan.');
    res.json({ riskConfig: config });
  })
);

adminRouter.put(
  '/risk-config',
  asyncHandler(async (req, res) => {
    const parsed = riskConfigUpdateSchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, parsed.error.errors[0]?.message ?? 'Konfigurasi tidak valid.');
    const merged = { ...(await getRiskConfig(req.user!.companyId!)), ...parsed.data };
    if (!(merged.lowRiskThreshold <= merged.reviewThreshold && merged.reviewThreshold <= merged.highRiskThreshold && merged.highRiskThreshold <= merged.criticalThreshold)) {
      throw new HttpError(400, 'Ambang risiko harus berurutan: Low ≤ Review ≤ High ≤ Critical.');
    }
    if (merged.shortDurationCriticalMinutes > merged.shortDurationWarningMinutes) {
      throw new HttpError(400, 'Batas durasi kritis tidak boleh lebih besar dari batas durasi peringatan.');
    }
    const config = await updateRiskConfig(parsed.data, req.user!.id, req.user!.companyId!);
    await logAction(req.user!, 'UPDATE_CONFIG', 'system', null, 'Admin memperbarui konfigurasi risk engine.');
    res.json({ riskConfig: config });
  })
);

const purgeQuerySchema = z.object({
  olderThanMonths: z.coerce.number().int().min(1).max(60).optional(),
});

adminRouter.get(
  '/photos/purge-preview',
  asyncHandler(async (req, res) => {
    const parsed = purgeQuerySchema.safeParse(req.query);
    if (!parsed.success) throw new HttpError(400, 'Parameter tidak valid.');
    const preview = await previewPhotoPurge(parsed.data.olderThanMonths, req.user!.companyId!);
    res.json(preview);
  })
);

adminRouter.post(
  '/photos/purge',
  asyncHandler(async (req, res) => {
    if (process.env.FIELDWORK_ENABLE_EVIDENCE_PURGE !== 'true') throw new HttpError(403, 'Penghapusan dokumentasi belum diaktifkan. Hubungi pengelola sistem.');
    const parsed = purgeQuerySchema.safeParse(req.body);
    if (!parsed.success) throw new HttpError(400, 'Parameter tidak valid.');
    const months = parsed.data.olderThanMonths ?? 2;

    const result = await purgeOldPhotos(months, req.user!.companyId!);
    await logAction(
      req.user!,
      'PURGE_PHOTOS',
      'system',
      null,
      `Menghapus file foto lebih lama dari ${months} bulan (sebelum ${new Date(result.cutoffDate).toLocaleDateString('id-ID')}): ${result.purgedCount} berhasil, ${result.failedCount} gagal. Data laporan/riwayat lain tidak diubah.`
    );
    res.json(result);
  })
);
