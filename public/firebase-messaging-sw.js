importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyAgTMMFiZXT92CYMBu5wY_FKMfHKstfT-8',
  authDomain: 'personal-manage-mant.firebaseapp.com',
  projectId: 'personal-manage-mant',
  storageBucket: 'personal-manage-mant.firebasestorage.app',
  messagingSenderId: '729603760732',
  appId: '1:729603760732:web:3172f9503ec14ab6bc3c99',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload?.notification?.title || payload?.data?.title || 'Daily GBP Report — Share in Group';
  const body =
    payload?.notification?.body ||
    payload?.data?.body ||
    'Daily GBP Review Report is ready. Please share it in the WhatsApp group.';

  self.registration.showNotification(title, {
    body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: 'gbp-daily-report',
    renotify: true,
    requireInteraction: true,
    data: payload?.data || {},
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = '/?tab=whatsapp-report';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
