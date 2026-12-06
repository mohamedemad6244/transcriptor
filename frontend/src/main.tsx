import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

let dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
try {
  document.documentElement.dataset.motion = localStorage.getItem('ms-motion') === 'off' ? 'off' : 'on';
  const saved = localStorage.getItem('tr-theme');
  if (saved === 'light' || saved === 'dark') dark = saved === 'dark';
} catch { /* Use the system preference when storage is unavailable. */ }
document.documentElement.classList.toggle('dark', dark);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
