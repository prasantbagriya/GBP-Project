const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAgTMMFiZXT92CYMBu5wY_FKMfHKstfT-8',
  authDomain: 'personal-manage-mant.firebaseapp.com',
  projectId: 'personal-manage-mant',
  storageBucket: 'personal-manage-mant.firebasestorage.app',
  messagingSenderId: '729603760732',
  appId: '1:729603760732:web:3172f9503ec14ab6bc3c99',
  measurementId: 'G-C4QN7E5BV6',
};

const VAPID_KEY =
  'BKWjMXxo9-4aK5xMz_uNlT3wRR-6U-4EpB6ctCGhmKIrlYvVDp7Rz11ywDOnK_ADTJTwRdslayUIHQLYqRCj8Jw';

let sdkPromise: Promise<any> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

async function getFirebaseMessaging(): Promise<any | null> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return null;
  }

  if (!sdkPromise) {
    sdkPromise = (async () => {
      await loadScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
      await loadScript('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
      const fb = (window as any).firebase;
      if (!fb) return null;
      if (!fb.apps || fb.apps.length === 0) {
        fb.initializeApp(FIREBASE_CONFIG);
      }
      return fb.messaging();
    })().catch((err) => {
      sdkPromise = null;
      throw err;
    });
  }

  return sdkPromise;
}

export async function registerWebPushToken(promptPermission: boolean = false): Promise<{
  status: 'granted' | 'denied' | 'default' | 'unsupported' | 'error';
  token?: string;
}> {
  try {
    if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
      return { status: 'unsupported' };
    }

    let permission = Notification.permission;
    if (permission === 'default' && promptPermission) {
      permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
      return { status: permission };
    }

    const messaging = await getFirebaseMessaging();
    if (!messaging) {
      return { status: 'unsupported' };
    }

    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const token: string | null = await messaging.getToken({
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return { status: 'error' };
    }

    await fetch('/api/mobile/fcm-token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        token,
        platform: 'web',
        device_name: navigator.userAgent.slice(0, 120),
      }),
    });

    // Listen for foreground messages once
    if (!(window as any).__gbpFcmListening) {
      (window as any).__gbpFcmListening = true;
      messaging.onMessage((payload: any) => {
        const title = payload?.notification?.title || payload?.data?.title || 'Daily GBP Report — Share in Group';
        const body = payload?.notification?.body || payload?.data?.body || 'Daily GBP Review Report is ready.';
        window.dispatchEvent(new CustomEvent('gbp_fcm_message', { detail: { title, body, data: payload?.data || {} } }));
        if (Notification.permission === 'granted') {
          registration
            .showNotification(title, {
              body,
              icon: '/icons/icon-192.png',
              badge: '/icons/icon-192.png',
              tag: 'gbp-daily-report-' + Date.now(),
              requireInteraction: true,
            })
            .catch(() => {
              try {
                new Notification(title, { body, icon: '/icons/icon-192.png' });
              } catch {}
            });
        }
      });
    }

    return { status: 'granted', token };
  } catch (err) {
    console.warn('Web push registration skipped/failed:', err);
    return { status: 'error' };
  }
}
