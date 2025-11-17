import React, { useEffect, useRef, useState, useContext } from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Image,
  Platform,
  InteractionManager,
  Animated,
  AppState,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, useCameraDevice } from 'react-native-vision-camera';
import RNFS from 'react-native-fs';
import ImageResizer from '@bam.tech/react-native-image-resizer';
import Icon from 'react-native-vector-icons/MaterialIcons';
import LinearGradient from 'react-native-linear-gradient';
import { useTheme } from '../context/ThemeContext';
import GeminiService from '../services/geminiService';
import { DetectionContext } from '../context/DetectionContext';
import { useFocusEffect } from '@react-navigation/native';

// Inline HapticService
const HapticService = {
  light: () => console.log('Haptic: light'),
  medium: () => console.log('Haptic: medium'),
  heavy: () => console.log('Haptic: heavy'),
  selection: () => console.log('Haptic: selection'),
  success: () => console.log('Haptic: success'),
  error: () => console.log('Haptic: error'),
  soft: () => console.log('Haptic: soft'),
};

const CameraScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const { setDetection } = useContext(DetectionContext);
  const cameraRef = useRef(null);
  const appState = useRef(AppState.currentState);

  const [hasPermission, setHasPermission] = useState(false);
  const [isActive, setIsActive] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStep, setAnalysisStep] = useState('');
  const [capturedImage, setCapturedImage] = useState(null);
  const [flashMode, setFlashMode] = useState('off');
  const [scaleAnim] = useState(new Animated.Value(1));
  const [pulseAnim] = useState(new Animated.Value(1));
  const [isCameraReady, setIsCameraReady] = useState(false);

  // ✅ Use the hook to get camera device
  const device = useCameraDevice('back');

  // ✅ Handle screen focus
  useFocusEffect(
    React.useCallback(() => {
      console.log('📸 Camera screen focused');
      setIsActive(true);
      return () => {
        console.log('📸 Camera screen unfocused');
        setIsActive(false);
      };
    }, [])
  );

  // ✅ Handle app state changes
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (
        appState.current.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        console.log('📸 App came to foreground');
        setIsActive(true);
      } else if (nextAppState.match(/inactive|background/)) {
        console.log('📸 App went to background');
        setIsActive(false);
      }
      appState.current = nextAppState;
    });

    return () => {
      subscription?.remove();
    };
  }, []);

  // ✅ Pulse animation
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  // ✅ Request camera permission
  useEffect(() => {
    (async () => {
      const permission = await Camera.requestCameraPermission();
      console.log('📸 Camera permission:', permission);
      setHasPermission(permission === 'granted');

      if (permission !== 'granted') {
        Alert.alert(
          'Camera Permission Required',
          'Please enable camera access in your device settings to use this feature.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Open Settings',
              onPress: () => {
                if (Platform.OS === 'ios') {
                  Linking.openURL('app-settings:');
                } else {
                  Linking.openSettings();
                }
              },
            },
          ]
        );
      }
    })();
  }, []);

  // ✅ Handle camera ready state
  const onCameraInitialized = () => {
    console.log('✅ Camera initialized successfully');
    setIsCameraReady(true);
  };

  const onCameraError = (error) => {
    console.error('❌ Camera error:', error);
    setIsCameraReady(false);
  };

  const analyzeImageFast = async (imagePath, base64Image) => {
    try {
      setAnalysisStep('Analyzing with AI…');
      const analysisResult = await GeminiService.analyzeWasteImageFast(base64Image);

      const nonBio = ['metal', 'plastic', 'glass', 'electronic'];
      const fixed = { ...analysisResult };

      if (nonBio.includes(fixed.material_type) && fixed.biodegradable) {
        fixed.biodegradable = false;
        fixed.decomposition_time =
          fixed.material_type === 'metal'
            ? '50–200+ years'
            : fixed.material_type === 'plastic'
            ? '100–1000+ years'
            : fixed.material_type === 'glass'
            ? '1,000,000+ years'
            : 'Never decomposes naturally';
      }

      setDetection({
        ...fixed,
        detection_method: 'Fast Gemini AI',
        image_path: imagePath,
      });

      navigation.navigate('DetectionResult', {
        detectedItem: fixed,
        base64Image: base64Image,
      });

      HapticService.success();
    } catch (e) {
      console.error('❌ [FAST] Analysis error:', e);
      HapticService.error();
      Alert.alert('Analysis Error', 'Could not analyze the image. Please try again.');
    } finally {
      setIsAnalyzing(false);
      setAnalysisStep('');
      setCapturedImage(null);
    }
  };

  const capturePhoto = async () => {
    // ✅ Comprehensive validation
    if (isAnalyzing) {
      console.warn('⚠️ Already analyzing');
      return;
    }

    if (!device) {
      Alert.alert('Error', 'Camera device not available');
      return;
    }

    if (!isCameraReady) {
      Alert.alert('Please Wait', 'Camera is still initializing...');
      return;
    }

    if (!cameraRef.current) {
      console.warn('⚠️ Camera ref not ready');
      Alert.alert('Error', 'Camera not ready. Please try again.');
      return;
    }

    console.log('📸 Starting photo capture...');
    HapticService.heavy();

    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.9,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();

    setIsAnalyzing(true);
    setAnalysisStep('Capturing image...');

    try {
      // ✅ Add longer delay for camera to be fully ready
      await new Promise(resolve => setTimeout(resolve, 200));

      const photo = await cameraRef.current.takePhoto({
        qualityPrioritization: 'balanced', // Changed from 'quality'
        flash: flashMode,
        enableShutterSound: false, // Changed to false to avoid permission issues
      });

      console.log('✅ Photo captured:', photo.path);
      setAnalysisStep('Saving image...');

      // Create directory
      const docs = RNFS.DocumentDirectoryPath;
      const dir = `${docs}/waste_images`;
      
      const dirExists = await RNFS.exists(dir);
      if (!dirExists) {
        await RNFS.mkdir(dir);
        console.log('📁 Created directory:', dir);
      }

      // Save permanent copy
      const fileName = `waste_${Date.now()}.jpg`;
      const permanentPath = `${dir}/${fileName}`;

      await RNFS.copyFile(photo.path, permanentPath);
      console.log('✅ Photo saved to:', permanentPath);

      const displayPath = Platform.OS === 'android' ? `file://${permanentPath}` : permanentPath;
      setCapturedImage(displayPath);

      // Resize and analyze
      setAnalysisStep('Processing image...');

      const resized = await ImageResizer.createResizedImage(
        photo.path,
        800, // Increased from 400 for better quality
        800,
        'JPEG',
        80, // Increased quality
        0,
        undefined,
        false,
        { mode: 'contain' }
      );

      console.log('✅ Image resized:', resized.path);

      const base64Image = await RNFS.readFile(resized.path, 'base64');
      console.log('✅ Base64 created, length:', base64Image.length);

      await analyzeImageFast(displayPath, base64Image);

      // Cleanup
      setTimeout(async () => {
        try {
          const resizedExists = await RNFS.exists(resized.path);
          if (resizedExists) {
            await RNFS.unlink(resized.path);
            console.log('🧹 Cleaned up resized temp file');
          }

          if (photo.path !== permanentPath) {
            const photoExists = await RNFS.exists(photo.path);
            if (photoExists) {
              await RNFS.unlink(photo.path);
              console.log('🧹 Cleaned up original temp file');
            }
          }
        } catch (cleanupError) {
          console.warn('⚠️ Cleanup warning:', cleanupError);
        }
      }, 3000);
    } catch (e) {
      console.error('❌ [CAMERA] Capture error:', e);
      HapticService.error();

      let errorMessage = 'Failed to capture photo. Please try again.';
      
      if (e.message?.includes('closed')) {
        errorMessage = 'Camera was closed unexpectedly. Please try again.';
      } else if (e.message?.includes('capture request')) {
        errorMessage = 'Camera is busy. Please wait a moment and try again.';
      } else if (e.message?.includes('permission')) {
        errorMessage = 'Camera permission issue. Please check app settings.';
      }

      Alert.alert('Camera Error', errorMessage);
      
      setIsAnalyzing(false);
      setAnalysisStep('');
      setCapturedImage(null);
      
      // ✅ Reset camera ready state to force re-initialization
      setIsCameraReady(false);
      setTimeout(() => setIsCameraReady(true), 1000);
    }
  };

  const retakePhoto = () => {
    HapticService.medium();
    setCapturedImage(null);
    setIsAnalyzing(false);
    setAnalysisStep('');
  };

  const toggleFlash = () => {
    HapticService.selection();
    setFlashMode(cur => (cur === 'off' ? 'on' : cur === 'on' ? 'auto' : 'off'));
  };

  const styles = createStyles(theme);

  // ✅ Loading states
  if (!hasPermission) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <View style={styles.permissionIconContainer}>
            <Icon name="camera-alt" size={60} color={theme.colors.primary} />
          </View>
          <Text style={styles.permissionTitle}>Camera Access Required</Text>
          <Text style={styles.permissionText}>
            BinWise needs camera access to scan and identify waste items
          </Text>
          <TouchableOpacity
            onPress={async () => {
              const permission = await Camera.requestCameraPermission();
              setHasPermission(permission === 'granted');
            }}
            style={[styles.button, { backgroundColor: theme.colors.primary }]}
            activeOpacity={0.8}
          >
            <Text style={styles.buttonText}>Grant Permission</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (!device) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={styles.permissionText}>Initializing camera...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ✅ Calculate camera active state properly
  const shouldCameraBeActive = isActive && !capturedImage;

  return (
    <View style={styles.container}>
      {capturedImage ? (
        <View style={styles.previewContainer}>
          <Image source={{ uri: capturedImage }} style={styles.preview} resizeMode="cover" />
          {isAnalyzing && (
            <View style={styles.analysisOverlay}>
              <LinearGradient
                colors={['rgba(0,0,0,0.8)', 'rgba(0,0,0,0.6)']}
                style={styles.analysisCard}
              >
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={styles.analysisText}>{analysisStep || 'Analyzing…'}</Text>
                <Text style={styles.analysisSubtext}>AI-powered waste identification</Text>
              </LinearGradient>
            </View>
          )}
          {!isAnalyzing && (
            <View style={styles.previewControls}>
              <TouchableOpacity
                onPress={retakePhoto}
                style={[styles.retakeButton, { backgroundColor: theme.colors.primary }]}
                activeOpacity={0.8}
              >
                <Icon name="refresh" size={24} color="white" />
                <Text style={styles.buttonText}>Retake</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ) : (
        <>
          <Camera
            ref={cameraRef}
            style={styles.camera}
            device={device}
            isActive={shouldCameraBeActive}
            photo={true}
            onInitialized={onCameraInitialized}
            onError={onCameraError}
          />
          
          {/* Camera Ready Indicator */}
          {!isCameraReady && (
            <View style={styles.cameraLoadingOverlay}>
              <ActivityIndicator size="large" color="white" />
              <Text style={styles.cameraLoadingText}>Initializing camera...</Text>
            </View>
          )}

          <View style={styles.overlay}>
            <LinearGradient
              colors={['rgba(0,0,0,0.6)', 'transparent']}
              style={styles.topOverlay}
            >
              <TouchableOpacity
                onPress={() => {
                  HapticService.light();
                  navigation.goBack();
                }}
                style={styles.iconButtonWrapper}
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0.3)']}
                  style={styles.iconButton}
                >
                  <Icon name="arrow-back" size={24} color="white" />
                </LinearGradient>
              </TouchableOpacity>

              <View style={styles.headerTitleContainer}>
                <Text style={styles.title}>Scan Item</Text>
              </View>

              <TouchableOpacity
                onPress={toggleFlash}
                style={styles.iconButtonWrapper}
                activeOpacity={0.8}
                disabled={!isCameraReady}
              >
                <LinearGradient
                  colors={['rgba(0,0,0,0.5)', 'rgba(0,0,0,0.3)']}
                  style={styles.iconButton}
                >
                  <Icon
                    name={
                      flashMode === 'off'
                        ? 'flash-off'
                        : flashMode === 'on'
                        ? 'flash-on'
                        : 'flash-auto'
                    }
                    size={24}
                    color={isCameraReady ? 'white' : 'rgba(255,255,255,0.5)'}
                  />
                </LinearGradient>
              </TouchableOpacity>
            </LinearGradient>

            <View style={styles.centerOverlay}>
              <Animated.View style={[styles.scanFrame, { transform: [{ scale: pulseAnim }] }]}>
                <View style={[styles.corner, styles.cornerTL]} />
                <View style={[styles.corner, styles.cornerTR]} />
                <View style={[styles.corner, styles.cornerBL]} />
                <View style={[styles.corner, styles.cornerBR]} />
              </Animated.View>

              <LinearGradient
                colors={['rgba(0,0,0,0.7)', 'rgba(0,0,0,0.5)']}
                style={styles.instructionCard}
              >
                <Icon name="center-focus-strong" size={24} color="white" />
                <Text style={styles.instructionText}>
                  {isCameraReady ? 'Position item within frame' : 'Getting camera ready...'}
                </Text>
              </LinearGradient>
            </View>

            <LinearGradient
              colors={['transparent', 'rgba(0,0,0,0.6)']}
              style={styles.bottomOverlay}
            >
              {isAnalyzing ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color={theme.colors.primary} />
                  <Text style={styles.loadingText}>Processing…</Text>
                </View>
              ) : (
                <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
                  <TouchableOpacity
                    onPress={capturePhoto}
                    style={[
                      styles.captureButton,
                      !isCameraReady && styles.captureButtonDisabled,
                    ]}
                    activeOpacity={0.8}
                    disabled={!isCameraReady || isAnalyzing}
                  >
                    <LinearGradient
                      colors={
                        isCameraReady
                          ? [theme.colors.primary, theme.colors.secondary]
                          : ['rgba(100,100,100,0.5)', 'rgba(80,80,80,0.5)']
                      }
                      style={styles.captureButtonGradient}
                    >
                      <Icon name="camera" size={40} color="white" />
                    </LinearGradient>
                  </TouchableOpacity>
                </Animated.View>
              )}
              <Text style={styles.captureHint}>
                {isCameraReady ? 'Tap to capture' : 'Please wait...'}
              </Text>
            </LinearGradient>
          </View>
        </>
      )}
    </View>
  );
};

