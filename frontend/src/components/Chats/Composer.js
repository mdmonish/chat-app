import React, { useRef, useState } from "react";
import {
  Box,
  Flex,
  IconButton,
  Input,
  Menu,
  MenuButton,
  MenuItem,
  MenuItemOption,
  MenuList,
  MenuOptionGroup,
  Spinner,
  Text,
  Tooltip,
  useToast,
} from "@chakra-ui/react";
import { CheckIcon } from "@chakra-ui/icons";
import CameraModal from "./CameraModal";
import { CameraIcon, ClockIcon, FileIcon, GifIcon, MicIcon, MusicIcon, PhotoIcon, PlusIcon, PollIcon, SendIcon, TimerIcon, TrashIcon } from "../../icons";
import { DISAPPEAR_OPTIONS, formatDuration } from "../../utils/chatLogics";
import useVoiceRecorder, { transcriptSupported, voiceSupported } from "../../hooks/useVoiceRecorder";

const roundBtn = { borderRadius: "full", w: "42px", h: "42px", minW: "42px" };
const toolBtn = { variant: "ghost", borderRadius: "full", color: "text.secondary", _hover: { bg: "surface.hover" } };

const Composer = ({
  value,
  onChange,
  onKeyDown,
  inputRef,
  onSubmit,
  sending,
  disappearKey,
  setDisappearKey,
  onOpenPoll,
  onOpenSchedule,
  voiceEnabled,
  onSendVoice,
  uploadsEnabled,
  onPickAttachment,
  secret,
  editing,
  gifsEnabled,
  onOpenGifs,
}) => {
  const photoInput = useRef(null);
  const fileInput = useRef(null);
  const audioInput = useRef(null);
  const cameraInput = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  // phones & tablets: open the device's own camera app; computers: in-app camera window
  const openCamera = () => {
    const touch = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    if (touch && cameraInput.current) cameraInput.current.click();
    else setCameraOpen(true);
  };
  const toast = useToast();
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const recorder = useVoiceRecorder({ onAutoStop: () => finishVoice() });
  const moment = DISAPPEAR_OPTIONS.find(o => o.key === disappearKey) || DISAPPEAR_OPTIONS[0];
  const canRecord = voiceEnabled && voiceSupported() && !secret && !editing;
  const pick = kind => e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    // "Photo & video" accepts both — decide by the file itself
    const actual = kind === "media" ? (file.type.startsWith("video/") ? "video" : "image") : kind;
    onPickAttachment(file, actual);
  };

  const startVoice = async () => {
    try {
      await recorder.start();
    } catch (err) {
      toast({
        title: "Microphone unavailable",
        description: "Allow microphone access in your browser to record voice messages.",
        status: "warning",
        duration: 4000,
      });
    }
  };

  async function finishVoice() {
    const result = await recorder.stop();
    if (!result || result.duration < 0.8) {
      toast({ title: "Voice message too short", status: "info", duration: 2000 });
      return;
    }
    setUploadingVoice(true);
    await onSendVoice(result);
    setUploadingVoice(false);
  }

  const wrapperProps = {
    flexShrink: 0,
    align: "center",
    gap: 1,
    px: { base: 1, md: 3 },
    py: 2,
    bg: "surface.secondary",
    style: { paddingBottom: "max(8px, env(safe-area-inset-bottom))" },
  };

  // --- Recording a voice note
  if (recorder.recording || uploadingVoice) {
    return (
      <Flex {...wrapperProps} gap={2}>
        <Tooltip label="Discard" openDelay={300}>
          <IconButton {...toolBtn} color="red.400" aria-label="Discard voice message" icon={<TrashIcon boxSize={5} />} onClick={recorder.cancel} isDisabled={uploadingVoice} />
        </Tooltip>
        <Flex flex="1" minW={0} h="42px" bg="surface" borderRadius="lg" align="center" px={3} gap={3}>
          {uploadingVoice ? (
            <>
              <Spinner size="sm" color="accent" />
              <Text fontSize="sm" color="text.secondary">
                Sending voice message…
              </Text>
            </>
          ) : (
            <>
              <Box w="10px" h="10px" borderRadius="full" bg="red.400" className="rec-dot" flexShrink={0} />
              <Text fontSize="sm" fontVariantNumeric="tabular-nums" flexShrink={0}>
                {formatDuration(recorder.seconds)}
                <Text as="span" color="text.muted">
                  {" "}
                  / {formatDuration(recorder.maxSeconds)}
                </Text>
              </Text>
              <Text fontSize="sm" color="text.secondary" fontStyle="italic" noOfLines={1} flex="1" minW={0}>
                {recorder.liveText || (transcriptSupported ? "Listening… your words appear here" : "Recording…")}
              </Text>
            </>
          )}
        </Flex>
        <IconButton {...roundBtn} colorScheme="brand" aria-label="Send voice message" icon={<SendIcon boxSize={5} />} onClick={finishVoice} isDisabled={uploadingVoice} />
      </Flex>
    );
  }

  const hasText = Boolean(value.trim());

  return (
    <Flex as="form" onSubmit={onSubmit} {...wrapperProps}>
      <input ref={photoInput} type="file" accept="image/*,video/*" hidden onChange={pick("media")} />
      <input ref={fileInput} type="file" hidden onChange={pick("file")} />
      <input ref={audioInput} type="file" accept="audio/*" hidden onChange={pick("file")} />
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={pick("image")} />
      <CameraModal isOpen={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={file => onPickAttachment(file, "image")} />
      {!secret && !editing && (
      <Menu placement="top-start">
        <Tooltip label="Attach" openDelay={400}>
          <MenuButton as={IconButton} {...toolBtn} aria-label="Attach: photo, video, document, audio, poll" icon={<PlusIcon boxSize={6} />} />
        </Tooltip>
        <MenuList zIndex={20}>
          {uploadsEnabled && (
            <>
              <MenuItem icon={<CameraIcon boxSize={4} color="accent" />} onClick={openCamera}>
                Camera
              </MenuItem>
              <MenuItem icon={<PhotoIcon boxSize={4} color="accent" />} onClick={() => photoInput.current && photoInput.current.click()}>
                Photo & video
              </MenuItem>
              <MenuItem icon={<FileIcon boxSize={4} color="accent" />} onClick={() => fileInput.current && fileInput.current.click()}>
                Document
              </MenuItem>
              <MenuItem icon={<MusicIcon boxSize={4} color="accent" />} onClick={() => audioInput.current && audioInput.current.click()}>
                Audio file
              </MenuItem>
            </>
          )}
          {gifsEnabled && (
            <MenuItem icon={<GifIcon boxSize={5} color="accent" />} onClick={onOpenGifs}>
              GIF or sticker
            </MenuItem>
          )}
          <MenuItem icon={<PollIcon boxSize={4} color="accent" />} onClick={onOpenPoll}>
            Poll
          </MenuItem>
          <MenuItem icon={<ClockIcon boxSize={4} color="accent" />} onClick={onOpenSchedule}>
            Schedule message
          </MenuItem>
        </MenuList>
      </Menu>
      )}

      {!editing && (
      <Menu placement="top-start" closeOnSelect>
        <Tooltip label={moment.value ? `Disappearing: ${moment.short}` : "Disappearing messages"} openDelay={400}>
          <MenuButton
            as={IconButton}
            {...toolBtn}
            color={moment.value ? "accent" : "text.secondary"}
            bg={moment.value ? "surface.hover" : undefined}
            aria-label="Disappearing message timer"
            icon={<TimerIcon boxSize={5} />}
          />
        </Tooltip>
        <MenuList zIndex={20}>
          <Text px={3} py={1} fontSize="xs" color="text.secondary">
            Next messages disappear…
          </Text>
          <MenuOptionGroup type="radio" value={disappearKey} onChange={setDisappearKey}>
            {DISAPPEAR_OPTIONS.map(o => (
              <MenuItemOption key={o.key} value={o.key}>
                {o.label}
              </MenuItemOption>
            ))}
          </MenuOptionGroup>
        </MenuList>
      </Menu>
      )}

      <Box flex="1" minW={0} position="relative" ml={1}>
        <Input
          ref={inputRef}
          h="42px"
          bg="surface"
          border="none"
          borderRadius="lg"
          pl={moment.value && !editing ? "88px" : 4}
          placeholder={
            editing
              ? "Edit your message"
              : moment.value
              ? `Disappears ${moment.short === "after seen" ? "after it's seen" : `in ${moment.short}`}`
              : secret
              ? "Encrypted message"
              : "Type a message"
          }
          value={value}
          onChange={onChange}
          onKeyDown={onKeyDown}
          autoComplete="off"
          _focus={{ boxShadow: "0 0 0 1px var(--chakra-colors-brand-400)" }}
        />
        {moment.value && !editing && (
          <Flex position="absolute" left="8px" top="50%" transform="translateY(-50%)" align="center" gap={1} px={2} h="24px" borderRadius="full" bg="surface.hover" color="accent" fontSize="11px" fontWeight="600" pointerEvents="none" zIndex={1}>
            <TimerIcon boxSize={3} /> {moment.key}
          </Flex>
        )}
      </Box>

      {hasText || !canRecord ? (
        <IconButton
          {...roundBtn}
          type="submit"
          ml={1}
          aria-label={editing ? "Save edit" : "Send message"}
          colorScheme="brand"
          icon={editing ? <CheckIcon boxSize={4} /> : <SendIcon boxSize={5} />}
          isDisabled={!hasText}
          isLoading={sending}
        />
      ) : (
        <Tooltip label="Record voice message" openDelay={400}>
          <IconButton {...roundBtn} ml={1} aria-label="Record voice message" colorScheme="brand" icon={<MicIcon boxSize={5} />} onClick={startVoice} />
        </Tooltip>
      )}
    </Flex>
  );
};

export default Composer;
