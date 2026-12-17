import React, { Fragment, useEffect, useRef, useState } from "react";
import { Avatar, Box, Flex, IconButton, Image, Text, Tooltip } from "@chakra-ui/react";
import { BeatLoader } from "react-spinners";
import { ChatState } from "../../Context/ChatProvider";
import {
  fileExtension,
  formatBytes,
  formatDayLabel,
  formatTime,
  isSameDay,
  messagePreview,
  nameColor,
  thumbUrl,
  timeLeftLabel,
} from "../../utils/chatLogics";
import {
  PhoneIcon,
  VideoIcon,
  CopyIcon2,
  DoubleTickIcon,
  DownloadIcon,
  PencilIcon,
  ReplyIcon,
  SmileIcon,
  ThreadIcon,
  TickIcon,
  TimerIcon,
  TrashIcon, MusicIcon } from "../../icons";
import PollCard from "./PollCard";
import VoiceNote from "./VoiceNote";

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
const LONG_PRESS_MS = 450;
const EDIT_WINDOW_MS = 48 * 60 * 60 * 1000;

const idOf = u => (u && (u._id || u)) || null;

const textOf = (m, secretTexts) => {
  if (m.deleted) return "";
  if (m.type === "secret") return (secretTexts && secretTexts[m._id]) || "";
  if (m.type === "voice") return m.transcript || "";
  if (m.type === "image") return (m.attachment && m.attachment.caption) || "";
  if (m.type === "poll") return m.poll ? m.poll.question : "";
  if (m.type === "file" || m.type === "gif" || m.type === "call") return "";
  return m.content || "";
};

// Quoted message shown inside a reply bubble
const ReplyQuote = ({ reply, userId, onClick, secretTexts }) => {
  if (!reply) return null;
  const senderId = idOf(reply.sender);
  const color = nameColor(senderId);
  return (
    <Box as="button" type="button" onClick={onClick} display="block" w="100%" textAlign="left" bg="quote.bg" borderLeft="4px solid" borderColor={color} borderRadius="md" px={2} py={1} mb={1} _hover={{ bg: "quote.hover" }}>
      <Text fontSize="12.5px" fontWeight="600" color={color} noOfLines={1}>
        {senderId === userId ? "You" : (reply.sender && reply.sender.name) || "Unknown"}
      </Text>
      <Text fontSize="13px" color="text.secondary" noOfLines={2} className="bubble-text">
        {messagePreview(reply, secretTexts)}
      </Text>
    </Box>
  );
};

// Little pill under the bubble: 👍❤️ 3
const ReactionPill = ({ reactions, userId, mine, onToggle }) => {
  if (!reactions || !reactions.length) return null;
  const emojis = [...new Set(reactions.map(r => r.emoji))];
  const myReaction = reactions.find(r => idOf(r.user) === userId);
  const label =
    reactions.map(r => `${idOf(r.user) === userId ? "You" : (r.user && r.user.name) || "Someone"} ${r.emoji}`).join(", ") +
    (myReaction ? " · click to remove yours" : "");
  return (
    <Tooltip label={label} openDelay={300} hasArrow>
      <Flex as="button" type="button" aria-label={`Reactions: ${label}`} position="absolute" bottom="-16px" {...(mine ? { right: "6px" } : { left: "6px" })} bg="surface" borderRadius="full" px="6px" h="22px" align="center" gap="1px" fontSize="13px" lineHeight="1" boxShadow="0 1px 2px rgba(11,20,26,.18)" border="1px solid" borderColor="line" zIndex={1} onClick={() => myReaction && onToggle(myReaction.emoji)}>
        {emojis.map(e => (
          <span key={e}>{e}</span>
        ))}
        {reactions.length > 1 && (
          <Text as="span" fontSize="11px" color="text.secondary" ml="3px">
            {reactions.length}
          </Text>
        )}
      </Flex>
    </Tooltip>
  );
};

