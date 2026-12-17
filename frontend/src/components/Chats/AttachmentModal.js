import React, { useEffect, useMemo, useState } from "react";
import {
  Box,
  Button,
  Flex,
  Image,
  Input,
  Modal,
  Progress,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
} from "@chakra-ui/react";
import { fileExtension, formatBytes } from "../../utils/chatLogics";

// Preview a photo/file before sending, with an optional caption
const AttachmentModal = ({ file, kind, onClose, onSend }) => {
  const [caption, setCaption] = useState("");
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const preview = useMemo(() => (file && (kind === "image" || kind === "video") ? URL.createObjectURL(file) : null), [file, kind]);
  const isAudio = file && kind === "file" && file.type.startsWith("audio/");

  useEffect(() => {
    setCaption("");
    setProgress(0);
    return () => preview && URL.revokeObjectURL(preview);
  }, [preview]);

  const send = async () => {
    setSending(true);
    const ok = await onSend(file, kind, caption.trim(), p => setProgress(Math.round(p * 100)));
    setSending(false);
    if (ok) onClose();
  };

  return (
    <Modal isOpen={Boolean(file)} onClose={sending ? () => {} : onClose} isCentered size="lg">
      <ModalOverlay />
      <ModalContent mx={3}>
        <ModalHeader fontWeight="500">{kind === "image" ? "Send photo" : kind === "video" ? "Send video" : isAudio ? "Send audio" : "Send document"}</ModalHeader>
        <ModalCloseButton isDisabled={sending} />
        <ModalBody>
          {file && kind === "image" ? (
            <Flex justify="center" bg="surface.secondary" borderRadius="md" p={2} mb={3}>
              <Image src={preview} alt="Preview" maxH="50vh" objectFit="contain" borderRadius="md" />
            </Flex>
          ) : file && kind === "video" ? (
            <Flex justify="center" bg="black" borderRadius="md" mb={3} overflow="hidden">
              <Box as="video" src={preview} controls playsInline maxH="50vh" w="100%" />
            </Flex>
          ) : file ? (
            <Flex align="center" gap={3} p={3} bg="surface.secondary" borderRadius="md" mb={3}>
              <Flex w="48px" h="48px" borderRadius="md" bg="accent" color="surface" fontWeight="700" fontSize="xs" align="center" justify="center" flexShrink={0}>
                {fileExtension(file.name)}
              </Flex>
              <Box minW={0}>
                <Text noOfLines={1}>{file.name}</Text>
                <Text fontSize="sm" color="text.secondary">
                  {formatBytes(file.size)}
                </Text>
              </Box>
            </Flex>
          ) : null}
          {(kind === "image" || kind === "video") && (
            <Input placeholder="Add a caption…" value={caption} maxLength={1000} onChange={e => setCaption(e.target.value)} onKeyDown={e => e.key === "Enter" && !sending && send()} autoFocus />
          )}
          {sending && (
            <Box mt={3}>
              <Progress value={progress} size="sm" colorScheme="brand" borderRadius="full" hasStripe isAnimated />
              <Text fontSize="xs" color="text.secondary" mt={1}>
                Uploading… {progress}%
              </Text>
            </Box>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" mr={2} onClick={onClose} isDisabled={sending}>
            Cancel
          </Button>
          <Button colorScheme="brand" onClick={send} isLoading={sending} loadingText="Uploading">
            Send
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default AttachmentModal;
