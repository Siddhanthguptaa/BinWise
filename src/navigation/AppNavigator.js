import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet, Platform } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { BlurView } from '@react-native-community/blur';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../context/ThemeContext';
import AuthService from '../services/authService';
import DatabaseManager from '../database/database';

// Screens
import HomeScreen from '../screens/HomeScreen';
import ProfileScreen from '../screens/ProfileScreen';
import HistoryScreen from '../screens/HistoryScreen';
import EducationScreen from '../screens/ImpactHubScreen';
import CameraScreen from '../components/CameraScreen';
import AuthScreen from '../screens/AuthScreen';
import DetectionResultScreen from '../screens/DetectionResultScreen';

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

const MainTabs = () => {
  const { theme, isDarkMode } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          let iconSize = focused ? size + 4 : size;

          if (route.name === 'Home') {
            iconName = 'home';
          } else if (route.name === 'History') {
            iconName = 'history';
          } else if (route.name === 'Impact Hub') {
            iconName = 'eco';
          } else if (route.name === 'Profile') {
            iconName = 'person';
          }

          return (
            <View
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                width: 56,
                height: 56,
                borderRadius: 28,
                
              }}
            >
              <Icon 
                name={iconName} 
                size={iconSize} 
                color={color}
              />
            </View>
          );
        },
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarStyle: {
          position: 'absolute',
          // Very transparent for glass effect
          backgroundColor: 'white',
          borderTopWidth: 0,
          height: Platform.OS === 'ios' ? 90 : 75,
          paddingBottom: Platform.OS === 'ios' ? 20 : 12,
          paddingTop: 12,
          paddingHorizontal: 8,
          ...Platform.select({
            ios: {
              shadowColor: '#000',
              shadowOffset: { width: 0, height: -4 },
              shadowOpacity: 0.1,
              shadowRadius: 16,
            },
            android: {
              elevation: 0, // No elevation, blur handles depth
            },
          }),
        },
        tabBarBackground: () => (
          <BlurView
            style={StyleSheet.absoluteFill}
            blurType={isDarkMode ? 'dark' : 'light'}
            blurAmount={20}
            reducedTransparencyFallbackColor={isDarkMode ? '#111111' : '#FFFFFF'}
          >
            <View
              style={{
                ...StyleSheet.absoluteFillObject,
                backgroundColor: isDarkMode 
                  ? 'rgba(0, 0, 2, 1)'  // Tinted dark glass
                  : 'rgba(255, 255, 255, 0.75)', // Tinted light glass
                borderTopWidth: 1,
                borderTopColor: isDarkMode 
                  ? 'rgba(12, 1, 1, 0)' 
                  : 'rgba(0, 0, 0, 0.08)',
              }}
            />
          </BlurView>
        ),
        tabBarLabelStyle: { 
          fontSize: 11, 
          fontWeight: '600',
          marginTop: 4,
          letterSpacing: 0.3,
        },
        tabBarItemStyle: {
          paddingVertical: 6,
        },
        headerShown: false,
      })}
    >
      <Tab.Screen 
        name="Home" 
        component={HomeScreen}
        options={{
          tabBarLabel: 'Home',
        }}
      />
      <Tab.Screen 
        name="History" 
        component={HistoryScreen}
        options={{
          tabBarLabel: 'History',
        }}
      />
      <Tab.Screen 
        name="Impact Hub" 
        component={EducationScreen}
        options={{
          tabBarLabel: 'Impact',
        }}
      />
      <Tab.Screen 
        name="Profile" 
        component={ProfileScreen}
        options={{
          tabBarLabel: 'Profile',
        }}
      />
    </Tab.Navigator>
  );
};

const AppNavigator = () => {
  const { theme } = useTheme();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initApp = async () => {
      try {
        await DatabaseManager.initDatabase();
        const unsubscribe = AuthService.setupAuthListener(u => {
          setUser(u);
          setLoading(false);
        });
        return unsubscribe;
      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    };

    const unsubPromise = initApp();
    return () => {
      unsubPromise.then(unsub => {
        if (unsub) unsub();
      });
    };
  }, []);

  if (loading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <NavigationContainer>
      {user ? (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="MainTabs" component={MainTabs} />
          <Stack.Screen 
            name="Camera" 
            component={CameraScreen}
            options={{
              presentation: 'modal',
              gestureEnabled: true,
            }}
          />
          <Stack.Screen 
            name="DetectionResult" 
            component={DetectionResultScreen}
            options={{
              gestureEnabled: true,
            }}
          />
        </Stack.Navigator>
      ) : (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Auth" component={AuthScreen} />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  loader: { 
    flex: 1, 
    justifyContent: 'center', 
    alignItems: 'center',
  },
});

export default AppNavigator;
