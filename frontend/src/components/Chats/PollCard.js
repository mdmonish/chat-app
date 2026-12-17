import React from "react";
import { Avatar, AvatarGroup, Box, Flex, Text, Tooltip } from "@chakra-ui/react";
import { CheckIcon } from "@chakra-ui/icons";
import { PollIcon } from "../../icons";

const idOf = u => (u && (u._id || u)) || null;

// Poll inside a message bubble: tap an option to vote, live counts
const PollCard = ({ message, userId, onVote }) => {
  const { poll } = message;
  if (!poll) return null;
  const voters = new Set(poll.options.flatMap(o => o.votes.map(idOf)));
  const totalVoters = voters.size;
  const maxVotes = Math.max(0, ...poll.options.map(o => o.votes.length));

  return (
    <Box minW={{ base: "220px", md: "280px" }} maxW="360px" py="2px">
      <Flex align="center" gap={2} mb={1}>
        <PollIcon boxSize={4} color="accent" />
        <Text fontSize="11px" textTransform="uppercase" letterSpacing="0.5px" color="text.secondary">
          Poll · {poll.multiple ? "choose one or more" : "choose one"}
        </Text>
      </Flex>
      <Text fontWeight="600" fontSize="15px" mb={2} className="bubble-text">
        {poll.question}
      </Text>

      {poll.options.map((opt, i) => {
        const count = opt.votes.length;
        const mine = opt.votes.some(v => idOf(v) === userId);
        const pct = totalVoters ? Math.round((count / totalVoters) * 100) : 0;
        const leading = count > 0 && count === maxVotes;
        const names = opt.votes.map(v => (idOf(v) === userId ? "You" : (v && v.name) || "Someone")).join(", ");
        return (
          <Tooltip key={i} label={count ? names : "No votes yet"} openDelay={400} placement="top-start">
            <Box
              as="button"
              type="button"
              aria-pressed={mine}
              aria-label={`Vote for ${opt.text}, ${count} votes`}
              display="block"
              w="100%"
              textAlign="left"
              mb={2}
              onClick={() => onVote(message, i)}
            >
              <Flex align="center" gap={2}>
                <Flex
                  w="18px"
                  h="18px"
                  flexShrink={0}
                  borderRadius={poll.multiple ? "4px" : "full"}
                  border="2px solid"
                  borderColor={mine ? "accent" : "text.muted"}
                  bg={mine ? "accent" : "transparent"}
                  color="surface"
                  align="center"
                  justify="center"
                >
                  {mine && <CheckIcon boxSize="9px" />}
                </Flex>
                <Text flex="1" fontSize="14px" noOfLines={2}>
                  {opt.text}
                </Text>
                {count > 0 && (
                  <AvatarGroup size="2xs" max={3} spacing="-6px">
                    {opt.votes.map(v => (
                      <Avatar key={idOf(v)} name={(v && v.name) || ""} src={(v && v.pic) || undefined} w="16px" h="16px" fontSize="7px" />
                    ))}
                  </AvatarGroup>
                )}
                <Text fontSize="13px" color="text.secondary" minW="18px" textAlign="right">
                  {count}
                </Text>
              </Flex>
              <Box ml="26px" mt="5px" h="5px" borderRadius="full" bg="quote.hover" overflow="hidden">
                <Box h="100%" w={`${pct}%`} borderRadius="full" bg={leading ? "accent" : "brand.300"} transition="width .3s ease" />
              </Box>
            </Box>
          </Tooltip>
        );
      })}

      <Text fontSize="12px" color="text.secondary" mt={1}>
        {totalVoters === 0 ? "No votes yet — tap an option" : `${totalVoters} ${totalVoters === 1 ? "person" : "people"} voted`}
      </Text>
    </Box>
  );
};

export default PollCard;
