import axios from "axios";
import { authHeader } from "../config";

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const urlBase64ToUint8Array = base64 => {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

export const registerServiceWorker = () => {
  if (!pushSupported()) return Promise.resolve(null);
  return navigator.serviceWorker.register("/sw.js").catch(() => null);
};

// Asks permission, subscribes this browser and tells the server.
export const enablePush = async (user, publicKey) => {
  if (!pushSupported()) throw new Error("This browser doesn't support notifications (on iPhone, add the app to your Home Screen first).");
  const registration = (await registerServiceWorker()) || (await navigator.serviceWorker.ready);
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications are blocked. Allow them in your browser's site settings.");
  let sub = await registration.pushManager.getSubscription();
  if (!sub) {
    sub = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
  }
  await axios.post("/api/push/subscribe", sub.toJSON(), authHeader(user));
  return true;
};

export const pushEnabled = async () => {
  if (!pushSupported() || Notification.permission !== "granted") return false;
  const reg = await navigator.serviceWorker.getRegistration();
  return Boolean(reg && (await reg.pushManager.getSubscription()));
};
