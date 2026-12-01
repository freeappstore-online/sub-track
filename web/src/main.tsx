import { startPwa } from '@freeappstore/sdk/pwa';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

if (import.meta.env.PROD) {
  startPwa({
    swUrl: '/sw.js',
    offlineFeatures: [
      'View & edit subscriptions offline',
      'Calculate monthly/yearly totals & savings insights',
      'Export spreadsheets, backups & calendar reminders',
    ],
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
