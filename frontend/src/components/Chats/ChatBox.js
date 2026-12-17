import React from "react";
import { Flex } from "@chakra-ui/react";
import { ChatState } from "../../Context/ChatProvider";
import SingleChat from "./SingleChat";

const ChatBox = () => {
  const { selectedChat } = ChatState();
  return (
    <Flex
      direction="column"
      flex="1"
      minW={0}
      h="100%"
      display={{ base: selectedChat ? "flex" : "none", md: "flex" }}
      bg="chat.bg"
    >
      <SingleChat />
    </Flex>
  );
};

export default ChatBox;
