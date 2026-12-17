import React, { useEffect, useState } from "react";
import {
  Box,
  Button,
  Flex,
  FormLabel,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Select,
  SimpleGrid,
  Text,
  useToast,
} from "@chakra-ui/react";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { activeStatus, getErrorMessage } from "../../utils/chatLogics";

const PRESETS = [
  { emoji: "🎧", text: "Studying" },
  { emoji: "💼", text: "In a meeting" },
  { emoji: "🧠", text: "Focusing" },
  { emoji: "🚗", text: "Driving" },
  { emoji: "🍽️", text: "At lunch" },
  { emoji: "🏋️", text: "At the gym" },
  { emoji: "🌙", text: "Sleeping" },
  { emoji: "🏖️", text: "On holiday" },
];

const untilFromChoice = choice => {
  const now = new Date();
  if (choice === "1h") return new Date(now.getTime() + 3600e3);
  if (choice === "4h") return new Date(now.getTime() + 4 * 3600e3);
  if (choice === "today") {
    const d = new Date(now);
    d.setHours(23, 59, 0, 0);
    return d;
  }
  if (choice === "week") {
    const d = new Date(now);
    d.setDate(now.getDate() + 7);
    return d;
  }
  if (choice.startsWith("at:")) {
    const [h, m] = choice.slice(3).split(":").map(Number);
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    if (d <= now) d.setDate(d.getDate() + 1);
    return d;
  }
  return null; // don't clear
};

const StatusModal = ({ isOpen, onClose }) => {
  const { user, updateMe } = ChatState();
  const toast = useToast();
  const [emoji, setEmoji] = useState("");
  const [text, setText] = useState("");
  const [clearAfter, setClearAfter] = useState("4h");
  const [saving, setSaving] = useState(false);
  const current = activeStatus(user);

  useEffect(() => {
    if (isOpen) {
      setEmoji(current ? current.emoji : "");
      setText(current ? current.text : "");
      setClearAfter("4h");
    }
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async body => {
    setSaving(true);
    try {
      const { data } = await axios.put("/api/user/status", body, authHeader(user));
      updateMe({ status: data.status || null });
      toast({ title: body.clear ? "Status cleared" : "Status updated", status: "success", duration: 2000 });
      onClose();
    } catch (err) {
      toast({ title: "Couldn't update status", description: getErrorMessage(err), status: "error", duration: 3500 });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} isCentered size="md">
      <ModalOverlay />
      <ModalContent mx={3}>
        <ModalHeader fontWeight="500">
          Set a status
          <Text fontSize="sm" fontWeight="normal" color="text.secondary">
            People see it before they message you.
          </Text>
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Flex gap={2} mb={4}>
            <Input w="64px" textAlign="center" fontSize="xl" value={emoji} maxLength={8} placeholder="🙂" onChange={e => setEmoji(e.target.value)} aria-label="Status emoji" />
            <Input flex="1" value={text} maxLength={80} placeholder="What's your status? e.g. replies after 6pm" onChange={e => setText(e.target.value)} />
          </Flex>
          <SimpleGrid columns={2} spacing={2} mb={4}>
            {PRESETS.map(p => (
              <Box
                as="button"
                type="button"
                key={p.text}
                textAlign="left"
                px={3}
                py={2}
                borderRadius="md"
                bg={emoji === p.emoji && text === p.text ? "surface.hover" : "surface.secondary"}
                _hover={{ bg: "surface.hover" }}
                fontSize="sm"
                onClick={() => {
                  setEmoji(p.emoji);
                  setText(p.text);
                }}
              >
                {p.emoji} {p.text}
              </Box>
            ))}
          </SimpleGrid>
          <FormLabel fontSize="sm" color="accent">
            Clear after
          </FormLabel>
          <Select value={clearAfter} onChange={e => setClearAfter(e.target.value)}>
            <option value="1h">1 hour</option>
            <option value="4h">4 hours</option>
            <option value="at:18:00">6:00 PM</option>
            <option value="today">Today</option>
            <option value="week">This week</option>
            <option value="never">Don't clear</option>
          </Select>
        </ModalBody>
        <ModalFooter gap={2}>
          {current && (
            <Button variant="ghost" colorScheme="red" mr="auto" onClick={() => save({ clear: true })} isDisabled={saving}>
              Clear status
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            colorScheme="brand"
            isLoading={saving}
            isDisabled={!emoji.trim() && !text.trim()}
            onClick={() => save({ emoji: emoji.trim(), text: text.trim(), until: untilFromChoice(clearAfter) })}
          >
            Save
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default StatusModal;
