import React from "react";
import { Box, Flex, SkeletonCircle, SkeletonText } from "@chakra-ui/react";

const ChatLoading = ({ rows = 7 }) => (
  <Box>
    {Array.from({ length: rows }).map((_, i) => (
      <Flex key={i} align="center" gap={3} px={4} py={3}>
        <SkeletonCircle size="12" />
        <SkeletonText flex="1" noOfLines={2} spacing={3} skeletonHeight="2" />
      </Flex>
    ))}
  </Box>
);

export default ChatLoading;