const ActionChip = ({ icon, label, onClick, danger }) => (
  <Flex as="button" type="button" align="center" gap="5px" px={2} h="28px" borderRadius="full" fontSize="12.5px" color={danger ? "red.400" : "text.primary"} _hover={{ bg: "surface.hover" }} onClick={onClick}>
    {icon}
    {label}
  </Flex>
);

// Quick reactions + message actions
const ActionBar = ({ mine, below, myEmoji, onPick, actions }) => (
  <Box position="absolute" zIndex={6} {...(below ? { top: "calc(100% + 8px)" } : { bottom: "calc(100% + 8px)" })} {...(mine ? { right: 0 } : { left: 0 })} bg="surface" borderRadius="18px" boxShadow="0 4px 16px rgba(11,20,26,.22)" p="4px" w="max-content" maxW="min(330px, 86vw)" onClick={e => e.stopPropagation()}>
    {onPick && (
      <Flex gap="2px" justify="space-between">
        {QUICK_REACTIONS.map(e => (
          <Box as="button" type="button" key={e} aria-label={`React with ${e}`} fontSize="22px" w="36px" h="36px" borderRadius="full" bg={myEmoji === e ? "surface.hover" : "transparent"} transition="transform .12s" _hover={{ bg: "surface.hover", transform: "scale(1.18)" }} onClick={() => onPick(e)}>
            {e}
          </Box>
        ))}
      </Flex>
    )}
    {actions.length > 0 && (
      <Flex wrap="wrap" gap="2px" pt={onPick ? "4px" : 0} mt={onPick ? "4px" : 0} borderTop={onPick ? "1px solid" : "none"} borderColor="divider">
        {actions.map(a => (
          <ActionChip key={a.label} {...a} />
        ))}
      </Flex>
    )}
  </Box>
);

const MomentBadge = ({ message, now }) => {
  if (!message.disappear) return null;
  const label = message.expiresAt ? `Disappears · ${timeLeftLabel(message.expiresAt, now)}` : "Disappears after everyone has seen it";
  return (
    <Tooltip label={label} openDelay={200} hasArrow>
      <span aria-label={label} style={{ display: "inline-flex", verticalAlign: "-1px", marginRight: 4 }}>
        <TimerIcon boxSize="11px" />
      </span>
    </Tooltip>
  );
};

const Ticks = ({ state }) => {
  if (!state) return null;
  const label = state === "read" ? "Read" : state === "delivered" ? "Delivered" : "Sent";
  return (
    <Tooltip label={label} openDelay={300}>
      <span aria-label={label} style={{ display: "inline-flex", verticalAlign: "-3px", marginLeft: 3 }}>
        {state === "sent" ? <TickIcon boxSize="15px" /> : <DoubleTickIcon boxSize="16px" color={state === "read" ? "unread" : undefined} />}
      </span>
    </Tooltip>
  );
};

const GifBubble = ({ gif }) => {
  const w = Math.min(gif.kind === "sticker" ? 160 : 260, gif.width || 200);
  const h = Math.round(w * ((gif.height || 200) / (gif.width || 200)));
  return gif.mp4 && gif.kind !== "sticker" ? (
    <Box as="video" src={gif.mp4} autoPlay loop muted playsInline w={`${w}px`} maxW="100%" h={`${h}px`} borderRadius="6px" objectFit="cover" bg="quote.bg" aria-label={gif.title || "GIF"} />
  ) : (
    <Image src={gif.webp} alt={gif.title || "Sticker"} w={`${w}px`} maxW="100%" h={`${h}px`} objectFit="contain" loading="lazy" />
  );
};

