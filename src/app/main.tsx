import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from '@/app/App';
import { FieldworkErrorBoundary } from '@/app/FieldworkErrorBoundary';
import { reportFailure, debugStep } from '@/shared/utils/fieldworkDiagnostics';
import './index.css';

// Bersihkan Service Worker & Cache Workbox lama agar tidak mencegat modul JS baru dengan text/html
if (typeof window !== 'undefined') {
  debugStep('APP_START','start');
  window.addEventListener('error', event => reportFailure('WINDOW_ERROR', event.error, 'Halaman mengalami kendala.'));
  window.addEventListener('unhandledrejection', event => reportFailure('UNHANDLED_PROMISE', event.reason, 'Salah satu operasi belum selesai.'));
  window.addEventListener('vite:preloadError', () => {
    window.location.reload();
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then(registrations => {
        for (const registration of registrations) {
          registration.unregister().catch(() => {});
        }
      })
      .catch(() => {});
  }

  if ('caches' in window) {
    caches
      .keys()
      .then(keys => {
        for (const key of keys) {
          if (key.includes('workbox') || key.includes('precache')) {
            caches.delete(key).catch(() => {});
          }
        }
      })
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FieldworkErrorBoundary><App /></FieldworkErrorBoundary>
  </StrictMode>,
);
