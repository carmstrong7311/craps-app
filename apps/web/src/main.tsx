import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installAds } from './platform/ads/install';
import { installNative, isNative, nativeReady } from './platform/native';
import { boot } from './state/persist';
import './styles/global.css';
import './styles/app.css';

const render = () => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  requestAnimationFrame(() => void nativeReady());
};

async function start() {
  // Native hooks first (storage, haptics, share), then saved data, then the UI.
  // Never wait more than a moment if storage is slow or unavailable.
  await installNative().catch((e) => console.warn('Native setup failed', e));
  await Promise.race([boot(), new Promise((r) => setTimeout(r, 1500))]).catch(() => undefined);
  render();
  void installAds(isNative()).catch((e) => console.warn('Ads setup failed', e));
  if (!isNative() && 'serviceWorker' in navigator && import.meta.env.PROD) {
    const { registerSW } = await import('virtual:pwa-register');
    registerSW({ immediate: true });
  }
}

void start();
