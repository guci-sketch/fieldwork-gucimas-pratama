export type AppGuideModuleId =
  | 'navigation'
  | 'dashboard'
  | 'reports'
  | 'tracking'
  | 'customers'
  | 'approval'
  | 'templates'
  | 'quotation'
  | 'inventory'
  | 'spk-cms'
  | 'order-tracking'
  | 'saas-companies';

export type AppGuideScope = 'all' | AppGuideModuleId;

export interface AppGuideStep {
  id: string;
  moduleId: AppGuideModuleId;
  /** Tab ID in AdminDashboard that should be active for this step (omit for global shell steps). */
  tabId?: string;
  /** Value of `data-app-tour` attribute to highlight. */
  target: string;
  sectionLabel: string;
  title: string;
  description: string;
  tip?: string;
  placement?: 'top' | 'bottom' | 'left' | 'right' | 'center';
}

export interface AppGuideModuleCard {
  id: AppGuideModuleId;
  label: string;
  subtitle: string;
  stepCount: number;
  tabId?: string;
}

const MODULE_META: Record<
  AppGuideModuleId,
  { label: string; subtitle: string; tabId?: string }
> = {
  navigation: {
    label: 'Navigasi & Header',
    subtitle: 'Sidebar modul, pencarian cepat & akun',
  },
  dashboard: {
    label: 'Dashboard',
    subtitle: 'Ringkasan KPI, laporan terbaru & prioritas',
    tabId: 'dashboard',
  },
  reports: {
    label: 'Laporan Kerja',
    subtitle: 'Filter, verifikasi anomali, PDF & arsip ZIP',
    tabId: 'reports',
  },
  tracking: {
    label: 'Peta Lokasi',
    subtitle: 'GPS langsung, rute perjalanan & keaktifan tim',
    tabId: 'tracking',
  },
  customers: {
    label: 'Pelanggan',
    subtitle: 'Master klien, koordinat & kontrol garansi',
    tabId: 'customers',
  },
  approval: {
    label: 'Tim & Akun',
    subtitle: 'Tambah staf, link undangan & status akses',
    tabId: 'approval',
  },
  templates: {
    label: 'Pengaturan',
    subtitle: 'Kop surat, aturan risiko & preferensi tema',
    tabId: 'templates',
  },
  quotation: {
    label: 'Penawaran (PH)',
    subtitle: 'Draft GP-DRF, approval & cetak PDF resmi',
    tabId: 'quotation',
  },
  inventory: {
    label: 'Gudang & Chemical',
    subtitle: 'Stok obat, mutasi & alokasi ke proyek',
    tabId: 'inventory',
  },
  'spk-cms': {
    label: 'SPK & Proyek',
    subtitle: 'Surat Perintah Kerja & jadwal lapangan',
    tabId: 'spk-cms',
  },
  'order-tracking': {
    label: 'Tracking & Performa',
    subtitle: 'Alur order, cashflow & kinerja bulanan',
    tabId: 'order-tracking',
  },
  'saas-companies': {
    label: 'Perusahaan SaaS',
    subtitle: 'Kelola tenant perusahaan & status langganan',
    tabId: 'saas-companies',
  },
};

