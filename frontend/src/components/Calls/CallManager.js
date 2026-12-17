import React, { useCallback, useEffect, useRef, useState } from "react";
import { Avatar, Box, Flex, IconButton, Modal, ModalContent, ModalOverlay, Text, Tooltip, useToast } from "@chakra-ui/react";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { formatDuration, getOtherUser } from "../../utils/chatLogics";
import { CallEndIcon, MicIcon, MicOffIcon, PhoneIcon, VideoIcon, VideoOffIcon } from "../../icons";
import { playEndTone, startRinging, stopRinging } from "./ringtone";

const newCallId = () =>
  window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const END_TEXT = {
  declined: "Call declined",
  busy: "On another call",
  "no-answer": "No answer",
  unavailable: "They're offline right now",
  missed: "Missed call",
  cancelled: "Call cancelled",
  failed: "Call failed — connection problem",
  disconnected: "Call disconnected",
  ended: "Call ended",
  invalid: "Can't call this person",
};

// Handles 1:1 voice & video calls (WebRTC), ringing, and the full-screen call UI
const CallManager = () => {
  const { user, socket, callRequest, setCallRequest, bumpChat } = ChatState();
  const toast = useToast();
  const [call, setCall] = useState(null); // { id, chatId, chat, peer, video, direction, status, endReason }
  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);

  const callRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingIceRef = useRef([]);
  const startedAtRef = useRef(null);
  const iceServersRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const closeTimerRef = useRef(null);

  const update = useCallback(patch => {
    setCall(prev => {
      const next = prev ? { ...prev, ...patch } : prev;
      callRef.current = next;
      return next;
    });
  }, []);

  // timer while connected
  useEffect(() => {
    if (!call || call.status !== "active") return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, [call]);

  const attachMedia = useCallback(() => {
    if (localVideoRef.current && localStreamRef.current) localVideoRef.current.srcObject = localStreamRef.current;
    if (remoteStreamRef.current) {
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStreamRef.current;
      if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStreamRef.current;
    }
  }, []);
  useEffect(attachMedia);

  const getIceServers = async () => {
    if (iceServersRef.current) return iceServersRef.current;
    try {
      const { data } = await axios.get("/api/calls/ice-servers", authHeader(user));
      iceServersRef.current = data.iceServers;
    } catch (e) {
      iceServersRef.current = [{ urls: "stun:stun.l.google.com:19302" }];
    }
    return iceServersRef.current;
  };

  const getMedia = async video => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
      video: video ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } : false,
    });
    localStreamRef.current = stream;
    return stream;
  };

  const cleanup = useCallback(() => {
    stopRinging();
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
    }
    pcRef.current = null;
    if (localStreamRef.current) localStreamRef.current.getTracks().forEach(t => t.stop());
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    setHasRemoteVideo(false);
  }, []);

  // Caller writes a short call log into the chat
  const logCall = useCallback(
    async (c, status, duration) => {
      if (!c || c.direction !== "out" || (c.chat && c.chat.isSecret)) return;
      try {
        const { data } = await axios.post("/api/message", { chatId: c.chatId, type: "call", call: { video: c.video, status, duration } }, authHeader(user));
        if (socket) socket.emit("new message", data);
        bumpChat(data);
        window.dispatchEvent(new CustomEvent("chat:local-message", { detail: data }));
      } catch (e) {
        /* the call itself already happened; a missing log isn't worth an error */
      }
    },
    [user, socket, bumpChat]
  );

  const finish = useCallback(
    (reason, { notify = false } = {}) => {
      const c = callRef.current;
      if (!c || c.status === "ended") return;
      const wasActive = c.status === "active";
      const duration = wasActive && startedAtRef.current ? Math.round((Date.now() - startedAtRef.current) / 1000) : 0;
      if (notify && socket) {
        if (c.direction === "in" && c.status === "ringing") socket.emit("call:decline", { callId: c.id });
        else socket.emit("call:end", { callId: c.id });
      }
      cleanup();
      playEndTone();
      const status = wasActive ? "completed" : ["declined", "busy"].includes(reason) ? "declined" : reason === "failed" ? "failed" : "missed";
      logCall(c, status, duration);
      update({ status: "ended", endReason: wasActive ? "ended" : reason });
      startedAtRef.current = null;
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = setTimeout(() => {
        callRef.current = null;
        setCall(null);
        setElapsed(0);
        setMuted(false);
        setCamOff(false);
      }, 1800);
    },
    [socket, cleanup, logCall, update]
  );

  const flushIce = async () => {
    const pc = pcRef.current;
    if (!pc || !pc.remoteDescription) return;
    const queued = pendingIceRef.current;
    pendingIceRef.current = [];
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(cand);
      } catch (e) {}
    }
  };

  const createPeer = async callId => {
    const pc = new RTCPeerConnection({ iceServers: await getIceServers() });
    pcRef.current = pc;
    localStreamRef.current.getTracks().forEach(track => pc.addTrack(track, localStreamRef.current));
    pc.onicecandidate = e => e.candidate && socket.emit("call:signal", { callId, data: { type: "ice", candidate: e.candidate.toJSON() } });
    pc.ontrack = e => {
      remoteStreamRef.current = e.streams[0] || new MediaStream([e.track]);
      if (e.track.kind === "video") setHasRemoteVideo(true);
      attachMedia();
    };
    let dropTimer = null;
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        clearTimeout(dropTimer);
        if (!startedAtRef.current) startedAtRef.current = Date.now();
        update({ status: "active" });
      } else if (pc.connectionState === "failed") {
        finish("failed", { notify: true });
      } else if (pc.connectionState === "disconnected") {
        dropTimer = setTimeout(() => pc.connectionState !== "connected" && finish("disconnected", { notify: true }), 8000);
      }
    };
    return pc;
  };

  // ----- start an outgoing call (requested from a chat header) -----
  useEffect(() => {
    if (!callRequest || !socket) return;
    const { chat, video } = callRequest;
    setCallRequest(null);
    if (callRef.current) {
      toast({ title: "You're already on a call", status: "info", duration: 2500 });
      return;
    }
    if (!navigator.mediaDevices || !window.RTCPeerConnection) {
      toast({ title: "Calls aren't supported in this browser", status: "error", duration: 3500 });
      return;
    }
    (async () => {
      const peer = getOtherUser(user, chat.users);
      try {
        await getMedia(video);
      } catch (e) {
        toast({ title: "Can't access your microphone" + (video ? " or camera" : ""), description: "Allow access in your browser's site settings.", status: "error", duration: 4500 });
        return;
      }
      const c = { id: newCallId(), chatId: chat._id, chat, peer, video, direction: "out", status: "ringing" };
      callRef.current = c;
      setCall(c);
      setCamOff(false);
      startRinging("outgoing");
      socket.emit("call:invite", { callId: c.id, chatId: chat._id, to: peer._id, video });
    })();
  }, [callRequest, socket, user, setCallRequest, toast]); // eslint-disable-line react-hooks/exhaustive-deps

  // ----- socket events -----
  useEffect(() => {
    if (!socket) return;
    const isCurrent = id => callRef.current && callRef.current.id === id;

    const onIncoming = ({ callId, chatId, video, caller }) => {
      if (callRef.current) {
        socket.emit("call:decline", { callId, reason: "busy" });
        return;
      }
      const c = { id: callId, chatId, peer: caller, video, direction: "in", status: "ringing" };
      callRef.current = c;
      setCall(c);
      startRinging("incoming");
    };

    const onAccepted = async ({ callId }) => {
      if (!isCurrent(callId)) return;
      stopRinging();
      update({ status: "connecting" });
      try {
        const pc = await createPeer(callId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        socket.emit("call:signal", { callId, data: { type: "offer", sdp: offer.sdp } });
      } catch (e) {
        finish("failed", { notify: true });
      }
    };

    const onSignal = async ({ callId, data }) => {
      if (!isCurrent(callId)) return;
      const pc = pcRef.current;
      try {
        if (data.type === "offer" && pc) {
          await pc.setRemoteDescription({ type: "offer", sdp: data.sdp });
          await flushIce();
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit("call:signal", { callId, data: { type: "answer", sdp: answer.sdp } });
        } else if (data.type === "answer" && pc) {
          await pc.setRemoteDescription({ type: "answer", sdp: data.sdp });
          await flushIce();
        } else if (data.type === "ice") {
          if (pc && pc.remoteDescription) await pc.addIceCandidate(data.candidate);
          else pendingIceRef.current.push(data.candidate);
        }
      } catch (e) {
        /* a bad candidate isn't fatal */
      }
    };

    const onEnded = ({ callId, reason }) => {
      if (!isCurrent(callId)) return;
      if (reason === "answered-elsewhere" || reason === "declined-elsewhere") {
        cleanup();
        callRef.current = null;
        setCall(null);
        return;
      }
      finish(reason);
    };

    socket.on("call:incoming", onIncoming);
    socket.on("call:accepted", onAccepted);
    socket.on("call:signal", onSignal);
    socket.on("call:ended", onEnded);
    return () => {
      socket.off("call:incoming", onIncoming);
      socket.off("call:accepted", onAccepted);
      socket.off("call:signal", onSignal);
      socket.off("call:ended", onEnded);
    };
  }, [socket, update, finish, cleanup]); // eslint-disable-line react-hooks/exhaustive-deps

  // end the call if the tab is closed
  useEffect(() => {
    const onUnload = () => callRef.current && socket && socket.emit("call:end", { callId: callRef.current.id });
    window.addEventListener("beforeunload", onUnload);
    return () => window.removeEventListener("beforeunload", onUnload);
  }, [socket]);

  const accept = async withVideo => {
    const c = callRef.current;
    if (!c) return;
    stopRinging();
    try {
      await getMedia(c.video && withVideo);
    } catch (e) {
      toast({ title: "Can't access your microphone", description: "Allow access in your browser's site settings, then try again.", status: "error", duration: 4500 });
      finish("declined", { notify: true });
      return;
    }
    update({ status: "connecting", video: c.video && withVideo ? c.video : c.video });
    setCamOff(!withVideo);
    try {
      await createPeer(c.id);
      socket.emit("call:accept", { callId: c.id });
    } catch (e) {
      finish("failed", { notify: true });
    }
  };

  const toggleMute = () => {
    const tracks = localStreamRef.current ? localStreamRef.current.getAudioTracks() : [];
    tracks.forEach(t => (t.enabled = muted));
    setMuted(m => !m);
  };

  const toggleCamera = () => {
    const tracks = localStreamRef.current ? localStreamRef.current.getVideoTracks() : [];
    tracks.forEach(t => (t.enabled = camOff));
    setCamOff(c => !c);
  };

  if (!call) return null;

  const showRemoteVideo = call.video && hasRemoteVideo && call.status === "active";
  const hasLocalVideo = Boolean(localStreamRef.current && localStreamRef.current.getVideoTracks().length);
  const statusText =
    call.status === "ended"
      ? END_TEXT[call.endReason] || "Call ended"
      : call.status === "active"
      ? formatDuration(elapsed)
      : call.status === "connecting"
      ? "Connecting…"
      : call.direction === "out"
      ? "Ringing…"
      : `Incoming ${call.video ? "video" : "voice"} call`;

  const roundBtn = (props, bg = "whiteAlpha.300") => ({ w: "60px", h: "60px", borderRadius: "full", color: "white", bg, _hover: { opacity: 0.85 }, ...props });

  return (
    <Modal isOpen onClose={() => {}} size="full" closeOnEsc={false} closeOnOverlayClick={false}>
      <ModalOverlay bg="#0B1220" />
      <ModalContent bg="#0B1220" color="white" m={0} borderRadius={0} overflow="hidden">
        <audio ref={remoteAudioRef} autoPlay playsInline />
        <Box position="relative" h="100vh" style={{ height: "100dvh" }}>
          {/* remote video fills the screen */}
          <Box as="video" ref={remoteVideoRef} autoPlay playsInline muted position="absolute" inset={0} w="100%" h="100%" objectFit="cover" display={showRemoteVideo ? "block" : "none"} bg="black" />

          {/* caller info */}
          <Flex direction="column" align="center" position="absolute" top={showRemoteVideo ? 6 : "18%"} left={0} right={0} textShadow={showRemoteVideo ? "0 1px 4px rgba(0,0,0,.6)" : "none"}>
            {!showRemoteVideo && (
              <Box className={call.status === "ringing" ? "call-pulse" : undefined} borderRadius="full" mb={5}>
                <Avatar size="2xl" name={call.peer.name} src={call.peer.pic || undefined} />
              </Box>
            )}
            <Text fontSize={showRemoteVideo ? "xl" : "2xl"} fontWeight="500">
              {call.peer.name}
            </Text>
            <Text fontSize="sm" color="whiteAlpha.800" mt={1} fontVariantNumeric="tabular-nums">
              {call.video ? "🎥 " : "📞 "}
              {statusText}
            </Text>
          </Flex>

          {/* my camera preview */}
          {hasLocalVideo && call.status !== "ended" && (
            <Box as="video" ref={localVideoRef} autoPlay playsInline muted position="absolute" right={4} bottom="130px" w={{ base: "110px", md: "180px" }} h={{ base: "150px", md: "120px" }} objectFit="cover" borderRadius="lg" boxShadow="lg" border="2px solid" borderColor="whiteAlpha.400" transform="scaleX(-1)" opacity={camOff ? 0.25 : 1} bg="black" />
          )}

          {/* controls */}
          <Flex position="absolute" bottom={0} left={0} right={0} justify="center" gap={6} pb="max(36px, env(safe-area-inset-bottom))" pt={6} bgGradient="linear(to-t, blackAlpha.700, transparent)">
            {call.status === "ringing" && call.direction === "in" ? (
              <>
                <Tooltip label="Decline">
                  <IconButton aria-label="Decline call" icon={<CallEndIcon boxSize={7} />} {...roundBtn({}, "#DC2626")} onClick={() => finish("declined", { notify: true })} />
                </Tooltip>
                {call.video && (
                  <Tooltip label="Answer with voice only">
                    <IconButton aria-label="Answer with voice only" icon={<PhoneIcon boxSize={6} />} {...roundBtn({}, "#16A34A")} onClick={() => accept(false)} />
                  </Tooltip>
                )}
                <Tooltip label={call.video ? "Answer with video" : "Answer"}>
                  <IconButton aria-label="Answer call" icon={call.video ? <VideoIcon boxSize={6} /> : <PhoneIcon boxSize={6} />} {...roundBtn({}, "#16A34A")} className="call-pulse" onClick={() => accept(true)} />
                </Tooltip>
              </>
            ) : call.status !== "ended" ? (
              <>
                <Tooltip label={muted ? "Unmute" : "Mute"}>
                  <IconButton aria-label={muted ? "Unmute" : "Mute"} icon={muted ? <MicOffIcon boxSize={6} /> : <MicIcon boxSize={6} />} {...roundBtn({}, muted ? "white" : "whiteAlpha.300")} color={muted ? "#0B1220" : "white"} onClick={toggleMute} />
                </Tooltip>
                {hasLocalVideo && (
                  <Tooltip label={camOff ? "Turn camera on" : "Turn camera off"}>
                    <IconButton aria-label={camOff ? "Turn camera on" : "Turn camera off"} icon={camOff ? <VideoOffIcon boxSize={6} /> : <VideoIcon boxSize={6} />} {...roundBtn({}, camOff ? "white" : "whiteAlpha.300")} color={camOff ? "#0B1220" : "white"} onClick={toggleCamera} />
                  </Tooltip>
                )}
                <Tooltip label="End call">
                  <IconButton aria-label="End call" icon={<CallEndIcon boxSize={7} />} {...roundBtn({}, "#DC2626")} onClick={() => finish("ended", { notify: true })} />
                </Tooltip>
              </>
            ) : null}
          </Flex>
        </Box>
      </ModalContent>
    </Modal>
  );
};

export default CallManager;
