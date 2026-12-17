import React, { useEffect, useState } from "react";
import {
  Box,
  Flex,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalHeader,
  ModalOverlay,
  Spinner,
  Text,
  useToast,
} from "@chakra-ui/react";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { getErrorMessage } from "../../utils/chatLogics";
import { e2eSupported, getDeviceId, getMyPublicJwk } from "../../utils/e2e";
import { LockIcon } from "../../icons";
import UserListItem from "../User/UserListItem";

// Starts an end-to-end encrypted chat with someone
export const startSecretChat = async (user, otherUserId) => {
  if (!e2eSupported()) throw new Error("This browser can't do end-to-end encryption.");
  const deviceId = getDeviceId();
  // make sure the server has this device's public key first
  await axios.post("/api/keys", { deviceId, publicKey: await getMyPublicJwk() }, authHeader(user));
  const { data } = await axios.post("/api/chat/secret", { userId: otherUserId, deviceId }, authHeader(user));
  return data;
};

const SecretChatModal = ({ isOpen, onClose }) => {
  const { user, setChats, setSelectedChat } = ChatState();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setSearch("");
      setResults([]);
    }
  }, [isOpen]);

  useEffect(() => {
    const q = search.trim();
    if (!q) return setResults([]);
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const { data } = await axios.get(`/api/user?search=${encodeURIComponent(q)}`, authHeader(user));
        if (!cancelled) setResults(data);
      } catch (err) {
        /* ignore */
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search, user]);

  const start = async person => {
    try {
      const chat = await startSecretChat(user, person._id);
      setChats(prev => [chat, ...prev]);
      setSelectedChat(chat);
      onClose();
    } catch (err) {
      toast({ title: "Couldn't start secret chat", description: getErrorMessage(err), status: "error", duration: 4000 });
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} isCentered size="md" scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent mx={3}>
        <ModalHeader fontWeight="500" display="flex" alignItems="center" gap={2}>
          <LockIcon boxSize={5} color="accent" /> New secret chat
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody px={0} pb={4}>
          <Box px={6}>
            <Text fontSize="sm" color="text.secondary" mb={3}>
              Messages are end-to-end encrypted and readable only on this device and the device where the other person accepts. Polls,
              scheduling, AI and attachments are off in secret chats.
            </Text>
            <Input placeholder="Search by name or email" value={search} onChange={e => setSearch(e.target.value)} autoFocus mb={2} />
          </Box>
          {loading ? (
            <Flex justify="center" py={4}>
              <Spinner size="sm" color="accent" />
            </Flex>
          ) : (
            results.slice(0, 8).map(p => <UserListItem key={p._id} user={p} handleFunction={() => start(p)} />)
          )}
        </ModalBody>
      </ModalContent>
    </Modal>
  );
};

export default SecretChatModal;
