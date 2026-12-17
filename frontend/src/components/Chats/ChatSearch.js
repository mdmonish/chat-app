import React, { useEffect, useState } from "react";
import { Avatar, Box, Flex, IconButton, Input, InputGroup, InputLeftElement, Spinner, Text } from "@chakra-ui/react";
import { CloseIcon, SearchIcon } from "@chakra-ui/icons";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { formatDayLabel, formatTime } from "../../utils/chatLogics";
import Highlight, { searchText } from "./Highlight";

// Search inside the open chat. Secret chats are searched on this device only.
const ChatSearch = ({ chat, localMessages, secretTexts, onSelect, onClose }) => {
  const { user } = ChatState();
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    if (chat.isSecret) {
      const lower = term.toLowerCase();
      setResults(
        localMessages
          .filter(m => secretTexts && secretTexts[m._id] && secretTexts[m._id].toLowerCase().includes(lower))
          .map(m => ({ ...m, content: secretTexts[m._id] }))
          .reverse()
      );
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const { data } = await axios.get(`/api/message/${chat._id}/search?q=${encodeURIComponent(term)}`, authHeader(user));
        if (!cancelled) setResults(data);
      } catch (e) {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, chat, user, localMessages, secretTexts]);

  return (
    <Box position="relative" flexShrink={0} bg="surface.secondary" px={{ base: 2, md: 4 }} py={2} borderBottom="1px solid" borderColor="divider" zIndex={8}>
      <Flex gap={2} align="center">
        <InputGroup size="sm">
          <InputLeftElement pointerEvents="none">
            <SearchIcon color="text.secondary" />
          </InputLeftElement>
          <Input
            autoFocus
            bg="surface"
            border="none"
            borderRadius="lg"
            placeholder={chat.isSecret ? "Search this secret chat (on this device)" : "Search in this chat"}
            value={q}
            onChange={e => setQ(e.target.value)}
            onKeyDown={e => e.key === "Escape" && onClose()}
          />
        </InputGroup>
        <Text fontSize="xs" color="text.secondary" flexShrink={0} minW="64px" textAlign="right">
          {loading ? <Spinner size="xs" /> : q.trim().length >= 2 ? `${results.length}${results.length === 50 ? "+" : ""} found` : ""}
        </Text>
        <IconButton size="sm" variant="ghost" borderRadius="full" aria-label="Close search" icon={<CloseIcon boxSize={2.5} />} onClick={onClose} />
      </Flex>
      {results.length > 0 && (
        <Box position="absolute" left={{ base: 2, md: 4 }} right={{ base: 2, md: 4 }} top="calc(100% + 4px)" maxH="50vh" overflowY="auto" bg="surface" borderRadius="lg" boxShadow="lg" border="1px solid" borderColor="line" className="thin-scroll">
          {results.map(m => (
            <Flex key={m._id} as="button" type="button" w="100%" textAlign="left" gap={3} px={3} py={2} _hover={{ bg: "surface.hover" }} borderBottom="1px solid" borderColor="divider" onClick={() => onSelect(m)}>
              <Avatar size="xs" name={m.sender && m.sender.name} src={(m.sender && m.sender.pic) || undefined} mt={1} />
              <Box flex="1" minW={0}>
                <Flex justify="space-between" gap={2}>
                  <Text fontSize="xs" fontWeight="600" noOfLines={1}>
                    {m.sender && m.sender._id === user._id ? "You" : m.sender && m.sender.name}
                    {m.threadRoot ? " · in a thread" : ""}
                  </Text>
                  <Text fontSize="11px" color="text.muted" flexShrink={0}>
                    {formatDayLabel(m.createdAt)} {formatTime(m.createdAt)}
                  </Text>
                </Flex>
                <Text fontSize="sm" color="text.secondary" noOfLines={2}>
                  <Highlight text={searchText(m)} query={q} />
                </Text>
              </Box>
            </Flex>
          ))}
        </Box>
      )}
    </Box>
  );
};

export default ChatSearch;
