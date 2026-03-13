// context/ThemeContext.jsx
import { createContext, useContext, useState, useEffect } from "react";
import * as SecureStore from "expo-secure-store";
import { THEMES } from "../constants/colors";

const THEME_STORAGE_KEY = "moneymap_selected_theme";

const ThemeContext = createContext({
  colors: THEMES.coffee,
  currentTheme: "coffee",
  setTheme: () => {},
});

export const ThemeProvider = ({ children }) => {
  const [currentTheme, setCurrentTheme] = useState("coffee");

  // Load persisted theme on mount
  useEffect(() => {
    const loadSavedTheme = async () => {
      try {
        const saved = await SecureStore.getItemAsync(THEME_STORAGE_KEY);
        if (saved && THEMES[saved]) {
          setCurrentTheme(saved);
        }
      } catch {
        // Use default if load fails
      }
    };
    loadSavedTheme();
  }, []);

  const setTheme = async (themeName) => {
    if (!THEMES[themeName]) return;
    setCurrentTheme(themeName);
    try {
      await SecureStore.setItemAsync(THEME_STORAGE_KEY, themeName);
    } catch {
      // Persist failure is non-critical
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        colors: THEMES[currentTheme],
        currentTheme,
        setTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
