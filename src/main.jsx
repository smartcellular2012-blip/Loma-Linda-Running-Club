import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register the PWA service worker (relative to the deployed base path)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    try {
      const swUrl = new URL('sw.js', document.baseURI).href;
      const scope = new URL('./', document.baseURI).href;
      navigator.serviceWorker.register(swUrl, { scope }).catch((err) => {
        console.warn('[llrc] service worker registration failed', err);
      });
    } catch (e) {
      /* ignore */
    }
  });
}