const CallBubble = ({ call, mine, onCallBack }) => {
  const missedForMe = !mine && call.status === "missed";
  const title = call.video ? "Video call" : "Voice call";
  const sub =
    call.status === "completed"
      ? `${Math.floor(call.duration / 60)}:${String(call.duration % 60).padStart(2, "0")}`
      : call.status === "missed"
      ? mine
        ? "No answer"
        : "Missed"
      : call.status === "declined"
      ? "Declined"
      : "Couldn't connect";
  return (
    <Flex align="center" gap={3} minW="200px" py="2px">
      <Flex w="38px" h="38px" borderRadius="full" bg={missedForMe ? "red.50" : "quote.bg"} color={missedForMe ? "red.500" : "accent"} align="center" justify="center" flexShrink={0}>
        {call.video ? <VideoIcon boxSize={5} /> : <PhoneIcon boxSize={4} />}
      </Flex>
      <Box flex="1">
        <Text fontSize="14px" fontWeight="600" color={missedForMe ? "red.500" : "text.primary"}>
          {missedForMe ? `Missed ${title.toLowerCase()}` : title}
        </Text>
        {!missedForMe && (
          <Text fontSize="12px" color="text.secondary">
            {sub}
          </Text>
        )}
      </Box>
      {onCallBack && (
        <Text as="button" type="button" fontSize="12px" fontWeight="600" color="accent" onClick={() => onCallBack(call.video)}>
          Call back
        </Text>
      )}
    </Flex>
  );
};

const ImageBubble = ({ attachment, onOpen }) => {
  const ratio = attachment.width && attachment.height ? attachment.height / attachment.width : 0.75;
  const w = Math.min(280, attachment.width || 280);
  return (
    <Box as="button" type="button" display="block" onClick={onOpen} aria-label="Open photo" mb={attachment.caption ? 1 : 0}>
      <Image src={thumbUrl(attachment.url)} alt={attachment.caption || "Photo"} w={`${w}px`} maxW="100%" h={`${Math.round(w * Math.min(ratio, 1.6))}px`} objectFit="cover" borderRadius="6px" bg="quote.bg" loading="lazy" />
    </Box>
  );
};

const VideoBubble = ({ attachment }) => {
  const ratio = attachment.width && attachment.height ? attachment.height / attachment.width : 9 / 16;
  const w = 280;
  return (
    <Box
      as="video"
      src={attachment.url}
      controls
      playsInline
      preload="metadata"
      w={`${w}px`}
      maxW="100%"
      h={`${Math.round(w * Math.min(Math.max(ratio, 0.5), 1.6))}px`}
      bg="black"
      borderRadius="6px"
      display="block"
      mb={attachment.caption ? 1 : 0}
    />
  );
};

const AudioFileBubble = ({ attachment }) => (
  <Box minW={{ base: "220px", md: "280px" }} maxW="340px">
    <Flex align="center" gap={2} mb={2}>
      <Flex w="32px" h="32px" borderRadius="md" bg="accent" color="surface" align="center" justify="center" flexShrink={0}>
        <MusicIcon boxSize={4} />
      </Flex>
      <Box minW={0}>
        <Text fontSize="14px" noOfLines={1}>
          {attachment.name || "Audio"}
        </Text>
        <Text fontSize="11px" color="text.secondary">
          {formatBytes(attachment.size)}
        </Text>
      </Box>
    </Flex>
    <Box as="audio" src={attachment.url} controls preload="metadata" w="100%" h="36px" />
  </Box>
);

const FileBubble = ({ attachment }) => (
  <Flex as="a" href={attachment.url} target="_blank" rel="noreferrer" download={attachment.name} align="center" gap={3} p={2} pr={3} borderRadius="md" bg="quote.bg" _hover={{ bg: "quote.hover" }} minW="220px" maxW="320px">
    <Flex w="42px" h="42px" borderRadius="md" bg="accent" color="surface" fontWeight="700" fontSize="11px" align="center" justify="center" flexShrink={0}>
      {fileExtension(attachment.name)}
    </Flex>
    <Box flex="1" minW={0}>
      <Text fontSize="14px" noOfLines={1}>
        {attachment.name || "File"}
      </Text>
      <Text fontSize="12px" color="text.secondary">
        {formatBytes(attachment.size)}
      </Text>
    </Box>
    <DownloadIcon boxSize={5} color="text.secondary" />
  </Flex>
);

