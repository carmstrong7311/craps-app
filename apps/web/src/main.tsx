import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { boot } from './state/persist';
import './styles/global.css';
import './styles/app.css';

const render = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

// Load saved settings, wallet and history first so nothing flashes or races;
// never wait more than a moment if storage is slow or unavailable.
void Promise.race([boot(), new Promise((r) => setTimeout(r, 1500))]).then(render, render);
