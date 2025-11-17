import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const ThemeContext = createContext();

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within a ThemeProvider');
  return context;
};

const lightTheme = {
  colors: {
    primary: '#4CAF50',
    secondary: '#8BC34A',
    background: '#FFFFFF',
    surface: '#F5F5F5',
    card: '#FFFFFF',
    text: '#212121',
    textSecondary: '#757575',
    border: '#E0E0E0',
    error: '#F44336',
    warning: '#FF9800',
    success: '#4CAF50',
    info: '#2196F3',
  },
  dark: false,
};

const darkTheme = {
  colors: {
    primary: '#66BB6A',
    secondary: '#AED581',
    background: '#111111',
    surface: '#0b0202ff',
    card: '#2D2D2D',
    text: '#FFFFFF',
    textSecondary: '#B3B3B3',
    border: '#404040',
    error: '#EF5350',
    warning: '#FFA726',
    success: '#66BB6A',
    info: '#42A5F5',
  },
  dark: true,
};

export const ThemeProvider = ({ children }) => {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [isLoading, setIsLoading] = useState(true); // NEW: Add loading state

  useEffect(() => {
    (async () => {
      try {
        const savedTheme = await AsyncStorage.getItem('theme');
        if (savedTheme) {
          setIsDarkMode(savedTheme === 'dark');
        }
      } catch (error) {
        console.warn('Failed to load theme from storage:', error);
        // Use default theme (light) if loading fails
      } finally {
        setIsLoading(false); // NEW: Set loading to false after attempting to load
      }
    })();
  }, []);

  const toggleTheme = async () => {
    try {
      const newTheme = !isDarkMode;
      setIsDarkMode(newTheme);
      await AsyncStorage.setItem('theme', newTheme ? 'dark' : 'light');
    } catch (error) {
      console.warn('Failed to save theme to storage:', error);
    }
  };

  const theme = isDarkMode ? darkTheme : lightTheme;

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDarkMode,
        toggleTheme,
        isLoading, // NEW: Provide loading state
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};
