/* Service worker: shows push notifications for new messages */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

self.addEventListener("push", event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: "New message", body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Chat App", {
      body: data.body || "New message",
      tag: data.tag || "chat",
      renotify: true,
      icon: "/logo192.png",
      badge: "/logo192.png",
      data: { url: data.url || "/chats" },
    })
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/chats";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      const open = list.find(c => c.url.includes(self.location.origin));
      if (open) return open.focus();
      return self.clients.openWindow(url);
    })
  );
});