export const APP_GUIDE_STEPS_BY_MODULE: Record<AppGuideModuleId, AppGuideStep[]> = {
  navigation: [
    {
      id: 'nav-sidebar',
      moduleId: 'navigation',
      target: 'sidebar-nav',
      sectionLabel: 'Navigasi Utama',
      title: 'Berpindah Modul Lewat Sidebar',
      description:
        'Gunakan menu di sidebar kiri untuk berpindah antar modul operasional sesuai peran akun Anda. Badge merah menandakan ada laporan prioritas yang perlu ditinjau.',
      tip: 'Tekan Ctrl+K (atau Cmd+K) kapan saja untuk membuka Pencarian Cepat Menu.',
      placement: 'right',
    },
    {
      id: 'nav-header-tools',
      moduleId: 'navigation',
      target: 'header-actions',
      sectionLabel: 'Header Modul',
      title: 'Bantuan, Muat Ulang & Pengaturan Akun',
      description:
        'Ikon bantuan (?) selalu tersedia di setiap modul untuk membuka Panduan Aplikasi. Di sebelahnya terdapat tombol muat ulang data serta menu profil untuk ganti tema dan kata sandi.',
      placement: 'bottom',
    },
  ],
  dashboard: [
    {
      id: 'dash-kpi',
      moduleId: 'dashboard',
      tabId: 'dashboard',
      target: 'dashboard-kpi',
      sectionLabel: 'Dashboard',
      title: '4 Kartu Ringkasan KPI Interaktif',
      description:
        'Pantau jumlah pekerjaan Siap Dikerjakan, Sedang Berlangsung, Selesai, dan Perlu Ditinjau secara real-time. Klik salah satu kartu untuk langsung memfilter daftar laporan.',
      placement: 'bottom',
    },
    {
      id: 'dash-recent-reports',
      moduleId: 'dashboard',
      tabId: 'dashboard',
      target: 'dashboard-recent-reports',
      sectionLabel: 'Dashboard',
      title: 'Laporan Kerja Terbaru',
      description:
        'Menampilkan kunjungan teknisi terakhir beserta nama proyek, waktu check-in, dan status verifikasi. Klik baris atau tombol Detail untuk memeriksa bukti foto dan tanda tangan.',
      placement: 'top',
    },
    {
      id: 'dash-priority',
      moduleId: 'dashboard',
      tabId: 'dashboard',
      target: 'dashboard-priority',
      sectionLabel: 'Dashboard',
      title: 'Panel Perlu Tindakan',
      description:
        'Sorotan cepat untuk laporan yang sedang berjalan atau terdeteksi memiliki anomali risiko agar segera ditindaklanjuti oleh Admin atau Direktur.',
      placement: 'left',
    },
  ],
  reports: [
    {
      id: 'reports-kpi',
      moduleId: 'reports',
      tabId: 'reports',
      target: 'reports-kpi',
      sectionLabel: 'Laporan Kerja',
      title: 'Filter Cepat & Ringkasan Status Laporan',
      description:
        'Kartu ringkasan di bagian atas berfungsi sebagai filter satu klik (Semua Laporan, Selesai, Perlu Dicek, Sedang Kerja) dilengkapi kartu Rata-Rata Durasi & Skor Risiko.',
      placement: 'bottom',
    },
    {
      id: 'reports-toolbar',
      moduleId: 'reports',
      tabId: 'reports',
      target: 'reports-toolbar',
      sectionLabel: 'Laporan Kerja',
      title: 'Pencarian, Rekap Bulanan & Ekspor',
      description:
        'Cari laporan berdasarkan teknisi, proyek, atau alamat. Gunakan tombol di kanan untuk membuat Rekap Pest Control/Anti Rayap, mengunduh Arsip Foto Raw (.ZIP), atau ekspor PDF/Excel/CSV.',
      tip: 'Fitur Arsip Foto Raw (.ZIP) juga membantu menghemat ruang database sambil menjaga foto di dalam PDF tetap utuh.',
      placement: 'bottom',
    },
    {
      id: 'reports-table',
      moduleId: 'reports',
      tabId: 'reports',
      target: 'reports-table',
      sectionLabel: 'Laporan Kerja',
      title: 'Tabel Daftar & Verifikasi Laporan',
      description:
        'Klik baris laporan mana pun untuk membuka detail lengkap: koordinat GPS, foto sebelum-progres-sesudah, catatan chemical, hingga tombol verifikasi Admin dan unduh PDF resmi.',
      placement: 'top',
    },
  ],
  tracking: [
    {
      id: 'tracking-switcher',
      moduleId: 'tracking',
      tabId: 'tracking',
      target: 'tracking-mode-switcher',
      sectionLabel: 'Peta Lokasi',
      title: 'Posisi Saat Ini vs Riwayat Rute',
      description:
        'Beralih antara tampilan titik posisi GPS terakhir teknisi ("Posisi Saat Ini") dan garis urutan kunjungan kerja harian ("Riwayat Rute").',
      placement: 'bottom',
    },
    {
      id: 'tracking-summary',
      moduleId: 'tracking',
      tabId: 'tracking',
      target: 'tracking-activity-cards',
      sectionLabel: 'Peta Lokasi',
      title: 'Ringkasan Keaktifan Sinyal GPS',
      description:
        'Lihat cepat berapa teknisi yang baru mengirim pembaruan lokasi (< 10 menit), aktif baru-baru ini (10–60 menit), atau sedang standby.',
      placement: 'bottom',
    },
    {
      id: 'tracking-map',
      moduleId: 'tracking',
      tabId: 'tracking',
      target: 'tracking-map-panel',
      sectionLabel: 'Peta Lokasi',
      title: 'Filter Teknisi & Peta Interaktif',
      description:
        'Pilih nama teknisi di sisi kiri untuk memfokuskan peta pada posisi atau rute kunjungan personel tersebut, atau klik "Tampilkan Semua" untuk melihat seluruh tim.',
      placement: 'top',
    },
  ],
  customers: [
    {
      id: 'customers-workspace',
      moduleId: 'customers',
      tabId: 'customers',
      target: 'customers-workspace',
      sectionLabel: 'Pelanggan',
      title: 'Database Pelanggan & Kontrol Garansi',
      description:
        'Kelola data master klien, titik koordinat lokasi proyek untuk geofencing teknisi, riwayat layanan Anti Rayap/Pest Control, serta pemantauan masa garansi aktif.',
      tip: 'Pastikan koordinat lokasi pelanggan akurat agar validasi radius check-in teknisi berjalan presisi.',
      placement: 'top',
    },
  ],
  approval: [
    {
      id: 'approval-create',
      moduleId: 'approval',
      tabId: 'approval',
      target: 'approval-create-form',
      sectionLabel: 'Tim & Akun',
      title: 'Tambah Akun Staf Secara Langsung',
      description:
        'Buat akun baru untuk Teknisi Lapangan, Marketing, Gudang, atau Admin perusahaan. Akun yang dibuat langsung aktif dan siap digunakan login.',
      placement: 'bottom',
    },
    {
      id: 'approval-invite',
      moduleId: 'approval',
      tabId: 'approval',
      target: 'approval-invite-card',
      sectionLabel: 'Tim & Akun',
      title: 'Buat Tautan Undangan Mandiri',
      description:
        'Alternatif cepat: pilih peran lalu buat tautan pendaftaran berlaku 7 hari agar calon anggota tim dapat mendaftarkan akun dan kata sandinya sendiri.',
      placement: 'bottom',
    },
    {
      id: 'approval-list',
      moduleId: 'approval',
      tabId: 'approval',
      target: 'approval-user-list',
      sectionLabel: 'Tim & Akun',
      title: 'Daftar & Kontrol Status Anggota',
      description:
        'Cari anggota tim, filter berdasarkan status aktif/nonaktif, reset kata sandi, atau nonaktifkan sementara akses akun yang sudah tidak bertugas.',
      placement: 'top',
    },
  ],
  templates: [
    {
      id: 'settings-tabs',
      moduleId: 'templates',
      tabId: 'templates',
      target: 'settings-subtabs',
      sectionLabel: 'Pengaturan',
      title: 'Sub-Menu Pengaturan Sistem',
      description:
        'Beralih cepat antara pengaturan "Kop Surat & TTD" untuk dokumen PDF, "Aturan Jarak & Foto" untuk sensitivitas deteksi anomali, serta "Profil & Tema" akun Anda.',
      placement: 'bottom',
    },
    {
      id: 'settings-panel',
      moduleId: 'templates',
      tabId: 'templates',
      target: 'settings-content',
      sectionLabel: 'Pengaturan',
      title: 'Kustomisasi Kop Dokumen & Identitas',
      description:
        'Unggah logo, atur alamat kantor, penandatangan resmi, dan preferensi dokumen agar setiap PDF Laporan Kunjungan maupun Penawaran tampil seragam sesuai identitas perusahaan.',
      placement: 'top',
    },
  ],
  quotation: [
    {
      id: 'quotation-workspace',
      moduleId: 'quotation',
      tabId: 'quotation',
      target: 'quotation-workspace',
      sectionLabel: 'Penawaran (PH)',
      title: 'Penyusunan & Approval Penawaran Harga',
      description:
        'Susun draft penawaran (GP-DRF), pantau status persetujuan Direktur, cetak PDF resmi bertanda tangan digital, hingga konversi status Deal Kontrak.',
      placement: 'top',
    },
  ],
  inventory: [
    {
      id: 'inventory-workspace',
      moduleId: 'inventory',
      tabId: 'inventory',
      target: 'inventory-workspace',
      sectionLabel: 'Gudang & Chemical',
      title: 'Stok Obat, Mutasi & Alokasi Proyek',
      description:
        'Catat penerimaan stok masuk, alokasikan bahan kimia ke proyek aktif, pantau peringatan stok minimum, dan ekspor laporan inventaris ke Excel.',
      placement: 'top',
    },
  ],
  'spk-cms': [
    {
      id: 'spk-workspace',
      moduleId: 'spk-cms',
      tabId: 'spk-cms',
      target: 'spk-workspace',
      sectionLabel: 'SPK & Proyek',
      title: 'Penerbitan SPK & Penjadwalan Proyek',
      description:
        'Terbitkan Surat Perintah Kerja (SPK) untuk teknisi lapangan dan kelola daftar jadwal proyek aktif beserta titik lokasi klien.',
      placement: 'top',
    },
  ],
  'order-tracking': [
    {
      id: 'order-tracking-workspace',
      moduleId: 'order-tracking',
      tabId: 'order-tracking',
      target: 'order-tracking-workspace',
      sectionLabel: 'Tracking & Performa',
      title: 'Pelacakan Order, Cashflow & Performa MoM',
      description:
        'Pantau progres order dari penawaran hingga eksekusi lapangan, evaluasi arus kas masuk, dan cek pertumbuhan performa tim per bulan.',
      placement: 'top',
    },
  ],
  'saas-companies': [
    {
      id: 'saas-workspace',
      moduleId: 'saas-companies',
      tabId: 'saas-companies',
      target: 'saas-workspace',
      sectionLabel: 'Perusahaan SaaS',
      title: 'Manajemen Tenant Perusahaan',
      description:
        'Kelola daftar perusahaan penyewa (tenant), status langganan (ACTIVE/TRIAL/SUSPENDED), serta penerbitan tautan undangan Superadmin.',
      placement: 'top',
    },
  ],
};

