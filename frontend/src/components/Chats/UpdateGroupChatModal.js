import React, { useEffect, useState } from "react";
import {
  Avatar,
  Badge,
  Box,
  Button,
  Flex,
  IconButton,
  Input,
  InputGroup,
  InputRightElement,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalOverlay,
  Spinner,
  Text,
  Tooltip,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import { CheckIcon, CloseIcon } from "@chakra-ui/icons";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { getErrorMessage, isGroupAdmin } from "../../utils/chatLogics";
import { GroupIcon } from "../../icons";
import UserListItem from "../User/UserListItem";

const UpdateGroupChatModal = ({ isOpen, onClose }) => {
  const { selectedChat, setSelectedChat, setChats, user } = ChatState();
  const [groupChatName, setGroupChatName] = useState("");
  const [search, setSearch] = useState("");
  const [searchResult, setSearchResult] = useState([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const modalSize = useBreakpointValue({ base: "full", md: "md" });

  const amAdmin = isGroupAdmin(selectedChat, user);

  useEffect(() => {
    if (isOpen && selectedChat) setGroupChatName(selectedChat.chatName || "");
    if (!isOpen) {
      setSearch("");
      setSearchResult([]);
    }
  }, [isOpen, selectedChat]);

  // debounced search for people to add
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

  if (!selectedChat) return null;

  const applyUpdate = data => {
    setSelectedChat(prev => ({ ...data, latestMessage: prev && prev.latestMessage }));
    setChats(prev => prev.map(c => (c._id === data._id ? { ...data, latestMessage: c.latestMessage } : c)));
  };

  const fail = (title, err) => toast({ title, description: getErrorMessage(err), status: "error", duration: 4000 });

  const handleRename = async () => {
    const name = groupChatName.trim();
    if (!name || name === selectedChat.chatName) return;
    setBusy(true);
    try {
      const { data } = await axios.put("/api/chat/rename", { chatId: selectedChat._id, chatName: name }, authHeader(user));
      applyUpdate(data);
      toast({ title: "Group renamed", status: "success", duration: 2000 });
    } catch (err) {
      fail("Could not rename group", err);
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = async u => {
    if (selectedChat.users.some(m => m._id === u._id)) {
      toast({ title: `${u.name} is already in the group`, status: "info", duration: 2000 });
      return;
    }
    setBusy(true);
    try {
      const { data } = await axios.put("/api/chat/groupAdd", { chatId: selectedChat._id, userId: u._id }, authHeader(user));
      applyUpdate(data);
      setSearch("");
    } catch (err) {
      fail("Could not add member", err);
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async u => {
    const leaving = u._id === user._id;
    setBusy(true);
    try {
      const { data } = await axios.put("/api/chat/groupRemove", { chatId: selectedChat._id, userId: u._id }, authHeader(user));
      if (leaving) {
        setChats(prev => prev.filter(c => c._id !== selectedChat._id));
        setSelectedChat(null);
        onClose();
        toast({ title: `You left "${selectedChat.chatName}"`, status: "info", duration: 2500 });
      } else {
        applyUpdate(data);
      }
    } catch (err) {
      fail(leaving ? "Could not leave group" : "Could not remove member", err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size={modalSize} scrollBehavior="inside" isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalCloseButton />
        <ModalBody px={0} pt={8}>
          <Flex direction="column" align="center" px={6} pb={5} borderBottom="8px solid" borderColor="surface.secondary">
            <Avatar size="xl" icon={<GroupIcon boxSize={10} />} bg="brand.300" color="white" mb={3} />
            {amAdmin ? (
              <InputGroup maxW="320px">
                <Input variant="flushed" textAlign="center" fontSize="xl" value={groupChatName} onChange={e => setGroupChatName(e.target.value)} onKeyDown={e => e.key === "Enter" && handleRename()} />
                {groupChatName.trim() && groupChatName.trim() !== selectedChat.chatName && (
                  <InputRightElement>
                    <IconButton size="sm" variant="ghost" colorScheme="brand" aria-label="Save group name" icon={<CheckIcon />} onClick={handleRename} isLoading={busy} />
                  </InputRightElement>
                )}
              </InputGroup>
            ) : (
              <Text fontSize="xl">{selectedChat.chatName}</Text>
            )}
            <Text color="text.secondary" fontSize="sm" mt={1}>
              Group · {selectedChat.users.length} members
            </Text>
          </Flex>

          {amAdmin && (
            <Box px={6} pt={4}>
              <Input size="sm" bg="surface.secondary" border="none" borderRadius="lg" placeholder="Add people: search by name or email" value={search} onChange={e => setSearch(e.target.value)} autoComplete="off" />
            </Box>
          )}
          {search.trim() && (
            <Box mt={2}>
              {searching ? (
                <Flex justify="center" py={3}>
                  <Spinner size="sm" color="accent" />
                </Flex>
              ) : (
                searchResult.slice(0, 6).map(u => <UserListItem key={u._id} user={u} handleFunction={() => handleAdd(u)} />)
              )}
            </Box>
          )}

          <Text px={6} pt={4} pb={2} fontSize="sm" color="text.secondary">
            {selectedChat.users.length} members
          </Text>
          {selectedChat.users.map(m => {
            const memberIsAdmin = isGroupAdmin(selectedChat, m);
            return (
              <Flex key={m._id} align="center" gap={3} px={6} py={2} _hover={{ bg: "surface.hover" }}>
                <Avatar size="sm" name={m.name} src={m.pic || undefined} />
                <Box flex="1" minW={0}>
                  <Text noOfLines={1}>{m._id === user._id ? "You" : m.name}</Text>
                  <Text fontSize="xs" color="text.secondary" noOfLines={1}>
                    {m.email}
                  </Text>
                </Box>
                {memberIsAdmin && (
                  <Badge colorScheme="brand" variant="subtle" borderRadius="md">
                    Group admin
                  </Badge>
                )}
                {amAdmin && m._id !== user._id && (
                  <Tooltip label={`Remove ${m.name}`} openDelay={400}>
                    <IconButton size="xs" variant="ghost" aria-label={`Remove ${m.name}`} icon={<CloseIcon boxSize={2.5} />} onClick={() => handleRemove(m)} isDisabled={busy} />
                  </Tooltip>
                )}
              </Flex>
            );
          })}
        </ModalBody>
        <ModalFooter borderTop="1px solid" borderColor="line">
          <Button colorScheme="red" variant="ghost" w="100%" onClick={() => handleRemove(user)} isLoading={busy}>
            Exit group
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default UpdateGroupChatModal;
