import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/catamaran/400.css';
import '@fontsource/catamaran/600.css';
import '@fontsource/catamaran/800.css';
import '@fontsource/noto-sans-devanagari/devanagari-400.css';
import '@fontsource/noto-sans-devanagari/devanagari-600.css';
import '@fontsource/noto-sans-devanagari/devanagari-800.css';
import '@fontsource/noto-sans-telugu/telugu-400.css';
import '@fontsource/noto-sans-telugu/telugu-600.css';
import '@fontsource/noto-sans-telugu/telugu-800.css';
import '@fontsource/noto-sans-kannada/kannada-400.css';
import '@fontsource/noto-sans-kannada/kannada-600.css';
import '@fontsource/noto-sans-kannada/kannada-800.css';
import '@fontsource/noto-sans-malayalam/malayalam-400.css';
import '@fontsource/noto-sans-malayalam/malayalam-600.css';
import '@fontsource/noto-sans-malayalam/malayalam-800.css';
import '@fontsource/noto-sans-bengali/bengali-400.css';
import '@fontsource/noto-sans-bengali/bengali-600.css';
import '@fontsource/noto-sans-bengali/bengali-800.css';
import '@fontsource/noto-sans-gujarati/gujarati-400.css';
import '@fontsource/noto-sans-gujarati/gujarati-600.css';
import '@fontsource/noto-sans-gujarati/gujarati-800.css';
import '@fontsource/noto-sans-gurmukhi/gurmukhi-400.css';
import '@fontsource/noto-sans-gurmukhi/gurmukhi-600.css';
import '@fontsource/noto-sans-gurmukhi/gurmukhi-800.css';
import '@fontsource/noto-sans-oriya/oriya-400.css';
import '@fontsource/noto-sans-oriya/oriya-600.css';
import '@fontsource/noto-sans-oriya/oriya-800.css';
import '@fontsource/cinzel/500.css';
import '@fontsource/cinzel/700.css';
import './index.css';
import App from './App.tsx';
import { Splash } from './Logo';
import { importFromOldAddress } from './moved';

// bring a phone's tree over from the old website address first, then start the app
// the super admin page (#/admin) loads on its own, only when opened
const AdminPage = lazy(() => import('./AdminPage'));
importFromOldAddress().finally(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {location.hash.startsWith('#/admin') ? (
        <Suspense fallback={null}>
          <AdminPage />
        </Suspense>
      ) : (
        <>
          <App />
          <Splash />
        </>
      )}
    </StrictMode>,
  ),
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
