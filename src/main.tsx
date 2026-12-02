import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import '@fontsource/noto-sans-bengali/400.css';
import '@fontsource/noto-sans-bengali/600.css';
import './styles.css';
import App from './App';
import { registerSW } from 'virtual:pwa-register';

// Offline support. Some hosts (sandboxed previews) don't allow service workers.
if ('serviceWorker' in navigator && !import.meta.env.VITE_NO_SW) {
  try { registerSW({ immediate: true, onRegisterError: () => {} }); } catch { /* ignore */ }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <symbol id="ayah-star" viewBox="0 0 64 64">
          <g fill="none" stroke="#e9c46a" strokeWidth="2.5" strokeLinejoin="round">
            <rect x="14" y="14" width="36" height="36" rx="3" />
            <rect x="14" y="14" width="36" height="36" rx="3" transform="rotate(45 32 32)" />
          </g>
          <circle cx="32" cy="32" r="6" fill="#e9c46a" />
        </symbol>
      </defs>
    </svg>
    <App />
  </StrictMode>,
);
