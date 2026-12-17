import React from "react";
import {
  Avatar,
  Box,
  Flex,
  HStack,
  IconButton,
  Menu,
  MenuButton,
  MenuDivider,
  MenuItem,
  MenuList,
  Text,
  Tooltip,
  useColorMode,
  useDisclosure,
} from "@chakra-ui/react";
import { BellIcon } from "@chakra-ui/icons";
import { useNavigate } from "react-router-dom";
import { ChatState } from "../../Context/ChatProvider";
import { activeStatus, formatStatus, getChatName } from "../../utils/chatLogics";
import { DotsIcon, GroupIcon } from "../../icons";
import WallpaperModal from "./WallpaperModal";
import GroupChatModal from "./GroupChatModal";
import StatusModal from "./StatusModal";
import EditProfileModal from "./EditProfileModal";

// Header of the left panel: your avatar, notifications and menu
const SideDrawer = () => {
  const navigate = useNavigate();
  const { user, logout, chats, setSelectedChat, notification, setNotification } = ChatState();
  const wallpaperModal = useDisclosure();
  const group = useDisclosure();
  const statusModal = useDisclosure();
  const editProfile = useDisclosure();
  const myStatus = activeStatus(user);
  const { colorMode, toggleColorMode } = useColorMode();
  const iconBtn = { variant: "ghost", borderRadius: "full", color: "header.text", _hover: { bg: "whiteAlpha.200" }, _active: { bg: "whiteAlpha.300" } };

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const openFromNotification = notif => {
    const chat = chats.find(c => c._id === notif.chat._id) || notif.chat;
    setSelectedChat(chat);
    setNotification(prev => prev.filter(n => n.chat._id !== notif.chat._id));
  };

  // one row per chat in the bell menu
  const grouped = notification.reduce((acc, n) => {
    const id = n.chat._id;
    if (!acc[id]) acc[id] = { notif: n, count: 0 };
    acc[id].count += 1;
    return acc;
  }, {});
  const rows = Object.values(grouped);

  return (
    <Flex h="60px" flexShrink={0} px={4} bg="header.bg" borderBottom="1px solid" borderColor="divider" align="center" justify="space-between">
      <Flex align="center" gap={2} minW={0}>
        <Tooltip label="Edit profile" openDelay={400}>
          <Avatar as="button" aria-label="Edit profile" size="sm" w="40px" h="40px" name={user.name} src={user.pic || undefined} onClick={editProfile.onOpen} flexShrink={0} />
        </Tooltip>
        <Tooltip label={myStatus ? formatStatus(myStatus) : "Set a status"} openDelay={300}>
          <Flex
            as="button"
            type="button"
            onClick={statusModal.onOpen}
            align="center"
            gap={1}
            px={2.5}
            h="32px"
            maxW={{ base: "140px", md: "120px", lg: "160px" }}
            borderRadius="full"
            bg="whiteAlpha.100"
            border="1px solid"
            borderColor="whiteAlpha.300"
            color="header.text"
            fontSize="xs"
            _hover={{ bg: "whiteAlpha.200" }}
          >
            <Text as="span" noOfLines={1}>
              {myStatus ? formatStatus(myStatus, { withUntil: false }) : "＋ Set status"}
            </Text>
          </Flex>
        </Tooltip>
      </Flex>

      <HStack spacing={1}>
        <Tooltip label="New group" openDelay={400}>
          <IconButton {...iconBtn} aria-label="New group" icon={<GroupIcon boxSize={5} />} onClick={group.onOpen} />
        </Tooltip>

        <Menu placement="bottom-end">
          <MenuButton as={IconButton} {...iconBtn} aria-label="Notifications" position="relative"
              icon={
                <Box position="relative">
                  <BellIcon boxSize={6} />
                  {notification.length > 0 && (
                    <Flex position="absolute" top="-6px" right="-8px" minW="18px" h="18px" px="4px" borderRadius="full" bg="unread" color="unread.text" fontSize="11px" fontWeight="bold" align="center" justify="center">
                      {notification.length > 99 ? "99+" : notification.length}
                    </Flex>
                  )}
                </Box>
              }
            />
          <MenuList maxH="60vh" overflowY="auto" zIndex={20}>
            {rows.length === 0 && (
              <Text px={3} py={2} color="text.secondary" fontSize="sm">
                No new messages
              </Text>
            )}
            {rows.map(({ notif, count }) => (
              <MenuItem key={notif.chat._id} onClick={() => openFromNotification(notif)}>
                <Box minW={0}>
                  <Text fontSize="sm" fontWeight="600" noOfLines={1}>
                    {getChatName(user, notif.chat)}
                  </Text>
                  <Text fontSize="xs" color="text.secondary" noOfLines={1}>
                    {count > 1 ? `${count} new messages` : notif.content}
                  </Text>
                </Box>
              </MenuItem>
            ))}
          </MenuList>
        </Menu>

        <Menu placement="bottom-end">
          <MenuButton as={IconButton} {...iconBtn} aria-label="Menu" icon={<DotsIcon boxSize={5} />} />
          <MenuList zIndex={20}>
            <MenuItem onClick={editProfile.onOpen}>Profile & settings</MenuItem>
            <MenuItem onClick={wallpaperModal.onOpen}>Chat wallpaper</MenuItem>
            <MenuItem onClick={statusModal.onOpen}>Set status</MenuItem>
            <MenuItem onClick={group.onOpen}>New group</MenuItem>
            <MenuItem onClick={toggleColorMode}>
              {colorMode === "dark" ? "Light mode" : "Dark mode"}
            </MenuItem>
            <MenuDivider />
            <MenuItem color="red.500" onClick={handleLogout}>
              Log out
            </MenuItem>
          </MenuList>
        </Menu>
      </HStack>

      <GroupChatModal isOpen={group.isOpen} onClose={group.onClose} />
      <StatusModal isOpen={statusModal.isOpen} onClose={statusModal.onClose} />
      <EditProfileModal
        isOpen={editProfile.isOpen}
        onClose={editProfile.onClose}
        onOpenWallpaper={() => {
          editProfile.onClose();
          wallpaperModal.onOpen();
        }}
      />
      <WallpaperModal isOpen={wallpaperModal.isOpen} onClose={wallpaperModal.onClose} />
    </Flex>
  );
};

export default SideDrawer;
