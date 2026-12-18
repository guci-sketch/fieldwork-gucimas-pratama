import { VOICE_TO_TEXT_ENABLED } from './voiceFeatureFlag';

export type GuidePageId =
  | 'home'
  | 'jobs'
  | 'history'
  | 'profile'
  | 'worksheet'
  | 'completion';

export type GuideTopicId = 'all' | GuidePageId;

export interface SpotlightStep {
  id: string;
  page: GuidePageId;
  sectionLabel: string;
  target: string;
  title: string;
  description: string;
  tip?: string;
}

export interface GuideSectionCard {
  id: GuidePageId;
  label: string;
  subtitle: string;
  stepCount: number;
}

export const TECH_HOME_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'header-status',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'header-status',
    title: 'Status Koneksi',
    description:
      'Periksa koneksi internet sebelum memulai pekerjaan. Bukti dan tanda tangan tidak dikirim otomatis saat koneksi terputus.',
  },
  {
    id: 'kpi-strip',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'kpi-strip',
    title: 'Jumlah Tugas Hari Ini',
    description:
      'Menampilkan jumlah tugas hari ini, laporan yang sudah selesai, dan tugas yang masih menunggu. Ketuk salah satu angka untuk langsung membuka daftarnya.',
  },
  {
    id: 'primary-task',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'primary-task',
    title: 'Tugas Berikutnya dan Check-in',
    description:
      'Lihat jadwal terdekat, alamat pelanggan, dan tindakan berikutnya.',
    tip: 'Buka rincian tugas untuk melihat peta, sasaran pekerjaan, dan kontak lokasi.',
  },
  {
    id: 'quick-actions',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'quick-actions',
    title: 'Tambah Tugas dan Muat Jadwal',
    description:
      'Gunakan Tugas Baru untuk pekerjaan tambahan. Muat jadwal terbaru saat terhubung internet.',
  },
  {
    id: 'upcoming-jobs',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'upcoming-jobs',
    title: 'Jadwal Kunjungan Selanjutnya',
    description:
      'Lihat jadwal kunjungan berdasarkan waktu mulai.',
  },
  {
    id: 'home-history-preview',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'home-history-preview',
    title: 'Laporan yang Baru Selesai',
    description:
      'Buka laporan terbaru untuk melihat rincian atau mengunduh PDF.',
  },
];

export const TECH_JOBS_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'jobs-day-tabs',
    page: 'jobs',
    sectionLabel: 'Daftar Tugas',
    target: 'jobs-day-tabs',
    title: 'Pilih Hari Jadwal',
    description:
      'Pilih Kemarin, Hari Ini, Besok, Arsip, atau Semua untuk melihat jadwal.',
  },
  {
    id: 'jobs-search',
    page: 'jobs',
    sectionLabel: 'Daftar Tugas',
    target: 'jobs-search',
    title: 'Cari Tugas atau Pelanggan',
    description:
      'Cari berdasarkan nomor tugas, proyek, atau pelanggan.',
  },
  {
    id: 'jobs-list',
    page: 'jobs',
    sectionLabel: 'Daftar Tugas',
    target: 'jobs-list',
    title: 'Daftar Tugas',
    description:
      'Buka tugas untuk melihat alamat, jenis layanan, dan status sebelum melakukan check-in.',
  },
];

export const TECH_HISTORY_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'history-search-date',
    page: 'history',
    sectionLabel: 'Riwayat',
    target: 'history-search-date',
    title: 'Cari Laporan & Pilih Tanggal',
    description:
      'Cari berdasarkan pelanggan atau nomor tugas. Gunakan filter Tanggal untuk memilih rentang waktu.',
    tip: 'Tanggal dengan titik hijau di kalender berarti ada laporan selesai pada hari itu.',
  },
  {
    id: 'history-filters',
    page: 'history',
    sectionLabel: 'Riwayat',
    target: 'history-filters',
    title: 'Saring Laporan',
    description:
      'Saring daftar laporan berdasarkan waktu (Hari Ini, 7 Hari, 30 Hari), jenis layanan (Anti Rayap atau Pest Control), maupun statusnya.',
  },
  {
    id: 'history-groups',
    page: 'history',
    sectionLabel: 'Riwayat',
    target: 'history-groups',
    title: 'Daftar Laporan per Tanggal & Simpan PDF',
    description:
      'Pilih laporan berdasarkan tanggal pengerjaan untuk melihat rincian atau mengunduh PDF.',
  },
];

export const TECH_PROFILE_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'profile-metrics',
    page: 'profile',
    sectionLabel: 'Profil',
    target: 'profile-metrics',
    title: 'Ringkasan Kerja Bulan Ini',
    description:
      'Lihat jumlah kunjungan bulan ini, laporan selesai, dan data yang belum terkirim.',
  },
  {
    id: 'profile-theme',
    page: 'profile',
    sectionLabel: 'Profil',
    target: 'profile-theme',
    title: 'Tampilan Terang & Gelap',
    description:
      'Pilih Mode Gelap saat bekerja di tempat redup seperti basement atau gudang agar layar lebih nyaman dilihat.',
  },
  {
    id: 'profile-actions',
    page: 'profile',
    sectionLabel: 'Profil',
    target: 'profile-actions',
    title: 'Penyimpanan HP, Kata Sandi & Panduan',
    description:
      'Kelola penyimpanan perangkat, kata sandi, dan panduan.',
  },
];

