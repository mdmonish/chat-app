import React, { useEffect, useState } from "react";
import {
  Box,
  Button,
  Flex,
  FormControl,
  FormLabel,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Spinner,
  Text,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { getErrorMessage } from "../../utils/chatLogics";
import UserListItem from "../User/UserListItem";
import UserBadgeItem from "../User/UserBadgeItem";

const GroupChatModal = ({ isOpen, onClose }) => {
  const [groupChatName, setGroupChatName] = useState("");
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [searchResult, setSearchResult] = useState([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const modalSize = useBreakpointValue({ base: "full", md: "md" });

  const toast = useToast();
  const { user, setChats, setSelectedChat } = ChatState();

  // debounced user search
  useEffect(() => {
    const q = search.trim();
    if (!q) {
      setSearchResult([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const { data } = await axios.get(`/api/user?search=${encodeURIComponent(q)}`, authHeader(user));
        if (!cancelled) setSearchResult(data);
      } catch (err) {
        if (!cancelled) toast({ title: "Search failed", description: getErrorMessage(err), status: "error", duration: 3000 });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search, user, toast]);

  const reset = () => {
    setGroupChatName("");
    setSelectedUsers([]);
    setSearch("");
    setSearchResult([]);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleAdd = u => {
    if (selectedUsers.some(s => s._id === u._id)) {
      toast({ title: "User already added", status: "info", duration: 2000 });
      return;
    }
    setSelectedUsers(prev => [...prev, u]);
  };

  const handleRemove = u => setSelectedUsers(prev => prev.filter(s => s._id !== u._id));

  const handleSubmit = async () => {
    if (!groupChatName.trim()) {
      toast({ title: "Please enter a group name", status: "warning", duration: 3000 });
      return;
    }
    if (selectedUsers.length < 2) {
      toast({ title: "Add at least 2 people to the group", status: "warning", duration: 3000 });
      return;
    }
    setCreating(true);
    try {
      const { data } = await axios.post(
        "/api/chat/group",
        { name: groupChatName.trim(), users: JSON.stringify(selectedUsers.map(u => u._id)) },
        authHeader(user)
      );
      setChats(prev => [data, ...prev]);
      setSelectedChat(data);
      toast({ title: "Group created", status: "success", duration: 2500 });
      handleClose();
    } catch (err) {
      toast({ title: "Could not create group", description: getErrorMessage(err), status: "error", duration: 4000 });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} size={modalSize} scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader bg="header.bg" color="header.text" borderTopRadius={{ md: "md" }} fontWeight="500">
          New group
        </ModalHeader>
        <ModalCloseButton color="header.text" />
        <ModalBody px={0} pt={4}>
          <Box px={6}>
            <FormControl id="group-name" mb={4}>
              <FormLabel fontSize="sm" color="accent">
                Group name
              </FormLabel>
              <Input variant="flushed" placeholder="e.g. Weekend plans" value={groupChatName} onChange={e => setGroupChatName(e.target.value)} />
            </FormControl>
            <FormControl id="group-search">
              <FormLabel fontSize="sm" color="accent">
                Add members ({selectedUsers.length})
              </FormLabel>
              <Input variant="flushed" placeholder="Search by name or email" autoComplete="off" value={search} onChange={e => setSearch(e.target.value)} />
            </FormControl>
            {selectedUsers.length > 0 && (
              <Flex wrap="wrap" mt={3} mx={-1}>
                {selectedUsers.map(u => (
                  <UserBadgeItem key={u._id} user={u} handleFunction={() => handleRemove(u)} />
                ))}
              </Flex>
            )}
          </Box>
          <Box mt={3}>
            {loading ? (
              <Flex justify="center" py={6}>
                <Spinner color="accent" />
              </Flex>
            ) : (
              searchResult.slice(0, 8).map(u => <UserListItem key={u._id} user={u} handleFunction={() => handleAdd(u)} />)
            )}
            {!loading && search.trim() && searchResult.length === 0 && (
              <Text px={6} py={4} color="text.secondary" fontSize="sm">
                No users found
              </Text>
            )}
          </Box>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" mr={2} onClick={handleClose}>
            Cancel
          </Button>
          <Button colorScheme="brand" onClick={handleSubmit} isLoading={creating}>
            Create group
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default GroupChatModal;
