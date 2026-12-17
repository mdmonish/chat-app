import React from "react";
import { Navigate } from "react-router-dom";
import { Box, Flex } from "@chakra-ui/react";
import { ChatState } from "../Context/ChatProvider";
import MyChats from "../components/Chats/MyChats";
import ChatBox from "../components/Chats/ChatBox";
import CallManager from "../components/Calls/CallManager";

const ChatPage = () => {
  const { user } = ChatState();
  if (!user) return <Navigate to="/" replace />;

  return (
    <Box className="app-shell">
      {/* green band behind the app on large screens, like WhatsApp Web */}
      <Box display={{ base: "none", xl: "block" }} position="absolute" top={0} left={0} right={0} h="127px" bg="header.bg" />
      <Flex
        position="relative"
        h={{ base: "100%", xl: "calc(100% - 38px)" }}
        maxW="1600px"
        mx="auto"
        top={{ base: 0, xl: "19px" }}
        bg="surface"
        overflow="hidden"
        boxShadow={{ xl: "0 6px 18px rgba(11,20,26,.05)" }}
      >
        <MyChats />
        <ChatBox />
      </Flex>
      <CallManager />
    </Box>
  );
};

export default ChatPage;
