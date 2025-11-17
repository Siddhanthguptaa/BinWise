import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../context/ThemeContext';
import { DetectionContext } from '../context/DetectionContext';
import AuthService from '../services/authService';
import DatabaseManager from '../database/database';
import CarbonCreditsService from '../services/CarbonCreditsService';
import DuplicateDetectionService from '../services/DuplicateDetectionService';
import SafeImage from '../components/SafeImage';

const DetectionResultScreen = ({ navigation, route }) => {
  const { theme } = useTheme();
  const { detection: detectedItemCtx } = useContext(DetectionContext);
  const detectedItem = route?.params?.scannedItem ?? detectedItemCtx;
  const readonly = route?.params?.readonly === true;

  const [isProcessing, setIsProcessing] = useState(false);
  const [showReuseSuggestions, setShowReuseSuggestions] = useState(false);

  const parseFromAnalysis = (analysisText) => {
    if (!analysisText || typeof analysisText !== 'string') return {};
    try {
      let txt = analysisText.replace(/``````/g, '').trim();
      const matches = txt.match(/\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g);
      if (!matches || matches.length === 0) return {};

      const largest = matches.reduce((a, b) => (a.length > b.length ? a : b));
      const jsonStr = largest
        .replace(/,(\s*[}\]])/g, '$1')
        .replace(/([{,]\s*)(\w+):/g, '$1"$2":')
        .replace(/'/g, '"');

      const j = JSON.parse(jsonStr);
      const hydrated = {
        environmental_impact: j.environmental_impact,
        disposal_method: j.disposal_method,
        recycling_tips: j.recycling_tips,
        decomposition_time: j.decomposition_time,
        material_type: j.material_type,
        reuse_suggestions: Array.isArray(j.reuse_suggestions) ? j.reuse_suggestions : undefined,
        recyclability_score: typeof j.recyclability_score === 'number' ? j.recyclability_score : undefined,
        biodegradable: typeof j.biodegradable === 'boolean' ? j.biodegradable : undefined,
        confidence: typeof j.confidence === 'number' ? j.confidence : undefined,
        item_name: typeof j.item_name === 'string' ? j.item_name : undefined,
      };

      return Object.fromEntries(Object.entries(hydrated).filter(([, v]) => v !== undefined));
    } catch {
      return {};
    }
  };

  const hydrated = parseFromAnalysis(
    (detectedItem && (detectedItem.full_analysis || detectedItem.gemini_analysis)) || ''
  );
  const viewItem = detectedItem ? { ...detectedItem, ...hydrated } : null;

  if (!viewItem) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <Icon name="error-outline" size={64} color={theme.colors.error} />
          <Text style={styles.errorTitle}>No Detection Data</Text>
          <Text style={styles.errorText}>
            Unable to load analysis results. Please try scanning again.
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate('Home')} style={styles.button}>
            <Text style={styles.buttonText}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const calculatePointsForChoice = async (choice) => {
    const reusabilityScore = viewItem.recyclability_score ?? 0;
    const materialType = viewItem.material_type || 'other';

    const mockScan = {
      item_name: viewItem.item_name || 'Unknown',
      material_type: materialType,
      recyclability_score: reusabilityScore,
      user_choice: choice,
    };

    const creditData = CarbonCreditsService.calculateCarbonCredits([mockScan]);
    const carbonCredits = creditData.co2Reduced / 1000;
    const waterCredits = creditData.waterSaved / 100;

    const user = AuthService.getCurrentUser();
    const base64Image = route?.params?.base64Image || '';

    console.log('═══════════════════════════════════════');
    console.log('🔍 [CALCULATE] Starting point calculation');
    console.log('   User:', user?.uid?.substring(0, 8));
    console.log('   Item:', viewItem.item_name);
    console.log('   Material:', materialType);
    console.log('   Has base64:', !!base64Image);

    let duplicateCheck = { isDuplicate: false };
    if (base64Image && user) {
      try {
        duplicateCheck = await DuplicateDetectionService.checkDuplicate(
          user.uid,
          base64Image,
          {
            item_name: viewItem.item_name,
            material_type: materialType,
            recyclability_score: reusabilityScore,
          }
        );
        console.log('✅ [CALCULATE] Duplicate check complete:', duplicateCheck.isDuplicate);
      } catch (err) {
        console.warn('⚠️ [CALCULATE] Duplicate check failed:', err);
        duplicateCheck = { isDuplicate: false };
      }
    } else {
      console.log('⚠️ [CALCULATE] Skipping duplicate check - missing data');
    }

    const pointResult = CarbonCreditsService.calculatePoints(
      choice,
      reusabilityScore,
      carbonCredits,
      waterCredits,
      duplicateCheck.isDuplicate
    );

    console.log('✅ [CALCULATE] Points calculated:', pointResult.points);
    console.log('═══════════════════════════════════════');

    return {
      ...pointResult,
      carbonCredits: pointResult.carbonCredits || 0,
      waterCredits: pointResult.waterCredits || 0,
      isDuplicate: duplicateCheck.isDuplicate,
      ageMinutes: duplicateCheck.ageMinutes,
    };
  };

  const handleUserChoice = async (choice) => {
    if (readonly || isProcessing) return;
    setIsProcessing(true);

    try {
      let user = AuthService.getCurrentUser();
      if (!user) {
        Alert.alert('Login Required', 'Please login to save your scans.');
        setIsProcessing(false);
        return;
      }

      console.log('\n═══════════════════════════════════════');
      console.log('🎯 [HANDLER] User choice:', choice);

      // STEP 1: Calculate points and check duplicate
      const pointData = await calculatePointsForChoice(choice);
      console.log('📊 [HANDLER] Point data received:', {
        points: pointData.points,
        isDuplicate: pointData.isDuplicate,
      });

      // STEP 2: Initialize database
      try {
        await DatabaseManager.initDatabase();
      } catch {
        Alert.alert('Database Error', 'Failed to initialize database');
        setIsProcessing(false);
        return;
      }

      // STEP 3: Ensure user exists
      try {
        let localUser = await DatabaseManager.getUser(user.uid);
        if (!localUser) {
          await DatabaseManager.createUser(user.uid, user.email, user.displayName || 'User');
        }
      } catch {
        Alert.alert('User Error', 'Failed to create user record');
        setIsProcessing(false);
        return;
      }

      // STEP 4: Save to database and handle registration
      try {
        // Always update score (even if 0 for duplicates)
        await DatabaseManager.updateUserScore(user.uid, pointData.points);
        console.log('💾 [HANDLER] Score updated:', pointData.points);

        // Save scan to database
        const scanData = {
          item_name: viewItem.item_name ?? viewItem.name ?? 'Unknown Item',
          biodegradable: viewItem.biodegradable ?? false,
          recyclability_score: viewItem.recyclability_score ?? 0,
          material_type: viewItem.material_type || 'other',
          user_choice: choice,
          score_change: pointData.points,
          confidence: viewItem.confidence ?? 0,
          gemini_analysis: viewItem.full_analysis ?? viewItem.gemini_analysis ?? '',
          reuse_suggestions: viewItem.reuse_suggestions || [],
          image_path: viewItem.image_path ?? '',
          carbon_credits_earned: pointData.carbonCredits,
          water_saved: pointData.waterCredits * 100,
          co2_reduced: pointData.carbonCredits * 1000,
        };

        await DatabaseManager.saveScanResult(user.uid, scanData);
        console.log('💾 [HANDLER] Scan saved to database');

        // ✅ CRITICAL: ONLY register if NOT duplicate
        if (pointData.isDuplicate) {
          console.log('⛔ [HANDLER] DUPLICATE DETECTED - NOT REGISTERING');
        } else {
          const base64Image = route?.params?.base64Image;
          if (base64Image) {
            try {
              await DuplicateDetectionService.registerScan(
                user.uid,
                base64Image,
                {
                  item_name: viewItem.item_name,
                  material_type: viewItem.material_type,
                  recyclability_score: viewItem.recyclability_score,
                }
              );
              console.log('✅ [HANDLER] SCAN REGISTERED (unique scan)');
            } catch (err) {
              console.warn('⚠️ [HANDLER] registerScan failed:', err);
              // We intentionally do not block user flow on registration failure.
              // The scan and score were already saved to DB.
            }
          } else {
            console.log('⚠️ [HANDLER] No base64Image - cannot register');
          }
        }

      } catch (dbError) {
        console.error('❌ [HANDLER] Database error:', dbError);
        Alert.alert('Warning', 'Your choice was recorded but may not be saved permanently.');
      }

      console.log('═══════════════════════════════════════\n');

      // STEP 5: Show result to user
      if (choice === 'recycle' && !pointData.isDuplicate) {
        setShowReuseSuggestions(true);
      } else {
        showResultMessage(choice, pointData);
      }

    } catch (error) {
      console.error('❌ [HANDLER] Critical error:', error);
      Alert.alert('Error', 'Something went wrong. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const showResultMessage = (choice, pointData) => {
    let title = '';
    let message = '';

    if (pointData.isDuplicate) {
      title = '⚠️ Duplicate Scan Detected';
      message = `You scanned this item ${pointData.ageMinutes} minute(s) ago.\n\nNo points awarded for duplicate scans. Please wait before scanning the same item again.`;
    } else if (choice === 'throw') {
      if (pointData.reason === 'proper_disposal') {
        title = 'Good Choice!';
        message = `You gained ${pointData.points} point for properly disposing this item with limited reuse options.`;
      } else {
        title = 'Consider Reusing Next Time!';
        message = `You lost ${Math.abs(pointData.points).toFixed(2)} points for throwing away a reusable item.\n\nThis item could have saved ${pointData.carbonCredits?.toFixed(2) || 0} kg CO₂ and ${Math.round((pointData.waterCredits || 0) * 100)} L water.`;
      }
    } else if (choice === 'recycle') {
      if (pointData.reason === 'creative_reuse') {
        title = '🌟 Amazing Effort!';
        message = `You gained ${pointData.points} points for creatively reusing this challenging item!\n\n(Base: ${(pointData.carbonCredits + pointData.waterCredits).toFixed(2)} + Bonus: ${pointData.bonus})`;
      } else {
        title = 'Excellent Choice!';
        message = `You gained ${pointData.points.toFixed(2)} points for reusing!\n\nEnvironmental Impact:\n• ${pointData.carbonCredits?.toFixed(2) || 0} carbon credits\n• ${Math.round((pointData.waterCredits || 0) * 100)} liters water saved`;
      }
    }

    Alert.alert(title, message, [
      {
        text: 'Continue',
        onPress: () => {
          navigation.goBack();
          setTimeout(() => {
            navigation.getParent()?.navigate('Home');
          }, 100);
        },
      },
    ]);
  };

  const styles = createStyles(theme);
  const safeText = (v, fallback) => {
    const s = (v ?? '').toString().trim();
    return s.length ? s : fallback;
  };

  const material = viewItem.material_type ? viewItem.material_type.toUpperCase() : 'UNKNOWN';

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Icon name="arrow-back" size={24} color={theme.colors.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Analysis Result</Text>
          <View style={styles.placeholder} />
        </View>

        {viewItem.image_path ? (
          <View style={styles.imageContainer}>
            <SafeImage source={{ uri: viewItem.image_path }} style={styles.detectedImage} />
            {viewItem.confidence ? (
              <View style={styles.confidenceBadge}>
                <Text style={styles.confidenceText}>
                  {Math.round((viewItem.confidence ?? 0) * 100)}% confident
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.resultCard}>
          <View style={styles.itemHeader}>
            <Icon name="eco" size={40} color={theme.colors.primary} />
            <View style={styles.itemInfo}>
              <Text style={styles.itemName}>
                {safeText(viewItem.item_name ?? viewItem.name, 'Unknown Item')}
              </Text>
              <Text style={styles.materialType}>{material + ' WASTE'}</Text>
            </View>
          </View>

          <View
            style={[
              styles.wasteTypeCard,
              {
                backgroundColor: viewItem.biodegradable
                  ? theme.colors.success + '20'
                  : theme.colors.warning + '20',
              },
            ]}
          >
            <Icon
              name={viewItem.biodegradable ? 'spa' : 'warning'}
              size={24}
              color={viewItem.biodegradable ? theme.colors.success : theme.colors.warning}
            />
            <View style={styles.wasteTypeInfo}>
              <Text style={styles.wasteTypeText}>
                {viewItem.biodegradable ? 'Biodegradable' : 'Non-biodegradable'}
              </Text>
              <Text style={styles.decompositionText}>
                {safeText(viewItem.decomposition_time, 'Unknown decomposition time')}
              </Text>
            </View>
          </View>

          <View style={styles.recyclabilityContainer}>
            <Text style={styles.recyclabilityLabel}>
              Reusability Score: {viewItem.recyclability_score ?? 0}/10
            </Text>
            <View style={styles.progressBarContainer}>
              <View
                style={[
                  styles.progressBar,
                  {
                    width: `${((viewItem.recyclability_score ?? 0) / 10) * 100}%`,
                    backgroundColor:
                      (viewItem.recyclability_score ?? 0) >= 8
                        ? theme.colors.success
                        : (viewItem.recyclability_score ?? 0) >= 5
                        ? theme.colors.warning
                        : theme.colors.error,
                  },
                ]}
              />
            </View>
          </View>

          <View style={styles.infoSection}>
            <Text style={styles.infoTitle}>Environmental Impact</Text>
            <Text style={styles.infoText}>
              {safeText(viewItem.environmental_impact, 'No information available')}
            </Text>
          </View>

          <View style={styles.infoSection}>
            <Text style={styles.infoTitle}>Proper Disposal</Text>
            <Text style={styles.infoText}>
              {safeText(viewItem.disposal_method, 'No disposal info available')}
            </Text>
          </View>

          <View style={styles.infoSection}>
            <Text style={styles.infoTitle}>Recycling Tips</Text>
            <Text style={styles.infoText}>
              {safeText(viewItem.recycling_tips, 'No tips available')}
            </Text>
          </View>
        </View>

        {!readonly && (
          <View style={styles.actionsContainer}>
            <Text style={styles.actionTitle}>What would you like to do?</Text>
            <View style={styles.buttonContainer}>
              <TouchableOpacity
                style={[styles.actionButton, styles.throwButton]}
                onPress={() => handleUserChoice('throw')}
                disabled={isProcessing}
              >
                <Icon name="delete" size={24} color={theme.colors.text} />
                <Text style={styles.throwButtonText}>Dispose</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionButton, styles.recycleButton]}
                onPress={() => handleUserChoice('recycle')}
                disabled={isProcessing}
              >
                <Icon name="autorenew" size={24} color="white" />
                <Text style={styles.recycleButtonText}>Reuse</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>

      <Modal
        visible={showReuseSuggestions}
        transparent
        animationType="fade"
        onRequestClose={() => setShowReuseSuggestions(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.colors.card }]}>
            <Text style={styles.modalTitle}>🌟 Creative Reuse Ideas!</Text>
            <ScrollView style={styles.suggestionsContainer}>
              {Array.isArray(viewItem.reuse_suggestions) &&
                viewItem.reuse_suggestions.map((suggestion, index) => (
                  <View key={index} style={styles.suggestionItem}>
                    <Icon name="lightbulb-outline" size={20} color={theme.colors.primary} />
                    <Text style={styles.suggestionText}>
                      {suggestion ? String(suggestion) : 'No suggestion available'}
                    </Text>
                  </View>
                ))}
            </ScrollView>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: theme.colors.primary }]}
                onPress={() => {
                  setShowReuseSuggestions(false);
                  Alert.alert('Great!', 'Thanks for choosing to reuse.', [
                    {
                      text: 'OK',
                      onPress: () => {
                        navigation.goBack();
                        setTimeout(() => {
                          navigation.getParent()?.navigate('Home');
                        }, 100);
                      },
                    },
                  ]);
                }}
              >
                <Text style={styles.modalButtonText}>Great Ideas!</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const createStyles = theme =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    scrollView: { flex: 1 },
    centerContent: { justifyContent: 'center', alignItems: 'center', padding: 20 },
    errorTitle: {
      fontSize: 20,
      fontWeight: 'bold',
      color: theme.colors.text,
      marginTop: 20,
      marginBottom: 10,
    },
    errorText: {
      fontSize: 16,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginBottom: 30,
      lineHeight: 22,
    },
    button: {
      backgroundColor: theme.colors.primary,
      paddingHorizontal: 30,
      paddingVertical: 15,
      borderRadius: 25,
    },
    buttonText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 20,
    },
    backButton: { padding: 8 },
    headerTitle: { fontSize: 20, fontWeight: 'bold', color: theme.colors.text },
    placeholder: { width: 40 },
    imageContainer: {
      marginHorizontal: 20,
      marginBottom: 20,
      borderRadius: 15,
      overflow: 'hidden',
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 3.84,
      position: 'relative',
    },
    detectedImage: { width: '100%', height: 200 },
    confidenceBadge: {
      position: 'absolute',
      top: 10,
      right: 10,
      backgroundColor: theme.colors.primary,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 15,
    },
    confidenceText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
    resultCard: {
      backgroundColor: theme.colors.card,
      marginHorizontal: 20,
      marginBottom: 20,
      borderRadius: 15,
      padding: 20,
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 3.84,
    },
    itemHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
    itemInfo: { marginLeft: 15, flex: 1 },
    itemName: { fontSize: 24, fontWeight: 'bold', color: theme.colors.text },
    materialType: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      marginTop: 5,
      fontWeight: '600',
    },
    wasteTypeCard: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 20,
      padding: 15,
      borderRadius: 10,
    },
    wasteTypeInfo: { marginLeft: 15, flex: 1 },
    wasteTypeText: { fontSize: 16, fontWeight: '600', color: theme.colors.text },
    decompositionText: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
    recyclabilityContainer: { marginBottom: 20 },
    recyclabilityLabel: { fontSize: 16, fontWeight: '600', color: theme.colors.text, marginBottom: 10 },
    progressBarContainer: { height: 10, backgroundColor: theme.colors.border, borderRadius: 5 },
    progressBar: { height: '100%', borderRadius: 5 },
    infoSection: { marginBottom: 15 },
    infoTitle: { fontSize: 16, fontWeight: '600', color: theme.colors.text, marginBottom: 5 },
    infoText: { fontSize: 14, color: theme.colors.textSecondary, lineHeight: 20 },
    actionsContainer: { paddingHorizontal: 20, paddingBottom: 30 },
    actionTitle: { fontSize: 18, fontWeight: 'bold', textAlign: 'center', marginBottom: 20, color: theme.colors.text },
    buttonContainer: { flexDirection: 'row', justifyContent: 'space-between' },
    actionButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 15,
      paddingHorizontal: 20,
      borderRadius: 25,
      marginHorizontal: 10,
    },
    throwButton: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
    recycleButton: { backgroundColor: theme.colors.primary },
    throwButtonText: { marginLeft: 8, fontSize: 16, fontWeight: '600' },
    recycleButtonText: { marginLeft: 8, fontSize: 16, fontWeight: '600', color: 'white' },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
    modalContent: { width: '85%', maxHeight: '70%', borderRadius: 20, padding: 20 },
    modalTitle: { fontSize: 24, fontWeight: 'bold', textAlign: 'center', marginBottom: 20, color: theme.colors.text },
    suggestionsContainer: { maxHeight: 300 },
    suggestionItem: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginBottom: 15,
      padding: 10,
      backgroundColor: theme.colors.surface,
      borderRadius: 10,
    },
    suggestionText: { marginLeft: 10, flex: 1, fontSize: 14, color: theme.colors.text, lineHeight: 20 },
    modalActions: { marginTop: 20, alignItems: 'center' },
    modalButton: { paddingHorizontal: 30, paddingVertical: 12, borderRadius: 25 },
    modalButtonText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
  });

export default DetectionResultScreen;
