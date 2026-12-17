// End-to-end encryption for secret chats (Web Crypto, no extra libraries).
//
// • Each device has its own ECDH P-256 key pair. The private key is created as
//   non-extractable and kept in this browser's IndexedDB — it never leaves the device.
// • A secret chat binds one device on each side. Both devices derive the same
//   AES-GCM 256 key: ECDH(my private, their public) -> HKDF(salt = chat id).
// • Each message is encrypted with a fresh random 12-byte IV. The server only stores
//   { iv, data } and can't read it.

const DB_NAME = "chat-app-e2e";
const STORE = "keys";
const DEVICE_ID_KEY = "chatDeviceId";
const enc = new TextEncoder();
const dec = new TextDecoder();

export const e2eSupported = () =>
  typeof window !== "undefined" && !!(window.crypto && window.crypto.subtle && window.indexedDB);

// ---------- tiny IndexedDB helpers ----------
const openDb = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const idb = async (mode, fn) => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
};

// ---------- base64 ----------
export const toB64 = buf => {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};
export const fromB64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

// ---------- device identity ----------
export const getDeviceId = () => {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = window.crypto.randomUUID
      ? window.crypto.randomUUID()
      : Array.from(window.crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
};

let keyPairPromise = null;
export const getDeviceKeyPair = () => {
  if (!keyPairPromise) {
    keyPairPromise = (async () => {
      let kp = await idb("readonly", s => s.get("deviceKey"));
      if (!kp) {
        kp = await window.crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
        await idb("readwrite", s => s.put(kp, "deviceKey"));
      }
      return kp;
    })();
  }
  return keyPairPromise;
};

export const exportPublicJwk = async publicKey => {
  const jwk = await window.crypto.subtle.exportKey("jwk", publicKey);
  return JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y });
};

export const getMyPublicJwk = async () => exportPublicJwk((await getDeviceKeyPair()).publicKey);

// ---------- key agreement ----------
export const deriveChatKey = async (privateKey, otherPublicJwk, chatId, subtle = window.crypto.subtle) => {
  const otherKey = await subtle.importKey("jwk", JSON.parse(otherPublicJwk), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = await subtle.deriveBits({ name: "ECDH", public: otherKey }, privateKey, 256);
  const hkdfKey = await subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  return subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: enc.encode(String(chatId)), info: enc.encode("chat-app secret chat v1") },
    hkdfKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
};

const chatKeys = new Map();
export const getChatKey = (chatId, otherPublicJwk) => {
  const cacheKey = `${chatId}:${otherPublicJwk}`;
  if (!chatKeys.has(cacheKey)) {
    chatKeys.set(
      cacheKey,
      getDeviceKeyPair().then(({ privateKey }) => deriveChatKey(privateKey, otherPublicJwk, chatId))
    );
  }
  return chatKeys.get(cacheKey);
};

// ---------- encrypt / decrypt ----------
export const encryptText = async (key, text, subtle = window.crypto.subtle, rng = window.crypto) => {
  const iv = rng.getRandomValues(new Uint8Array(12));
  const data = await subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(text));
  return { iv: toB64(iv), data: toB64(data) };
};

export const decryptText = async (key, cipher, subtle = window.crypto.subtle) => {
  const plain = await subtle.decrypt({ name: "AES-GCM", iv: fromB64(cipher.iv) }, key, fromB64(cipher.data));
  return dec.decode(plain);
};

// ---------- key fingerprint (compare on both phones to rule out a man-in-the-middle) ----------
const EMOJIS = "🐶🐱🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐦🦆🦉🐴🦄🐝🦋🐢🐍🐙🦀🐬🐳🦈🐊🦒🦘🐘🌵🌲🌴🍀🍁🌻🌹🍄🌙⭐🔥🌈⛄🍎🍋🍉🍇🍓🥕🌽🍕🍩🎈🎁🎸🚗🚀⚓⏰🔑".match(/./gu);

export const keyFingerprint = async (jwkA, jwkB, subtle = window.crypto.subtle) => {
  const [a, b] = [jwkA, jwkB].map(j => {
    const k = JSON.parse(j);
    return `${k.x}.${k.y}`;
  }).sort();
  const hash = new Uint8Array(await subtle.digest("SHA-256", enc.encode(`${a}|${b}`)));
  const emoji = Array.from(hash.slice(0, 8), byte => EMOJIS[byte % EMOJIS.length]).join(" ");
  const hex = Array.from(hash.slice(0, 16), byte => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()
    .match(/.{4}/g)
    .join(" ");
  return { emoji, hex };
};
