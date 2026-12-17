import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Button,
  FormControl,
  FormLabel,
  IconButton,
  Input,
  InputGroup,
  InputRightElement,
  Modal,
  ModalBody,
  ModalCloseButton,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalOverlay,
  Text,
  VStack,
  useDisclosure,
  useToast,
} from "@chakra-ui/react";
import { ViewIcon, ViewOffIcon } from "@chakra-ui/icons";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { getErrorMessage } from "../../utils/chatLogics";

const Login = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { login, features } = ChatState();
  const forgot = useDisclosure();
  const [resetEmail, setResetEmail] = useState("");
  const [resetSent, setResetSent] = useState("");
  const [resetLoading, setResetLoading] = useState(false);

  const requestReset = async () => {
    setResetLoading(true);
    try {
      const { data } = await axios.post("/api/user/forgot", { email: resetEmail });
      setResetSent(data.message);
    } catch (err) {
      toast({ title: "Couldn't send reset email", description: getErrorMessage(err), status: "error", duration: 4000 });
    } finally {
      setResetLoading(false);
    }
  };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleGuest = () => {
    setEmail("guestuser@guest.com");
    setPassword("guest12345");
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (!email || !password) {
      toast({ title: "Please fill in all the fields", status: "warning", duration: 3000, isClosable: true });
      return;
    }
    setLoading(true);
    try {
      const { data } = await axios.post("/api/user/login", { email, password });
      login(data);
      toast({ title: `Welcome back, ${data.name}!`, status: "success", duration: 2500, isClosable: true });
      navigate("/chats");
    } catch (err) {
      toast({ title: "Login failed", description: getErrorMessage(err), status: "error", duration: 4000, isClosable: true });
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <VStack spacing={4}>
        <FormControl id="login-email" isRequired>
          <FormLabel fontSize="sm">Email</FormLabel>
          <Input type="email" value={email} placeholder="you@example.com" autoComplete="email" onChange={e => setEmail(e.target.value)} />
        </FormControl>
        <FormControl id="login-password" isRequired>
          <FormLabel fontSize="sm">Password</FormLabel>
          <InputGroup>
            <Input
              type={show ? "text" : "password"}
              value={password}
              placeholder="Your password"
              autoComplete="current-password"
              onChange={e => setPassword(e.target.value)}
            />
            <InputRightElement>
              <IconButton
                size="sm"
                variant="ghost"
                aria-label={show ? "Hide password" : "Show password"}
                icon={show ? <ViewOffIcon /> : <ViewIcon />}
                onClick={() => setShow(s => !s)}
              />
            </InputRightElement>
          </InputGroup>
        </FormControl>

        <Button type="submit" colorScheme="brand" w="100%" isLoading={loading} mt={2}>
          Log in
        </Button>
        <Button variant="outline" colorScheme="brand" w="100%" onClick={handleGuest}>
          Use guest credentials
        </Button>
        {features.passwordReset && (
          <Text
            as="button"
            type="button"
            fontSize="sm"
            color="accent"
            onClick={() => {
              setResetEmail(email);
              setResetSent("");
              forgot.onOpen();
            }}
          >
            Forgot password?
          </Text>
        )}
      </VStack>

      <Modal isOpen={forgot.isOpen} onClose={forgot.onClose} isCentered>
        <ModalOverlay />
        <ModalContent mx={3}>
          <ModalHeader fontWeight="500">Reset your password</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            {resetSent ? (
              <Text>{resetSent} Check your inbox (and spam folder). The link works for 30 minutes.</Text>
            ) : (
              <>
                <Text fontSize="sm" color="text.secondary" mb={3}>
                  Enter your account email and we'll send you a link to set a new password.
                </Text>
                <Input type="email" placeholder="you@example.com" value={resetEmail} onChange={e => setResetEmail(e.target.value)} autoFocus />
              </>
            )}
          </ModalBody>
          <ModalFooter>
            {resetSent ? (
              <Button onClick={forgot.onClose}>Done</Button>
            ) : (
              <Button colorScheme="brand" onClick={requestReset} isLoading={resetLoading} isDisabled={!resetEmail.includes("@")}>
                Send reset link
              </Button>
            )}
          </ModalFooter>
        </ModalContent>
      </Modal>
    </form>
  );
};

export default Login;
