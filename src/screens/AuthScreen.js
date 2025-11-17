// AuthScreen.js
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../context/ThemeContext';
import AuthService from '../services/authService';

const AuthScreen = () => {
  const { theme, toggleTheme, isDarkMode } = useTheme();
  const [isLogin, setIsLogin] = useState(true);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    displayName: '',
  });
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const updateFormData = (key, value) => {
    setFormData(prev => ({ ...prev, [key]: value }));
  };

  const validateForm = () => {
    const { email, password, confirmPassword, displayName } = formData;

    if (!email.trim() || !/\S+@\S+\.\S+/.test(email)) {
      Alert.alert('Error', 'Please enter a valid email address');
      return false;
    }

    if (!password || password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters long');
      return false;
    }

    if (!isLogin) {
      if (!displayName.trim()) {
        Alert.alert('Error', 'Please enter your display name');
        return false;
      }

      if (password !== confirmPassword) {
        Alert.alert('Error', 'Passwords do not match');
        return false;
      }
    }

    return true;
  };

  const handleAuth = async () => {
    if (!validateForm()) return;

    setLoading(true);

    try {
      if (isLogin) {
        console.log('🔄 [AUTH] Starting login...');
        const result = await AuthService.login(
          formData.email,
          formData.password,
        );

        if (result.success) {
          console.log('✅ [AUTH] Login successful');
          Alert.alert('Success', 'Logged in successfully!');
        } else {
          console.error('❌ [AUTH] Login failed:', result.error);
          Alert.alert('Error', result.error);
        }
      } else {
        console.log('🔄 [AUTH] Starting registration...');
        const result = await AuthService.register(
          formData.email,
          formData.password,
          formData.displayName,
        );

        if (result.success) {
          console.log('✅ [AUTH] Registration successful');
          Alert.alert('Success', 'Account created successfully!');
        } else {
          console.error('❌ [AUTH] Registration failed:', result.error);
          Alert.alert('Error', result.error);
        }
      }
    } catch (error) {
      console.error('❌ [AUTH] Critical error:', error);
      Alert.alert('Error', error.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const { email } = formData;

    if (!email.trim() || !/\S+@\S+\.\S+/.test(email)) {
      Alert.alert('Error', 'Please enter a valid email address to reset');
      return;
    }

    try {
      setLoading(true);
      console.log('🔄 [AUTH] Sending password reset...');

      if (
        AuthService.resetPassword &&
        typeof AuthService.resetPassword === 'function'
      ) {
        const result = await AuthService.resetPassword(email);
        if (result.success) {
          Alert.alert('Success', 'Password reset email sent!');
        } else {
          Alert.alert('Error', result.error);
        }
      } else {
        // Fallback to Firebase directly
        const auth = require('@react-native-firebase/auth').default;
        await auth().sendPasswordResetEmail(email);
        Alert.alert('Success', 'Password reset email sent!');
      }
    } catch (error) {
      console.error('❌ [AUTH] Reset error:', error);
      Alert.alert('Error', error.message || 'Unable to send reset email');
    } finally {
      setLoading(false);
    }
  };

  const styles = createStyles(theme);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor={theme.colors.background}
        barStyle={isDarkMode ? 'light-content' : 'dark-content'}
      />

      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.scrollContainer}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.themeToggle}>
              <TouchableOpacity
                onPress={toggleTheme}
                style={styles.themeButton}
              >
                <Icon
                  name={isDarkMode ? 'light-mode' : 'dark-mode'}
                  size={24}
                  color={theme.colors.text}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.logoContainer}>
              <Icon name="eco" size={60} color={theme.colors.primary} />
              <Text style={styles.appTitle}>BinWise</Text>
              <Text style={styles.appSubtitle}>
                {isLogin ? 'Welcome back!' : 'Create your account'}
              </Text>
            </View>
          </View>

          {/* Form */}
          <View style={styles.formContainer}>
            {/* Display Name (Sign Up only) */}
            {!isLogin && (
              <View style={styles.inputContainer}>
                <Icon
                  name="person"
                  size={20}
                  color={theme.colors.textSecondary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={[styles.input, { color: theme.colors.text }]}
                  placeholder="Full Name"
                  placeholderTextColor={theme.colors.textSecondary}
                  value={formData.displayName}
                  onChangeText={value => updateFormData('displayName', value)}
                  autoCapitalize="words"
                />
              </View>
            )}

            {/* Email */}
            <View style={styles.inputContainer}>
              <Icon
                name="email"
                size={20}
                color={theme.colors.textSecondary}
                style={styles.inputIcon}
              />
              <TextInput
                style={[styles.input, { color: theme.colors.text }]}
                placeholder="Email"
                placeholderTextColor={theme.colors.textSecondary}
                value={formData.email}
                onChangeText={value => updateFormData('email', value)}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            {/* Password */}
            <View style={styles.inputContainer}>
              <Icon
                name="lock"
                size={20}
                color={theme.colors.textSecondary}
                style={styles.inputIcon}
              />
              <TextInput
                style={[styles.input, { color: theme.colors.text }]}
                placeholder="Password"
                placeholderTextColor={theme.colors.textSecondary}
                value={formData.password}
                onChangeText={value => updateFormData('password', value)}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(s => !s)}
                style={styles.eyeButton}
              >
                <Icon
                  name={showPassword ? 'visibility' : 'visibility-off'}
                  size={18}
                  color={theme.colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            {/* Confirm Password (Sign Up only) */}
            {!isLogin && (
              <View style={styles.inputContainer}>
                <Icon
                  name="lock"
                  size={20}
                  color={theme.colors.textSecondary}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={[styles.input, { color: theme.colors.text }]}
                  placeholder="Confirm Password"
                  placeholderTextColor={theme.colors.textSecondary}
                  value={formData.confirmPassword}
                  onChangeText={value =>
                    updateFormData('confirmPassword', value)
                  }
                  secureTextEntry={!showPassword}
                />
              </View>
            )}

            {/* Auth Button */}
            <TouchableOpacity
              style={[styles.authButton, loading && styles.authButtonDisabled]}
              onPress={handleAuth}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <Text style={styles.authButtonText}>
                  {isLogin ? 'Log In' : 'Sign Up'}
                </Text>
              )}
            </TouchableOpacity>

            {/* Forgot Password (Login only) */}
            {isLogin && (
              <TouchableOpacity
                onPress={handleForgotPassword}
                style={styles.forgotButton}
                disabled={loading}
              >
                <Text style={styles.forgotButtonText}>Forgot Password?</Text>
              </TouchableOpacity>
            )}

            {/* Switch mode */}
            <View style={styles.switchContainer}>
              <Text style={styles.switchText}>
                {isLogin
                  ? "Don't have an account? "
                  : 'Already have an account? '}
              </Text>
              <TouchableOpacity
                onPress={() => setIsLogin(prev => !prev)}
                disabled={loading}
              >
                <Text style={styles.switchButtonText}>
                  {isLogin ? 'Sign Up' : 'Log In'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const createStyles = theme =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    keyboardView: { flex: 1 },
    scrollContainer: { flexGrow: 1, justifyContent: 'center' },
    header: { paddingTop: 20, paddingBottom: 40, alignItems: 'center' },
    themeToggle: {
      alignSelf: 'flex-end',
      paddingHorizontal: 20,
      paddingBottom: 20,
    },
    themeButton: {
      padding: 8,
      borderRadius: 20,
      backgroundColor: theme.colors.surface,
    },
    logoContainer: { alignItems: 'center' },
    appTitle: {
      fontSize: 36,
      fontWeight: 'bold',
      color: theme.colors.primary,
      marginTop: 15,
      marginBottom: 8,
    },
    appSubtitle: {
      fontSize: 16,
      color: theme.colors.textSecondary,
    },
    formContainer: {
      paddingHorizontal: 20,
      marginTop: 10,
    },
    inputContainer: {
      marginBottom: 16,
      position: 'relative',
    },
    inputIcon: {
      position: 'absolute',
      left: 12,
      top: 14,
      zIndex: 1,
    },
    input: {
      height: 48,
      borderRadius: 10,
      paddingLeft: 42,
      paddingRight: 42,
      borderWidth: 1,
      borderColor: theme.colors.border,
      color: theme.colors.text,
      backgroundColor: theme.colors.card,
    },
    eyeButton: {
      position: 'absolute',
      right: 12,
      top: 10,
      width: 28,
      height: 28,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      backgroundColor: theme.colors.surface,
    },
    authButton: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.primary,
      borderRadius: 12,
      paddingVertical: 16,
      marginTop: 20,
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 3.84,
    },
    authButtonDisabled: {
      backgroundColor: theme.colors.textSecondary,
      elevation: 0,
    },
    authButtonText: {
      color: 'white',
      fontSize: 18,
      fontWeight: '700',
    },
    forgotButton: {
      marginTop: 12,
      alignSelf: 'center',
    },
    forgotButtonText: {
      color: theme.colors.primary,
      fontSize: 16,
      fontWeight: '600',
    },
    switchContainer: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 30,
    },
    switchText: { color: theme.colors.textSecondary, fontSize: 16 },
    switchButtonText: {
      color: theme.colors.primary,
      fontSize: 16,
      fontWeight: 'bold',
    },
  });

export default AuthScreen;
