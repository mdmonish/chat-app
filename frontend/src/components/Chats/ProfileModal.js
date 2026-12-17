import React from "react";
import { activeStatus, formatStatus } from "../../utils/chatLogics";
import {
  Avatar,
  Box,
  Button,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalOverlay,
  Text,
  useDisclosure,
} from "@chakra-ui/react";

// Works controlled (isOpen/onClose) or with a clickable child as trigger
const ProfileModal = ({ user, children, isOpen: openProp, onClose: closeProp, extra }) => {
  const inner = useDisclosure();
  const controlled = openProp !== undefined;
  const isOpen = controlled ? openProp : inner.isOpen;
  const onClose = controlled ? closeProp : inner.onClose;

  if (!user) return null;
  return (
    <>
      {!controlled && children && (
        <Box as="span" display="inline-flex" cursor="pointer" onClick={inner.onOpen}>
          {children}
        </Box>
      )}
      <Modal isOpen={isOpen} onClose={onClose} isCentered size="md">
        <ModalOverlay />
        <ModalContent mx={4}>
          <ModalCloseButton />
          <ModalBody pt={10} pb={4} textAlign="center">
            <Avatar size="2xl" name={user.name} src={user.pic || undefined} mb={4} />
            <Text fontSize="2xl">{user.name}</Text>
            <Text color="text.secondary" mt={1} wordBreak="break-all">
              {user.email}
            </Text>
            {user.about && (
              <Text mt={3} fontSize="sm" color="text.primary" px={4} whiteSpace="pre-wrap" wordBreak="break-word">
                {user.about}
              </Text>
            )}
            {extra}
            {activeStatus(user) && (
              <Text mt={3} display="inline-block" px={3} py={1} borderRadius="full" bg="surface.secondary" fontSize="sm">
                {formatStatus(activeStatus(user))}
              </Text>
            )}
          </ModalBody>
          <ModalFooter justifyContent="center">
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
};

export default ProfileModal;
