import React from "react";
import { Avatar, Box, Flex, Text } from "@chakra-ui/react";

const UserListItem = ({ user, handleFunction, right }) => (
  <Flex
    as="button"
    type="button"
    w="100%"
    textAlign="left"
    align="center"
    gap={3}
    px={4}
    py={2.5}
    _hover={{ bg: "surface.hover" }}
    onClick={handleFunction}
  >
    <Avatar size="md" name={user.name} src={user.pic || undefined} flexShrink={0} />
    <Box flex="1" minW={0} borderBottom="1px solid" borderColor="divider" pb={2.5} mb={-2.5}>
      <Text fontSize="md" noOfLines={1}>
        {user.name}
      </Text>
      <Text fontSize="sm" color="text.secondary" noOfLines={1}>
        {user.about || user.email}
      </Text>
    </Box>
    {right}
  </Flex>
);

export default UserListItem;
