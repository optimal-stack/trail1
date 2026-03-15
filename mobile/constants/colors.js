// constants/colors.js
const coffeeTheme = {
  primary: "#8B593E",
  background: "#FFF8F3",
  text: "#4A3428",
  border: "#E5D3B7",
  white: "#FFFFFF",
  textLight: "#9A8478",
  expense: "#E74C3C",
  income: "#2ECC71",
  card: "#FFFFFF",
  shadow: "#000000",
};

const forestTheme = {
  primary: "#2E7D32",
  background: "#E8F5E9",
  text: "#1B5E20",
  border: "#C8E6C9",
  white: "#FFFFFF",
  textLight: "#66BB6A",
  expense: "#C62828",
  income: "#388E3C",
  card: "#FFFFFF",
  shadow: "#000000",
};

const purpleTheme = {
  primary: "#6A1B9A",
  background: "#F3E5F5",
  text: "#4A148C",
  border: "#D1C4E9",
  white: "#FFFFFF",
  textLight: "#BA68C8",
  expense: "#D32F2F",
  income: "#388E3C",
  card: "#FFFFFF",
  shadow: "#000000",
};

const oceanTheme = {
  primary: "#0277BD",
  background: "#E1F5FE",
  text: "#01579B",
  border: "#B3E5FC",
  white: "#FFFFFF",
  textLight: "#4FC3F7",
  expense: "#EF5350",
  income: "#26A69A",
  card: "#FFFFFF",
  shadow: "#000000",
};

const darkTheme = {
  primary: "#BB86FC",
  background: "#121212",
  text: "#E1E1E1",
  border: "#2C2C2C",
  white: "#1E1E1E",
  textLight: "#888888",
  expense: "#CF6679",
  income: "#03DAC6",
  card: "#1E1E1E",
  shadow: "#000000",
};

const sunsetTheme = {
  primary: "#E8531D",
  background: "#FFF4EE",
  text: "#4A1500",
  border: "#FFD5C2",
  white: "#FFFFFF",
  textLight: "#C97A5A",
  expense: "#D32F2F",
  income: "#2E7D32",
  card: "#FFFFFF",
  shadow: "#000000",
};

const auroraTheme = {
  primary: "#0B8F87",
  background: "#EAFBF8",
  text: "#0A3F3D",
  border: "#BDE9E4",
  white: "#FFFFFF",
  textLight: "#4FA59D",
  expense: "#D83F31",
  income: "#1F9D55",
  card: "#FFFFFF",
  shadow: "#000000",
};

const royalTheme = {
  primary: "#1E3A8A",
  background: "#EEF2FF",
  text: "#172554",
  border: "#C7D2FE",
  white: "#FFFFFF",
  textLight: "#5B6FB2",
  expense: "#DC2626",
  income: "#15803D",
  card: "#FFFFFF",
  shadow: "#000000",
};

const roseTheme = {
  primary: "#C2416B",
  background: "#FFF1F5",
  text: "#7A1F42",
  border: "#FBCFE8",
  white: "#FFFFFF",
  textLight: "#BE6B8A",
  expense: "#DC2626",
  income: "#2E7D32",
  card: "#FFFFFF",
  shadow: "#000000",
};

const graphiteTheme = {
  primary: "#F59E0B",
  background: "#111827",
  text: "#F3F4F6",
  border: "#374151",
  white: "#1F2937",
  textLight: "#9CA3AF",
  expense: "#F87171",
  income: "#34D399",
  card: "#1F2937",
  shadow: "#000000",
};

const mintTheme = {
  primary: "#10B981",
  background: "#ECFDF5",
  text: "#065F46",
  border: "#A7F3D0",
  white: "#FFFFFF",
  textLight: "#4B9E89",
  expense: "#E11D48",
  income: "#059669",
  card: "#FFFFFF",
  shadow: "#000000",
};

export const THEMES = {
  coffee: coffeeTheme,
  forest: forestTheme,
  purple: purpleTheme,
  ocean: oceanTheme,
  dark: darkTheme,
  sunset: sunsetTheme,
  aurora: auroraTheme,
  royal: royalTheme,
  rose: roseTheme,
  graphite: graphiteTheme,
  mint: mintTheme,
};

export const THEME_META = {
  coffee: {
    label: "Coffee",
    icon: "cafe-outline",
    preview: ["#8B593E", "#FFF8F3", "#FFFFFF"],
  },
  forest: {
    label: "Forest",
    icon: "leaf-outline",
    preview: ["#2E7D32", "#E8F5E9", "#FFFFFF"],
  },
  purple: {
    label: "Purple",
    icon: "flower-outline",
    preview: ["#6A1B9A", "#F3E5F5", "#FFFFFF"],
  },
  ocean: {
    label: "Ocean",
    icon: "water-outline",
    preview: ["#0277BD", "#E1F5FE", "#FFFFFF"],
  },
  dark: {
    label: "Dark",
    icon: "moon-outline",
    preview: ["#BB86FC", "#121212", "#1E1E1E"],
  },
  sunset: {
    label: "Sunset",
    icon: "sunny-outline",
    preview: ["#E8531D", "#FFF4EE", "#FFFFFF"],
  },
  aurora: {
    label: "Aurora",
    icon: "sparkles-outline",
    preview: ["#0B8F87", "#EAFBF8", "#FFFFFF"],
  },
  royal: {
    label: "Royal",
    icon: "diamond-outline",
    preview: ["#1E3A8A", "#EEF2FF", "#FFFFFF"],
  },
  rose: {
    label: "Rose",
    icon: "rose-outline",
    preview: ["#C2416B", "#FFF1F5", "#FFFFFF"],
  },
  graphite: {
    label: "Graphite",
    icon: "contrast-outline",
    preview: ["#F59E0B", "#111827", "#1F2937"],
  },
  mint: {
    label: "Mint",
    icon: "planet-outline",
    preview: ["#10B981", "#ECFDF5", "#FFFFFF"],
  },
};

// Default export for backward-compatibility (coffee theme)
export const COLORS = THEMES.coffee;
