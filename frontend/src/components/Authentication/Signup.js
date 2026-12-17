import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Avatar,
  Button,
  Flex,
  FormControl,
  FormHelperText,
  FormLabel,
  IconButton,
  Input,
  InputGroup,
  InputRightElement,
  Text,
  VStack,
  useToast,
} from "@chakra-ui/react";
import { ViewIcon, ViewOffIcon } from "@chakra-ui/icons";
import axios from "axios";
import { ChatState } from "../../Context/ChatProvider";
import { getErrorMessage } from "../../utils/chatLogics";
import { CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET } from "../../config";

const DEFAULT_STATE = { name: "", email: "", password: "", pic: "" };
const uploadsEnabled = Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_UPLOAD_PRESET);

const Signup = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { login } = ChatState();
  const [state, setState] = useState(DEFAULT_STATE);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [show, setShow] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);

  const set = field => e => setState(prev => ({ ...prev, [field]: e.target.value }));

  const warn = title => toast({ title, status: "warning", duration: 3500, isClosable: true });

  const handleImage = async file => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      warn("Please choose a JPG, PNG or WebP image");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      warn("Image must be smaller than 5 MB");
      return;
    }
    setUploading(true);
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
        method: "POST",
        body: data,
      });
      const json = await res.json();
      if (!res.ok || !json.secure_url) throw new Error((json.error && json.error.message) || "Upload failed");
      setState(prev => ({ ...prev, pic: json.secure_url }));
    } catch (err) {
      toast({ title: "Image upload failed", description: err.message, status: "error", duration: 4000, isClosable: true });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (!state.name || !state.email || !state.password || !confirmPassword) return warn("Please fill in all the fields");
    if (state.password.length < 6) return warn("Password must be at least 6 characters");
    if (state.password !== confirmPassword) return warn("Passwords do not match");

    setLoading(true);
    try {
      const { data } = await axios.post("/api/user", state);
      login(data);
      toast({ title: "Account created", status: "success", duration: 2500, isClosable: true });
      navigate("/chats");
    } catch (err) {
      toast({ title: "Sign up failed", description: getErrorMessage(err), status: "error", duration: 4000, isClosable: true });
      setLoading(false);
    }
  };

  const passwordToggle = (
    <InputRightElement>
      <IconButton
        size="sm"
        variant="ghost"
        aria-label={show ? "Hide password" : "Show password"}
        icon={show ? <ViewOffIcon /> : <ViewIcon />}
        onClick={() => setShow(s => !s)}
      />
    </InputRightElement>
  );

  return (
    <form onSubmit={handleSubmit} noValidate>
      <VStack spacing={4}>
        <FormControl id="signup-name" isRequired>
          <FormLabel fontSize="sm">Name</FormLabel>
          <Input value={state.name} placeholder="Your name" autoComplete="name" onChange={set("name")} />
        </FormControl>
        <FormControl id="signup-email" isRequired>
          <FormLabel fontSize="sm">Email</FormLabel>
          <Input type="email" value={state.email} placeholder="you@example.com" autoComplete="email" onChange={set("email")} />
        </FormControl>
        <FormControl id="signup-password" isRequired>
          <FormLabel fontSize="sm">Password</FormLabel>
          <InputGroup>
            <Input type={show ? "text" : "password"} value={state.password} placeholder="At least 6 characters" autoComplete="new-password" onChange={set("password")} />
            {passwordToggle}
          </InputGroup>
        </FormControl>
        <FormControl id="signup-confirm" isRequired>
          <FormLabel fontSize="sm">Confirm password</FormLabel>
          <Input type={show ? "text" : "password"} value={confirmPassword} placeholder="Repeat password" autoComplete="new-password" onChange={e => setConfirmPassword(e.target.value)} />
        </FormControl>

        {uploadsEnabled ? (
          <FormControl id="signup-pic">
            <FormLabel fontSize="sm">Profile photo (optional)</FormLabel>
            <Flex align="center" gap={3}>
              <Avatar size="md" name={state.name || undefined} src={state.pic || undefined} />
              <Input type="file" accept="image/png,image/jpeg,image/webp" p={1} onChange={e => handleImage(e.target.files[0])} />
            </Flex>
            {uploading && <FormHelperText>Uploading photo…</FormHelperText>}
          </FormControl>
        ) : (
          <Text fontSize="xs" color="text.secondary" alignSelf="flex-start">
            You can add a profile photo and an "About" line from your profile after signing up.
          </Text>
        )}

        <Button type="submit" colorScheme="brand" w="100%" isLoading={loading} isDisabled={uploading} mt={2}>
          Create account
        </Button>
      </VStack>
    </form>
  );
};

export default Signup;
