/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useEffect,
} from "react";

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  useEffect(() => {
    // Acadlyx permanently uses the light theme.
    document.documentElement.setAttribute(
      "data-theme",
      "light"
    );

    document.documentElement.classList.remove("dark");

    // Remove the previously saved theme preference.
    localStorage.removeItem("acadlyx-theme");
  }, []);

  const value = {
    theme: "light",
    isDark: false,

    // Compatibility functions for existing components.
    setTheme: () => {},
    toggleTheme: () => {},
  };

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error(
      "useTheme must be used inside ThemeProvider"
    );
  }

  return context;
}