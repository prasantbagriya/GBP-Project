import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { RootErrorBoundary } from './components/RootErrorBoundary';
import { reloadForChunkUpdate } from './utils/lazyWithRetry';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void reloadForChunkUpdate(false);
  });
}

function getCookieValue(name: string): string | null {
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      try {
        return decodeURIComponent(trimmed.slice(prefix.length));
      } catch {
        return trimmed.slice(prefix.length);
      }
    }
  }
  return null;
}

if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init: RequestInit = {}) => {
    const rawUrl = typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

    let isSameOrigin = rawUrl.startsWith('/');
    if (!isSameOrigin) {
      try {
        isSameOrigin = new URL(rawUrl, window.location.origin).origin === window.location.origin;
      } catch {
        isSameOrigin = false;
      }
    }

    if (!isSameOrigin) {
      return nativeFetch(input, init);
    }

    const method = (init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const headers = new Headers(
      init.headers || (input instanceof Request ? input.headers : undefined)
    );

    if (!headers.has('X-Requested-With')) {
      headers.set('X-Requested-With', 'XMLHttpRequest');
    }

    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const xsrfCookie = getCookieValue('XSRF-TOKEN');
      if (xsrfCookie && !headers.has('X-XSRF-TOKEN')) {
        headers.set('X-XSRF-TOKEN', xsrfCookie);
      }
      const metaToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content');
      if (metaToken && !headers.has('X-CSRF-TOKEN')) {
        headers.set('X-CSRF-TOKEN', metaToken);
      }
    }

    return nativeFetch(input, {
      ...init,
      headers,
      credentials: init.credentials || 'same-origin',
    });
  };
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </StrictMode>,
);
