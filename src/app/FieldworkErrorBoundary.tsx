import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';

export class FieldworkErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; code?: string }> {
  state: { failed: boolean; code?: string } = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, _info: ErrorInfo) {
    const failure = reportFailure('REACT_RENDER', error, 'Halaman mengalami kendala.');
    this.setState({ code: failure.code });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="min-h-screen flex items-center justify-center bg-[var(--bg-primary,#f8f8f4)] p-6">
      <section role="alert" className="max-w-md bg-white text-slate-900 rounded-xl border border-slate-200 p-6 space-y-3">
        <h1 className="text-lg font-bold">Halaman belum dapat ditampilkan</h1>
        <p className="text-sm">Muat ulang halaman. Jika sedang mengisi laporan, periksa statusnya terlebih dahulu dan jangan kirim ulang bukti sebelum terkonfirmasi.</p>
        {this.state.code && <p className="text-xs break-all">Kode bantuan: {this.state.code}</p>}
        <button className="px-4 py-2 rounded-lg text-white bg-[#1A5C38] font-semibold" onClick={() => window.location.reload()}>Muat ulang halaman</button>
      </section>
    </main>;
  }
}
