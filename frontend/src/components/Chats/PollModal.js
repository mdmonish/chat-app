import React, { useState } from "react";
import {
  Button,
  Flex,
  FormControl,
  FormLabel,
  IconButton,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Switch,
  useBreakpointValue,
} from "@chakra-ui/react";
import { CloseIcon } from "@chakra-ui/icons";
import { PlusIcon } from "../../icons";

const PollModal = ({ isOpen, onClose, onCreate }) => {
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multiple, setMultiple] = useState(false);
  const [saving, setSaving] = useState(false);
  const size = useBreakpointValue({ base: "full", md: "md" });

  const filled = options.map(o => o.trim()).filter(Boolean);
  const valid = question.trim() && filled.length >= 2;

  const reset = () => {
    setQuestion("");
    setOptions(["", ""]);
    setMultiple(false);
  };
  const close = () => {
    reset();
    onClose();
  };

  const submit = async () => {
    if (!valid) return;
    setSaving(true);
    const ok = await onCreate({ question: question.trim(), options: filled, multiple });
    setSaving(false);
    if (ok) close();
  };

  return (
    <Modal isOpen={isOpen} onClose={close} size={size} scrollBehavior="inside" isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader fontWeight="500">Create a poll</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <FormControl mb={5}>
            <FormLabel fontSize="sm" color="accent">
              Question
            </FormLabel>
            <Input variant="flushed" placeholder="Where should we eat?" value={question} maxLength={200} onChange={e => setQuestion(e.target.value)} autoFocus />
          </FormControl>
          <FormLabel fontSize="sm" color="accent">
            Options
          </FormLabel>
          {options.map((opt, i) => (
            <Flex key={i} align="center" gap={2} mb={2}>
              <Input
                variant="flushed"
                placeholder={`Option ${i + 1}`}
                value={opt}
                maxLength={100}
                onChange={e => setOptions(prev => prev.map((o, j) => (j === i ? e.target.value : o)))}
                onKeyDown={e => {
                  if (e.key === "Enter" && i === options.length - 1 && options.length < 10 && opt.trim()) setOptions(p => [...p, ""]);
                }}
              />
              {options.length > 2 && (
                <IconButton size="xs" variant="ghost" aria-label={`Remove option ${i + 1}`} icon={<CloseIcon boxSize={2.5} />} onClick={() => setOptions(prev => prev.filter((_, j) => j !== i))} />
              )}
            </Flex>
          ))}
          {options.length < 10 && (
            <Button size="sm" variant="ghost" colorScheme="brand" leftIcon={<PlusIcon />} onClick={() => setOptions(p => [...p, ""])} mt={1}>
              Add option
            </Button>
          )}
          <FormControl display="flex" alignItems="center" mt={5}>
            <Switch id="poll-multiple" colorScheme="brand" isChecked={multiple} onChange={e => setMultiple(e.target.checked)} mr={3} />
            <FormLabel htmlFor="poll-multiple" mb={0} fontSize="sm">
              Allow multiple answers
            </FormLabel>
          </FormControl>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" mr={2} onClick={close}>
            Cancel
          </Button>
          <Button colorScheme="brand" onClick={submit} isDisabled={!valid} isLoading={saving}>
            Send poll
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default PollModal;
