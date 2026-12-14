import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import LanguageProvider from './components/LanguageProvider';
import './styles/index.css';
import { initAnalysisStore } from './lib/analysisStore';
import { pruneOrphanAnalyses } from './lib/library';
import { requestPersistentStorage } from './lib/persistentStorage';
import { quietTouchPrevent } from './lib/quietTouchPrevent';
import { noContextMenu } from './lib/noContextMenu';
import { paceHeldArrows } from './lib/press';

const GalahadGallery = React.lazy(() => import('./components/dev/GalahadGallery'));
// Galahad animation viewer page: development only (`/?galahad`), absent from the build, outside the language choice.
const showGallery = import.meta.env.DEV && new URLSearchParams(window.location.search).has('galahad');

const BubbleGallery = React.lazy(() => import('./components/dev/BubbleGallery'));
// Galahad bubble prototypes: development only (`/?bulles`).
const showBubbles = import.meta.env.DEV && new URLSearchParams(window.location.search).has('bulles');

quietTouchPrevent();
noContextMenu();
paceHeldArrows();

// The analyses are loaded in memory before the first render (storage is still read synchronously).
initAnalysisStore().finally(() => {
  pruneOrphanAnalyses();
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      {showBubbles ? <React.Suspense fallback={null}><BubbleGallery /></React.Suspense> : showGallery ? <React.Suspense fallback={null}><GalahadGallery /></React.Suspense> : (
        <LanguageProvider>
          <ErrorBoundary>
            <App />
          </ErrorBoundary>
        </LanguageProvider>
      )}
    </React.StrictMode>,
  );
});

// The games and analyses live only in the browser: we ask it not to purge them when space runs short.
void requestPersistentStorage();

// Offline / installable: production only (the service worker would hinder hot reload in development).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
