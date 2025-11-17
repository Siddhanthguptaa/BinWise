import React, { useState, useEffect } from 'react';

import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  Alert,
  ScrollView,
  Modal,
  TextInput,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import Icon from 'react-native-vector-icons/MaterialIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../context/ThemeContext';
import AuthService from '../services/authService';
import DatabaseManager from '../database/database';
import GeminiService from '../services/geminiService';
import { OPENROUTER_API_KEY } from '@env';

const ProfileScreen = ({ navigation }) => {
  const { theme, toggleTheme, isDarkMode } = useTheme();
  const [userData, setUserData] = useState(null);
  const [stats, setStats] = useState({
    totalScans: 0,
    recycledItems: 0,
    score: 0,
    avgRecyclabilityScore: 0,
    totalPointsEarned: 0,
  });
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');

  // Chatbot state
  const [showChatModal, setShowChatModal] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 1,
      text: "Hi! I'm BinWise Assistant. Ask me about recycling, composting, waste disposal, or your environmental impact!",
      isBot: true,
      timestamp: new Date(),
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  useEffect(() => {
    loadUserData();
    const unsubscribe = navigation.addListener('focus', loadUserData);
    return unsubscribe;
  }, [navigation]);

  const loadUserData = async () => {
    try {
      const user = AuthService.getCurrentUser();
      if (user) {
        const userData = await DatabaseManager.getUser(user.uid,1000);
        const scans = await DatabaseManager.getUserScans(user.uid,1000);

        const totalPointsEarned = scans.reduce(
          (sum, scan) => sum + Math.max(0, scan.score_change),
          0,
        );

        const avgRecyclability =
          scans.length > 0
            ? scans.reduce((sum, scan) => sum + scan.recyclability_score, 0) /
              scans.length
            : 0;

        setUserData(userData);
        setStats({
          totalScans: scans.length,
          recycledItems: scans.filter(scan => scan.user_choice === 'recycle')
            .length,
          score: Math.round(userData?.score || 0) ,
          avgRecyclabilityScore: Math.round(avgRecyclability * 10) / 10,
          totalPointsEarned,
        });
        setEditName(userData?.display_name || user.displayName || '');
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  };

  const handleSignOut = async () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          try {
            console.log('🚪 [PROFILE] Starting smart sign out process...');

            const theme = await AsyncStorage.getItem('theme');
            const language = await AsyncStorage.getItem('language');
            const onboardingCompleted = await AsyncStorage.getItem(
              'onboardingCompleted',
            );
            const appPreferences = await AsyncStorage.getItem('appPreferences');

            const result = await AuthService.logout();

            if (result.success) {
              if (theme) await AsyncStorage.setItem('theme', theme);
              if (language) await AsyncStorage.setItem('language', language);
              if (onboardingCompleted)
                await AsyncStorage.setItem(
                  'onboardingCompleted',
                  onboardingCompleted,
                );
              if (appPreferences)
                await AsyncStorage.setItem('appPreferences', appPreferences);

              console.log(
                '✅ [PROFILE] Smart sign out successful - preferences preserved',
              );
            } else {
              console.error('❌ [PROFILE] Sign out failed:', result.error);
              Alert.alert('Error', result.error || 'Failed to sign out');
            }
          } catch (error) {
            console.error('❌ [PROFILE] Sign out exception:', error);
            Alert.alert(
              'Error',
              'An unexpected error occurred during sign out',
            );
          }
        },
      },
    ]);
  };

  const handleUpdateProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('Error', 'Please enter a valid name');
      return;
    }

    try {
      const result = await AuthService.updateProfile(editName.trim());
      if (result.success) {
        setShowEditModal(false);
        loadUserData();
        Alert.alert('Success', 'Profile updated successfully');
      } else {
        Alert.alert('Error', result.error);
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to update profile');
    }
  };

  const sendMessage = async () => {
    if (!chatInput.trim() || sendingMessage) return;

    const userMessage = {
      id: Date.now(),
      text: chatInput.trim(),
      isBot: false,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    const currentInput = chatInput.trim();
    setChatInput('');
    setSendingMessage(true);

    try {
      const conversationHistory = messages
        .slice(-6)
        .map(msg => `${msg.isBot ? 'Assistant' : 'User'}: ${msg.text}`)
        .join('\n');

      const prompt = `You are BinWise Assistant, a helpful waste management and carbon footprint expert.

User's Current Stats:
- Environmental Points: ${stats.score}
- Total Items Scanned: ${stats.totalScans}
- Items Recycled: ${stats.recycledItems}
- Points Earned: ${stats.totalPointsEarned}
- Avg Recyclability Score: ${stats.avgRecyclabilityScore}

Previous conversation:
${conversationHistory}

Current question: ${currentInput}

Provide a helpful, accurate response about waste management, recycling, composting, environmental impact, or sustainability topics. Reference their stats when relevant. Keep responses concise and under 100 words.

Answer:`;

      const response = await fetch(
        `'https://openrouter.ai/api/v1/chat/completions'?key=${GeminiService.apiKey}`,
        {
         method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
  },
  body: JSON.stringify({
    model: "gpt-4o-mini",
    messages: [
      { role: "user", content: prompt }
    ],
    temperature: 0.7,
    max_tokens: 512,
    top_p: 0.9,
    n: 1,
  }),
});
       

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ [CHAT] API Error Response:', errorText);
        throw new Error(`request failed with status ${response.status}`);
      }

      const data = await response.json();
      console.log('🤖 Response:', JSON.stringify(data, null, 2));

      if (!data.candidates || data.candidates.length === 0) {
        throw new Error('No candidates returned from API');
      }

      const candidate = data.candidates[0];

      if (candidate.finishReason === 'MAX_TOKENS') {
        throw new Error('Response was cut off. Please rephrase your question to be more specific.');
      }

      if (!candidate.content?.parts || candidate.content.parts.length === 0) {
        console.error('❌ [CHAT] No parts in response:', data);
        throw new Error('Invalid response structure from API');
      }

      const botResponse = candidate.content.parts[0]?.text;

      if (!botResponse || botResponse.trim() === '') {
        console.error('❌ [CHAT] Empty text in response:', data);
        throw new Error('Empty response from API');
      }

      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        text: botResponse.trim(),
        isBot: true,
        timestamp: new Date(),
      }]);

    } catch (error) {
      console.error('❌ [CHAT] Error:', error);

      let userFriendlyMessage = 'Sorry, I encountered an error. Please try again.';

      if (error.message.includes('API request failed')) {
        userFriendlyMessage = 'Unable to reach the AI service. Check your internet connection.';
      } else if (error.message.includes('cut off') || error.message.includes('MAX_TOKENS')) {
        userFriendlyMessage = 'My response was too long. Could you ask a more specific question?';
      } else if (error.message.includes('No candidates') || error.message.includes('Invalid response')) {
        userFriendlyMessage = 'The AI returned an unexpected response. Please try rephrasing.';
      }

      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        text: userFriendlyMessage,
        isBot: true,
        timestamp: new Date(),
      }]);
    } finally {
      setSendingMessage(false);
    }
  };

  const renderChatMessage = ({ item }) => (
    <View style={[styles.messageContainer, item.isBot ? styles.botMessage : styles.userMessage]}>
      <Text style={[styles.messageText, { color: item.isBot ? theme.colors.text : 'white' }]}>
        {item.text}
      </Text>
      <Text style={styles.messageTime}>
        {item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </Text>
    </View>
  );

  const getEnvironmentalLevel = score => {
    if (score >= 100)
      return {
        level: 'Eco Champion',
        color: theme.colors.success,
        icon: 'forest',
        description: 'Outstanding environmental steward!',
      };
    if (score >= 50)
      return {
        level: 'Eco Warrior',
        color: theme.colors.primary,
        icon: 'park',
        description: 'Making a real difference!',
      };
    if (score >= 20)
      return {
        level: 'Eco Friend',
        color: theme.colors.warning,
        icon: 'park',
        description: 'On the right track!',
      };
    return {
      level: 'Eco Starter',
      color: theme.colors.info,
      icon: 'wb-sunny',
      description: 'Just getting started!',
    };
  };

  const getAchievements = () => {
    const achievements = [];

    if (stats.totalScans >= 1)
      achievements.push({
        icon: '📱',
        title: 'First Scan',
        desc: 'Scanned your first item',
      });

    if (stats.totalScans >= 10)
      achievements.push({
        icon: '📊',
        title: 'Scanner',
        desc: 'Scanned 10 items',
      });

    if (stats.totalScans >= 50)
      achievements.push({
        icon: '🎯',
        title: 'Expert Scanner',
        desc: 'Scanned 50 items',
      });

    if (stats.recycledItems >= 5)
      achievements.push({
        icon: '♻️',
        title: 'Recycler',
        desc: 'Recycled 5 items',
      });

    if (stats.recycledItems >= 25)
      achievements.push({
        icon: '🌿',
        title: 'Green Hero',
        desc: 'Recycled 25 items',
      });

    if (stats.score >= 50)
      achievements.push({
        icon: '🏆',
        title: 'Point Collector',
        desc: 'Earned 50 points',
      });

    if (stats.score >= 100)
      achievements.push({
        icon: '👑',
        title: 'Eco Champion',
        desc: 'Reached 100 points',
      });

    if (stats.avgRecyclabilityScore >= 7)
      achievements.push({
        icon: '⭐',
        title: 'Quality Finder',
        desc: 'High avg recyclability',
      });

    return achievements;
  };

  const currentLevel = getEnvironmentalLevel(stats.score);
  const achievements = getAchievements();
  const styles = createStyles(theme);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Profile</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.themeButton}
              onPress={toggleTheme}
            >
              <Icon
                name={isDarkMode ? 'light-mode' : 'dark-mode'}
                size={24}
                color={theme.colors.text}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.signOutButton}
              onPress={handleSignOut}
            >
              <Icon name="logout" size={24} color={theme.colors.error} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.avatarContainer}>
            <Icon name="account-circle" size={80} color={theme.colors.primary} />
            <TouchableOpacity
              style={styles.editButton}
              onPress={() => setShowEditModal(true)}
            >
              <Icon name="edit" size={16} color="white" />
            </TouchableOpacity>
          </View>
          <Text style={styles.userName}>
            {userData?.display_name ||
              AuthService.getCurrentUser()?.displayName ||
              'Eco User'}
          </Text>
          <Text style={styles.userEmail}>
            {AuthService.getCurrentUser()?.email}
          </Text>
          <View style={[styles.levelBadge, { backgroundColor: currentLevel.color }]}>
            <Icon name={currentLevel.icon} size={20} color="white" />
            <Text style={styles.levelText}>{currentLevel.level}</Text>
          </View>
          <Text style={styles.levelDescription}>{currentLevel.description}</Text>
        </View>

        {/* Score Card */}
        <View style={[styles.scoreCard, { backgroundColor: currentLevel.color }]}>
          <View style={styles.scoreContent}>
            <View style={styles.scoreMain}>
              <Text style={styles.scoreValue}>{stats.score}</Text>
              <Text style={styles.scoreLabel}>Environmental Points</Text>
            </View>
            <View style={styles.scoreProgress}>
              <Text style={styles.progressText}>
                Next level:{' '}
                {currentLevel.level === 'Eco Starter'
                  ? '20'
                  : currentLevel.level === 'Eco Friend'
                  ? '50'
                  : currentLevel.level === 'Eco Warrior'
                  ? '100'
                  : '∞'}{' '}
                pts
              </Text>
            </View>
          </View>
        </View>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Icon name="qr-code-scanner" size={32} color={theme.colors.primary} />
            <Text style={styles.statNumber}>{stats.totalScans}</Text>
            <Text style={styles.statLabel}>Items Scanned</Text>
          </View>
          <View style={styles.statCard}>
            <Icon name="autorenew" size={32} color={theme.colors.success} />
            <Text style={styles.statNumber}>{stats.recycledItems}</Text>
            <Text style={styles.statLabel}>Items Recycled</Text>
          </View>
          <View style={styles.statCard}>
            <Icon name="stars" size={32} color={theme.colors.warning} />
            <Text style={styles.statNumber}>{stats.totalPointsEarned}</Text>
            <Text style={styles.statLabel}>Points Earned</Text>
          </View>
          <View style={styles.statCard}>
            <Icon name="trending-up" size={32} color={theme.colors.info} />
            <Text style={styles.statNumber}>
              {stats.totalScans > 0
                ? Math.round((stats.recycledItems / stats.totalScans) * 100)
                : 0}
              %
            </Text>
            <Text style={styles.statLabel}>Recycle Rate</Text>
          </View>
        </View>

        {/* Achievements */}
        <View style={styles.achievementsSection}>
          <Text style={styles.sectionTitle}>
            🏆 Achievements ({achievements.length})
          </Text>
          {achievements.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingRight: 15 }}
            >
              {achievements.map((achievement, index) => (
                <View key={index} style={styles.achievementCard}>
                  <Text style={styles.achievementIcon}>{achievement.icon}</Text>
                  <Text style={styles.achievementTitle}>{achievement.title}</Text>
                  <Text style={styles.achievementDesc}>{achievement.desc}</Text>
                </View>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.emptyAchievements}>
              <Icon name="emoji-events" size={48} color={theme.colors.textSecondary} />
              <Text style={styles.emptyText}>
                Start scanning to unlock achievements!
              </Text>
            </View>
          )}
        </View>

        {/* Environmental Impact Summary */}
        <View style={styles.impactSection}>
          <Text style={styles.sectionTitle}>🌍 Environmental Impact</Text>
          <View style={styles.impactCard}>
            <View style={styles.milestonesRow}>
              <View style={styles.milestoneCard}>
                <Icon name="autorenew" size={24} color={theme.colors.success} />
                <Text style={styles.milestoneLabel}>Items Reused</Text>
                <Text style={styles.milestoneValue}>{stats.recycledItems}</Text>
              </View>
              <View style={styles.milestoneCard}>
                <Icon name="delete" size={24} color={theme.colors.error} />
                <Text style={styles.milestoneLabel}>Items Disposed</Text>
                <Text style={styles.milestoneValue}>
                  {stats.totalScans - stats.recycledItems}
                </Text>
              </View>
            </View>
            <View style={styles.milestonesRow}>
              <View style={styles.milestoneCard}>
                <Icon name="percent" size={24} color={theme.colors.primary} />
                <Text style={styles.milestoneLabel}>Reuse Rate</Text>
                <Text style={styles.milestoneValue}>
                  {stats.totalScans > 0
                    ? Math.round((stats.recycledItems / stats.totalScans) * 100)
                    : 0}
                  %
                </Text>
              </View>
              <View style={styles.milestoneCard}>
                <Icon name="emoji-events" size={24} color={theme.colors.warning} />
                <Text style={styles.milestoneLabel}>Achievements</Text>
                <Text style={styles.milestoneValue}>{achievements.length}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.impactButton}
              onPress={() => navigation.navigate('MainTabs', { screen: 'Impact Hub' })}
            >
              <Icon name="insights" size={20} color={theme.colors.primary} />
              <Text style={styles.impactButtonText}>View Detailed Impact</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.actionsSection}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => navigation.navigate('MainTabs', { screen: 'History' })}
          >
            <Icon name="history" size={24} color={theme.colors.primary} />
            <Text style={styles.actionText}>View Scan History</Text>
            <Icon name="chevron-right" size={24} color={theme.colors.textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => setShowChatModal(true)}
          >
            <Icon name="chat" size={24} color={theme.colors.success} />
            <Text style={styles.actionText}>BinWise Assistant</Text>
            <Icon name="chevron-right" size={24} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal visible={showEditModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.colors.card }]}>
            <Text style={styles.modalTitle}>Edit Profile</Text>
            <View style={styles.inputContainer}>
              <Icon name="person" size={20} color={theme.colors.textSecondary} />
              <TextInput
                style={[styles.input, { color: theme.colors.text }]}
                value={editName}
                onChangeText={setEditName}
                placeholder="Enter your name"
                placeholderTextColor={theme.colors.textSecondary}
              />
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => setShowEditModal(false)}
              >
                <Text style={[styles.modalButtonText, { color: theme.colors.text }]}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, { backgroundColor: theme.colors.primary }]}
                onPress={handleUpdateProfile}
              >
                <Text style={styles.modalButtonText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Chatbot Modal */}
      <Modal visible={showChatModal} animationType="slide">
        <SafeAreaView style={[styles.chatModalContent, { backgroundColor: theme.colors.background }]}>
          <View style={styles.chatHeader}>
            <Text style={styles.chatTitle}>🤖 BinWise Assistant</Text>
            <TouchableOpacity onPress={() => setShowChatModal(false)}>
              <Icon name="close" size={24} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
          <FlatList
            data={messages}
            keyExtractor={item => item.id.toString()}
            renderItem={renderChatMessage}
            style={styles.chatMessages}
            contentContainerStyle={styles.chatMessagesContainer}
            showsVerticalScrollIndicator={false}
          />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.chatInputContainer}
          >
            <TextInput
              style={[styles.chatInput, { color: theme.colors.text }]}
              value={chatInput}
              onChangeText={setChatInput}
              placeholder="Ask about waste management..."
              placeholderTextColor={theme.colors.textSecondary}
              multiline
            />
            {sendingMessage ? (
              <View style={[styles.sendButton, { backgroundColor: theme.colors.primary }]}>
                <ActivityIndicator size="small" color="white" />
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.sendButton, { backgroundColor: theme.colors.primary }]}
                onPress={sendMessage}
              >
                <Icon name="send" size={20} color="white" />
              </TouchableOpacity>
            )}
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const createStyles = theme =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 20,
    },
    headerTitle: {
      fontSize: 24,
      fontWeight: 'bold',
      color: theme.colors.text,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    themeButton: {
      padding: 8,
      marginRight: 10,
    },
    signOutButton: {
      padding: 8,
    },
    profileCard: {
      backgroundColor: theme.colors.card,
      marginHorizontal: 20,
      marginBottom: 20,
      borderRadius: 20,
      padding: 30,
      alignItems: 'center',
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 3.84,
    },
    avatarContainer: {
      position: 'relative',
      marginBottom: 15,
    },
    editButton: {
      position: 'absolute',
      bottom: 5,
      right: 5,
      backgroundColor: theme.colors.primary,
      borderRadius: 12,
      padding: 6,
    },
    userName: {
      fontSize: 24,
      fontWeight: 'bold',
      color: theme.colors.text,
      marginBottom: 5,
    },
    userEmail: {
      fontSize: 16,
      color: theme.colors.textSecondary,
      marginBottom: 15,
    },
    levelBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      marginBottom: 8,
    },
    levelText: {
      color: 'white',
      fontWeight: 'bold',
      fontSize: 16,
      marginLeft: 8,
    },
    levelDescription: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    scoreCard: {
      marginHorizontal: 20,
      marginBottom: 20,
      borderRadius: 20,
      padding: 25,
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 3.84,
    },
    scoreContent: {
      alignItems: 'center',
    },
    scoreMain: {
      alignItems: 'center',
      marginBottom: 15,
    },
    scoreValue: {
      fontSize: 48,
      fontWeight: 'bold',
      color: 'white',
    },
    scoreLabel: {
      fontSize: 16,
      color: 'rgba(255,255,255,0.9)',
    },
    scoreProgress: {
      width: '100%',
    },
    progressText: {
      fontSize: 14,
      color: 'rgba(255,255,255,0.8)',
      marginBottom: 8,
      textAlign: 'center',
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      paddingHorizontal: 10,
      marginBottom: 20,
    },
    statCard: {
      backgroundColor: theme.colors.card,
      width: '45%',
      margin: 10,
      padding: 20,
      borderRadius: 15,
      alignItems: 'center',
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    statNumber: {
      fontSize: 24,
      fontWeight: 'bold',
      color: theme.colors.text,
      marginTop: 10,
      marginBottom: 5,
    },
    statLabel: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    achievementsSection: {
      marginBottom: 20,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: theme.colors.text,
      marginHorizontal: 20,
      marginBottom: 15,
    },
    achievementCard: {
      backgroundColor: theme.colors.card,
      padding: 15,
      borderRadius: 12,
      marginLeft: 20,
      marginRight: 5,
      width: 120,
      alignItems: 'center',
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    achievementIcon: {
      fontSize: 24,
      marginBottom: 8,
    },
    achievementTitle: {
      fontSize: 12,
      fontWeight: 'bold',
      color: theme.colors.text,
      textAlign: 'center',
      marginBottom: 4,
    },
    achievementDesc: {
      fontSize: 10,
      color: theme.colors.textSecondary,
      textAlign: 'center',
    },
    emptyAchievements: {
      alignItems: 'center',
      paddingVertical: 40,
      marginHorizontal: 20,
    },
    emptyText: {
      fontSize: 16,
      color: theme.colors.textSecondary,
      marginTop: 10,
    },
    impactSection: {
      marginBottom: 20,
    },
    impactCard: {
      backgroundColor: theme.colors.card,
      marginHorizontal: 20,
      borderRadius: 15,
      padding: 20,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    milestonesRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    milestoneCard: {
      flex: 1,
      backgroundColor: theme.colors.surface,
      borderRadius: 12,
      padding: 15,
      alignItems: 'center',
      marginHorizontal: 5,
    },
    milestoneLabel: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 6,
    },
    milestoneValue: {
      fontSize: 18,
      fontWeight: 'bold',
      color: theme.colors.text,
      marginTop: 4,
    },
    impactButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: 12,
      paddingVertical: 12,
      marginTop: 10,
    },
    impactButtonText: {
      marginLeft: 8,
      fontSize: 16,
      fontWeight: '600',
      color: theme.colors.primary,
    },
    actionsSection: {
      paddingHorizontal: 20,
      paddingBottom: 80,
    },
    actionButton: {
      backgroundColor: theme.colors.card,
      flexDirection: 'row',
      alignItems: 'center',
      padding: 18,
      borderRadius: 15,
      marginBottom: 12,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    actionText: {
      flex: 1,
      marginLeft: 15,
      fontSize: 16,
      color: theme.colors.text,
      fontWeight: '600',
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    modalContent: {
      width: '85%',
      borderRadius: 20,
      padding: 25,
    },
    modalTitle: {
      fontSize: 24,
      fontWeight: 'bold',
      textAlign: 'center',
      marginBottom: 25,
      color: theme.colors.text,
    },
    inputContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.surface,
      borderRadius: 12,
      paddingHorizontal: 16,
      marginBottom: 20,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    input: {
      flex: 1,
      paddingVertical: 16,
      fontSize: 16,
      marginLeft: 12,
    },
    modalActions: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    modalButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 12,
      alignItems: 'center',
      marginHorizontal: 5,
    },
    cancelButton: {
      backgroundColor: theme.colors.surface,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    modalButtonText: {
      fontSize: 16,
      fontWeight: 'bold',
      color: 'white',
    },
    chatModalContent: {
      flex: 1,
    },
    chatHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: 20,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    chatTitle: {
      fontSize: 20,
      fontWeight: 'bold',
      color: theme.colors.text,
    },
    chatMessages: {
      flex: 1,
    },
    chatMessagesContainer: {
      padding: 15,
    },
    messageContainer: {
      marginVertical: 5,
      padding: 12,
      borderRadius: 15,
      maxWidth: '80%',
    },
    botMessage: {
      alignSelf: 'flex-start',
      backgroundColor: theme.colors.surface,
    },
    userMessage: {
      alignSelf: 'flex-end',
      backgroundColor: theme.colors.primary,
    },
    messageText: {
      fontSize: 14,
      lineHeight: 20,
    },
    messageTime: {
      fontSize: 10,
      color: theme.colors.textSecondary,
      marginTop: 5,
      textAlign: 'right',
    },
    chatInputContainer: {
      flexDirection: 'row',
      padding: 15,
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
      alignItems: 'flex-end',
    },
    chatInput: {
      flex: 1,
      backgroundColor: theme.colors.surface,
      borderRadius: 20,
      paddingHorizontal: 16,
      paddingVertical: 10,
      marginRight: 10,
      maxHeight: 80,
      fontSize: 14,
    },
    sendButton: {
      width: 40,
      height: 40,
      borderRadius: 20,
      justifyContent: 'center',
      alignItems: 'center',
    },
  });

export default ProfileScreen;
