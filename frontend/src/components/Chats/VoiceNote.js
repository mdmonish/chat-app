import React, { useEffect, useRef, useState } from "react";
import { Box, Flex, IconButton, Text } from "@chakra-ui/react";
import { PauseIcon, PlayIcon } from "../../icons";
import { formatDuration } from "../../utils/chatLogics";
import { playableAudioUrl } from "../../utils/upload";

// Voice note player with its transcript underneath
const VoiceNote = ({ audio, transcript }) => {
  const ref = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const duration = (audio && audio.duration) || 0;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onTime = () => setCurrent(el.currentTime);
    const onEnd = () => {
      setPlaying(false);
      setCurrent(0);
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("ended", onEnd);
    el.addEventListener("pause", onPause);
    el.addEventListener("play", onPlay);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("ended", onEnd);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("play", onPlay);
    };
  }, []);

  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => {});
    else el.pause();
  };

  const seek = e => {
    const el = ref.current;
    if (!el || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    el.currentTime = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * duration;
  };

  const pct = duration ? Math.min(100, (current / duration) * 100) : 0;
  const longTranscript = transcript && transcript.length > 140;

  return (
    <Box minW={{ base: "210px", md: "260px" }} maxW="340px">
      <audio ref={ref} src={playableAudioUrl(audio && audio.url)} preload="metadata" />
      <Flex align="center" gap={3}>
        <IconButton
          size="sm"
          borderRadius="full"
          colorScheme="brand"
          aria-label={playing ? "Pause voice message" : "Play voice message"}
          icon={playing ? <PauseIcon boxSize={4} /> : <PlayIcon boxSize={4} />}
          onClick={toggle}
        />
        <Box flex="1">
          <Box h="6px" borderRadius="full" bg="quote.hover" cursor="pointer" onClick={seek} position="relative" role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(current)}>
            <Box h="100%" w={`${pct}%`} bg="accent" borderRadius="full" />
            <Box position="absolute" top="50%" left={`${pct}%`} transform="translate(-50%, -50%)" w="12px" h="12px" borderRadius="full" bg="accent" />
          </Box>
          <Text fontSize="11px" color="text.secondary" mt={1}>
            {playing || current ? formatDuration(current) : formatDuration(duration)}
          </Text>
        </Box>
      </Flex>
      {transcript ? (
        <Box mt={2} pt={2} borderTop="1px solid" borderColor="quote.hover">
          <Text fontSize="13px" color="text.secondary" fontStyle="italic" noOfLines={expanded ? undefined : 3} className="bubble-text">
            “{transcript}”
          </Text>
          {longTranscript && (
            <Text as="button" type="button" fontSize="12px" color="accent" onClick={() => setExpanded(v => !v)}>
              {expanded ? "Show less" : "Read more"}
            </Text>
          )}
        </Box>
      ) : null}
    </Box>
  );
};

export default VoiceNote;
