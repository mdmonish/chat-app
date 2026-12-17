import React, { useEffect, useState } from "react";
import {
  Avatar,
  AvatarBadge,
  Box,
  Flex,
  IconButton,
  Input,
  InputGroup,
  InputLeftElement,
  InputRightElement,
  Spinner,
  Text,
  useToast,
} from "@chakra-ui/react";
import { CloseIcon, SearchIcon } from "@chakra-ui/icons";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { activeStatus, formatListTime, getChatName, getChatPic, getErrorMessage, getOtherUser } from "../../utils/chatLogics";
import { GroupIcon, LockIcon } from "../../icons";
import ChatLoading from "./ChatLoading";
import SideDrawer from "./SideDrawer";
import UserListItem from "../User/UserListItem";
import Highlight, { searchText } from "./Highlight";

const secretPreview = (chat, user) => {
  const s = chat.secret || {};
  if (!s.acceptorDevice) return String(s.initiator) === user._id ? "Waiting for them to accept…" : "🔒 Tap to accept this secret chat";
  return null;
};

const ChatRow = ({ chat, user, active, unread, online, onClick }) => {
  const latest = chat.latestMessage;
  const other = !chat.isGroupChat ? getOtherUser(user, chat.users) : null;
  const status = other ? activeStatus(other) : null;
  const secretNote = chat.isSecret ? secretPreview(chat, user) : null;
  const senderLabel =
    latest && latest.sender
      ? latest.sender._id === user._id
        ? "You: "
        : chat.isGroupChat
        ? `${latest.sender.name}: `
        : ""
      : "";

  return (
    <Flex
      as="button"
      type="button"
      w="100%"
      textAlign="left"
      align="center"
      gap={3}
      pl={3}
      pr={4}
      bg={active ? "surface.hover" : "transparent"}
      _hover={{ bg: active ? "surface.hover" : "surface.secondary" }}
      onClick={onClick}
    >
      <Avatar
        size="md"
        name={chat.isGroupChat ? undefined : getChatName(user, chat)}
        src={getChatPic(user, chat) || undefined}
        icon={chat.isGroupChat ? <GroupIcon boxSize={6} /> : undefined}
        bg={chat.isGroupChat ? "brand.300" : undefined}
        color={chat.isGroupChat ? "white" : undefined}
        flexShrink={0}
      >
        {online && <AvatarBadge boxSize="0.95em" bg="#22C55E" borderColor="surface" borderWidth="2px" />}
      </Avatar>
      <Box flex="1" minW={0} py={3} borderBottom="1px solid" borderColor="divider">
        <Flex justify="space-between" align="baseline" gap={2}>
          <Text fontSize="md" noOfLines={1} color={chat.isSecret ? "#16A34A" : undefined}>
            {chat.isSecret && <LockIcon boxSize={3.5} mr={1} mb="2px" />}
            {getChatName(user, chat)}
            {status && status.emoji && (
              <Text as="span" ml={1} title={[status.emoji, status.text].join(" ")}>
                {status.emoji}
              </Text>
            )}
          </Text>
          <Text fontSize="xs" flexShrink={0} color={unread ? "unread" : "text.secondary"}>
            {formatListTime(latest ? latest.createdAt : chat.updatedAt)}
          </Text>
        </Flex>
        <Flex justify="space-between" align="center" gap={2} mt="2px">
          <Text fontSize="sm" color="text.secondary" noOfLines={1}>
            {secretNote || (latest ? senderLabel + latest.content : chat.isGroupChat ? "Group created" : "Start the conversation")}
          </Text>
          {unread > 0 && (
            <Flex minW="20px" h="20px" px="6px" borderRadius="full" bg="unread" color="unread.text" fontSize="xs" fontWeight="bold" align="center" justify="center" flexShrink={0}>
              {unread}
            </Flex>
          )}
        </Flex>
      </Box>
    </Flex>
  );
};

