import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Box, Button, Flex, FormControl, FormLabel, Heading, Input, Text, useToast } from "@chakra-ui/react";
import axios from "axios";
import { ChatState } from "../Context/ChatProvider";
import { getErrorMessage } from "../utils/chatLogics";
import { ChatBubbleIcon } from "../icons";

// Opened from the password-reset email: /reset-password?token=...
const ResetPasswordPage = () => {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const navigate = useNavigate();
  const toast = useToast();
  const { login } = ChatState();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async e => {
    e.preventDefault();
    if (password.length < 6) return toast({ title: "Use at least 6 characters", status: "warning", duration: 3000 });
    if (password !== confirm) return toast({ title: "Passwords don't match", status: "warning", duration: 3000 });
    setLoading(true);
    try {
      const { data } = await axios.post("/api/user/reset", { token, password });
      login(data);
      toast({ title: "Password updated", status: "success", duration: 2500 });
      navigate("/chats", { replace: true });
    } catch (err) {
      toast({ title: "Couldn't reset password", description: getErrorMessage(err), status: "error", duration: 5000 });
      setLoading(false);
    }
  };

  return (
    <Box className="app-shell" bg="app.bg" overflowY="auto">
      <Box position="absolute" top={0} left={0} right={0} h="180px" bg="header.bg" />
      <Flex position="relative" direction="column" align="center" px={4} py={10}>
        <Flex align="center" gap={2} color="white" mb={8}>
          <ChatBubbleIcon boxSize={7} color="brand.200" />
          <Text fontSize="lg" fontWeight="600" textTransform="uppercase" letterSpacing="0.5px">
            Chat App
          </Text>
        </Flex>
        <Box as="form" onSubmit={submit} w="100%" maxW="420px" bg="surface" borderRadius="xl" boxShadow="xl" p={8}>
          <Heading size="md" fontWeight="500" mb={1}>
            Set a new password
          </Heading>
          <Text fontSize="sm" color="text.secondary" mb={6}>
            {token ? "Choose a password you haven't used here before." : "This link is missing its token — request a new one from the login page."}
          </Text>
          <FormControl mb={4}>
            <FormLabel fontSize="sm">New password</FormLabel>
            <Input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} isDisabled={!token} />
          </FormControl>
          <FormControl mb={6}>
            <FormLabel fontSize="sm">Confirm password</FormLabel>
            <Input type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} isDisabled={!token} />
          </FormControl>
          <Button type="submit" colorScheme="brand" w="100%" isLoading={loading} isDisabled={!token}>
            Update password
          </Button>
          <Button variant="ghost" w="100%" mt={2} onClick={() => navigate("/")}>
            Back to login
          </Button>
        </Box>
      </Flex>
    </Box>
  );
};

export default ResetPasswordPage;
