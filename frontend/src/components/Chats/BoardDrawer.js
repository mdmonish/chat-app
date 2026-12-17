import React, { useEffect, useState } from "react";
import {
  Box,
  Button,
  Checkbox,
  Drawer,
  DrawerBody,
  DrawerCloseButton,
  DrawerContent,
  DrawerHeader,
  DrawerOverlay,
  Flex,
  IconButton,
  Input,
  Progress,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  Textarea,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { formatDayLabel, formatTime, getErrorMessage } from "../../utils/chatLogics";
import { PinIcon, TrashIcon } from "../../icons";

const who = (person, me) => (!person ? "someone" : person._id === me._id ? "you" : person.name);

// Shared checklist + notes pinned to the chat
const BoardDrawer = ({ isOpen, onClose, chatId, board, setBoard }) => {
  const { user } = ChatState();
  const toast = useToast();
  const size = useBreakpointValue({ base: "full", md: "sm" });
  const [newItem, setNewItem] = useState("");
  const [notesDraft, setNotesDraft] = useState("");
  const [notesDirty, setNotesDirty] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);

  const checklist = (board && board.checklist) || [];
  const done = checklist.filter(i => i.done).length;
  const serverNotes = (board && board.notes) || "";

  // keep the editor in sync unless the user is in the middle of editing
  useEffect(() => {
    if (!notesDirty) setNotesDraft(serverNotes);
  }, [serverNotes, notesDirty]);

  const call = async (fn, failTitle) => {
    try {
      const { data } = await fn();
      setBoard(data);
      return true;
    } catch (err) {
      toast({ title: failTitle, description: getErrorMessage(err), status: "error", duration: 3500 });
      return false;
    }
  };

  const base = `/api/chat/${chatId}/board`;

  const addItem = async e => {
    e.preventDefault();
    const text = newItem.trim();
    if (!text) return;
    setNewItem("");
    const ok = await call(() => axios.post(`${base}/checklist`, { text }, authHeader(user)), "Couldn't add item");
    if (!ok) setNewItem(text);
  };

  const toggleItem = item => {
    // optimistic tick
    setBoard(prev => ({ ...prev, checklist: prev.checklist.map(i => (i._id === item._id ? { ...i, done: !i.done } : i)) }));
    call(() => axios.put(`${base}/checklist/${item._id}`, { done: !item.done }, authHeader(user)), "Couldn't update item");
  };

  const deleteItem = item =>
    call(() => axios.delete(`${base}/checklist/${item._id}`, authHeader(user)), "Couldn't delete item");

  const saveNotes = async () => {
    setSavingNotes(true);
    const ok = await call(() => axios.put(`${base}/notes`, { notes: notesDraft }, authHeader(user)), "Couldn't save notes");
    setSavingNotes(false);
    if (ok) setNotesDirty(false);
  };

  const remoteChangedWhileEditing = notesDirty && serverNotes !== notesDraft && board && board.notesUpdatedBy && board.notesUpdatedBy._id !== user._id;

  return (
    <Drawer isOpen={isOpen} onClose={onClose} placement="right" size={size}>
      <DrawerOverlay />
      <DrawerContent bg="surface">
        <DrawerCloseButton color="header.text" />
        <DrawerHeader bg="header.bg" color="header.text" fontWeight="500" display="flex" alignItems="center" gap={2}>
          <PinIcon boxSize={5} /> Pinned
        </DrawerHeader>
        <DrawerBody px={0}>
          <Tabs isFitted colorScheme="brand">
            <TabList>
              <Tab>
                Checklist {checklist.length > 0 && `(${done}/${checklist.length})`}
              </Tab>
              <Tab>Notes</Tab>
            </TabList>
            <TabPanels>
              <TabPanel px={5}>
                <form onSubmit={addItem}>
                  <Flex gap={2} mb={4}>
                    <Input size="sm" placeholder="Add an item, e.g. Sunscreen" value={newItem} maxLength={200} onChange={e => setNewItem(e.target.value)} />
                    <Button size="sm" type="submit" colorScheme="brand" isDisabled={!newItem.trim()}>
                      Add
                    </Button>
                  </Flex>
                </form>
                {checklist.length > 0 && <Progress value={(done / checklist.length) * 100} size="xs" colorScheme="brand" borderRadius="full" mb={3} />}
                {checklist.length === 0 && (
                  <Text fontSize="sm" color="text.secondary" textAlign="center" py={8}>
                    A shared list for this chat — packing lists, groceries, to-dos. Everyone here can tick items off.
                  </Text>
                )}
                {checklist.map(item => (
                  <Flex key={item._id} align="flex-start" gap={3} py={2} borderBottom="1px solid" borderColor="divider" role="group">
                    <Checkbox mt="2px" colorScheme="brand" isChecked={item.done} onChange={() => toggleItem(item)} aria-label={item.text} />
                    <Box flex="1" minW={0}>
                      <Text fontSize="sm" textDecoration={item.done ? "line-through" : "none"} color={item.done ? "text.secondary" : "text.primary"} className="bubble-text">
                        {item.text}
                      </Text>
                      <Text fontSize="11px" color="text.muted">
                        {item.done && item.doneBy ? `Done by ${who(item.doneBy, user)}` : `Added by ${who(item.addedBy, user)}`}
                      </Text>
                    </Box>
                    <IconButton size="xs" variant="ghost" aria-label={`Delete ${item.text}`} icon={<TrashIcon boxSize={3.5} />} opacity={{ base: 1, md: 0 }} _groupHover={{ opacity: 1 }} _focus={{ opacity: 1 }} onClick={() => deleteItem(item)} />
                  </Flex>
                ))}
              </TabPanel>

              <TabPanel px={5}>
                <Textarea
                  value={notesDraft}
                  onChange={e => {
                    setNotesDraft(e.target.value);
                    setNotesDirty(e.target.value !== serverNotes);
                  }}
                  placeholder={"Addresses, plans, links — anything the group needs to find later.\n\ne.g. Hotel: Sea View Inn, Room 204\nCheck-in after 2 PM"}
                  rows={12}
                  maxLength={5000}
                  bg="surface.secondary"
                  border="none"
                />
                {remoteChangedWhileEditing && (
                  <Flex mt={2} p={2} borderRadius="md" bg="surface.secondary" fontSize="xs" align="center" gap={2}>
                    <Text flex="1">{board.notesUpdatedBy.name} just changed these notes.</Text>
                    <Button size="xs" variant="ghost" onClick={() => setNotesDirty(false)}>
                      Load theirs
                    </Button>
                  </Flex>
                )}
                <Flex mt={3} align="center" gap={2}>
                  <Text flex="1" fontSize="11px" color="text.muted">
                    {board && board.notesUpdatedAt
                      ? `Last edited by ${who(board.notesUpdatedBy, user)} · ${formatDayLabel(board.notesUpdatedAt)} ${formatTime(board.notesUpdatedAt)}`
                      : "Not edited yet"}
                  </Text>
                  {notesDirty && (
                    <Button size="sm" variant="ghost" onClick={() => setNotesDirty(false)}>
                      Discard
                    </Button>
                  )}
                  <Button size="sm" colorScheme="brand" onClick={saveNotes} isDisabled={!notesDirty} isLoading={savingNotes}>
                    Save
                  </Button>
                </Flex>
              </TabPanel>
            </TabPanels>
          </Tabs>
        </DrawerBody>
      </DrawerContent>
    </Drawer>
  );
};

export default BoardDrawer;
