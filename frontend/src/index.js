import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ChakraProvider, ColorModeScript } from "@chakra-ui/react";
import axios from "axios";
import "@fontsource-variable/inter"; // Inter, bundled with the app (no Google Fonts request)
import "./index.css";
import App from "./App";
import ChatProvider from "./Context/ChatProvider";
import theme from "./theme";
import { API_URL } from "./config";
import { registerServiceWorker } from "./utils/push";

axios.defaults.baseURL = API_URL;
registerServiceWorker();

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <ChakraProvider theme={theme}>
    <ColorModeScript initialColorMode={theme.config.initialColorMode} />
    <BrowserRouter>
      <ChatProvider>
        <App />
      </ChatProvider>
    </BrowserRouter>
  </ChakraProvider>
);
