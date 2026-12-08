export type WarrantyAlertLevel = 'overdue' | 'expiring' | 'safe';
export function controlAlert(daysToExpiry: number, daysToControl: number): { alertLevel: WarrantyAlertLevel; status: 'Terlewat / Habis' | 'Akan Habis / Segera Kontrol' | 'Garansi & Kontrol Aman'; nextControlLabel: string } {
  if (daysToExpiry < 0 || daysToControl < 0) return { alertLevel: 'overdue', status: 'Terlewat / Habis', nextControlLabel: `Terlewat ${Math.abs(Math.min(daysToExpiry, daysToControl))} Hari (Wajib Tindak Lanjut)` };
  if (daysToExpiry <= 60 || daysToControl <= 14) return { alertLevel: 'expiring', status: 'Akan Habis / Segera Kontrol', nextControlLabel: daysToControl <= 14 ? `Jadwal Kontrol ${daysToControl} Hari Lagi` : `Garansi Habis ${daysToExpiry} Hari Lagi` };
  return { alertLevel: 'safe', status: 'Garansi & Kontrol Aman', nextControlLabel: `Kontrol Berikutnya (${daysToControl} hari lagi)` };
}
