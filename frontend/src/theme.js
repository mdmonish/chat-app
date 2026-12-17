import { extendTheme } from "@chakra-ui/react";

// Midnight Blue palette — light + dark themes.
// Components use the semantic tokens below (e.g. bg="surface"), so they switch
// automatically when the colour mode changes.

// Inter everywhere; system fonts only as a fallback while it loads
const font = `"Inter Variable", Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`;

// Avatar background picked from the palette (instead of Chakra's random colours)
const AVATAR_COLORS = ["#457B9D", "#1D3557", "#2F6690", "#3A6EA5", "#264E70", "#4A6FA5", "#5B5F97", "#3D7A8C"];
const avatarColor = name => {
  if (!name) return "#457B9D";
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
};

const theme = extendTheme({
  config: { initialColorMode: "light", useSystemColorMode: false },
  fonts: { heading: font, body: font },
  colors: {
    // Scale used for colorScheme="brand" (buttons, tabs, tags).
    // Light mode buttons use 500 (#457B9D secondary), dark mode uses 200 (#A8DADC accent).
    brand: {
      50: "#E3F2FD",
      100: "#CFE6F2",
      200: "#A8DADC",
      300: "#8CC3D6",
      400: "#6EA8C7",
      500: "#457B9D",
      600: "#1D3557",
      700: "#14213D",
      800: "#0D1930",
      900: "#08101F",
    },
  },
  semanticTokens: {
    colors: {
      // Chakra's own defaults (body, borders, placeholders)
      "chakra-body-bg": { _light: "#F4F7FB", _dark: "#0B1220" },
      "chakra-body-text": { _light: "#172337", _dark: "#F1F5F9" },
      "chakra-border-color": { _light: "#DCE3EC", _dark: "#26364D" },
      "chakra-placeholder-color": { _light: "#94A3B8", _dark: "#8494A9" },

      // Brand
      primary: { _light: "#14213D", _dark: "#A8DADC" },
      accent: { _light: "#457B9D", _dark: "#A8DADC" }, // links, highlights, labels

      // Backgrounds
      "app.bg": { _light: "#F4F7FB", _dark: "#0B1220" },
      surface: { _light: "#FFFFFF", _dark: "#111C2E" },
      "surface.secondary": { _light: "#EDF2F7", _dark: "#192840" },
      "surface.hover": { _light: "#E6EDF5", _dark: "#22344E" },

      // Lines
      line: { _light: "#DCE3EC", _dark: "#26364D" },
      divider: { _light: "#E8EDF3", _dark: "#223047" },

      // Text (secondary grey is used for timestamps too, for readable contrast)
      "text.primary": { _light: "#172337", _dark: "#F1F5F9" },
      "text.secondary": { _light: "#64748B", _dark: "#B0BECF" },
      "text.muted": { _light: "#94A3B8", _dark: "#8494A9" },

      // Navigation / chat headers
      "header.bg": { _light: "#14213D", _dark: "#111C2E" },
      "header.text": { _light: "#FFFFFF", _dark: "#F1F5F9" },
      "header.subtext": { _light: "#A8DADC", _dark: "#B0BECF" },

      // Messaging
      "chat.bg": { _light: "#EDF2F7", _dark: "#0B1220" },
      "msg.sent": { _light: "#DCEAF5", _dark: "#193D56" },
      "msg.received": { _light: "#FFFFFF", _dark: "#192840" },
      "quote.bg": { _light: "rgba(20,33,61,0.06)", _dark: "rgba(255,255,255,0.06)" },
      "quote.hover": { _light: "rgba(20,33,61,0.10)", _dark: "rgba(255,255,255,0.10)" },
      unread: { _light: "#2563EB", _dark: "#60A5FA" },
      "unread.text": { _light: "#FFFFFF", _dark: "#0B1220" },
      link: { _light: "#2563EB", _dark: "#7CB9E5" },
    },
  },
  styles: {
    global: {
      "html, body, #root": { height: "100%" },
      body: { bg: "app.bg", color: "text.primary", overflow: "hidden" },
    },
  },
  components: {
    Input: { defaultProps: { focusBorderColor: "brand.400" } },
    Tabs: { defaultProps: { colorScheme: "brand" } },
    Avatar: {
      baseStyle: props => ({ container: { bg: avatarColor(props.name), color: "white" } }),
    },
    Modal: { baseStyle: { dialog: { bg: "surface" } } },
    Menu: {
      baseStyle: {
        list: { bg: "surface", borderColor: "line" },
        item: { bg: "surface", _hover: { bg: "surface.hover" }, _focus: { bg: "surface.hover" } },
      },
    },
  },
});

export default theme;
