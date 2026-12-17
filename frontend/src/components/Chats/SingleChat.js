import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Avatar,
  Box,
  Button,
  Flex,
  Heading,
  IconButton,
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuList,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Spinner,
  Text,
  Tooltip,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import { ArrowBackIcon, CloseIcon, InfoOutlineIcon } from "@chakra-ui/icons";
import axios from "axios";
import io from "socket.io-client";
import { ChatState } from "../../Context/ChatProvider";
import { SOCKET_URL, authHeader } from "../../config";
import {
  DISAPPEAR_OPTIONS,
  activeStatus,
  formatDayLabel,
  formatStatus,
  formatTime,
  getChatName,
  getChatPic,
  getErrorMessage,
  getOtherUser,
  isExpired,
  lastSeenLabel,
  messagePreview,
  nameColor,
} from "../../utils/chatLogics";
import { MAX_UPLOAD_BYTES as UPLOAD_LIMIT, uploadFile, uploadsEnabled } from "../../utils/upload";
import { decryptText, e2eSupported, encryptText, getChatKey, getDeviceId, getMyPublicJwk, keyFingerprint } from "../../utils/e2e";
import { BroomIcon, ChatBubbleIcon, ClockIcon, DeleteChatIcon, DotsIcon, GroupIcon, LockIcon, PencilIcon, PhoneIcon, PinIcon, RepeatIcon, SearchIcon2, VideoIcon } from "../../icons";
import ScrollableChat from "./ScrollableChat";
import { wallpaperStyle } from "../../utils/wallpaper";
import ProfileModal from "./ProfileModal";
import UpdateGroupChatModal from "./UpdateGroupChatModal";
import Composer from "./Composer";
import PollModal from "./PollModal";
import ScheduleModal from "./ScheduleModal";
import BoardDrawer from "./BoardDrawer";
import ThreadDrawer from "./ThreadDrawer";
import ImageLightbox from "./ImageLightbox";
import AttachmentModal from "./AttachmentModal";
import ChatSearch from "./ChatSearch";
import GifPicker from "./GifPicker";

const PAGE_SIZE = 50;
const MAX_UPLOAD_BYTES = UPLOAD_LIMIT; // 25 MB
const idOf = u => String((u && (u._id || u)) || "");

const EmptyState = () => (
  <Flex direction="column" align="center" justify="center" h="100%" bg="surface.secondary" borderBottom="6px solid" borderColor="primary" px={8} textAlign="center">
    <Flex w="120px" h="120px" borderRadius="full" bg="surface" color="accent" align="center" justify="center" mb={8} boxShadow="sm">
      <ChatBubbleIcon boxSize={14} />
    </Flex>
    <Heading size="lg" fontWeight="300" color="text.primary" mb={3}>
      Chat App for Web
    </Heading>
    <Text color="text.secondary" maxW="460px" fontSize="sm">
      Select a chat from the list, or search for someone by name or email to start a new conversation.
    </Text>
  </Flex>
);

const headerBtn = { variant: "ghost", borderRadius: "full", color: "header.text", _hover: { bg: "whiteAlpha.200" } };

const Banner = ({ children }) => (
  <Flex bg="surface.secondary" px={{ base: 3, md: 5 }} py={3} flexShrink={0} justify="center" align="center" gap={3} borderTop="1px solid" borderColor="divider" textAlign="center" style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}>
    {children}
  </Flex>
);

const typingLabel = (names, isGroup) => {
  if (!names.length) return "";
  if (!isGroup) return "typing…";
  const first = names.map(n => n.split(" ")[0]);
  if (first.length === 1) return `${first[0]} is typing…`;
  if (first.length === 2) return `${first[0]} and ${first[1]} are typing…`;
  return "Several people are typing…";
};

