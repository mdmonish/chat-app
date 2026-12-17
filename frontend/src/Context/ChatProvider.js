import { createContext, useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { authHeader } from "../config";
import { e2eSupported, getDeviceId, getMyPublicJwk } from "../utils/e2e";

const ChatContext = createContext();

const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem("userInfo"));
  } catch (e) {
    return null;
  }
};

export const ChatProvider = ({ children }) => {
  // read synchronously so the first render already knows who is logged in
  const [user, setUser] = useState(readStoredUser);
  const [selectedChat, setSelectedChat] = useState(null);
  const [chats, setChats] = useState([]);
  const [notification, setNotification] = useState([]);
  const [features, setFeatures] = useState({ passwordReset: false, pushPublicKey: null });
  const [onlineIds, setOnlineIds] = useState(() => new Set());
  const [socket, setSocket] = useState(null); // the live Socket.io connection (created in SingleChat)
  const [callRequest, setCallRequest] = useState(null); // { chat, video } -> picked up by CallManager
  const [focusTarget, setFocusTarget] = useState(null); // { chatId, messageId, threadRoot } from search

  // Which optional server features are switched on (e.g. AI catch-up)
  useEffect(() => {
    axios
      .get("/api/config")
      .then(({ data }) => setFeatures(data || {}))
      .catch(() => {});
  }, []);

  // Who's online among the people I chat with (kept live by socket "presence" events)
  useEffect(() => {
    if (!user) return;
    axios
      .get("/api/user/presence", authHeader(user))
      .then(({ data }) => setOnlineIds(new Set(data.online || [])))
      .catch(() => {});
  }, [user]);

  // Register this device's public key so secret chats can be started from / to it
  useEffect(() => {
    if (!user || !e2eSupported()) return;
    getMyPublicJwk()
      .then(publicKey => axios.post("/api/keys", { deviceId: getDeviceId(), publicKey, label: navigator.platform || "" }, authHeader(user)))
      .catch(() => {});
  }, [user]);

  const setPresence = useCallback(({ userId, online, lastSeen }) => {
    setOnlineIds(prev => {
      const next = new Set(prev);
      if (online) next.add(userId);
      else next.delete(userId);
      return next;
    });
    if (!online && lastSeen) {
      const patch = c => (c && c.users ? { ...c, users: c.users.map(u => (u._id === userId ? { ...u, lastSeen } : u)) } : c);
      setChats(prev => prev.map(patch));
      setSelectedChat(prev => patch(prev));
    }
  }, []);

  // A chat was created or changed elsewhere (e.g. secret chat offered / accepted)
  const upsertChat = useCallback(chat => {
    if (!chat || !chat._id) return;
    setChats(prev => (prev.some(c => c._id === chat._id) ? prev.map(c => (c._id === chat._id ? { ...c, ...chat } : c)) : [chat, ...prev]));
    setSelectedChat(prev => (prev && prev._id === chat._id ? { ...prev, ...chat } : prev));
  }, []);

  // Update my own profile fields (e.g. status) and keep localStorage in sync
  const updateMe = useCallback(changes => {
    setUser(prev => {
      if (!prev) return prev;
      const next = { ...prev, ...changes };
      localStorage.setItem("userInfo", JSON.stringify(next));
      return next;
    });
  }, []);

  // Someone else changed their profile/status: update them everywhere we show them
  const applyUserUpdate = useCallback(person => {
    if (!person || !person._id) return;
    const patch = c =>
      c && c.users ? { ...c, users: c.users.map(u => (u._id === person._id ? { ...u, ...person } : u)) } : c;
    setChats(prev => prev.map(patch));
    setSelectedChat(prev => patch(prev));
  }, []);

  const login = useCallback(data => {
    localStorage.setItem("userInfo", JSON.stringify(data));
    setUser(data);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem("userInfo");
    setUser(null);
    setSelectedChat(null);
    setChats([]);
    setNotification([]);
  }, []);

  // Move a chat to the top of the list with its newest message
  const bumpChat = useCallback(message => {
    if (!message || !message.chat) return;
    const chatId = message.chat._id || message.chat;
    setChats(prev => {
      const existing = prev.find(c => c._id === chatId);
      const base = existing || (typeof message.chat === "object" ? message.chat : null);
      if (!base) return prev;
      return [{ ...base, latestMessage: message }, ...prev.filter(c => c._id !== chatId)];
    });
  }, []);

  // Expired / invalid token -> log out instead of failing silently
  useEffect(() => {
    const id = axios.interceptors.response.use(
      res => res,
      err => {
        const url = (err && err.config && err.config.url) || "";
        if (err && err.response && err.response.status === 401 && !url.includes("/api/user/login")) {
          logout();
        }
        return Promise.reject(err);
      }
    );
    return () => axios.interceptors.response.eject(id);
  }, [logout]);

  return (
    <ChatContext.Provider
      value={{
        user,
        login,
        logout,
        selectedChat,
        setSelectedChat,
        chats,
        setChats,
        bumpChat,
        notification,
        setNotification,
        features,
        updateMe,
        applyUserUpdate,
        onlineIds,
        setPresence,
        upsertChat,
        socket,
        setSocket,
        callRequest,
        setCallRequest,
        focusTarget,
        setFocusTarget,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const ChatState = () => useContext(ChatContext);

export default ChatProvider;
