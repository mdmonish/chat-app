import React, { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  Flex,
  Image,
  Input,
  InputGroup,
  InputLeftElement,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  SimpleGrid,
  Spinner,
  Tab,
  TabList,
  Tabs,
  Text,
  useBreakpointValue,
} from "@chakra-ui/react";
import { SearchIcon } from "@chakra-ui/icons";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { getErrorMessage } from "../../utils/chatLogics";

// GIF & sticker picker (GIPHY, via our server)
const GifPicker = ({ isOpen, onClose, onPick }) => {
  const { user } = ChatState();
  const size = useBreakpointValue({ base: "full", md: "lg" });
  const [kind, setKind] = useState("gifs");
  const [q, setQ] = useState("");
  const [items, setItems] = useState([]);
  const [next, setNext] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(null);
  const reqId = useRef(0);

  const load = async (offset = 0) => {
    const id = ++reqId.current;
    setLoading(true);
    setError("");
    try {
      const { data } = await axios.get(`/api/gifs?kind=${kind}&q=${encodeURIComponent(q.trim())}&offset=${offset}`, authHeader(user));
      if (id !== reqId.current) return;
      setItems(prev => (offset ? [...prev, ...data.results] : data.results));
      setNext(data.next);
    } catch (err) {
      if (id === reqId.current) setError(getErrorMessage(err));
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  };

  // search as you type (debounced to save the GIPHY rate limit)
  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => load(0), q ? 450 : 0);
    return () => clearTimeout(t);
  }, [q, kind, isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!isOpen) {
      setQ("");
      setItems([]);
      setSending(null);
    }
  }, [isOpen]);

  const pick = async gif => {
    setSending(gif.id);
    const ok = await onPick(gif);
    setSending(null);
    if (ok) onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size={size} scrollBehavior="inside" isCentered>
      <ModalOverlay />
      <ModalContent h={{ md: "80vh" }}>
        <ModalHeader pb={2} fontWeight="500">
          {kind === "gifs" ? "Send a GIF" : "Send a sticker"}
        </ModalHeader>
        <ModalCloseButton />
        <Box px={6} pb={3}>
          <Tabs variant="soft-rounded" size="sm" index={kind === "gifs" ? 0 : 1} onChange={i => setKind(i === 0 ? "gifs" : "stickers")} mb={3}>
            <TabList>
              <Tab>GIFs</Tab>
              <Tab>Stickers</Tab>
            </TabList>
          </Tabs>
          <InputGroup>
            <InputLeftElement pointerEvents="none">
              <SearchIcon color="text.secondary" />
            </InputLeftElement>
            <Input placeholder={`Search GIPHY ${kind === "gifs" ? "GIFs" : "stickers"}`} value={q} onChange={e => setQ(e.target.value)} autoFocus />
          </InputGroup>
          {!q && (
            <Text fontSize="xs" color="text.secondary" mt={2}>
              Trending now
            </Text>
          )}
        </Box>
        <ModalBody pt={0}>
          {error ? (
            <Text color="red.400" fontSize="sm" py={6} textAlign="center">
              {error}
            </Text>
          ) : (
            <>
              <SimpleGrid columns={{ base: 2, sm: 3 }} spacing={2}>
                {items.map(g => (
                  <Box
                    as="button"
                    type="button"
                    key={g.id}
                    aria-label={g.title || "GIF"}
                    position="relative"
                    borderRadius="md"
                    overflow="hidden"
                    bg={kind === "stickers" ? "transparent" : "surface.secondary"}
                    _hover={{ transform: "scale(1.03)" }}
                    transition="transform .12s"
                    onClick={() => pick(g)}
                    opacity={sending && sending !== g.id ? 0.4 : 1}
                  >
                    <Image src={g.preview || g.webp} alt={g.title} w="100%" h="120px" objectFit={kind === "stickers" ? "contain" : "cover"} loading="lazy" />
                    {sending === g.id && (
                      <Flex position="absolute" inset={0} align="center" justify="center" bg="blackAlpha.400">
                        <Spinner color="white" />
                      </Flex>
                    )}
                  </Box>
                ))}
              </SimpleGrid>
              {loading && (
                <Flex justify="center" py={4}>
                  <Spinner color="accent" />
                </Flex>
              )}
              {!loading && next && items.length > 0 && (
                <Flex justify="center" py={3}>
                  <Button size="sm" variant="ghost" onClick={() => load(next)}>
                    Load more
                  </Button>
                </Flex>
              )}
              {!loading && !items.length && (
                <Text color="text.secondary" fontSize="sm" py={6} textAlign="center">
                  Nothing found — try another word.
                </Text>
              )}
            </>
          )}
        </ModalBody>
        <ModalFooter py={2} justifyContent="center">
          {/* GIPHY requires this attribution wherever its API is used */}
          <Text fontSize="xs" fontWeight="700" letterSpacing="0.5px" color="text.secondary">
            Powered by <span style={{ fontWeight: 900 }}>GIPHY</span>
          </Text>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default GifPicker;