const SingleChat = () => {
  const {
    user,
    selectedChat,
    setSelectedChat,
    setChats,
    setNotification,
    bumpChat,
    features,
    applyUserUpdate,
    onlineIds,
    setPresence,
    upsertChat,
    setSocket,
    setCallRequest,
    focusTarget,
    setFocusTarget,
  } = ChatState();
  const wallpaper = wallpaperStyle(user && user.wallpaper);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [newMessage, setNewMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [typingUsers, setTypingUsers] = useState({}); // userId -> name
  const [replyingTo, setReplyingTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [disappearKey, setDisappearKey] = useState("off");
  const [scheduled, setScheduled] = useState([]);
  const [board, setBoard] = useState(null);
  const [unread, setUnread] = useState(null); // { firstId, count, since }
  const [memberReads, setMemberReads] = useState({}); // userId -> lastReadAt
  const [thread, setThread] = useState(null); // { root, replies, loading }
  const [lightbox, setLightbox] = useState(null);
  const [attachment, setAttachment] = useState(null); // { file, kind }
  const [secretKey, setSecretKey] = useState(null);
  const [secretTexts, setSecretTexts] = useState({});
  const [fingerprint, setFingerprint] = useState(null);
  const [accepting, setAccepting] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [searchOpen, setSearchOpen] = useState(false);
  const [focus, setFocus] = useState(null); // { id, n } -> scroll to & highlight a message

  const socketRef = useRef(null);
  const selectedChatRef = useRef(null);
  const threadRef = useRef(null);
  const typingRef = useRef(false);
  const typingTimeoutRef = useRef(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const prevLastIdRef = useRef(null);
  const prevLoadingRef = useRef(false);
  const atBottomRef = useRef(true);
  const restoreScrollRef = useRef(null);
  const seenRequestedRef = useRef(new Set());
  const readTimerRef = useRef(null);

  const info = useDisclosure();
  const [confirm, setConfirm] = useState(null); // "clear" | "delete"
  const [confirmBusy, setConfirmBusy] = useState(false);
  const pollModal = useDisclosure();
  const scheduleModal = useDisclosure();
  const boardDrawer = useDisclosure();
  const gifModal = useDisclosure();
  const toast = useToast();

  useEffect(() => {
    selectedChatRef.current = selectedChat;
  }, [selectedChat]);
  useEffect(() => {
    threadRef.current = thread;
  }, [thread]);

  // clock for disappearing-message countdowns
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);

  // ---------- Socket: one connection per session ----------
  useEffect(() => {
    const socket = io(SOCKET_URL);
    socketRef.current = socket;
    setSocket(socket);
    const forCurrent = room => selectedChatRef.current && selectedChatRef.current._id === String(room);
    const replaceIn = (list, msg) => list.map(m => (m._id === msg._id ? msg : m));

    socket.on("connect", () => {
      socket.emit("setup", user);
      if (selectedChatRef.current) socket.emit("join chat", selectedChatRef.current._id);
    });
    socket.on("connected", () => setSocketConnected(true));
    socket.on("disconnect", () => setSocketConnected(false));

    const typingRoom = p => (typeof p === "string" ? p : p && p.room);
    socket.on("typing", p => {
      if (!forCurrent(typingRoom(p))) return;
      const who = (p && p.user) || { _id: "someone", name: "Someone" };
      setTypingUsers(prev => ({ ...prev, [who._id]: who.name }));
    });
    socket.on("stop typing", p => {
      if (!forCurrent(typingRoom(p))) return;
      const id = p && p.user ? p.user._id : "someone";
      setTypingUsers(prev => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    });

    socket.on("message received", msg => {
      const t = threadRef.current;
      if (msg.threadRoot) {
        // a reply inside a topic thread
        if (t && t.root && idOf(msg.threadRoot) === t.root._id) {
          setThread(prev => (prev && !prev.replies.some(r => r._id === msg._id) ? { ...prev, replies: [...prev.replies, msg] } : prev));
        }
        return;
      }
      bumpChat(msg);
      const mine = idOf(msg.sender) === user._id; // e.g. my scheduled message just went out
      if (forCurrent(msg.chat._id)) {
        setMessages(prev => (prev.some(m => m._id === msg._id) ? prev : [...prev, msg]));
        if (!mine)
          setTypingUsers(prev => {
            const next = { ...prev };
            delete next[idOf(msg.sender)];
            return next;
          });
      } else if (!mine) {
        setNotification(prev => (prev.some(n => n._id === msg._id) ? prev : [msg, ...prev]));
      }
    });
    socket.on("message updated", msg => {
      if (!msg || !msg.chat) return;
      if (forCurrent(msg.chat._id)) setMessages(prev => replaceIn(prev, msg));
      setThread(prev => {
        if (!prev || !prev.root) return prev;
        if (prev.root._id === msg._id) return { ...prev, root: msg };
        if (prev.replies.some(r => r._id === msg._id)) return { ...prev, replies: replaceIn(prev.replies, msg) };
        return prev;
      });
    });
    socket.on("chat read", ({ chatId, user: who, lastReadAt }) => {
      if (forCurrent(chatId)) setMemberReads(prev => ({ ...prev, [who]: lastReadAt }));
    });
    socket.on("presence", setPresence);
    socket.on("chat created", upsertChat);
    // I cleared/deleted a chat (maybe on another device)
    socket.on("chat cleared", ({ chatId, hidden }) => {
      if (hidden) {
        setChats(prev => prev.filter(c => c._id !== chatId));
        setSelectedChat(prev => (prev && prev._id === chatId ? null : prev));
      } else {
        setChats(prev => prev.map(c => (c._id === chatId ? { ...c, latestMessage: null, unreadCount: 0 } : c)));
        if (forCurrent(chatId)) setMessages([]);
      }
      setNotification(prev => prev.filter(n => n.chat._id !== chatId));
    });
    socket.on("chat updated", upsertChat);
    socket.on("board updated", ({ chatId, board: next }) => forCurrent(chatId) && setBoard(next));
    socket.on("user updated", person => applyUserUpdate(person));
    socket.on("scheduled sent", ({ id, chatId, failed, nextSendAt }) => {
      if (forCurrent(chatId))
        setScheduled(prev =>
          nextSendAt
            ? prev.map(s => (s._id === id ? { ...s, sendAt: nextSendAt, sentCount: (s.sentCount || 0) + 1 } : s)).sort((a, b) => new Date(a.sendAt) - new Date(b.sendAt))
            : prev.filter(s => s._id !== id)
        );
      if (failed) toast({ title: "A scheduled message couldn't be sent", status: "error", duration: 4000 });
    });

    return () => {
      clearTimeout(typingTimeoutRef.current);
      socket.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [user, bumpChat, setNotification, applyUserUpdate, setPresence, upsertChat, toast, setSocket, setChats, setSelectedChat]);

  // messages created elsewhere in the app for this chat (e.g. call logs)
  useEffect(() => {
    const onLocal = e => {
      const msg = e.detail;
      if (msg && msg.chat && selectedChatRef.current && selectedChatRef.current._id === String(msg.chat._id || msg.chat)) {
        setMessages(prev => (prev.some(m => m._id === msg._id) ? prev : [...prev, msg]));
      }
    };
    window.addEventListener("chat:local-message", onLocal);
    return () => window.removeEventListener("chat:local-message", onLocal);
  }, []);

  const selectedChatId = selectedChat ? selectedChat._id : null;
  const isSecret = Boolean(selectedChat && selectedChat.isSecret);

  // ---------- Open a chat ----------
  useEffect(() => {
    setTypingUsers({});
    setNewMessage("");
    setReplyingTo(null);
    setEditing(null);
    setUnread(null);
    setBoard(null);
    setScheduled([]);
    setMemberReads({});
    setThread(null);
    setSecretKey(null);
    setSecretTexts({});
    setFingerprint(null);
    setHasMore(false);
    setDisappearKey("off");
    setSearchOpen(false);
    setFocus(null);
    seenRequestedRef.current = new Set();
    prevLastIdRef.current = null;
    atBottomRef.current = true;
    if (!selectedChatId) {
      setMessages([]);
      return;
    }
    const chatAtOpen = selectedChatRef.current;
    let cancelled = false;
    const auth = authHeader(user);
    (async () => {
      setLoading(true);
      try {
        const [msgRes, readRes] = await Promise.all([
          axios.get(`/api/message/${selectedChatId}?limit=${PAGE_SIZE}`, auth),
          axios.get(`/api/chat/${selectedChatId}/read`, auth).catch(() => ({ data: { lastReadAt: null, members: [] } })),
        ]);
        if (cancelled) return;
        const data = msgRes.data;
        const { lastReadAt, members = [] } = readRes.data;
        setMemberReads(Object.fromEntries(members.map(r => [r.user, r.lastReadAt])));
        if (lastReadAt) {
          const missed = data.filter(m => idOf(m.sender) !== user._id && new Date(m.createdAt) > new Date(lastReadAt));
          const count = Math.max(missed.length, (chatAtOpen && chatAtOpen.unreadCount) || 0);
          if (missed.length) setUnread({ firstId: missed[0]._id, count, since: lastReadAt });
        }
        setHasMore(data.length === PAGE_SIZE);
        setMessages(data);
        axios.post(`/api/chat/${selectedChatId}/read`, {}, auth).catch(() => {});
      } catch (err) {
        if (!cancelled) toast({ title: "Failed to load messages", description: getErrorMessage(err), status: "error", duration: 4000 });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    if (!(chatAtOpen && chatAtOpen.isSecret)) {
      axios.get(`/api/chat/${selectedChatId}/board`, auth).then(({ data }) => !cancelled && setBoard(data)).catch(() => {});
      axios.get(`/api/scheduled/${selectedChatId}`, auth).then(({ data }) => !cancelled && setScheduled(data)).catch(() => {});
    }
    if (socketRef.current) socketRef.current.emit("join chat", selectedChatId);

    return () => {
      cancelled = true;
      clearTimeout(typingTimeoutRef.current);
      clearTimeout(readTimerRef.current);
      if (typingRef.current && socketRef.current) socketRef.current.emit("stop typing", selectedChatId);
      typingRef.current = false;
      axios.post(`/api/chat/${selectedChatId}/read`, {}, auth).catch(() => {}); // leaving counts as read
    };
  }, [selectedChatId, user, toast]);

  // keep "last read" fresh while you're looking at the chat (drives others' blue ✓✓)
  useEffect(() => {
    if (!selectedChatId || loading || !messages.length) return;
    clearTimeout(readTimerRef.current);
    readTimerRef.current = setTimeout(() => {
      axios.post(`/api/chat/${selectedChatId}/read`, {}, authHeader(user)).catch(() => {});
    }, 2000);
  }, [messages.length, selectedChatId, loading, user]);

  // ---------- Secret chats: work out whether this device holds the chat, derive its key ----------
  const secret = (selectedChat && selectedChat.secret) || {};
  const iAmInitiator = idOf(secret.initiator) === user._id;
  const myDeviceId = e2eSupported() ? getDeviceId() : null;
  const boundHere = isSecret && Boolean(secret.acceptorDevice) && (iAmInitiator ? secret.initiatorDevice : secret.acceptorDevice) === myDeviceId;
  const otherKeyJwk = isSecret ? (iAmInitiator ? secret.acceptorKey : secret.initiatorKey) : null;

  useEffect(() => {
    if (!boundHere || !otherKeyJwk || !selectedChatId) return;
    let cancelled = false;
    getChatKey(selectedChatId, otherKeyJwk)
      .then(key => !cancelled && setSecretKey(key))
      .catch(() => !cancelled && setSecretKey(null));
    getMyPublicJwk()
      .then(mine => keyFingerprint(mine, otherKeyJwk))
      .then(fp => !cancelled && setFingerprint(fp))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [boundHere, otherKeyJwk, selectedChatId]);

  // decrypt any encrypted messages we haven't decrypted yet
  useEffect(() => {
    if (!isSecret) return;
    const pending = messages.filter(m => m.type === "secret" && m.cipher && !(m._id in secretTexts));
    if (!pending.length) return;
    if (!boundHere) {
      setSecretTexts(prev => ({ ...prev, ...Object.fromEntries(pending.map(m => [m._id, null])) }));
      return;
    }
    if (!secretKey) return;
    let cancelled = false;
    Promise.all(pending.map(m => decryptText(secretKey, m.cipher).then(t => [m._id, t], () => [m._id, null]))).then(pairs => {
      if (!cancelled) setSecretTexts(prev => ({ ...prev, ...Object.fromEntries(pairs) }));
    });
    return () => {
      cancelled = true;
    };
  }, [messages, isSecret, boundHere, secretKey, secretTexts]);

  // ---------- "Disappear after seen": tell the server I've seen them ----------
  useEffect(() => {
    if (!selectedChatId || loading) return;
    const ids = messages
      .filter(
        m =>
          m.disappear &&
          m.disappear.mode === "seen" &&
          !m.expiresAt &&
          idOf(m.sender) !== user._id &&
          !(m.seenBy || []).some(s => idOf(s) === user._id) &&
          !seenRequestedRef.current.has(m._id)
      )
      .map(m => m._id);
    if (!ids.length) return;
    ids.forEach(id => seenRequestedRef.current.add(id));
    axios.post("/api/message/seen", { ids }, authHeader(user)).catch(() => {});
  }, [messages, selectedChatId, loading, user]);

  // ---------- Scrolling ----------
  useLayoutEffect(() => {
    // keep your place after older messages are added above
    const el = scrollRef.current;
    const restore = restoreScrollRef.current;
    if (el && restore) {
      el.scrollTop = el.scrollHeight - restore.height + restore.top;
      restoreScrollRef.current = null;
    }
  }, [messages]);

  useEffect(() => {
    const el = scrollRef.current;
    const lastId = messages.length ? messages[messages.length - 1]._id : null;
    const newLast = lastId !== prevLastIdRef.current;
    const justLoaded = prevLoadingRef.current && !loading;
    prevLastIdRef.current = lastId;
    prevLoadingRef.current = loading;
    if (!el) return;
    if (justLoaded) {
      const divider = el.querySelector("#unread-divider");
      el.scrollTop = divider ? divider.offsetTop - 24 : el.scrollHeight;
      return;
    }
    const last = messages[messages.length - 1];
    const lastIsMine = last && idOf(last.sender) === user._id;
    if ((newLast && (atBottomRef.current || lastIsMine)) || (Object.keys(typingUsers).length && atBottomRef.current)) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, typingUsers, loading, user._id]);

  const loadOlder = async () => {
    if (!hasMore || loadingOlder || loading || !messages.length) return;
    const el = scrollRef.current;
    setLoadingOlder(true);
    try {
      const before = messages[0].createdAt;
      const { data } = await axios.get(`/api/message/${selectedChatId}?limit=${PAGE_SIZE}&before=${encodeURIComponent(before)}`, authHeader(user));
      if (el) restoreScrollRef.current = { height: el.scrollHeight, top: el.scrollTop };
      setMessages(prev => [...data.filter(m => !prev.some(p => p._id === m._id)), ...prev]);
      setHasMore(data.length === PAGE_SIZE);
    } catch (err) {
      toast({ title: "Couldn't load older messages", description: getErrorMessage(err), status: "error", duration: 3000 });
    } finally {
      setLoadingOlder(false);
    }
  };

  // Scroll to a message, loading older pages if it isn't loaded yet
  const jumpToMessage = async messageId => {
    if (messages.some(m => m._id === messageId)) {
      setFocus({ id: messageId, n: Date.now() });
      return;
    }
    let all = messages;
    let more = hasMore;
    const ids = new Set(messages.map(m => m._id));
    setLoadingOlder(true);
    try {
      for (let i = 0; i < 20 && more && !ids.has(messageId); i++) {
        const before = all.length ? all[0].createdAt : new Date().toISOString();
        const { data } = await axios.get(`/api/message/${selectedChatId}?limit=${PAGE_SIZE}&before=${encodeURIComponent(before)}`, authHeader(user));
        const older = [];
        for (const m of data) if (!ids.has(m._id)) older.push(m);
        older.forEach(m => ids.add(m._id));
        all = [...older, ...all];
        more = data.length === PAGE_SIZE;
      }
    } catch (err) {
      /* fall through */
    } finally {
      setLoadingOlder(false);
    }
    setMessages(all);
    setHasMore(more);
    if (all.some(m => m._id === messageId)) setTimeout(() => setFocus({ id: messageId, n: Date.now() }), 50);
    else toast({ title: "That message is too far back to load", status: "info", duration: 3000 });
  };

  const openSearchResult = m => {
    setSearchOpen(false);
    if (m.threadRoot) openThread({ _id: idOf(m.threadRoot), threadRoot: null });
    else jumpToMessage(m._id);
  };

  // arriving from a search result in the chat list
  useEffect(() => {
    if (!focusTarget || loading || focusTarget.chatId !== selectedChatId) return;
    const target = focusTarget;
    setFocusTarget(null);
    if (target.threadRoot) openThread({ _id: target.threadRoot, threadRoot: null });
    else jumpToMessage(target.messageId);
  }, [focusTarget, loading, selectedChatId]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = e => {
    const el = e.currentTarget;
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (el.scrollTop < 120) loadOlder();
  };

  // ---------- Typing ----------
  const stopTyping = () => {
    clearTimeout(typingTimeoutRef.current);
    if (typingRef.current && socketRef.current && selectedChatRef.current) {
      socketRef.current.emit("stop typing", selectedChatRef.current._id);
    }
    typingRef.current = false;
  };

  const handleTyping = e => {
    setNewMessage(e.target.value);
    if (!socketConnected || !selectedChat || !socketRef.current || editing) return;
    if (!typingRef.current) {
      typingRef.current = true;
      socketRef.current.emit("typing", selectedChat._id);
    }
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(stopTyping, 2500);
  };

  // ---------- Sending ----------
  const disappearValue = () => (DISAPPEAR_OPTIONS.find(o => o.key === disappearKey) || {}).value || undefined;

  const postMessage = useCallback(
    async (body, { toMainList = true } = {}) => {
      const { data } = await axios.post("/api/message", { chatId: selectedChatRef.current._id, ...body }, authHeader(user));
      if (socketRef.current) socketRef.current.emit("new message", data);
      if (toMainList) {
        setMessages(prev => (prev.some(m => m._id === data._id) ? prev : [...prev, data]));
        bumpChat(data);
      }
      return data;
    },
    [user, bumpChat]
  );

  const replaceMessage = msg => setMessages(prev => prev.map(m => (m._id === msg._id ? msg : m)));

  const sendMessage = async e => {
    e.preventDefault();
    const content = newMessage.trim();
    if (!content || !selectedChat || sending) return;
    stopTyping();

    if (editing) {
      const target = editing;
      setSending(true);
      try {
        const { data } = await axios.put(`/api/message/${target._id}`, { content }, authHeader(user));
        replaceMessage(data);
        setEditing(null);
        setNewMessage("");
      } catch (err) {
        toast({ title: "Couldn't edit message", description: getErrorMessage(err), status: "error", duration: 4000 });
      } finally {
        setSending(false);
      }
      return;
    }

    const replying = replyingTo;
    setNewMessage("");
    setReplyingTo(null);
    setSending(true);
    try {
      if (isSecret) {
        if (!secretKey) throw new Error("Encryption key isn't ready on this device");
        const cipher = await encryptText(secretKey, content);
        const data = await postMessage({ type: "secret", cipher, deviceId: myDeviceId, replyTo: replying ? replying._id : undefined, disappear: disappearValue() });
        setSecretTexts(prev => ({ ...prev, [data._id]: content }));
      } else {
        await postMessage({ content, replyTo: replying ? replying._id : undefined, disappear: disappearValue() });
      }
    } catch (err) {
      setNewMessage(content);
      setReplyingTo(replying);
      toast({ title: "Message not sent", description: getErrorMessage(err), status: "error", duration: 4000 });
    } finally {
      setSending(false);
      if (inputRef.current) inputRef.current.focus();
    }
  };

  const sendPoll = async poll => {
    try {
      await postMessage({ type: "poll", poll });
      return true;
    } catch (err) {
      toast({ title: "Poll not sent", description: getErrorMessage(err), status: "error", duration: 4000 });
      return false;
    }
  };

  const sendVoice = async ({ blob, duration, transcript }) => {
    try {
      const url = await uploadFile(blob, "audio");
      await postMessage({ type: "voice", audio: { url, duration }, transcript, replyTo: replyingTo ? replyingTo._id : undefined, disappear: disappearValue() });
      setReplyingTo(null);
    } catch (err) {
      toast({ title: "Voice message not sent", description: getErrorMessage(err), status: "error", duration: 4000 });
    }
  };

  const sendGif = async gif => {
    try {
      await postMessage({ type: "gif", gif, replyTo: replyingTo ? replyingTo._id : undefined, disappear: disappearValue() });
      setReplyingTo(null);
      return true;
    } catch (err) {
      toast({ title: "GIF not sent", description: getErrorMessage(err), status: "error", duration: 3500 });
      return false;
    }
  };

  const pickAttachment = (file, kind) => {
    if (file.size > MAX_UPLOAD_BYTES) {
      toast({ title: "That file is too big", description: "Files can be up to 25 MB.", status: "warning", duration: 3500 });
      return;
    }
    if (kind === "image" && !file.type.startsWith("image/")) {
      toast({ title: "Please choose an image", status: "warning", duration: 3000 });
      return;
    }
    setAttachment({ file, kind });
  };

  const imageSize = file =>
    new Promise(resolve => {
      const img = new window.Image();
      img.onload = () => {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
        URL.revokeObjectURL(img.src);
      };
      img.onerror = () => resolve({});
      img.src = URL.createObjectURL(file);
    });

  const videoSize = file =>
    new Promise(resolve => {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => {
        resolve({ width: v.videoWidth, height: v.videoHeight });
        URL.revokeObjectURL(v.src);
      };
      v.onerror = () => resolve({});
      v.src = URL.createObjectURL(file);
    });

  const sendAttachment = async (file, kind, caption, onProgress) => {
    try {
      const uploadKind = kind === "file" && file.type.startsWith("audio/") ? "audio" : kind;
      const [url, dims] = await Promise.all([
        uploadFile(file, uploadKind, onProgress),
        kind === "image" ? imageSize(file) : kind === "video" ? videoSize(file) : {},
      ]);
      await postMessage({
        type: kind,
        attachment: { url, name: file.name, size: file.size, mime: file.type, caption, ...dims },
        replyTo: replyingTo ? replyingTo._id : undefined,
        disappear: disappearValue(),
      });
      setReplyingTo(null);
      return true;
    } catch (err) {
      toast({ title: "Upload failed", description: getErrorMessage(err), status: "error", duration: 4000 });
      return false;
    }
  };

  // ---------- Scheduled messages ----------
  const scheduleMessage = async (content, date, repeat = "none") => {
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const { data } = await axios.post("/api/scheduled", { chatId: selectedChat._id, content, sendAt: date.toISOString(), repeat, timezone }, authHeader(user));
      setScheduled(prev => [...prev, data].sort((a, b) => new Date(a.sendAt) - new Date(b.sendAt)));
      if (content === newMessage.trim()) setNewMessage("");
      toast({
        title: repeat !== "none" ? "Repeating message scheduled" : "Message scheduled",
        description: `${repeat !== "none" ? "First one " : "Sends "}${formatDayLabel(date)} at ${formatTime(date)}`,
        status: "success",
        duration: 3000,
      });
      return true;
    } catch (err) {
      toast({ title: "Couldn't schedule", description: getErrorMessage(err), status: "error", duration: 4000 });
      return false;
    }
  };

  const cancelScheduled = async item => {
    try {
      await axios.delete(`/api/scheduled/${item._id}`, authHeader(user));
      setScheduled(prev => prev.filter(s => s._id !== item._id));
    } catch (err) {
      toast({ title: "Couldn't cancel", description: getErrorMessage(err), status: "error", duration: 3500 });
    }
  };

  // ---------- Message actions ----------
  const handleReply = message => {
    setEditing(null);
    setReplyingTo(message);
    setTimeout(() => inputRef.current && inputRef.current.focus(), 0);
  };

  const handleEdit = message => {
    setReplyingTo(null);
    setEditing(message);
    setNewMessage(message.content);
    setTimeout(() => inputRef.current && inputRef.current.focus(), 0);
  };

  const cancelEdit = () => {
    setEditing(null);
    setNewMessage("");
  };

  const doDelete = async () => {
    const target = confirmDelete;
    setConfirmDelete(null);
    try {
      const { data } = await axios.delete(`/api/message/${target._id}`, authHeader(user));
      replaceMessage(data);
      if (editing && editing._id === target._id) cancelEdit();
    } catch (err) {
      toast({ title: "Couldn't delete message", description: getErrorMessage(err), status: "error", duration: 4000 });
    }
  };

  const handleReact = async (message, emoji) => {
    const others = (message.reactions || []).filter(r => idOf(r.user) !== user._id);
    const mine = (message.reactions || []).find(r => idOf(r.user) === user._id);
    const optimistic = { ...message, reactions: mine && mine.emoji === emoji ? others : [...others, { user: { _id: user._id, name: user.name, pic: user.pic }, emoji }] };
    replaceMessage(optimistic);
    try {
      const { data } = await axios.put(`/api/message/${message._id}/react`, { emoji }, authHeader(user));
      replaceMessage(data);
      if (socketRef.current) socketRef.current.emit("message updated", data);
    } catch (err) {
      replaceMessage(message);
      toast({ title: "Couldn't add reaction", description: getErrorMessage(err), status: "error", duration: 3000 });
    }
  };

  const handleVote = async (message, index) => {
    const me = { _id: user._id, name: user.name, pic: user.pic };
    const chosen = message.poll.options[index].votes.some(v => idOf(v) === user._id);
    const optimistic = {
      ...message,
      poll: {
        ...message.poll,
        options: message.poll.options.map((o, i) => {
          const without = o.votes.filter(v => idOf(v) !== user._id);
          if (i === index) return { ...o, votes: chosen ? without : [...without, me] };
          return message.poll.multiple ? o : { ...o, votes: without };
        }),
      },
    };
    replaceMessage(optimistic);
    try {
      const { data } = await axios.put(`/api/message/${message._id}/vote`, { optionIndex: index }, authHeader(user));
      replaceMessage(data);
    } catch (err) {
      replaceMessage(message);
      toast({ title: "Vote not counted", description: getErrorMessage(err), status: "error", duration: 3000 });
    }
  };

  // ---------- Threads ----------
  const openThread = async message => {
    const rootId = message.threadRoot ? idOf(message.threadRoot) : message._id;
    setThread({ root: message, replies: [], loading: true });
    try {
      const { data } = await axios.get(`/api/message/${rootId}/thread`, authHeader(user));
      setThread({ root: data.root, replies: data.replies, loading: false });
    } catch (err) {
      setThread(null);
      toast({ title: "Couldn't open thread", description: getErrorMessage(err), status: "error", duration: 3500 });
    }
  };

  const sendThreadReply = async content => {
    try {
      const data = await postMessage({ content, threadRoot: thread.root._id }, { toMainList: false });
      setThread(prev => (prev ? { ...prev, replies: [...prev.replies, data] } : prev));
      return true;
    } catch (err) {
      toast({ title: "Reply not sent", description: getErrorMessage(err), status: "error", duration: 3500 });
      return false;
    }
  };

  // ---------- Read receipts ----------
  const getTicks = message => {
    const others = (selectedChat.users || []).filter(u => idOf(u) !== user._id);
    if (!others.length) return "sent";
    const sentAt = new Date(message.createdAt);
    if (others.every(u => memberReads[idOf(u)] && new Date(memberReads[idOf(u)]) >= sentAt)) return "read";
    if (others.every(u => onlineIds.has(idOf(u)) || (u.lastSeen && new Date(u.lastSeen) >= sentAt))) return "delivered";
    return "sent";
  };

  // ---------- Secret chat actions ----------
  const acceptSecret = async () => {
    setAccepting(true);
    try {
      await axios.post("/api/keys", { deviceId: myDeviceId, publicKey: await getMyPublicJwk() }, authHeader(user));
      const { data } = await axios.post(`/api/chat/${selectedChat._id}/secret/accept`, { deviceId: myDeviceId }, authHeader(user));
      upsertChat(data);
    } catch (err) {
      toast({ title: "Couldn't accept", description: getErrorMessage(err), status: "error", duration: 4000 });
    } finally {
      setAccepting(false);
    }
  };


  if (!selectedChat) return <EmptyState />;

  // ---------- Derived view state ----------
  const isGroup = selectedChat.isGroupChat;
  const other = !isGroup ? getOtherUser(user, selectedChat.users) : null;
  const otherOnline = other ? onlineIds.has(idOf(other)) : false;
  const otherStatus = other ? activeStatus(other) : null;
  const typingNames = Object.values(typingUsers);
  const isTyping = typingNames.length > 0;
  const presenceText = other
    ? [otherOnline ? "online" : null, otherStatus ? formatStatus(otherStatus) : null].filter(Boolean).join(" · ") ||
      lastSeenLabel(other.lastSeen) ||
      "tap here for contact info"
    : "";
  const subtitle = isTyping
    ? typingLabel(typingNames, isGroup)
    : isSecret
    ? `🔒 End-to-end encrypted${otherOnline ? " · online" : ""}`
    : isGroup
    ? selectedChat.users.map(u => (u._id === user._id ? "You" : u.name)).join(", ")
    : presenceText;
  const visibleMessages = messages.filter(m => !isExpired(m, now));
  const openItems = board ? board.checklist.filter(i => !i.done).length : 0;
  const canCompose = !isSecret || (boundHere && secretKey);

  let secretBanner = null;
  if (isSecret && !e2eSupported()) secretBanner = <Text fontSize="sm">This browser can't open secret chats.</Text>;
  else if (isSecret && !secret.acceptorDevice && iAmInitiator)
    secretBanner = (
      <Text fontSize="sm" color="text.secondary">
        <LockIcon boxSize={3.5} mr={1} />
        Waiting for {other.name.split(" ")[0]} to accept on one of their devices…
      </Text>
    );
  else if (isSecret && !secret.acceptorDevice)
    secretBanner = (
      <>
        <Text fontSize="sm" color="text.secondary">
          {other.name.split(" ")[0]} invited you to a secret chat. Accepting ties it to <b>this device</b>.
        </Text>
        <Button size="sm" colorScheme="brand" leftIcon={<LockIcon />} onClick={acceptSecret} isLoading={accepting} flexShrink={0}>
          Accept here
        </Button>
      </>
    );
  else if (isSecret && !boundHere)
    secretBanner = (
      <Text fontSize="sm" color="text.secondary">
        <LockIcon boxSize={3.5} mr={1} />
        This secret chat lives on another device. Open it there to read and reply.
      </Text>
    );

  const runConfirm = async () => {
    const chatId = selectedChat._id;
    setConfirmBusy(true);
    try {
      if (confirm === "clear") {
        await axios.post(`/api/chat/${chatId}/clear`, {}, authHeader(user));
        setMessages([]);
        setChats(prev => prev.map(c => (c._id === chatId ? { ...c, latestMessage: null, unreadCount: 0 } : c)));
        toast({ title: "Chat cleared", status: "success", duration: 2000 });
      } else {
        await axios.delete(`/api/chat/${chatId}`, authHeader(user));
        setChats(prev => prev.filter(c => c._id !== chatId));
        setSelectedChat(null);
        toast({ title: isGroup ? "You left and deleted the group" : "Chat deleted", status: "success", duration: 2000 });
      }
      setConfirm(null);
    } catch (err) {
      const outdated = err && err.response && err.response.status === 404 && /not found -/i.test(getErrorMessage(err));
      toast({
        title: confirm === "clear" ? "Couldn't clear the chat" : "Couldn't delete the chat",
        description: outdated ? "Your backend is running an older version. Stop it and start it again (npm start), then retry." : getErrorMessage(err),
        status: "error",
        duration: 6000,
        isClosable: true,
      });
    } finally {
      setConfirmBusy(false);
    }
  };

  const fingerprintBlock =
    isSecret && fingerprint ? (
      <Box mt={4} p={3} borderRadius="md" bg="surface.secondary" textAlign="center">
        <Text fontSize="xs" color="text.secondary" mb={1}>
          Encryption key — compare with {other.name.split(" ")[0]}'s screen. If they match, nobody is listening in.
        </Text>
        <Text fontSize="2xl" letterSpacing="2px">
          {fingerprint.emoji}
        </Text>
        <Text fontSize="xs" fontFamily="mono" color="text.secondary" mt={1}>
          {fingerprint.hex}
        </Text>
      </Box>
    ) : null;

  return (
    <>
      {/* Header */}
      <Flex h="60px" flexShrink={0} px={{ base: 2, md: 4 }} bg="header.bg" color="header.text" borderBottom="1px solid" borderColor="divider" align="center" gap={1}>
        <IconButton {...headerBtn} display={{ base: "inline-flex", md: "none" }} aria-label="Back to chats" icon={<ArrowBackIcon boxSize={6} />} onClick={() => setSelectedChat(null)} />
        <Flex as="button" type="button" flex="1" minW={0} align="center" gap={3} textAlign="left" onClick={info.onOpen}>
          <Avatar
            size="sm"
            w="40px"
            h="40px"
            name={isGroup ? undefined : getChatName(user, selectedChat)}
            src={getChatPic(user, selectedChat) || undefined}
            icon={isGroup ? <GroupIcon boxSize={5} /> : undefined}
            bg={isGroup ? "brand.300" : undefined}
            color={isGroup ? "white" : undefined}
          />
          <Box minW={0}>
            <Text fontSize="md" noOfLines={1}>
              {isSecret && <LockIcon boxSize={3.5} mr={1} mb="2px" color="#4ADE80" />}
              {getChatName(user, selectedChat)}
            </Text>
            <Text fontSize="xs" noOfLines={1} color={isTyping || otherOnline || otherStatus ? "header.subtext" : "whiteAlpha.700"} fontWeight={isTyping ? "600" : "normal"}>
              {subtitle}
            </Text>
          </Box>
        </Flex>
        {!isGroup && (!isSecret || boundHere) && (
          <>
            <Tooltip label="Voice call" openDelay={400}>
              <IconButton {...headerBtn} aria-label="Voice call" icon={<PhoneIcon boxSize={5} />} onClick={() => setCallRequest({ chat: selectedChat, video: false })} />
            </Tooltip>
            <Tooltip label="Video call" openDelay={400}>
              <IconButton {...headerBtn} display={{ base: "none", sm: "inline-flex" }} aria-label="Video call" icon={<VideoIcon boxSize={5} />} onClick={() => setCallRequest({ chat: selectedChat, video: true })} />
            </Tooltip>
          </>
        )}
        <Tooltip label="Search in chat" openDelay={400}>
          <IconButton {...headerBtn} display={{ base: "none", sm: "inline-flex" }} aria-label="Search in chat" icon={<SearchIcon2 boxSize={5} />} onClick={() => setSearchOpen(o => !o)} />
        </Tooltip>
        {!isSecret && (
          <Tooltip label="Pinned checklist & notes" openDelay={400}>
            <Box position="relative" display={{ base: "none", sm: "block" }}>
              <IconButton {...headerBtn} aria-label="Pinned checklist and notes" icon={<PinIcon boxSize={5} />} onClick={boardDrawer.onOpen} />
              {openItems > 0 && (
                <Flex position="absolute" top="4px" right="2px" minW="16px" h="16px" px="4px" borderRadius="full" bg="brand.200" color="#14213D" fontSize="10px" fontWeight="bold" align="center" justify="center" pointerEvents="none">
                  {openItems}
                </Flex>
              )}
            </Box>
          </Tooltip>
        )}
        <Menu placement="bottom-end" isLazy>
          <MenuButton as={IconButton} {...headerBtn} aria-label="Chat menu" icon={<DotsIcon boxSize={5} />} />
          <MenuList zIndex={30} color="text.primary">
            <MenuItem icon={<InfoOutlineIcon boxSize={4} />} onClick={info.onOpen}>
              {isGroup ? "Group info" : "Contact info"}
            </MenuItem>
            <MenuItem icon={<SearchIcon2 boxSize={4} />} display={{ base: "flex", sm: "none" }} onClick={() => setSearchOpen(true)}>
              Search
            </MenuItem>
            {!isSecret && (
              <MenuItem icon={<PinIcon boxSize={4} />} display={{ base: "flex", sm: "none" }} onClick={boardDrawer.onOpen}>
                Pinned checklist & notes{openItems > 0 ? ` (${openItems})` : ""}
              </MenuItem>
            )}
            {!isGroup && (!isSecret || boundHere) && (
              <MenuItem icon={<VideoIcon boxSize={4} />} display={{ base: "flex", sm: "none" }} onClick={() => setCallRequest({ chat: selectedChat, video: true })}>
                Video call
              </MenuItem>
            )}
            <MenuDivider />
            <MenuItem icon={<BroomIcon boxSize={4} />} onClick={() => setConfirm("clear")}>
              Clear chat
            </MenuItem>
            <MenuItem icon={<DeleteChatIcon boxSize={4} />} color="red.500" onClick={() => setConfirm("delete")}>
              {isGroup ? "Exit & delete group" : "Delete chat"}
            </MenuItem>
          </MenuList>
        </Menu>
      </Flex>

      {searchOpen && (
        <ChatSearch chat={selectedChat} localMessages={visibleMessages} secretTexts={secretTexts} onSelect={openSearchResult} onClose={() => setSearchOpen(false)} />
      )}

      {/* Messages */}
      <Box
        ref={scrollRef}
        onScroll={onScroll}
        flex="1"
        overflowY="auto"
        className="chat-wallpaper thin-scroll chat-scroll"
        style={wallpaper ? { background: wallpaper.background } : undefined}
        px={{ base: 1, md: "7%" }}
        py={3}
      >
        {loading ? (
          <Flex h="100%" align="center" justify="center">
            <Spinner size="xl" thickness="3px" color="accent" />
          </Flex>
        ) : (
          <>
            {loadingOlder && (
              <Flex justify="center" py={2}>
                <Spinner size="sm" color="accent" />
              </Flex>
            )}
            {!hasMore && visibleMessages.length > 0 && (
              <Flex justify="center" mb={2}>
                <Text fontSize="11px" color="text.muted" bg="surface" px={3} py="2px" borderRadius="full">
                  {isSecret ? "🔒 Messages are end-to-end encrypted. Only these two devices can read them." : "Start of conversation"}
                </Text>
              </Flex>
            )}
            {visibleMessages.length === 0 ? (
              <Flex justify="center" mt={4}>
                <Box bg="surface" color="text.secondary" px={4} py={2} borderRadius="lg" fontSize="sm" textAlign="center" maxW="420px" boxShadow="sm">
                  {isSecret ? "🔒 Secret chat — messages are end-to-end encrypted." : "No messages yet. Say hi 👋"}
                </Box>
              </Flex>
            ) : (
              <ScrollableChat
                messages={visibleMessages}
                isGroup={isGroup}
                isTyping={isTyping}
                onReact={handleReact}
                onReply={handleReply}
                onVote={handleVote}
                onEdit={handleEdit}
                onDelete={m => setConfirmDelete(m)}
                onOpenThread={openThread}
                onOpenImage={setLightbox}
                getTicks={getTicks}
                secretTexts={isSecret ? secretTexts : undefined}
                caps={{ threads: isGroup && !isSecret, edit: !isSecret }}
                focus={focus}
                onCallBack={!isGroup && !isSecret ? video => setCallRequest({ chat: selectedChat, video }) : undefined}
                now={now}
                unread={unread}
              />
            )}
          </>
        )}
      </Box>

      {secretBanner ? (
        <Banner>{secretBanner}</Banner>
      ) : (
        <>
          {otherStatus && !isSecret && (
            <Flex bg="surface.secondary" px={{ base: 3, md: 5 }} pt={2} flexShrink={0}>
              <Text fontSize="xs" color="text.secondary" noOfLines={1}>
                <Text as="span" fontWeight="600" color="text.primary">
                  {other.name.split(" ")[0]}
                </Text>{" "}
                is {formatStatus(otherStatus)} — replies may take a while.
              </Text>
            </Flex>
          )}

          {scheduled.length > 0 && (
            <Flex bg="surface.secondary" px={{ base: 2, md: 4 }} pt={2} flexShrink={0}>
              <Flex as="button" type="button" align="center" gap={2} px={3} py={1} borderRadius="full" bg="surface" fontSize="xs" color="accent" fontWeight="600" boxShadow="sm" onClick={scheduleModal.onOpen}>
                <ClockIcon boxSize={3.5} />
                {scheduled.some(x => x.repeat && x.repeat !== "none") && <RepeatIcon boxSize={3.5} />}
                {scheduled.length} scheduled · next: {formatDayLabel(scheduled[0].sendAt)}, {formatTime(scheduled[0].sendAt)}
              </Flex>
            </Flex>
          )}

          {(replyingTo || editing) && (
            <Flex bg="surface.secondary" px={{ base: 2, md: 4 }} pt={2} flexShrink={0}>
              <Flex flex="1" minW={0} align="center" bg="quote.bg" borderLeft="4px solid" borderColor={editing ? "accent" : nameColor(idOf(replyingTo.sender))} borderRadius="md" pl={3} pr={1} py={2}>
                <Box flex="1" minW={0}>
                  <Text fontSize="13px" fontWeight="600" color={editing ? "accent" : nameColor(idOf(replyingTo.sender))} noOfLines={1}>
                    {editing ? (
                      <>
                        <PencilIcon boxSize={3} mr={1} /> Editing message
                      </>
                    ) : idOf(replyingTo.sender) === user._id ? (
                      "You"
                    ) : (
                      replyingTo.sender.name
                    )}
                  </Text>
                  <Text fontSize="sm" color="text.secondary" noOfLines={1}>
                    {editing ? editing.content : messagePreview(replyingTo, secretTexts)}
                  </Text>
                </Box>
                <IconButton size="sm" variant="ghost" borderRadius="full" aria-label={editing ? "Cancel edit" : "Cancel reply"} icon={<CloseIcon boxSize={2.5} />} onClick={editing ? cancelEdit : () => setReplyingTo(null)} />
              </Flex>
            </Flex>
          )}

          {canCompose ? (
            <Composer
              value={newMessage}
              onChange={handleTyping}
              onKeyDown={e => e.key === "Escape" && (editing ? cancelEdit() : setReplyingTo(null))}
              inputRef={inputRef}
              onSubmit={sendMessage}
              sending={sending}
              disappearKey={disappearKey}
              setDisappearKey={setDisappearKey}
              onOpenPoll={pollModal.onOpen}
              onOpenSchedule={scheduleModal.onOpen}
              voiceEnabled={uploadsEnabled}
              onSendVoice={sendVoice}
              uploadsEnabled={uploadsEnabled}
              onPickAttachment={pickAttachment}
              secret={isSecret}
              editing={Boolean(editing)}
              gifsEnabled={features.gifs && !isSecret}
              onOpenGifs={gifModal.onOpen}
            />
          ) : (
            <Banner>
              <Spinner size="sm" color="accent" />
              <Text fontSize="sm" color="text.secondary">
                Preparing encryption…
              </Text>
            </Banner>
          )}
        </>
      )}

      {isGroup ? (
        <UpdateGroupChatModal isOpen={info.isOpen} onClose={info.onClose} />
      ) : (
        <ProfileModal user={other} isOpen={info.isOpen} onClose={info.onClose} extra={fingerprintBlock} />
      )}
      <Modal isOpen={Boolean(confirm)} onClose={() => !confirmBusy && setConfirm(null)} isCentered size="sm">
        <ModalOverlay />
        <ModalContent mx={4}>
          <ModalHeader fontWeight="500" fontSize="lg">
            {confirm === "clear" ? "Clear this chat?" : isGroup ? `Exit and delete "${selectedChat.chatName}"?` : `Delete chat with ${getChatName(user, selectedChat)}?`}
          </ModalHeader>
          <ModalBody>
            <Text fontSize="sm" color="text.secondary">
              {confirm === "clear"
                ? "All messages will be removed for you. The other people in the chat keep their copy."
                : isGroup
                ? "You'll leave the group and it will be removed from your chat list. Other members keep the group and its messages."
                : "The chat and its messages will be removed for you. They keep their copy. If they message you again, the chat comes back without the old messages."}
            </Text>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" mr={2} onClick={() => setConfirm(null)} isDisabled={confirmBusy}>
              Cancel
            </Button>
            <Button colorScheme="red" onClick={runConfirm} isLoading={confirmBusy}>
              {confirm === "clear" ? "Clear chat" : isGroup ? "Exit & delete" : "Delete chat"}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <PollModal isOpen={pollModal.isOpen} onClose={pollModal.onClose} onCreate={sendPoll} />
      <ScheduleModal isOpen={scheduleModal.isOpen} onClose={scheduleModal.onClose} initialText={newMessage} scheduled={scheduled} onSchedule={scheduleMessage} onCancelScheduled={cancelScheduled} />
      {!isSecret && <BoardDrawer isOpen={boardDrawer.isOpen} onClose={boardDrawer.onClose} chatId={selectedChat._id} board={board} setBoard={setBoard} />}
      <ThreadDrawer thread={thread} onClose={() => setThread(null)} onSend={sendThreadReply} />
      <GifPicker isOpen={gifModal.isOpen} onClose={gifModal.onClose} onPick={sendGif} />
      <ImageLightbox image={lightbox} onClose={() => setLightbox(null)} />
      <AttachmentModal file={attachment && attachment.file} kind={attachment && attachment.kind} onClose={() => setAttachment(null)} onSend={sendAttachment} />

      <Modal isOpen={Boolean(confirmDelete)} onClose={() => setConfirmDelete(null)} isCentered size="sm">
        <ModalOverlay />
        <ModalContent mx={4}>
          <ModalHeader fontWeight="500">Delete message?</ModalHeader>
          <ModalBody>
            <Text fontSize="sm" color="text.secondary">
              It will be deleted for everyone in this chat.
            </Text>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" mr={2} onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button colorScheme="red" onClick={doDelete}>
              Delete for everyone
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
};

export default SingleChat;
