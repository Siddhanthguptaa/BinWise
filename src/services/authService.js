// authService.js

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../config/firebase';
import AsyncStorage from '@react-native-async-storage/async-storage';

class AuthService {
  constructor() {
    this.currentUser = null;
    this.authStateListeners = [];
    this.setupAuthListener();
  }

  // FIXED: Set up persistent auth state listener with better error handling
  setupAuthListener(callback) {
    console.log('🔐 [AUTH] Setting up auth state listener...');

    const unsubscribe = onAuthStateChanged(auth, async user => {
      try {
        console.log(
          '🔐 [AUTH] Auth state changed:',
          user ? `${user.email} (${user.uid})` : 'No user',
        );

        this.currentUser = user;

        if (user) {
          // Store comprehensive user data
          const userData = {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName || 'User',
            photoURL: user.photoURL,
            emailVerified: user.emailVerified,
            createdAt: user.metadata?.creationTime,
            lastLoginAt: user.metadata?.lastSignInTime,
            isAuthenticated: true,
          };

          try {
            await AsyncStorage.setItem('user_data', JSON.stringify(userData));
            const token = await user.getIdToken();
            await AsyncStorage.setItem('auth_token', token);
            console.log('✅ [AUTH] User data and token stored successfully');
          } catch (error) {
            console.error('❌ [AUTH] Error storing user data:', error);
          }
        } else {
          // Clear stored data on logout
          try {
            await AsyncStorage.multiRemove(['user_data', 'auth_token']);
            console.log('🗑️ [AUTH] User data cleared from storage');
          } catch (error) {
            console.error('❌ [AUTH] Error clearing user data:', error);
          }
        }

        // Notify all listeners
        this.authStateListeners.forEach(listener => {
          if (typeof listener === 'function') {
            try {
              listener(user);
            } catch (error) {
              console.error('❌ [AUTH] Error in auth state listener:', error);
            }
          }
        });

        // Call provided callback
        if (callback && typeof callback === 'function') {
          try {
            callback(user);
          } catch (error) {
            console.error('❌ [AUTH] Error in auth callback:', error);
          }
        }
      } catch (error) {
        console.error(
          '❌ [AUTH] Critical error in auth state listener:',
          error,
        );
      }
    });

    return unsubscribe;
  }

  // Add auth state listener
  addAuthStateListener(callback) {
    this.authStateListeners.push(callback);

    // Immediately call with current user if available
    if (this.currentUser) {
      callback(this.currentUser);
    }

    // Return unsubscribe function
    return () => {
      const index = this.authStateListeners.indexOf(callback);
      if (index > -1) {
        this.authStateListeners.splice(index, 1);
      }
    };
  }

