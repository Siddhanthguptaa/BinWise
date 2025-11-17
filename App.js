import React, { useEffect, useState } from 'react';
import './src/config/firebase';
import { StatusBar, View, Text, ActivityIndicator } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { DetectionProvider } from './src/context/DetectionContext';
import AppNavigator from './src/navigation/AppNavigator';
import AuthService from './src/services/authService';
import TensorFlowLiteService from './src/services/tensorflowliteService';

const AppContent = () => {
  const { theme, isDarkMode } = useTheme();
  const [isAppReady, setIsAppReady] = useState(false);
  const [initError, setInitError] = useState(null);

  useEffect(() => {
    const initializeServices = async () => {
      try {
        console.log('🚀 Initializing app services...');

        // Step 1: Initialize TensorFlow Lite Service (mock for now)
        console.log('📦 Starting TensorFlow Lite initialization...');
        await TensorFlowLiteService.initialize();
        console.log('✅ TensorFlow Lite mock service ready');

        // Step 2: Initialize Auth Service
        const unsubscribe = AuthService.setupAuthListener();
        console.log('✅ Auth service initialized');

        setIsAppReady(true);
        return unsubscribe;
      } catch (error) {
        console.error('❌ App initialization failed:', error);
        setInitError(error.message);
        setIsAppReady(true); // Continue with limited functionality
      }
    };

    const cleanup = initializeServices();
    return () => {
      cleanup.then(unsub => {
        if (unsub && typeof unsub === 'function') {
          unsub();
        }
      });
    };
  }, []);

  // Show loading screen while initializing
  if (!isAppReady) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: theme?.colors?.background || '#ffffff',
        }}
      >
        <ActivityIndicator
          size="large"
          color={theme?.colors?.primary || '#007AFF'}
        />
        <Text
          style={{
            color: theme?.colors?.text || '#000000',
            marginTop: 16,
            fontSize: 16,
            fontWeight: 'bold',
          }}
        >
          Initializing AI Services...
        </Text>
        <Text
          style={{
            color: theme?.colors?.textSecondary || '#666666',
            marginTop: 8,
            fontSize: 14,
          }}
        >
          Loading MobileNet & Gemini AI
        </Text>
      </View>
    );
  }

  // Show error if initialization failed
  if (initError) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          padding: 20,
          backgroundColor: theme?.colors?.background || '#ffffff',
        }}
      >
        <Text
          style={{
            color: 'red',
            fontSize: 18,
            fontWeight: 'bold',
          }}
        >
          Initialization Error
        </Text>
        <Text
          style={{
            color: theme?.colors?.text || '#000000',
            marginTop: 16,
            textAlign: 'center',
          }}
        >
          {initError}
        </Text>
        <Text
          style={{
            color: theme?.colors?.textSecondary || '#666666',
            marginTop: 16,
            textAlign: 'center',
          }}
        >
          App will continue with limited functionality
        </Text>
      </View>
    );
  }

  // Main app UI
  return (
    <>
      <StatusBar
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.background}
        translucent={false}
      />
      <AppNavigator />
    </>
  );
};

const App = () => {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <DetectionProvider>
          <AppContent />
        </DetectionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
};

export default App;