const createStyles = theme =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    centerContent: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 40,
    },
    camera: {
      flex: 1,
    },
    cameraLoadingOverlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(0,0,0,0.7)',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 10,
    },
    cameraLoadingText: {
      color: 'white',
      fontSize: 16,
      marginTop: 16,
      fontWeight: '600',
    },
    overlay: {
      ...StyleSheet.absoluteFillObject,
      justifyContent: 'space-between',
    },
    topOverlay: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: 60,
      paddingHorizontal: 20,
      paddingBottom: 20,
    },
    iconButtonWrapper: {
      borderRadius: 24,
    },
    iconButton: {
      width: 48,
      height: 48,
      borderRadius: 24,
      justifyContent: 'center',
      alignItems: 'center',
    },
    headerTitleContainer: {
      flex: 1,
      alignItems: 'center',
    },
    title: {
      color: 'white',
      fontSize: 20,
      fontWeight: '700',
      textShadowColor: 'rgba(0,0,0,0.75)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    centerOverlay: {
      alignItems: 'center',
      justifyContent: 'center',
      flex: 1,
    },
    scanFrame: {
      width: 280,
      height: 280,
      borderWidth: 3,
      borderRadius: 16,
      backgroundColor: 'transparent',
    },
    corner: {
      position: 'absolute',
      width: 40,
      height: 40,
      borderColor: '#FFFFFF',
    },
    cornerTL: {
      top: -3,
      left: -3,
      borderTopWidth: 6,
      borderLeftWidth: 6,
      borderTopLeftRadius: 16,
    },
    cornerTR: {
      top: -3,
      right: -3,
      borderTopWidth: 6,
      borderRightWidth: 6,
      borderTopRightRadius: 16,
    },
    cornerBL: {
      bottom: -3,
      left: -3,
      borderBottomWidth: 6,
      borderLeftWidth: 6,
      borderBottomLeftRadius: 16,
    },
    cornerBR: {
      bottom: -3,
      right: -3,
      borderBottomWidth: 6,
      borderRightWidth: 6,
      borderBottomRightRadius: 16,
    },
    instructionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: 32,
      paddingHorizontal: 24,
      paddingVertical: 16,
      borderRadius: 28,
      gap: 12,
    },
    instructionText: {
      color: 'white',
      fontSize: 16,
      fontWeight: '600',
    },
    bottomOverlay: {
      alignItems: 'center',
      paddingBottom: 60,
    },
    loadingContainer: {
      alignItems: 'center',
    },
    loadingText: {
      color: 'white',
      fontSize: 16,
      marginTop: 12,
      fontWeight: '600',
      textShadowColor: 'rgba(0,0,0,0.75)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    captureButton: {
      width: 90,
      height: 90,
      borderRadius: 45,
    },
    captureButtonDisabled: {
      opacity: 0.5,
    },
    captureButtonGradient: {
      width: '100%',
      height: '100%',
      borderRadius: 45,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 4,
      borderColor: 'rgba(255,255,255,0.5)',
    },
    captureHint: {
      color: 'white',
      fontSize: 14,
      marginTop: 16,
      fontWeight: '500',
      textShadowColor: 'rgba(0,0,0,0.75)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    previewContainer: {
      flex: 1,
      backgroundColor: '#000',
    },
    preview: {
      flex: 1,
    },
    analysisOverlay: {
      position: 'absolute',
      left: 20,
      right: 20,
      bottom: 140,
      alignItems: 'center',
    },
    analysisCard: {
      width: '100%',
      padding: 24,
      borderRadius: 16,
      alignItems: 'center',
    },
    analysisText: {
      color: 'white',
      fontSize: 18,
      fontWeight: '700',
      marginTop: 16,
      textAlign: 'center',
    },
    analysisSubtext: {
      color: 'rgba(255,255,255,0.8)',
      fontSize: 14,
      marginTop: 8,
      textAlign: 'center',
    },
    previewControls: {
      position: 'absolute',
      bottom: 60,
      left: 0,
      right: 0,
      alignItems: 'center',
    },
    retakeButton: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 32,
      paddingVertical: 16,
      borderRadius: 28,
    },
    button: {
      paddingHorizontal: 32,
      paddingVertical: 16,
      borderRadius: 12,
      marginTop: 24,
    },
    buttonText: {
      color: 'white',
      fontSize: 16,
      textAlign: 'center',
      fontWeight: '700',
      marginLeft: 8,
    },
    permissionIconContainer: {
      width: 120,
      height: 120,
      borderRadius: 60,
      backgroundColor: theme.colors.surface,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 24,
    },
    permissionTitle: {
      fontSize: 24,
      fontWeight: '700',
      marginBottom: 12,
      textAlign: 'center',
      color: theme.colors.text,
    },
    permissionText: {
      fontSize: 16,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      lineHeight: 24,
      paddingHorizontal: 20,
    },
  });

export default CameraScreen;
