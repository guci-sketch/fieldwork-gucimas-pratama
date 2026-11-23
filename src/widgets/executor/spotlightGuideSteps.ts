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
    title: 'Status Sinyal & Antrean Offline',
    description:
      'Pantau kondisi koneksi Online atau Offline langsung dari pojok kanan atas. Jika sinyal sempat hilang, data pekerjaan tetap aman tersimpan dan dapat dikirim ulang di sini.',
  },
  {
    id: 'kpi-strip',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'kpi-strip',
    title: 'Ringkasan Kinerja Hari Ini',
    description:
      'Tiga kotak angka ini menampilkan jumlah tugas hari ini, laporan selesai, dan antrean pending. Ketuk salah satu kotak untuk langsung membuka daftar terkait.',
  },
  {
    id: 'primary-task',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'primary-task',
    title: 'Tugas Utama & Check-in GPS',
    description:
      'Jadwal terdekat Anda tampil paling atas lengkap dengan alamat dan radius lokasi. Ketuk tombol hijau untuk mulai perjalanan, Check-in GPS, atau lanjut mengisi form laporan.',
    tip: 'Buka "Lihat Detail Rute & Scope" untuk cek peta, target hama, tim pelaksana, dan kontak PIC.',
  },
  {
    id: 'quick-actions',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'quick-actions',
    title: 'Tugas Baru & Sinkron Data',
    description:
      'Ada lokasi mendadak di lapangan? Gunakan Tugas Baru. Ingin menarik jadwal terbaru dari kantor atau kirim antrean tertunda? Tekan Sinkron Data.',
  },
  {
    id: 'upcoming-jobs',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'upcoming-jobs',
    title: 'Daftar Jadwal Berikutnya',
    description:
      'Kunjungan selanjutnya tersusun rapi berdasarkan jam mulai sehingga Anda mudah mengatur rute kerja tanpa perlu bolak-balik menghubungi admin.',
  },
  {
    id: 'home-history-preview',
    page: 'home',
    sectionLabel: 'Beranda',
    target: 'home-history-preview',
    title: 'Ringkasan Riwayat Pekerjaan',
    description:
      'Laporan terakhir yang sudah selesai muncul ringkas di Beranda sesuai tanggal pengerjaan. Ketuk item mana saja untuk membuka detail, peta mini, atau unduh PDF.',
  },
];

export const TECH_JOBS_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'jobs-day-tabs',
    page: 'jobs',
    sectionLabel: 'Daftar Tugas',
    target: 'jobs-day-tabs',
    title: 'Tab Jadwal Kemarin, Hari Ini & Besok',
    description:
      'Berpindah cepat antar jadwal Kemarin, Hari Ini, Besok, atau Semua untuk mengecek kunjungan yang sudah beres maupun persiapan rute esok hari.',
  },
  {
    id: 'jobs-search',
    page: 'jobs',
    sectionLabel: 'Daftar Tugas',
    target: 'jobs-search',
    title: 'Pencarian Cepat Tugas',
    description:
      'Ketik nomor WO, nama proyek, atau nama klien untuk langsung menemukan jadwal yang dicari tanpa menggulir panjang.',
  },
  {
    id: 'jobs-list',
    page: 'jobs',
    sectionLabel: 'Daftar Tugas',
    target: 'jobs-list',
    title: 'Kartu Tugas & Rincian Lokasi',
    description:
      'Setiap kartu menampilkan kode WO, layanan (Anti Rayap / Pest Control), status, dan rincian lokasi yang bisa dibuka-tutup sebelum mulai Check-in.',
  },
];

export const TECH_HISTORY_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'history-search-date',
    page: 'history',
    sectionLabel: 'Riwayat Pekerjaan',
    target: 'history-search-date',
    title: 'Cari Arsip & Pemilih Rentang Tanggal',
    description:
      'Cari laporan lama berdasarkan WO/klien atau ketuk tombol Tanggal untuk membuka kalender rentang tanggal Mulai hingga Akhir secara presisi.',
    tip: 'Tanggal yang memiliki titik hijau di kalender menandakan ada laporan selesai pada hari tersebut.',
  },
  {
    id: 'history-filters',
    page: 'history',
    sectionLabel: 'Riwayat Pekerjaan',
    target: 'history-filters',
    title: 'Filter Periode, Layanan & Status Proyek',
    description:
      'Saring riwayat dalam satu ketukan: pilih periode cepat (Hari Ini / 7 Hari / 30 Hari), kategori Anti Rayap atau Pest Control, serta status Selesai, Ditinjau, atau Ditandai.',
  },
  {
    id: 'history-groups',
    page: 'history',
    sectionLabel: 'Riwayat Pekerjaan',
    target: 'history-groups',
    title: 'Kelompok Tanggal & Unduh PDF Offline',
    description:
      'Seluruh laporan dikelompokkan rapi per tanggal pengerjaan lengkap dengan jumlah foto, durasi, penanda GPS, tombol Lihat Detail, dan Unduh PDF untuk salinan offline.',
  },
];

