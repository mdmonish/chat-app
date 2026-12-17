import React, { useCallback, useEffect, useRef, useState } from "react";
import { Box, Button, Flex, IconButton, Modal, ModalBody, ModalCloseButton, ModalContent, ModalHeader, ModalOverlay, Text, useBreakpointValue } from "@chakra-ui/react";
import { RepeatIcon } from "../../icons";

// In-app camera for computers (phones/tablets use the native camera via the file input)
const CameraModal = ({ isOpen, onClose, onCapture }) => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [facing, setFacing] = useState("user");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [canSwitch, setCanSwitch] = useState(false);
  const [shot, setShot] = useState(null); // { url, blob }
  const size = useBreakpointValue({ base: "full", md: "xl" });

  const stop = useCallback(() => {
    if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setReady(false);
  }, []);

  useEffect(() => {
    if (!isOpen || shot) return undefined;
    let cancelled = false;
    setError("");
    (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError("This browser can't open the camera. Try Chrome, Edge or Safari over HTTPS.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (cancelled) return stream.getTracks().forEach(t => t.stop());
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setReady(true);
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (!cancelled) setCanSwitch(devices.filter(d => d.kind === "videoinput").length > 1);
      } catch (err) {
        if (!cancelled)
          setError(
            err && err.name === "NotAllowedError"
              ? "Camera access was blocked. Allow the camera in your browser's address bar, then try again."
              : err && err.name === "NotFoundError"
              ? "No camera was found on this device."
              : "Couldn't start the camera."
          );
      }
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [isOpen, facing, shot, stop]);

  useEffect(() => {
    if (!isOpen) {
      setShot(prev => {
        if (prev) URL.revokeObjectURL(prev.url);
        return null;
      });
    }
  }, [isOpen]);

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext("2d");
    if (facing === "user") {
      // selfie preview is mirrored; save it the same way people saw it
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0);
    canvas.toBlob(
      blob => {
        if (!blob) return;
        stop();
        setShot({ blob, url: URL.createObjectURL(blob) });
      },
      "image/jpeg",
      0.9
    );
  };

  const use = () => {
    const file = new File([shot.blob], `photo-${new Date().toISOString().replace(/[:.]/g, "-")}.jpg`, { type: "image/jpeg" });
    onClose();
    onCapture(file);
  };

  const retake = () => {
    URL.revokeObjectURL(shot.url);
    setShot(null);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size={size} isCentered>
      <ModalOverlay />
      <ModalContent bg="black" color="white" overflow="hidden">
        <ModalHeader fontWeight="500">Take a photo</ModalHeader>
        <ModalCloseButton />
        <ModalBody p={0} position="relative">
          <Flex align="center" justify="center" bg="black" minH={{ base: "60vh", md: "420px" }} position="relative">
            {error ? (
              <Text px={6} py={10} textAlign="center" color="whiteAlpha.800">
                {error}
              </Text>
            ) : shot ? (
              <Box as="img" src={shot.url} alt="Captured photo" maxH="70vh" w="100%" objectFit="contain" />
            ) : (
              <Box
                as="video"
                ref={videoRef}
                playsInline
                muted
                autoPlay
                maxH="70vh"
                w="100%"
                objectFit="contain"
                style={{ transform: facing === "user" ? "scaleX(-1)" : "none" }}
              />
            )}
          </Flex>
          <Flex align="center" justify="center" gap={6} py={4} px={4} position="relative">
            {shot ? (
              <>
                <Button variant="outline" color="white" borderColor="whiteAlpha.500" _hover={{ bg: "whiteAlpha.200" }} onClick={retake}>
                  Retake
                </Button>
                <Button colorScheme="brand" onClick={use}>
                  Use photo
                </Button>
              </>
            ) : (
              <>
                <Box w="40px" />
                <Box
                  as="button"
                  type="button"
                  aria-label="Take photo"
                  onClick={capture}
                  disabled={!ready}
                  w="64px"
                  h="64px"
                  borderRadius="full"
                  border="4px solid white"
                  bg={ready ? "whiteAlpha.900" : "whiteAlpha.400"}
                  boxShadow="0 0 0 3px rgba(0,0,0,.5)"
                  _hover={{ transform: ready ? "scale(1.05)" : undefined }}
                  transition="transform .1s"
                />
                <IconButton
                  aria-label="Switch camera"
                  icon={<RepeatIcon boxSize={5} />}
                  variant="ghost"
                  color="white"
                  borderRadius="full"
                  _hover={{ bg: "whiteAlpha.200" }}
                  visibility={canSwitch ? "visible" : "hidden"}
                  onClick={() => setFacing(f => (f === "user" ? "environment" : "user"))}
                />
              </>
            )}
          </Flex>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
};

export default CameraModal;