const ScrollableChat = ({
  messages,
  isGroup,
  isTyping,
  onReact,
  onReply,
  onVote,
  now,
  unread,
  getTicks,
  onEdit,
  onDelete,
  onOpenThread,
  onOpenImage,
  secretTexts,
  caps = {},
  focus,
  onCallBack,
}) => {
  const { user } = ChatState();
  const [active, setActive] = useState(null); // { id, below }
  const [highlight, setHighlight] = useState(null);
  const pressTimer = useRef(null);
  const highlightTimer = useRef(null);

  useEffect(() => {
    if (!active) return;
    const onKey = e => e.key === "Escape" && setActive(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  useEffect(
    () => () => {
      clearTimeout(pressTimer.current);
      clearTimeout(highlightTimer.current);
    },
    []
  );

  const openBar = id => {
    const el = document.getElementById(`bubble-${id}`);
    const scroller = el && el.closest(".chat-scroll");
    let below = false;
    if (el && scroller) {
      // make sure the whole bubble (and its menu) is on screen
      const r = el.getBoundingClientRect();
      const sr = scroller.getBoundingClientRect();
      if (r.bottom > sr.bottom - 8 || r.top < sr.top + 8) el.scrollIntoView({ block: "center" });
      below = el.getBoundingClientRect().top - scroller.getBoundingClientRect().top < 110;
    }
    setActive({ id, below });
  };

  const startPress = id => {
    clearTimeout(pressTimer.current);
    pressTimer.current = setTimeout(() => {
      openBar(id);
      if (navigator.vibrate) navigator.vibrate(15);
    }, LONG_PRESS_MS);
  };
  const cancelPress = () => clearTimeout(pressTimer.current);

  const jumpTo = id => {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlight(id);
    clearTimeout(highlightTimer.current);
    highlightTimer.current = setTimeout(() => setHighlight(null), 1600);
  };

  // jump to a message picked in search
  useEffect(() => {
    if (focus && focus.id) jumpTo(focus.id);
  }, [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  const actionsFor = (m, mine) => {
    if (m.deleted) return [];
    const close = fn => () => {
      setActive(null);
      fn();
    };
    const text = textOf(m, secretTexts);
    const list = [{ label: "Reply", icon: <ReplyIcon boxSize={4} />, onClick: close(() => onReply(m)) }];
    if (caps.threads && !m.threadRoot) list.push({ label: "Thread", icon: <ThreadIcon boxSize={4} />, onClick: close(() => onOpenThread(m)) });
    if (text && navigator.clipboard) list.push({ label: "Copy", icon: <CopyIcon2 boxSize={4} />, onClick: close(() => navigator.clipboard.writeText(text)) });
    if (mine && caps.edit && m.type === "text" && Date.now() - new Date(m.createdAt).getTime() < EDIT_WINDOW_MS)
      list.push({ label: "Edit", icon: <PencilIcon boxSize={4} />, onClick: close(() => onEdit(m)) });
    if (mine) list.push({ label: "Delete", icon: <TrashIcon boxSize={4} />, onClick: close(() => onDelete(m)), danger: true });
    return list;
  };

  return (
    <>
      {active && <Box position="fixed" inset={0} zIndex={5} onClick={() => setActive(null)} onTouchStart={() => setActive(null)} />}

      {messages.map((m, i) => {
        const prev = messages[i - 1];
        const senderId = idOf(m.sender);
        const mine = senderId === user._id;
        const showDate = !prev || !isSameDay(prev.createdAt, m.createdAt);
        const firstOfGroup = showDate || !prev || idOf(prev.sender) !== senderId;
        const hasReactions = m.reactions && m.reactions.length > 0;
        const myReaction = hasReactions && m.reactions.find(r => idOf(r.user) === user._id);
        const isActive = active && active.id === m._id;
        const secretText = m.type === "secret" ? secretTexts && secretTexts[m._id] : null;

        return (
          <Fragment key={m._id}>
            {unread && unread.firstId === m._id && (
              <>
                <Flex align="center" gap={3} my={3} px={{ base: 2, md: 0 }} id="unread-divider">
                  <Box flex="1" h="1px" bg="accent" opacity={0.4} />
                  <Text fontSize="xs" fontWeight="600" color="accent" bg="surface" px={3} py={1} borderRadius="full" boxShadow="sm">
                    {unread.count} unread {unread.count === 1 ? "message" : "messages"}
                  </Text>
                  <Box flex="1" h="1px" bg="accent" opacity={0.4} />
                </Flex>
              </>
            )}
            {showDate && m.createdAt && (
              <Flex justify="center" my={3}>
                <Box bg="surface" px={3} py={1} borderRadius="lg" fontSize="xs" color="text.secondary" boxShadow="0 1px 0.5px rgba(11,20,26,.13)" textTransform="uppercase">
                  {formatDayLabel(m.createdAt)}
                </Box>
              </Flex>
            )}
            <Flex id={`msg-${m._id}`} className={`msg-row ${highlight === m._id ? "msg-highlight" : ""}`} justify={mine ? "flex-end" : "flex-start"} align="flex-start" mt={firstOfGroup ? 3 : "2px"} mb={hasReactions ? "18px" : 0} px={{ base: 2, md: 0 }}>
              {isGroup && !mine && (
                <Box w="28px" mr={2} flexShrink={0}>
                  {firstOfGroup && <Avatar size="xs" w="28px" h="28px" name={m.sender.name} src={m.sender.pic || undefined} />}
                </Box>
              )}

              <Flex direction="column" align={mine ? "flex-end" : "flex-start"} maxW={{ base: "85%", md: "65%" }} minW={0}>
                <Flex direction={mine ? "row-reverse" : "row"} align="center" gap={1} maxW="100%" minW={0}>
                  <Box
                    id={`bubble-${m._id}`}
                    className={`bubble ${mine ? "bubble-out" : "bubble-in"} ${firstOfGroup ? "bubble-tail" : ""} ${m.disappear ? "bubble-moment" : ""} ${m.type === "gif" && m.gif && m.gif.kind === "sticker" ? "bubble-sticker" : ""}`}
                    position="relative"
                    zIndex={isActive ? 6 : undefined}
                    minW={0}
                    p={m.type === "image" || m.type === "video" || (m.type === "gif" && m.gif && m.gif.kind !== "sticker") ? "4px 4px 8px" : undefined}
                    onTouchStart={() => !m.deleted && startPress(m._id)}
                    onTouchEnd={cancelPress}
                    onTouchMove={cancelPress}
                    onContextMenu={e => {
                      if (m.deleted) return;
                      e.preventDefault();
                      openBar(m._id);
                    }}
                  >
                    {isGroup && !mine && firstOfGroup && (
                      <Text fontSize="13px" fontWeight="600" color={nameColor(senderId)} mb="2px" px={m.type === "image" ? "4px" : 0}>
                        {m.sender.name}
                      </Text>
                    )}
                    {!m.deleted && <ReplyQuote reply={m.replyTo} userId={user._id} secretTexts={secretTexts} onClick={() => m.replyTo && jumpTo(m.replyTo._id)} />}

                    {m.deleted ? (
                      <Text as="span" className="bubble-text" fontStyle="italic" color="text.secondary">
                        {m.content}
                      </Text>
                    ) : m.type === "poll" ? (
                      <PollCard message={m} userId={user._id} onVote={onVote} />
                    ) : m.type === "voice" ? (
                      <VoiceNote audio={m.audio} transcript={m.transcript} />
                    ) : m.type === "image" ? (
                      <>
                        <ImageBubble attachment={m.attachment} onOpen={() => onOpenImage(m.attachment)} />
                        {m.attachment.caption && (
                          <Box px="4px">
                            <span className="bubble-text">{m.attachment.caption}</span>
                          </Box>
                        )}
                      </>
                    ) : m.type === "gif" && m.gif ? (
                      <GifBubble gif={m.gif} />
                    ) : m.type === "call" && m.call ? (
                      <CallBubble call={m.call} mine={mine} onCallBack={onCallBack} />
                    ) : m.type === "video" && m.attachment ? (
                      <>
                        <VideoBubble attachment={m.attachment} />
                        {m.attachment.caption && (
                          <Box px="4px">
                            <span className="bubble-text">{m.attachment.caption}</span>
                          </Box>
                        )}
                      </>
                    ) : m.type === "file" && m.attachment && /^audio\//.test(m.attachment.mime || "") ? (
                      <AudioFileBubble attachment={m.attachment} />
                    ) : m.type === "file" ? (
                      <FileBubble attachment={m.attachment} />
                    ) : m.type === "secret" ? (
                      <span className="bubble-text" style={secretText ? undefined : { fontStyle: "italic", opacity: 0.7 }}>
                        {secretText === undefined ? "🔒 Decrypting…" : secretText || "🔒 Can't decrypt on this device"}
                      </span>
                    ) : (
                      <span className="bubble-text">{m.content}</span>
                    )}

                    <span className="bubble-time" style={m.type === "image" || m.type === "video" || m.type === "gif" ? { marginRight: 4 } : undefined}>
                      <MomentBadge message={m} now={now} />
                      {m.editedAt && !m.deleted ? "edited " : ""}
                      {formatTime(m.createdAt)}
                      {mine && !m.deleted && <Ticks state={getTicks && getTicks(m)} />}
                    </span>

                    {!m.deleted && <ReactionPill reactions={m.reactions} userId={user._id} mine={mine} onToggle={emoji => onReact(m, emoji)} />}

                    {isActive && (
                      <ActionBar
                        mine={mine}
                        below={active.below}
                        myEmoji={myReaction && myReaction.emoji}
                        onPick={
                          m.deleted
                            ? null
                            : emoji => {
                                setActive(null);
                                onReact(m, emoji);
                              }
                        }
                        actions={actionsFor(m, mine)}
                      />
                    )}
                  </Box>

                  {!m.deleted && (
                    <Flex className="msg-actions" flexShrink={0} gap="2px">
                      <IconButton size="xs" variant="ghost" borderRadius="full" color="text.secondary" bg="surface" opacity={0.9} aria-label="React and more" icon={<SmileIcon boxSize={4} />} onClick={() => openBar(m._id)} />
                      <IconButton size="xs" variant="ghost" borderRadius="full" color="text.secondary" bg="surface" opacity={0.9} aria-label="Reply" icon={<ReplyIcon boxSize={4} />} onClick={() => onReply(m)} />
                    </Flex>
                  )}
                </Flex>

                {m.threadCount > 0 && (
                  <Flex as="button" type="button" align="center" gap={1} mt={hasReactions ? "20px" : "4px"} px={2} py="2px" borderRadius="full" bg="surface" boxShadow="sm" fontSize="12px" color="accent" fontWeight="600" onClick={() => onOpenThread(m)}>
                    <ThreadIcon boxSize={3.5} />
                    {m.threadCount} {m.threadCount === 1 ? "reply" : "replies"}
                    {m.threadLastAt && (
                      <Text as="span" color="text.secondary" fontWeight="normal">
                        · {formatTime(m.threadLastAt)}
                      </Text>
                    )}
                  </Flex>
                )}
              </Flex>
            </Flex>
          </Fragment>
        );
      })}

      {isTyping && (
        <Flex mt={3} px={{ base: 2, md: 0 }}>
          <Box className="bubble bubble-in bubble-tail" py={2}>
            <BeatLoader size={7} color="#94A3B8" speedMultiplier={0.8} />
          </Box>
        </Flex>
      )}
    </>
  );
};

export default ScrollableChat;