/**
 * Memetakan berbagai alias activeTab di AdminDashboard ke moduleId induk yang konsisten.
 */
export function resolveGuideModuleId(activeTab: string): AppGuideModuleId {
  switch (activeTab) {
    case 'dashboard':
      return 'dashboard';
    case 'reports':
    case 'anomalies':
      return 'reports';
    case 'tracking':
      return 'tracking';
    case 'customers':
    case 'kontrol-rayap':
      return 'customers';
    case 'approval':
    case 'executors':
      return 'approval';
    case 'templates':
    case 'risk-config':
    case 'profile':
      return 'templates';
    case 'quotation':
      return 'quotation';
    case 'inventory':
      return 'inventory';
    case 'spk-cms':
    case 'projects':
      return 'spk-cms';
    case 'order-tracking':
    case 'cashflow':
    case 'performa':
      return 'order-tracking';
    case 'saas-companies':
      return 'saas-companies';
    default:
      return 'navigation';
  }
}

/**
 * Menentukan daftar modul panduan yang relevan dengan role pengguna & item sidebar yang tersedia.
 */
export function getAvailableGuideModuleIds(
  role?: string | null,
  sidebarModuleIds: string[] = [],
  activeTab?: string
): AppGuideModuleId[] {
  const ordered: AppGuideModuleId[] = ['navigation'];
  const pushUnique = (id: AppGuideModuleId) => {
    if (!ordered.includes(id)) ordered.push(id);
  };

  for (const rawId of sidebarModuleIds) {
    const resolved = resolveGuideModuleId(rawId);
    if (resolved !== 'navigation') {
      pushUnique(resolved);
    }
  }

  // Pastikan modul default/aktif untuk role khusus selalu masuk daftar meski sidebar disederhanakan
  if (role === 'MASTER_SUPER_ADMIN') {
    pushUnique('saas-companies');
  } else if (role === 'INVENTORY') {
    pushUnique('inventory');
  } else if (role === 'MARKETING') {
    pushUnique('quotation');
  }

  if (activeTab) {
    const activeResolved = resolveGuideModuleId(activeTab);
    if (activeResolved !== 'navigation') {
      pushUnique(activeResolved);
    }
  }

  return ordered;
}