  async login(email, password) {
    try {
      console.log('🔐 [AUTH] Attempting login for:', email);
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password,
      );
      console.log('✅ [AUTH] Login successful:', userCredential.user.email);
      return {
        success: true,
        user: userCredential.user,
        message: 'Login successful',
      };
    } catch (error) {
      console.error('❌ [AUTH] Login error:', error);
      return {
        success: false,
        error: this.getErrorMessage(error.code),
      };
    }
  }

  async register(email, password, displayName) {
    try {
      console.log('🔐 [AUTH] Attempting registration for:', email);
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email,
        password,
      );

      // Update display name if provided
      if (displayName) {
        await updateProfile(userCredential.user, {
          displayName: displayName,
        });
      }

      console.log(
        '✅ [AUTH] Registration successful:',
        userCredential.user.email,
      );
      return {
        success: true,
        user: userCredential.user,
        message: 'Registration successful',
      };
    } catch (error) {
      console.error('❌ [AUTH] Registration error:', error);
      return {
        success: false,
        error: this.getErrorMessage(error.code),
      };
    }
  }

  async logout() {
    try {
      await signOut(auth);
      this.currentUser = null;
      console.log('✅ [AUTH] Logout successful');
      return {
        success: true,
        message: 'Logged out successfully',
      };
    } catch (error) {
      console.error('❌ [AUTH] Logout error:', error);
      return {
        success: false,
        error: this.getErrorMessage(error.code),
      };
    }
  }

  async resetPassword(email) {
    try {
      await sendPasswordResetEmail(auth, email);
      console.log('✅ [AUTH] Password reset email sent to:', email);
      return {
        success: true,
        message: 'Password reset email sent',
      };
    } catch (error) {
      console.error('❌ [AUTH] Password reset error:', error);
      return {
        success: false,
        error: this.getErrorMessage(error.code),
      };
    }
  }

  // FIXED: Better current user handling with fallbacks
  getCurrentUser() {
    // Try Firebase's current user first
    const firebaseUser = auth.currentUser;

    if (firebaseUser) {
      console.log('👤 [AUTH] Getting current user:', firebaseUser.email);
      return firebaseUser;
    }

    // Fallback to service current user
    if (this.currentUser) {
      console.log(
        '👤 [AUTH] Using service current user:',
        this.currentUser.email,
      );
      return this.currentUser;
    }

    console.log('⚠️ [AUTH] No current user found');
    return null;
  }

  // IMPROVED: Get user with comprehensive error handling
  async getCurrentUserWithFallback() {
    try {
      // First try Firebase current user
      const firebaseUser = this.getCurrentUser();
      if (firebaseUser) {
        return {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: firebaseUser.displayName || 'User',
          photoURL: firebaseUser.photoURL,
          emailVerified: firebaseUser.emailVerified,
          isAuthenticated: true,
        };
      }

      // Fallback to stored user data
      const storedUser = await this.getStoredUserData();
      if (storedUser && storedUser.uid) {
        console.log('👤 [AUTH] Using stored user data:', storedUser.email);
        return storedUser;
      }

      // Last resort: create a demo user for testing
      console.log(
        '⚠️ [AUTH] No user found, creating demo user for development',
      );
      const demoUser = {
        uid: 'demo-user-' + Date.now(),
        email: 'demo@binwise.app',
        displayName: 'Demo User',
        photoURL: null,
        emailVerified: false,
        isAuthenticated: false,
        isDemoUser: true,
      };

      // Store demo user temporarily
      await AsyncStorage.setItem('user_data', JSON.stringify(demoUser));
      return demoUser;
    } catch (error) {
      console.error('❌ [AUTH] Error getting user with fallback:', error);
      throw new Error('Unable to get user data');
    }
  }

  isAuthenticated() {
    const user = this.getCurrentUser();
    const authenticated = !!user;
    console.log('🔐 [AUTH] User authenticated:', authenticated);
    return authenticated;
  }

  async getCurrentUserToken() {
    try {
      const user = this.getCurrentUser();
      if (user) {
        const token = await user.getIdToken();
        console.log('🎫 [AUTH] Got user token');
        return token;
      }

      // Fallback to stored token
      const storedToken = await AsyncStorage.getItem('auth_token');
      if (storedToken) {
        console.log('🎫 [AUTH] Using stored token');
        return storedToken;
      }

      console.log('⚠️ [AUTH] No token available');
      return null;
    } catch (error) {
      console.error('❌ [AUTH] Error getting user token:', error);
      return null;
    }
  }

  // Get stored user data from AsyncStorage (for quick access)
  async getStoredUserData() {
    try {
      const userData = await AsyncStorage.getItem('user_data');
      const parsedData = userData ? JSON.parse(userData) : null;

      if (parsedData) {
        console.log('📱 [AUTH] Retrieved stored user data:', parsedData.email);
      }

      return parsedData;
    } catch (error) {
      console.error('❌ [AUTH] Error getting stored user data:', error);
      return null;
    }
  }

  // IMPROVED: Create anonymous demo user for development
  async createDemoUser() {
    const demoUser = {
      uid: 'demo-user-' + Date.now(),
      email: 'demo@binwise.app',
      displayName: 'Demo User',
      photoURL: null,
      emailVerified: false,
      isAuthenticated: false,
      isDemoUser: true,
      createdAt: new Date().toISOString(),
    };

    try {
      await AsyncStorage.setItem('user_data', JSON.stringify(demoUser));
      console.log('👤 [AUTH] Demo user created:', demoUser.email);
      return demoUser;
    } catch (error) {
      console.error('❌ [AUTH] Error creating demo user:', error);
      return demoUser; // Return anyway for immediate use
    }
  }

  // Helper method to convert Firebase error codes to user-friendly messages
  getErrorMessage(errorCode) {
    switch (errorCode) {
      case 'auth/user-not-found':
        return 'No user found with this email address.';
      case 'auth/wrong-password':
        return 'Incorrect password.';
      case 'auth/email-already-in-use':
        return 'An account with this email already exists.';
      case 'auth/weak-password':
        return 'Password should be at least 6 characters.';
      case 'auth/invalid-email':
        return 'Invalid email address.';
      case 'auth/user-disabled':
        return 'This account has been disabled.';
      case 'auth/too-many-requests':
        return 'Too many failed login attempts. Please try again later.';
      case 'auth/network-request-failed':
        return 'Network error. Please check your internet connection.';
      case 'auth/invalid-credential':
        return 'Invalid login credentials.';
      default:
        return `Authentication error: ${errorCode || 'Unknown error'}`;
    }
  }

  // ENHANCED: Debug method with comprehensive auth state check
  async debugAuthState() {
    console.log('=== 🔐 AUTH DEBUG ===');
    console.log('Firebase currentUser:', auth.currentUser?.email || 'null');
    console.log('Service currentUser:', this.currentUser?.email || 'null');

    const storedData = await this.getStoredUserData();
    console.log('Stored user data:', storedData?.email || 'null');

    const token = await AsyncStorage.getItem('auth_token');
    console.log('Stored token:', token ? 'Present' : 'Not found');

    console.log('Is authenticated:', this.isAuthenticated());
    console.log('Auth state listeners:', this.authStateListeners.length);

    try {
      const userWithFallback = await this.getCurrentUserWithFallback();
      console.log('User with fallback:', userWithFallback.email);
    } catch (error) {
      console.log('User with fallback error:', error.message);
    }

    console.log('==================');
  }

  // NEW: Force user refresh for debugging
  async refreshUserState() {
    try {
      console.log('🔄 [AUTH] Refreshing user state...');
      const user = this.getCurrentUser();
      if (user) {
        await user.reload();
        console.log('✅ [AUTH] User state refreshed');
      }
    } catch (error) {
      console.error('❌ [AUTH] Error refreshing user state:', error);
    }
  }
}

export default new AuthService();
