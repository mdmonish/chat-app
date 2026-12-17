import React from "react";
import { Avatar, Tag, TagCloseButton, TagLabel } from "@chakra-ui/react";

const UserBadgeItem = ({ user, handleFunction, isAdmin, canRemove = true }) => (
  <Tag size="lg" borderRadius="full" variant="subtle" colorScheme="brand" m={1}>
    <Avatar src={user.pic || undefined} name={user.name} size="xs" ml={-1} mr={2} />
    <TagLabel>
      {user.name}
      {isAdmin ? " · admin" : ""}
    </TagLabel>
    {canRemove && <TagCloseButton aria-label={`Remove ${user.name}`} onClick={handleFunction} />}
  </Tag>
);

export default UserBadgeItem;
