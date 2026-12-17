import React from "react";
import { Navigate } from "react-router-dom";
import {
  Box,
  Flex,
  Heading,
  IconButton,
  Stack,
  Tab,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Text,
  useColorMode,
} from "@chakra-ui/react";
import { MoonIcon, SunIcon } from "@chakra-ui/icons";
import Login from "../components/Authentication/Login";
import Signup from "../components/Authentication/Signup";
import { ChatState } from "../Context/ChatProvider";
import { ChatBubbleIcon } from "../icons";

const Feature = ({ children }) => (
  <Flex align="center" gap={3}>
    <Box w="8px" h="8px" borderRadius="full" bg="brand.200" flexShrink={0} />
    <Text fontSize="sm" color="whiteAlpha.900">
      {children}
    </Text>
  </Flex>
);

const HomePage = () => {
  const { user } = ChatState();
  const { colorMode, toggleColorMode } = useColorMode();
  if (user) return <Navigate to="/chats" replace />;

  return (
    <Box className="app-shell" overflowY="auto" bg="surface.secondary">
      <Box position="absolute" top={0} left={0} right={0} h={{ base: "180px", md: "220px" }} bg="header.bg" />

      <Flex
        position="relative"
        direction="column"
        align="center"
        px={{ base: 3, md: 6 }}
        py={{ base: 6, md: 10 }}
        minH="100%"
      >
        <Flex align="center" gap={2} color="white" mb={{ base: 5, md: 8 }} maxW="1000px" w="100%">
          <ChatBubbleIcon boxSize={7} color="brand.200" />
          <Text fontSize="lg" fontWeight="600" letterSpacing="0.5px" textTransform="uppercase">
            Chat App
          </Text>
          <IconButton
            ml="auto"
            variant="ghost"
            borderRadius="full"
            color="white"
            _hover={{ bg: "whiteAlpha.200" }}
            aria-label={colorMode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            icon={colorMode === "dark" ? <SunIcon /> : <MoonIcon />}
            onClick={toggleColorMode}
          />
        </Flex>

        <Flex
          w="100%"
          maxW="1000px"
          bg="surface"
          borderRadius="xl"
          boxShadow="0 17px 50px 0 rgba(11,20,26,.19), 0 12px 15px 0 rgba(11,20,26,.24)"
          overflow="hidden"
          direction={{ base: "column", md: "row" }}
        >
          <Stack
            display={{ base: "none", md: "flex" }}
            flex="1"
            bgGradient="linear(160deg, #1D3557 0%, #14213D 100%)"
            color="white"
            p={10}
            spacing={6}
            justify="center"
          >
            <Heading size="lg" fontWeight="500" lineHeight="1.3">
              Stay in touch with the people who matter.
            </Heading>
            <Text color="whiteAlpha.800">
              Fast, simple, real-time messaging. Chat one-on-one or bring everyone together in a group.
            </Text>
            <Stack spacing={3} pt={2}>
              <Feature>Real-time messages with typing indicators</Feature>
              <Feature>Group chats with admin controls</Feature>
              <Feature>Works on your phone, tablet and desktop</Feature>
            </Stack>
            <Stack spacing={2} pt={4} aria-hidden>
              <Box alignSelf="flex-start" bg="white" color="#172337" px={3} py={2} borderRadius="lg" borderTopLeftRadius={0} fontSize="sm" boxShadow="sm">
                Hey! Are we still on for tonight? 👋
              </Box>
              <Box alignSelf="flex-end" bg="#DCEAF5" color="#172337" px={3} py={2} borderRadius="lg" borderTopRightRadius={0} fontSize="sm" boxShadow="sm">
                Yes! See you at 8 🎉
              </Box>
            </Stack>
          </Stack>

          <Box flex="1" p={{ base: 5, md: 10 }} bg="surface">
            <Heading size="md" fontWeight="500" mb={1}>
              Welcome
            </Heading>
            <Text color="text.secondary" fontSize="sm" mb={6}>
              Log in or create an account to start chatting.
            </Text>
            <Tabs variant="soft-rounded" isFitted>
              <TabList mb={6} bg="surface.secondary" p={1} borderRadius="full">
                <Tab color="text.secondary" _selected={{ color: "text.primary", bg: "surface" , boxShadow: "sm" }}>Log in</Tab>
                <Tab color="text.secondary" _selected={{ color: "text.primary", bg: "surface", boxShadow: "sm" }}>Sign up</Tab>
              </TabList>
              <TabPanels>
                <TabPanel p={0}>
                  <Login />
                </TabPanel>
                <TabPanel p={0}>
                  <Signup />
                </TabPanel>
              </TabPanels>
            </Tabs>
          </Box>
        </Flex>
      </Flex>
    </Box>
  );
};

export default HomePage;