export const TECH_PROFILE_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'profile-metrics',
    page: 'profile',
    sectionLabel: 'Profil Teknisi',
    target: 'profile-metrics',
    title: 'Statistik Kerja Bulanan',
    description:
      'Cek total kunjungan bulan ini, persentase laporan terkirim ke server, serta jumlah antrean yang belum tersinkron dalam satu baris ringkas.',
  },
  {
    id: 'profile-theme',
    page: 'profile',
    sectionLabel: 'Profil Teknisi',
    target: 'profile-theme',
    title: 'Mode Terang & Mode Gelap',
    description:
      'Ganti ke Mode Gelap saat bekerja di basement, gudang, atau area minim cahaya agar layar tetap nyaman di mata dan hemat baterai.',
  },
  {
    id: 'profile-actions',
    page: 'profile',
    sectionLabel: 'Profil Teknisi',
    target: 'profile-actions',
    title: 'Perawatan Aplikasi & Putar Ulang Panduan',
    description:
      'Bersihkan cache foto agar memori HP lega (antrean offline tetap aman), ubah kata sandi, atau putar ulang panduan lengkap ini kapan saja.',
  },
];

export const WORKSHEET_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'worksheet-locked',
    page: 'worksheet',
    sectionLabel: 'Form Laporan',
    target: 'worksheet-locked',
    title: 'Form Otomatis Terkunci Sesuai Tugas',
    description:
      'Sistem otomatis mengunci tampilan form khusus Anti Rayap atau Pest Control sesuai tugas yang diberikan agar input temuan dan metode selalu akurat.',
  },
  {
    id: 'worksheet-gps',
    page: 'worksheet',
    sectionLabel: 'Form Laporan',
    target: 'worksheet-gps',
    title: 'Simpan Lokasi Saat Ini (GPS)',
    description:
      'Tekan tombol Simpan Lokasi Saat Ini untuk menandai koordinat titik pengerjaan secara akurat. Koordinat ini otomatis tampil sebagai peta mini di ringkasan laporan.',
  },
  {
    id: 'worksheet-findings',
    page: 'worksheet',
    sectionLabel: 'Form Laporan',
    target: 'worksheet-findings',
    title: 'Temuan Hama, Metode & Area Tindakan',
    description:
      'Centang jenis hama/spesies rayap, metode treatment, dan area yang ditangani. Semua isian tersimpan otomatis sebagai draf di HP.',
  },
  {
    id: 'worksheet-voice',
    page: 'worksheet',
    sectionLabel: 'Form Laporan',
    target: 'worksheet-voice',
    title: 'Dikte Suara Bebas Genggam',
    description:
      'Tangan sedang sibuk atau memakai sarung tangan? Tekan tombol Dikte Suara lalu ucapkan catatan lapangan—teks otomatis terisi ke kotak saran.',
  },
  {
    id: 'worksheet-sign',
    page: 'worksheet',
    sectionLabel: 'Form Laporan',
    target: 'worksheet-sign',
    title: 'Tanda Tangan Teknisi & Serah Terima PIC',
    description:
      'Bubuhkan tanda tangan teknisi, lengkapi nama PIC lokasi, lalu tekan tombol Lanjut untuk tanda tangan customer dan penilaian rahasia.',
  },
];

export const COMPLETION_GUIDE_STEPS: SpotlightStep[] = [
  {
    id: 'summary-minimap',
    page: 'completion',
    sectionLabel: 'Ringkasan Laporan',
    target: 'summary-minimap',
    title: 'Info Lokasi & Peta Mini GPS',
    description:
      'Lihat ringkasan proyek, waktu kerja, durasi, serta peta mini interaktif yang menampilkan koordinat titik pengerjaan GPS secara langsung.',
  },
  {
    id: 'summary-docs',
    page: 'completion',
    sectionLabel: 'Ringkasan Laporan',
    target: 'summary-docs',
    title: 'Dokumentasi Foto & Pengesahan Digital',
    description:
      'Semua foto bukti lapangan (ketuk foto untuk memperbesar), tim pelaksana, dan tanda tangan berpasangan teknisi serta PIC tersusun rapi di sini.',
  },
  {
    id: 'summary-actions',
    page: 'completion',
    sectionLabel: 'Ringkasan Laporan',
    target: 'summary-actions',
    title: 'Unduh PDF Offline & Kirim WhatsApp',
    description:
      'Unduh Salinan PDF resmi untuk arsip offline di HP Anda, atau langsung kirim ringkasan Berita Acara ke PIC lokasi melalui WhatsApp.',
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
      subtitle: 'Ringkasan, tugas utama & sinkron',
      stepCount: TECH_HOME_GUIDE_STEPS.length,
    },
    {
      id: 'jobs',
      label: 'Daftar Tugas',
      subtitle: 'Jadwal 3 hari & pencarian cepat',
      stepCount: TECH_JOBS_GUIDE_STEPS.length,
    },
    {
      id: 'history',
      label: 'Riwayat & Filter',
      subtitle: 'Kalender, status & unduh PDF',
      stepCount: TECH_HISTORY_GUIDE_STEPS.length,
    },
    {
      id: 'profile',
      label: 'Profil & Tema',
      subtitle: 'Statistik, mode gelap & cache',
      stepCount: TECH_PROFILE_GUIDE_STEPS.length,
    },
  ];
}