export const WORKSHEET_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'worksheet-locked',
    page: 'worksheet',
    sectionLabel: 'Form Laporan',
    target: 'worksheet-locked',
    title: 'Lembar Kerja Sesuai Layanan',
    description:
      'Lembar kerja menyesuaikan jenis layanan yang ditugaskan.',
  },
  {
    id: 'worksheet-gps',
    page: 'worksheet',
    sectionLabel: 'Form Laporan',
    target: 'worksheet-gps',
    title: 'Lokasi Pekerjaan',
    description:
      'Tekan Baca GPS untuk Pratinjau untuk melihat koordinat. Bukti lokasi disimpan saat check-in dan check-out.',
  },
  {
    id: 'worksheet-findings',
    page: 'worksheet',
    sectionLabel: 'Form Laporan',
    target: 'worksheet-findings',
    title: 'Isi Temuan, Cara Kerja & Area',
    description:
      'Isi temuan hama, metode, area, dan dokumentasi. Draf catatan dapat disimpan di perangkat; bukti dan tanda tangan membutuhkan koneksi internet.',
  },
  {
    id: 'worksheet-voice',
    page: 'worksheet',
    sectionLabel: 'Form Laporan',
    target: 'worksheet-voice',
    title: VOICE_TO_TEXT_ENABLED ? 'Dikte Suara' : 'Catatan dan Saran',
    description: VOICE_TO_TEXT_ENABLED
      ? 'Tahan tombol saat bicara, lalu lepas untuk memproses teks. Periksa hasilnya sebelum menyimpan.'
      : 'Tulis temuan lapangan dan saran untuk pelanggan. Periksa catatan sebelum menyimpan.',
  },
  {
    id: 'worksheet-sign',
    page: 'worksheet',
    sectionLabel: 'Form Laporan',
    target: 'worksheet-sign',
    title: 'Tanda Tangan',
    description:
      'Isi tanda tangan teknisi dan data perwakilan pelanggan. Serahkan perangkat untuk tanda tangan pelanggan. Ambil foto akhir melalui tombol Dokumentasi Akhir setelah proses tersebut selesai.',
  },
];

export const COMPLETION_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'summary-minimap',
    page: 'completion',
    sectionLabel: 'Ringkasan Laporan',
    target: 'summary-minimap',
    title: 'Info Proyek & Peta Lokasi',
    description:
      'Periksa proyek, waktu kerja, durasi, dan titik lokasi.',
  },
  {
    id: 'summary-docs',
    page: 'completion',
    sectionLabel: 'Ringkasan Laporan',
    target: 'summary-docs',
    title: 'Foto Bukti & Tanda Tangan',
    description:
      'Periksa foto dokumentasi, tim pelaksana, dan kedua tanda tangan.',
  },
  {
    id: 'summary-actions',
    page: 'completion',
    sectionLabel: 'Ringkasan Laporan',
    target: 'summary-actions',
    title: 'Unduh PDF & Bagikan Ringkasan',
    description:
      'Unduh PDF, buka draf WhatsApp ke nomor PIC, atau salin ringkasan.',
  },
];

export const TECH_FULL_TOUR_STEPS: SpotlightStep[] = [
  ...TECH_HOME_GUIDE_STEPS,
  ...TECH_JOBS_GUIDE_STEPS,
  ...TECH_HISTORY_GUIDE_STEPS,
  ...TECH_PROFILE_GUIDE_STEPS,
];

const STEPS_BY_PAGE: Record<GuidePageId, SpotlightStep[]> = {
  home: TECH_HOME_GUIDE_STEPS,
  jobs: TECH_JOBS_GUIDE_STEPS,
  history: TECH_HISTORY_GUIDE_STEPS,
  profile: TECH_PROFILE_GUIDE_STEPS,
  worksheet: WORKSHEET_GUIDE_STEPS,
  completion: COMPLETION_GUIDE_STEPS,
};

export function getSpotlightStepsForTopic(topic: GuideTopicId): SpotlightStep[] {
  if (topic === 'all') return TECH_FULL_TOUR_STEPS;
  return STEPS_BY_PAGE[topic] || TECH_HOME_GUIDE_STEPS;
}

export function resolveDefaultTopicForPage(currentPage: string): GuideTopicId {
  if (currentPage === 'worksheet') return 'worksheet';
  if (currentPage === 'completion') return 'completion';
  return 'all';
}

export function isContextualSubpage(currentPage: string): currentPage is 'worksheet' | 'completion' {
  return currentPage === 'worksheet' || currentPage === 'completion';
}

export function getMainGuideSectionCards(): GuideSectionCard[] {
  return [
    {
      id: 'home',
      label: 'Beranda',
      subtitle: 'Tugas hari ini dan check-in',
      stepCount: TECH_HOME_GUIDE_STEPS.length,
    },
    {
      id: 'jobs',
      label: 'Daftar Tugas',
      subtitle: 'Lihat jadwal kerja & cari proyek',
      stepCount: TECH_JOBS_GUIDE_STEPS.length,
    },
    {
      id: 'history',
      label: 'Riwayat',
      subtitle: 'Cari laporan lama & simpan PDF',
      stepCount: TECH_HISTORY_GUIDE_STEPS.length,
    },
    {
      id: 'profile',
      label: 'Profil',
      subtitle: 'Ringkasan kerja, tema gelap & akun',
      stepCount: TECH_PROFILE_GUIDE_STEPS.length,
    },
  ];
}
