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

export const THEMES = {
  coffee: coffeeTheme,
  forest: forestTheme,
  purple: purpleTheme,
  ocean: oceanTheme,
  dark: darkTheme,
  sunset: sunsetTheme,
};

export const THEME_META = {
  coffee: { label: "Coffee", icon: "cafe-outline", preview: ["#8B593E", "#FFF8F3", "#FFFFFF"] },
  forest: { label: "Forest", icon: "leaf-outline", preview: ["#2E7D32", "#E8F5E9", "#FFFFFF"] },
  purple: { label: "Purple", icon: "flower-outline", preview: ["#6A1B9A", "#F3E5F5", "#FFFFFF"] },
  ocean: { label: "Ocean", icon: "water-outline", preview: ["#0277BD", "#E1F5FE", "#FFFFFF"] },
  dark: { label: "Dark", icon: "moon-outline", preview: ["#BB86FC", "#121212", "#1E1E1E"] },
  sunset: { label: "Sunset", icon: "sunny-outline", preview: ["#E8531D", "#FFF4EE", "#FFFFFF"] },
};

// Default export for backward-compatibility (coffee theme)
export const COLORS = THEMES.coffee;
