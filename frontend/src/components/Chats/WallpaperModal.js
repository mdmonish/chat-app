import React, { useEffect, useState } from "react";
import {
  Box,
  Button,
  Flex,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  SimpleGrid,
  Slider,
  SliderFilledTrack,
  SliderThumb,
  SliderTrack,
  Text,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { getErrorMessage } from "../../utils/chatLogics";
import { uploadFile } from "../../utils/upload";
import { WALLPAPER_COLORS, WALLPAPER_GRADIENTS, wallpaperStyle } from "../../utils/wallpaper";

const Swatch = ({ selected, onClick, label, children, ...rest }) => (
  <Box
    as="button"
    type="button"
    aria-label={label}
    aria-pressed={selected}
    onClick={onClick}
    h="56px"
    borderRadius="10px"
    borderWidth="2px"
    borderColor={selected ? "accent" : "line"}
    boxShadow={selected ? "0 0 0 2px var(--chakra-colors-accent)" : "none"}
    overflow="hidden"
    position="relative"
    transition="transform .12s"
    _hover={{ transform: "scale(1.04)" }}
    {...rest}
  >
    {children}
  </Box>
);

// Pick a chat background: default pattern, a colour, a gradient or your own photo
const WallpaperModal = ({ isOpen, onClose }) => {
  const { user, updateMe } = ChatState();
  const toast = useToast();
  const size = useBreakpointValue({ base: "full", md: "lg" });
  const [wp, setWp] = useState({ kind: "default", value: "", dim: 0 });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) setWp(user.wallpaper || { kind: "default", value: "", dim: 0 });
  }, [isOpen, user]);

  const onPhoto = async file => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast({ title: "Please choose an image", status: "warning", duration: 3000 });
    setUploading(true);
    try {
      const url = await uploadFile(file, "image");
      setWp(w => ({ kind: "image", value: url, dim: w.dim || 0.15 }));
    } catch (err) {
      toast({ title: "Upload failed", description: getErrorMessage(err), status: "error", duration: 4000 });
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await axios.put("/api/user/profile", { wallpaper: wp }, authHeader(user));
      updateMe({ wallpaper: data.wallpaper });
      toast({ title: "Wallpaper updated", status: "success", duration: 2000 });
      onClose();
    } catch (err) {
      toast({ title: "Couldn't save wallpaper", description: getErrorMessage(err), status: "error", duration: 4000 });
    } finally {
      setSaving(false);
    }
  };

  const style = wallpaperStyle(wp);
  const bubbleOut = { bg: "msg.sent", color: "text.primary" };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size={size} scrollBehavior="inside" isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader fontWeight="500">Chat wallpaper</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          {/* live preview */}
          <Box
            className={style ? undefined : "chat-wallpaper"}
            bg={style ? undefined : "chat.bg"}
            style={style ? { background: style.background } : undefined}
            borderRadius="12px"
            h="150px"
            p={3}
            mb={5}
            display="flex"
            flexDirection="column"
            justifyContent="flex-end"
            gap={2}
            borderWidth="1px"
            borderColor="line"
          >
            <Box alignSelf="flex-start" bg="msg.received" px={3} py={1.5} borderRadius="8px" fontSize="sm" boxShadow="sm">
              Hey! How does this look? 👋
            </Box>
            <Box alignSelf="flex-end" {...bubbleOut} px={3} py={1.5} borderRadius="8px" fontSize="sm" boxShadow="sm">
              Looks great!
            </Box>
          </Box>

          <Text fontSize="sm" fontWeight="600" mb={2}>
            Default
          </Text>
          <SimpleGrid columns={4} spacing={2} mb={5}>
            <Swatch label="Default pattern" selected={wp.kind === "default"} onClick={() => setWp({ kind: "default", value: "", dim: 0 })} className="chat-wallpaper" bg="chat.bg">
              <Text fontSize="xs" color="text.secondary">
                Default
              </Text>
            </Swatch>
          </SimpleGrid>

          <Text fontSize="sm" fontWeight="600" mb={2}>
            Colours
          </Text>
          <SimpleGrid columns={{ base: 4, sm: 8 }} spacing={2} mb={5}>
            {WALLPAPER_COLORS.map(c => (
              <Swatch key={c} label={`Colour ${c}`} selected={wp.kind === "color" && wp.value === c} onClick={() => setWp(w => ({ ...w, kind: "color", value: c }))} style={{ background: c }} />
            ))}
          </SimpleGrid>

          <Text fontSize="sm" fontWeight="600" mb={2}>
            Gradients
          </Text>
          <SimpleGrid columns={{ base: 3, sm: 6 }} spacing={2} mb={5}>
            {Object.entries(WALLPAPER_GRADIENTS).map(([k, g]) => (
              <Swatch key={k} label={`${k} gradient`} selected={wp.kind === "gradient" && wp.value === k} onClick={() => setWp(w => ({ ...w, kind: "gradient", value: k }))} style={{ background: g }} />
            ))}
          </SimpleGrid>

          <Text fontSize="sm" fontWeight="600" mb={2}>
            Your photo
          </Text>
          <Flex gap={3} align="center" mb={5} wrap="wrap">
            {wp.kind === "image" && wp.value && (
              <Box w="72px" h="56px" borderRadius="10px" borderWidth="2px" borderColor="accent" style={{ background: `url("${wp.value}") center / cover` }} />
            )}
            <Button as="label" size="sm" variant="outline" colorScheme="brand" cursor="pointer" isLoading={uploading} loadingText="Uploading">
              {wp.kind === "image" ? "Choose another photo" : "Upload a photo"}
              <input type="file" accept="image/*" hidden onChange={e => onPhoto(e.target.files[0])} />
            </Button>
          </Flex>

          {wp.kind !== "default" && (
            <>
              <Flex justify="space-between" mb={1}>
                <Text fontSize="sm" fontWeight="600">
                  Dim
                </Text>
                <Text fontSize="sm" color="text.secondary">
                  {Math.round((wp.dim || 0) * 100)}%
                </Text>
              </Flex>
              <Slider aria-label="Dim wallpaper" min={0} max={0.7} step={0.05} value={wp.dim || 0} onChange={v => setWp(w => ({ ...w, dim: v }))} mb={2}>
                <SliderTrack>
                  <SliderFilledTrack bg="accent" />
                </SliderTrack>
                <SliderThumb />
              </Slider>
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" mr={2} onClick={onClose}>
            Cancel
          </Button>
          <Button colorScheme="brand" onClick={save} isLoading={saving} isDisabled={uploading}>
            Set wallpaper
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default WallpaperModal;
