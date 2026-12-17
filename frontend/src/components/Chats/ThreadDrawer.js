import React, { useEffect, useRef, useState } from "react";
import {
  Avatar,
  Box,
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  Flex,
  IconButton,
  Input,
  Spinner,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import { ChatState } from "../../Context/ChatProvider";
import { formatDayLabel, formatTime, messagePreview, nameColor } from "../../utils/chatLogics";
import { SendIcon, ThreadIcon } from "../../icons";

const idOf = u => (u && (u._id || u)) || null;

const ThreadMessage = ({ m, isRoot }) => (
  <Flex gap={3} py={3} borderBottom={isRoot ? "1px solid" : "none"} borderColor="divider">
    <Avatar size="sm" name={m.sender && m.sender.name} src={(m.sender && m.sender.pic) || undefined} />
    <Box flex="1" minW={0}>
      <Flex align="baseline" gap={2}>
        <Text fontWeight="600" fontSize="sm" color={nameColor(idOf(m.sender))}>
          {m.sender && m.sender.name}
        </Text>
        <Text fontSize="11px" color="text.muted">
          {formatDayLabel(m.createdAt)} {formatTime(m.createdAt)}
          {m.editedAt ? " · edited" : ""}
        </Text>
      </Flex>
      <Text fontSize="sm" className="bubble-text" fontStyle={m.deleted ? "italic" : "normal"} color={m.deleted ? "text.secondary" : "text.primary"}>
        {messagePreview(m)}
      </Text>
    </Box>
  </Flex>
);

// Side panel with a message and its topic thread
const ThreadDrawer = ({ thread, onClose, onSend }) => {
  const { user } = ChatState();
  const size = useBreakpointValue({ base: "full", md: "md" });
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const replies = (thread && thread.replies) || [];

  useEffect(() => {
    if (bottomRef.current) bottomRef.current.scrollIntoView({ block: "end" });
  }, [replies.length]);

  const rootId = thread && thread.root ? thread.root._id : null;
  useEffect(() => setText(""), [rootId]);

  const submit = async e => {
    e.preventDefault();
    const content = text.trim();
    if (!content) return;
    setSending(true);
    setText("");
    const ok = await onSend(content);
    if (!ok) setText(content);
    setSending(false);
  };

  return (
    <Drawer isOpen={Boolean(thread)} onClose={onClose} placement="right" size={size}>
      <DrawerOverlay />
      <DrawerContent bg="surface">
        <DrawerCloseButton color="header.text" />
        <DrawerHeader bg="header.bg" color="header.text" fontWeight="500" display="flex" alignItems="center" gap={2}>
          <ThreadIcon boxSize={5} /> Thread
        </DrawerHeader>
        <DrawerBody px={5}>
          {!thread || thread.loading ? (
            <Flex justify="center" py={10}>
              <Spinner color="accent" />
            </Flex>
          ) : (
            <>
              <ThreadMessage m={thread.root} isRoot />
              <Text fontSize="xs" color="text.secondary" pt={3}>
                {replies.length ? `${replies.length} ${replies.length === 1 ? "reply" : "replies"}` : "No replies yet — start the topic"}
              </Text>
              {replies.map(m => (
                <ThreadMessage key={m._id} m={m} />
              ))}
              <div ref={bottomRef} />
            </>
          )}
        </DrawerBody>
        <DrawerFooter as="form" onSubmit={submit} gap={2} bg="surface.secondary" borderTop="1px solid" borderColor="divider">
          <Input bg="surface" border="none" placeholder={`Reply in thread as ${user.name.split(" ")[0]}…`} value={text} onChange={e => setText(e.target.value)} maxLength={5000} />
          <IconButton type="submit" colorScheme="brand" borderRadius="full" aria-label="Send reply" icon={<SendIcon boxSize={4} />} isDisabled={!text.trim()} isLoading={sending} />
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
};

export default ThreadDrawer;