/**
 * Menghasilkan daftar kartu modul untuk ditampilkan pada Hub 'Panduan Aplikasi'.
 */
export function getAppGuideModuleCards(
  role?: string | null,
  sidebarModuleIds: string[] = [],
  activeTab?: string
): AppGuideModuleCard[] {
  const moduleIds = getAvailableGuideModuleIds(role, sidebarModuleIds, activeTab);
  return moduleIds.map(id => {
    const meta = MODULE_META[id];
    const steps = APP_GUIDE_STEPS_BY_MODULE[id] || [];
    return {
      id,
      label: meta.label,
      subtitle: meta.subtitle,
      stepCount: steps.length,
      tabId: meta.tabId,
    };
  });
}

/**
 * Mengambil urutan langkah tur sesuai cakupan:
 * - `'all'`: seluruh langkah lintas modul yang tersedia untuk role pengguna
 * - `<moduleId>`: langkah spesifik modul tersebut saja
 */
export function getAppGuideStepsForScope(
  scope: AppGuideScope,
  role?: string | null,
  sidebarModuleIds: string[] = [],
  activeTab?: string
): AppGuideStep[] {
  if (scope === 'all') {
    const moduleIds = getAvailableGuideModuleIds(role, sidebarModuleIds, activeTab);
    return moduleIds.flatMap(id => APP_GUIDE_STEPS_BY_MODULE[id] || []);
  }
  return APP_GUIDE_STEPS_BY_MODULE[scope] || APP_GUIDE_STEPS_BY_MODULE.navigation;
}
