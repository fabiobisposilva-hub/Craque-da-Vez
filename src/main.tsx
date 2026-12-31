import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { recarregarVersaoNova } from './lib/supabase';
import './lib/trocaDeConta';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Necessário para o Android oferecer "Instalar app"
// app aberto durante uma atualização: recarrega para pegar a versão nova
window.addEventListener('vite:preloadError', (ev) => { ev.preventDefault(); recarregarVersaoNova(); });

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
