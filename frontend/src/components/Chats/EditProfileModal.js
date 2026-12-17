import React, { useEffect, useState } from "react";
import {
  Avatar,
  Box,
  Button,
  Divider,
  Flex,
  FormControl,
  FormLabel,
  Input,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  Textarea,
  useBreakpointValue,
  useToast,
} from "@chakra-ui/react";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { authHeader } from "../../config";
import { getErrorMessage } from "../../utils/chatLogics";
import { uploadFile, uploadsEnabled } from "../../utils/upload";
import { WallpaperIcon } from "../../icons";
import { enablePush, pushEnabled, pushSupported } from "../../utils/push";

// Edit name, photo, about, wallpaper; change password; turn on notifications
const EditProfileModal = ({ isOpen, onClose, onOpenWallpaper }) => {
  const { user, updateMe, features } = ChatState();
  const toast = useToast();
  const size = useBreakpointValue({ base: "full", md: "md" });
  const [name, setName] = useState("");
  const [pic, setPic] = useState("");
  const [about, setAbout] = useState("");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [pwSaving, setPwSaving] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(user.name);
    setPic(user.pic || "");
    setAbout(user.about || "");
    setPw({ current: "", next: "" });
    pushEnabled().then(setPushOn);
  }, [isOpen, user]);

  const fail = (title, err) => toast({ title, description: getErrorMessage(err), status: "error", duration: 4000 });

  const onPhoto = async file => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast({ title: "Please choose an image", status: "warning", duration: 3000 });
    if (file.size > 10 * 1024 * 1024) return toast({ title: "Please choose a photo under 10 MB", status: "warning", duration: 3000 });
    setUploading(true);
    try {
      const url = await uploadFile(file, "image");
      // save straight away, so the new photo isn't lost if the window is closed
      const { data } = await axios.put("/api/user/profile", { pic: url }, authHeader(user));
      setPic(data.pic);
      updateMe({ pic: data.pic });
      toast({ title: "Profile photo updated", status: "success", duration: 2000 });
    } catch (err) {
      toast({ title: "Photo upload failed", description: err.message || getErrorMessage(err), status: "error", duration: 6000, isClosable: true });
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = async () => {
    try {
      await axios.put("/api/user/profile", { pic: "" }, authHeader(user));
      setPic("");
      updateMe({ pic: "" });
    } catch (err) {
      fail("Couldn't remove photo", err);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await axios.put("/api/user/profile", { name, pic, about }, authHeader(user));
      updateMe({ name: data.name, pic: data.pic, about: data.about });
      toast({ title: "Profile saved", status: "success", duration: 2000 });
      onClose();
    } catch (err) {
      fail("Couldn't save profile", err);
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async () => {
    setPwSaving(true);
    try {
      await axios.put("/api/user/password", { currentPassword: pw.current, newPassword: pw.next }, authHeader(user));
      setPw({ current: "", next: "" });
      toast({ title: "Password changed", status: "success", duration: 2500 });
    } catch (err) {
      fail("Couldn't change password", err);
    } finally {
      setPwSaving(false);
    }
  };

  const turnOnPush = async () => {
    setPushBusy(true);
    try {
      await enablePush(user, features.pushPublicKey);
      setPushOn(true);
      toast({ title: "Notifications on", description: "You'll be notified about new messages when the app is closed.", status: "success", duration: 3500 });
    } catch (err) {
      fail("Couldn't turn on notifications", err);
    } finally {
      setPushBusy(false);
    }
  };


  return (
    <Modal isOpen={isOpen} onClose={onClose} size={size} scrollBehavior="inside" isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader fontWeight="500">Profile & settings</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <Flex direction="column" align="center" mb={5}>
            <Avatar size="xl" name={name} src={pic || undefined} mb={3} />
            {uploadsEnabled && (
              <Flex gap={2}>
                <Button as="label" size="sm" variant="outline" colorScheme="brand" cursor="pointer" isLoading={uploading} loadingText="Uploading">
                  Change photo
                  <input type="file" accept="image/*" hidden onChange={e => onPhoto(e.target.files[0])} />
                </Button>
                {pic && (
                  <Button size="sm" variant="ghost" onClick={removePhoto} isDisabled={uploading}>
                    Remove
                  </Button>
                )}
              </Flex>
            )}
          </Flex>
          <FormControl mb={4}>
            <FormLabel fontSize="sm" color="accent">
              Name
            </FormLabel>
            <Input value={name} maxLength={60} onChange={e => setName(e.target.value)} />
          </FormControl>
          <FormControl mb={5}>
            <Flex justify="space-between" align="baseline">
              <FormLabel fontSize="sm" color="accent">
                About
              </FormLabel>
              <Text fontSize="xs" color="text.muted">
                {about.length}/140
              </Text>
            </Flex>
            <Textarea value={about} maxLength={140} rows={2} resize="none" placeholder="Hey there! I'm using this app." onChange={e => setAbout(e.target.value)} />
          </FormControl>

          <Divider mb={4} />
          <Flex align="center" gap={3} mb={5}>
            <Box flex="1">
              <Text fontSize="sm" fontWeight="600">
                Chat wallpaper
              </Text>
              <Text fontSize="sm" color="text.secondary">
                Colours, gradients or your own photo.
              </Text>
            </Box>
            <Button size="sm" variant="outline" colorScheme="brand" leftIcon={<WallpaperIcon boxSize={4} />} onClick={onOpenWallpaper}>
              Choose
            </Button>
          </Flex>

          <Divider mb={4} />
          <Text fontSize="sm" fontWeight="600" mb={2}>
            Notifications
          </Text>
          {!features.pushPublicKey ? (
            <Text fontSize="sm" color="text.secondary" mb={5}>
              Push notifications aren't set up on this server yet.
            </Text>
          ) : !pushSupported() ? (
            <Text fontSize="sm" color="text.secondary" mb={5}>
              This browser doesn't support notifications. On iPhone, add the app to your Home Screen first.
            </Text>
          ) : (
            <Flex align="center" gap={3} mb={5}>
              <Text flex="1" fontSize="sm" color="text.secondary">
                {pushOn ? "On for this device ✓" : "Get notified about new messages when the app is closed."}
              </Text>
              {!pushOn && (
                <Button size="sm" colorScheme="brand" onClick={turnOnPush} isLoading={pushBusy}>
                  Turn on
                </Button>
              )}
            </Flex>
          )}

          <Divider mb={4} />
          <Text fontSize="sm" fontWeight="600" mb={2}>
            Change password
          </Text>
          <Box>
            <Input mb={2} type="password" placeholder="Current password" autoComplete="current-password" value={pw.current} onChange={e => setPw(p => ({ ...p, current: e.target.value }))} />
            <Flex gap={2}>
              <Input type="password" placeholder="New password (6+ characters)" autoComplete="new-password" value={pw.next} onChange={e => setPw(p => ({ ...p, next: e.target.value }))} />
              <Button colorScheme="brand" variant="outline" onClick={changePassword} isLoading={pwSaving} isDisabled={!pw.current || pw.next.length < 6}>
                Change
              </Button>
            </Flex>
          </Box>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" mr={2} onClick={onClose}>
            Cancel
          </Button>
          <Button colorScheme="brand" onClick={save} isLoading={saving} isDisabled={!name.trim() || uploading}>
            Save profile
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
};

export default EditProfileModal;
