import React from "react";
import { Flex, IconButton, Image, Modal, ModalContent, ModalOverlay, Text } from "@chakra-ui/react";
import { CloseIcon } from "@chakra-ui/icons";
import { DownloadIcon } from "../../icons";

// Full-screen photo viewer
const ImageLightbox = ({ image, onClose }) => (
  <Modal isOpen={Boolean(image)} onClose={onClose} size="full">
    <ModalOverlay bg="blackAlpha.900" />
    <ModalContent bg="transparent" boxShadow="none" onClick={onClose}>
      {image && (
        <Flex direction="column" h="100vh" onClick={e => e.stopPropagation()}>
          <Flex align="center" gap={2} p={3} color="white">
            <Text flex="1" noOfLines={1} fontSize="sm">
              {image.caption || image.name || "Photo"}
            </Text>
            <IconButton as="a" href={image.url} target="_blank" rel="noreferrer" download variant="ghost" color="white" _hover={{ bg: "whiteAlpha.200" }} aria-label="Open original" icon={<DownloadIcon boxSize={5} />} />
            <IconButton variant="ghost" color="white" _hover={{ bg: "whiteAlpha.200" }} aria-label="Close" icon={<CloseIcon />} onClick={onClose} />
          </Flex>
          <Flex flex="1" align="center" justify="center" p={4} minH={0} onClick={onClose}>
            <Image src={image.url} alt={image.caption || "Photo"} maxW="100%" maxH="100%" objectFit="contain" onClick={e => e.stopPropagation()} />
          </Flex>
        </Flex>
      )}
    </ModalContent>
  </Modal>
);

export default ImageLightbox;