const MyChats = () => {
  const { user, selectedChat, setSelectedChat, chats, setChats, notification, setNotification, onlineIds, setFocusTarget } = ChatState();
  const [messageHits, setMessageHits] = useState([]);
  const [searchingMessages, setSearchingMessages] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [searchResult, setSearchResult] = useState([]);
  const [searching, setSearching] = useState(false);
  const [contacts, setContacts] = useState([]);
  const toast = useToast();

  // everyone on the app, shown under the chat list
  useEffect(() => {
    let cancelled = false;
    axios
      .get("/api/user?limit=100", authHeader(user))
      .then(({ data }) => !cancelled && setContacts(data))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user]);

  // load chat list once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const { data } = await axios.get("/api/chat", authHeader(user));
        if (!cancelled) setChats(data);
      } catch (err) {
        if (!cancelled) toast({ title: "Failed to load chats", description: getErrorMessage(err), status: "error", duration: 4000 });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, setChats, toast]);

  // debounced user search
  useEffect(() => {
    const q = search.trim();
    if (!q) {
      setSearchResult([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const { data } = await axios.get(`/api/user?search=${encodeURIComponent(q)}`, authHeader(user));
        if (!cancelled) setSearchResult(data);
      } catch (err) {
        if (!cancelled) toast({ title: "Search failed", description: getErrorMessage(err), status: "error", duration: 3000 });
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search, user, toast]);

  // search message text across all chats
  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) {
      setMessageHits([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      setSearchingMessages(true);
      try {
        const { data } = await axios.get(`/api/message/search?q=${encodeURIComponent(q)}`, authHeader(user));
        if (!cancelled) setMessageHits(data);
      } catch (err) {
        if (!cancelled) setMessageHits([]);
      } finally {
        if (!cancelled) setSearchingMessages(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search, user]);

  const openHit = hit => {
    const chat = chats.find(c => c._id === hit.chat._id) || hit.chat;
    setFocusTarget({ chatId: chat._id, messageId: hit._id, threadRoot: hit.threadRoot || null });
    openChat(chat);
  };

  const openChat = chat => {
    setSelectedChat(chat);
    setNotification(prev => prev.filter(n => n.chat._id !== chat._id));
    setChats(prev => prev.map(c => (c._id === chat._id && c.unreadCount ? { ...c, unreadCount: 0 } : c)));
  };

  const accessChat = async userId => {
    try {
      const { data } = await axios.post("/api/chat", { userId }, authHeader(user));
      setChats(prev => (prev.some(c => c._id === data._id) ? prev : [data, ...prev]));
      openChat(data);
      setSearch("");
    } catch (err) {
      toast({ title: "Could not open chat", description: getErrorMessage(err), status: "error", duration: 3000 });
    }
  };

  const q = search.trim().toLowerCase();
  const filteredChats = q ? chats.filter(c => getChatName(user, c).toLowerCase().includes(q)) : chats;
  const hasDirectChat = u => chats.some(c => !c.isGroupChat && !c.isSecret && c.users.some(cu => cu._id === u._id));
  const newPeople = searchResult.filter(u => !hasDirectChat(u));
  const otherContacts = contacts.filter(u => !hasDirectChat(u));

  return (
    <Flex
      direction="column"
      w={{ base: "100%", md: "40%", lg: "30%" }}
      minW={{ md: "300px" }}
      maxW={{ md: "440px" }}
      h="100%"
      flexShrink={0}
      display={{ base: selectedChat ? "none" : "flex", md: "flex" }}
      borderRight="1px solid"
      borderColor="line"
      bg="surface"
    >
      <SideDrawer />

      <Box px={3} py={2} borderBottom="1px solid" borderColor="line" flexShrink={0}>
        <InputGroup size="sm">
          <InputLeftElement pointerEvents="none" h="35px">
            <SearchIcon color="text.secondary" />
          </InputLeftElement>
          <Input
            h="35px"
            bg="surface.secondary"
            border="none"
            borderRadius="lg"
            placeholder="Search chats, messages or people"
            value={search}
            onChange={e => setSearch(e.target.value)}
            _focus={{ boxShadow: "0 0 0 1px var(--chakra-colors-brand-400)", bg: "surface.secondary" }}
          />
          {search && (
            <InputRightElement h="35px">
              <IconButton size="xs" variant="ghost" aria-label="Clear search" icon={<CloseIcon boxSize={2.5} />} onClick={() => setSearch("")} />
            </InputRightElement>
          )}
        </InputGroup>
      </Box>

      <Box flex="1" overflowY="auto" className="thin-scroll">
        {loading ? (
          <ChatLoading />
        ) : (
          <>
            {q && filteredChats.length > 0 && (
              <Text px={6} pt={4} pb={2} fontSize="sm" color="accent" textTransform="uppercase">
                Chats
              </Text>
            )}
            {filteredChats.map(chat => (
              <ChatRow
                key={chat._id}
                chat={chat}
                user={user}
                active={selectedChat && selectedChat._id === chat._id}
                unread={(selectedChat && selectedChat._id === chat._id ? 0 : chat.unreadCount || 0) + notification.filter(n => n.chat._id === chat._id).length}
                online={!chat.isGroupChat && onlineIds.has(getOtherUser(user, chat.users)._id)}
                onClick={() => openChat(chat)}
              />
            ))}

            {q.length >= 2 && (searchingMessages || messageHits.length > 0) && (
              <>
                <Text px={6} pt={4} pb={2} fontSize="sm" color="accent" textTransform="uppercase">
                  Messages {messageHits.length ? `(${messageHits.length}${messageHits.length === 40 ? "+" : ""})` : ""}
                </Text>
                {searchingMessages && !messageHits.length ? (
                  <Flex justify="center" py={3}>
                    <Spinner size="sm" color="accent" />
                  </Flex>
                ) : (
                  messageHits.map(hit => (
                    <Flex key={hit._id} as="button" type="button" w="100%" textAlign="left" gap={3} pl={3} pr={4} _hover={{ bg: "surface.secondary" }} onClick={() => openHit(hit)}>
                      <Avatar
                        size="md"
                        name={hit.chat.isGroupChat ? undefined : getChatName(user, hit.chat)}
                        src={getChatPic(user, hit.chat) || undefined}
                        icon={hit.chat.isGroupChat ? <GroupIcon boxSize={6} /> : undefined}
                        bg={hit.chat.isGroupChat ? "brand.300" : undefined}
                        color={hit.chat.isGroupChat ? "white" : undefined}
                        flexShrink={0}
                        mt={2}
                      />
                      <Box flex="1" minW={0} py={2} borderBottom="1px solid" borderColor="divider">
                        <Flex justify="space-between" gap={2}>
                          <Text fontSize="sm" noOfLines={1}>
                            {getChatName(user, hit.chat)}
                          </Text>
                          <Text fontSize="xs" color="text.secondary" flexShrink={0}>
                            {formatListTime(hit.createdAt)}
                          </Text>
                        </Flex>
                        <Text fontSize="sm" color="text.secondary" noOfLines={2}>
                          <Text as="span" fontWeight="600">
                            {hit.sender && hit.sender._id === user._id ? "You" : hit.sender && hit.sender.name.split(" ")[0]}:{" "}
                          </Text>
                          <Highlight text={searchText(hit)} query={q} context={40} />
                        </Text>
                      </Box>
                    </Flex>
                  ))
                )}
              </>
            )}

            {!q && chats.length === 0 && otherContacts.length > 0 && (
              <Text px={6} pt={6} pb={2} fontSize="sm" color="text.secondary" textAlign="center">
                No chats yet. Pick someone below to say hi 👋
              </Text>
            )}
            {!q && otherContacts.length > 0 && (
              <>
                <Text px={6} pt={5} pb={2} fontSize="sm" color="accent" textTransform="uppercase">
                  Contacts on the app
                </Text>
                {otherContacts.map(u => (
                  <UserListItem key={u._id} user={u} handleFunction={() => accessChat(u._id)} />
                ))}
              </>
            )}

            {q && (
              <>
                <Text px={6} pt={4} pb={2} fontSize="sm" color="accent" textTransform="uppercase">
                  Start a new chat
                </Text>
                {searching ? (
                  <Flex justify="center" py={4}>
                    <Spinner size="sm" color="accent" />
                  </Flex>
                ) : newPeople.length ? (
                  newPeople.map(u => <UserListItem key={u._id} user={u} handleFunction={() => accessChat(u._id)} />)
                ) : (
                  <Text px={6} py={2} fontSize="sm" color="text.secondary">
                    No other people found
                  </Text>
                )}
              </>
            )}

            {!q && chats.length === 0 && otherContacts.length === 0 && (
              <Box px={8} py={12} textAlign="center" color="text.secondary">
                <Text fontSize="md" mb={1} color="text.primary">
                  No chats yet
                </Text>
                <Text fontSize="sm">Search for someone by name or email above to start a conversation.</Text>
              </Box>
            )}
          </>
        )}
      </Box>
    </Flex>
  );
};

export default MyChats;
