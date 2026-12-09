/** A project exists but its work report was not confirmed. Do not blindly retry creation. */
export class PartialProjectCreationError extends Error {
  constructor(public readonly projectId: string) {
    super('Proyek sudah dibuat, tetapi laporan tugas gagal dibuat. Jangan kirim ulang; periksa proyek di daftar Admin sebelum melanjutkan.');
    this.name = 'PartialProjectCreationError';
  }
}

export function requireCreatedWorkReport(projectId: string, report: {id?: string | null} | null, error: unknown): string {
  if (error || !report?.id) throw new PartialProjectCreationError(projectId);
  return report.id;
}
