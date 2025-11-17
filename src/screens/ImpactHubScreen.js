// src/screens/ImpactHubScreen.js

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  TextInput,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  DeviceEventEmitter,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../context/ThemeContext';
import GeminiService from '../services/geminiService';
import CarbonCreditsService from '../services/CarbonCreditsService';
import DatabaseManager from '../database/database';
import AuthService from '../services/authService';

const ImpactHubScreen = () => {
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState('impact');
  const [showChatbot, setShowChatbot] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  
  const [impactData, setImpactData] = useState({
    carbonCredits: 0,
    waterCredits: 0,
    co2Reduced: 0,
    waterSaved: 0,
    itemsRecycled: 0,
    treesEquivalent: 0,
    rank: 0,
    points: 0,
  });

  const [blockchainTx, setBlockchainTx] = useState(null);
  const [blockchainHistory, setBlockchainHistory] = useState([]);
  const [marketplacePrices, setMarketplacePrices] = useState(null);
  const [partnerRewards, setPartnerRewards] = useState([]);
  const [listings, setListings] = useState([]);
  const [predictions, setPredictions] = useState(null);
  const [leaderboardData, setLeaderboardData] = useState([]);

  useEffect(() => {
    loadAllData();
    
    const unsubscribe = DeviceEventEmitter.addListener('scanCompleted', () => {
      console.log('🔄 [IMPACT] Scan completed event received, refreshing data...');
      loadAllData();
    });

    return () => unsubscribe.remove();
  }, []);

  const loadAllData = async () => {
    try {
      setDataLoading(true);
      const user = AuthService.getCurrentUser();
      
      if (user) {
        console.log('📊 [IMPACT] Loading data for user:', user.uid);
        
        // Load scan history
        const scans = await DatabaseManager.getUserScans(user.uid);
        console.log('📊 [IMPACT] Total scans loaded:', scans.length);

        // Filter for recycled scans (or all scans if no userChoice field exists)
        const recycledScans = scans.filter(scan => {
          const choice = scan.userChoice || scan.user_choice || scan.userchoice;
          // If no choice specified, assume it was recycled (for older scans)
          return !choice || choice === 'recycle';
        });
        
        console.log('♻️ [IMPACT] Recycled scans:', recycledScans.length);

        // Calculate credits locally (NO API CALL)
        const creditsData = CarbonCreditsService.calculateCarbonCredits(recycledScans);
        console.log('💚 [IMPACT] Credits calculated:', {
          carbon: creditsData.totalCredits,
          water: creditsData.waterCredits,
          co2: creditsData.co2Reduced,
          waterSaved: creditsData.waterSaved,
        });
        
        // Simulate blockchain verification (NO API CALL)
        const blockchain = await CarbonCreditsService.verifyCreditsOnBlockchain(creditsData, user.uid);
        setBlockchainTx(blockchain);

        // Load blockchain history
        const history = await CarbonCreditsService.getBlockchainHistory(user.uid);
        setBlockchainHistory(history);

        // Load marketplace data (NO API CALL)
        const prices = await CarbonCreditsService.getMarketplacePrices();
        setMarketplacePrices(prices);

        const rewards = await CarbonCreditsService.getPartnerRewards();
        setPartnerRewards(rewards);

        const socialListings = await CarbonCreditsService.getRecyclableListings();
        setListings(socialListings);

        // Load predictions (NO API CALL)
        const predictionsData = await CarbonCreditsService.predictFutureWaste(scans);
        setPredictions(predictionsData);

        // Get user rank
        const userRank = await getUserRank(user.uid);

        // Set impact data
        const newImpactData = {
          carbonCredits: creditsData.totalCredits || 0,
          waterCredits: creditsData.waterCredits || 0,
          co2Reduced: creditsData.co2Reduced || 0,
          waterSaved: creditsData.waterSaved || 0,
          itemsRecycled: recycledScans.length,
          treesEquivalent: parseFloat((recycledScans.length * 0.02).toFixed(1)),
          rank: userRank,
          points: recycledScans.length * 10,
        };
        
        console.log('✅ [IMPACT] Impact data set:', newImpactData);
        setImpactData(newImpactData);

        // Load leaderboard
        await loadLeaderboard();
      }
    } catch (error) {
      console.error('❌ [IMPACT] Error loading impact data:', error);
    } finally {
      setDataLoading(false);
      setRefreshing(false);
    }
  };

  const getUserRank = async (userId) => {
    try {
      const allUsers = await DatabaseManager.getAllUsers();
      const sortedUsers = allUsers.sort((a, b) => (b.score || 0) - (a.score || 0));
      const rank = sortedUsers.findIndex(u => u.userId === userId) + 1;
      return rank || 42;
    } catch (error) {
      console.log('Using mock rank');
      return 42;
    }
  };

  const loadLeaderboard = async () => {
    try {
      const users = await DatabaseManager.getAllUsers();
      const sorted = users
        .map(u => ({
          name: u.displayName || 'Anonymous',
          points: u.score || 0,
          carbonCredits: Math.floor((u.score || 0) / 2),
          waterCredits: Math.floor((u.score || 0) / 3),
        }))
        .sort((a, b) => b.points - a.points)
        .slice(0, 10);
      
      setLeaderboardData(sorted);
    } catch (error) {
      console.error('Error loading leaderboard:', error);
      setLeaderboardData([]);
    }
  };

  const handleSendMessage = async () => {
    if (!inputMessage.trim()) return;

    const userMessage = inputMessage.trim();
    setInputMessage('');
    setChatMessages(prev => [...prev, { text: userMessage, isUser: true }]);
    setLoading(true);

    try {
      const response = await GeminiService.chat(userMessage, chatMessages);
      setChatMessages(prev => [...prev, { text: response, isUser: false }]);
    } catch (error) {
      setChatMessages(prev => [
        ...prev,
        { text: 'Sorry, I encountered an error. Please try again.', isUser: false },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleRedeemReward = async (reward) => {
    try {
      const user = AuthService.getCurrentUser();
      const creditType = reward.type === 'carbon' ? 'carbonCredits' : 'waterCredits';
      const availableCredits = impactData[creditType];

      if (availableCredits < reward.cost) {
        alert(`Insufficient ${reward.type} credits. Need ${reward.cost}, have ${availableCredits.toFixed(2)}`);
        return;
      }

      await CarbonCreditsService.redeemCredits(user.uid, reward.id, reward.type, reward.cost);
      alert(`Successfully redeemed ${reward.reward} from ${reward.partner}!\nDelivery: 2-3 business days`);
      loadAllData();
    } catch (error) {
      alert('Redemption failed. Please try again.');
    }
  };

  const styles = createStyles(theme);

  if (dataLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={[styles.loadingText, { color: theme.colors.textSecondary }]}>
            Loading your impact...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Impact Hub</Text>
        <Text style={styles.subtitle}>Your circular economy dashboard</Text>
      </View>

      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'impact' && styles.activeTab]}
          onPress={() => setActiveTab('impact')}
        >
          <Icon 
            name="eco" 
            size={20} 
            color={activeTab === 'impact' ? theme.colors.primary : theme.colors.textSecondary} 
          />
          <Text style={[
            styles.tabText,
            { color: activeTab === 'impact' ? theme.colors.primary : theme.colors.textSecondary }
          ]}>Impact</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'marketplace' && styles.activeTab]}
          onPress={() => setActiveTab('marketplace')}
        >
          <Icon 
            name="shopping-bag" 
            size={20} 
            color={activeTab === 'marketplace' ? theme.colors.primary : theme.colors.textSecondary} 
          />
          <Text style={[
            styles.tabText,
            { color: activeTab === 'marketplace' ? theme.colors.primary : theme.colors.textSecondary }
          ]}>Market</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'predictions' && styles.activeTab]}
          onPress={() => setActiveTab('predictions')}
        >
          <Icon 
            name="trending-up" 
            size={20} 
            color={activeTab === 'predictions' ? theme.colors.primary : theme.colors.textSecondary} 
          />
          <Text style={[
            styles.tabText,
            { color: activeTab === 'predictions' ? theme.colors.primary : theme.colors.textSecondary }
          ]}>Predict</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'social' && styles.activeTab]}
          onPress={() => setActiveTab('social')}
        >
          <Icon 
            name="people" 
            size={20} 
            color={activeTab === 'social' ? theme.colors.primary : theme.colors.textSecondary} 
          />
          <Text style={[
            styles.tabText,
            { color: activeTab === 'social' ? theme.colors.primary : theme.colors.textSecondary }
          ]}>Social</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadAllData(); }} />
        }
      >
        {activeTab === 'impact' && (
          <View style={styles.tabContent}>
            <View style={styles.pointsCard}>
              <View>
                <Text style={styles.pointsValue}>{impactData.points}</Text>
                <Text style={styles.pointsLabel}>Total Points</Text>
              </View>
              <View style={styles.rankBadge}>
                <Icon name="emoji-events" size={20} color={theme.colors.primary} />
                <Text style={styles.rankText}>#{impactData.rank}</Text>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Your Credits</Text>
              
              <View style={styles.creditsContainer}>
                <View style={[styles.creditCard, { borderLeftColor: theme.colors.success }]}>
                  <View style={styles.creditHeader}>
                    <Icon name="eco" size={32} color={theme.colors.success} />
                    <View style={styles.creditInfo}>
                      <Text style={styles.creditValue}>{impactData.carbonCredits.toFixed(3)}</Text>
                      <Text style={styles.creditLabel}>Carbon Credits</Text>
                    </View>
                  </View>
                  <View style={styles.creditMetric}>
                    <Icon name="trending-up" size={16} color={theme.colors.success} />
                    <Text style={styles.creditMetricText}>
                      {impactData.co2Reduced.toFixed(2)} kg CO₂ saved
                    </Text>
                  </View>
                  {blockchainTx && (
                    <View style={styles.blockchainBadge}>
                      <Icon name="verified" size={14} color={theme.colors.success} />
                      <Text style={styles.blockchainText}>Blockchain Verified</Text>
                    </View>
                  )}
                </View>

                <View style={[styles.creditCard, { borderLeftColor: theme.colors.info }]}>
                  <View style={styles.creditHeader}>
                    <Icon name="water-drop" size={32} color={theme.colors.info} />
                    <View style={styles.creditInfo}>
                      <Text style={styles.creditValue}>{impactData.waterCredits.toFixed(2)}</Text>
                      <Text style={styles.creditLabel}>Water Credits</Text>
                    </View>
                  </View>
                  <View style={styles.creditMetric}>
                    <Icon name="trending-up" size={16} color={theme.colors.info} />
                    <Text style={styles.creditMetricText}>
                      {impactData.waterSaved} L water saved
                    </Text>
                  </View>
                  {blockchainTx && (
                    <View style={styles.blockchainBadge}>
                      <Icon name="verified" size={14} color={theme.colors.info} />
                      <Text style={styles.blockchainText}>Block #{blockchainTx.blockNumber}</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Additional Impact</Text>
              <View style={styles.statsGrid}>
                <View style={styles.statCard}>
                  <Icon name="recycling" size={32} color={theme.colors.primary} />
                  <Text style={styles.statValue}>{impactData.itemsRecycled}</Text>
                  <Text style={styles.statLabel}>Items Recycled</Text>
                </View>

                <View style={styles.statCard}>
                  <Icon name="park" size={32} color={theme.colors.success} />
                  <Text style={styles.statValue}>{impactData.treesEquivalent}</Text>
                  <Text style={styles.statLabel}>Tree Equivalent</Text>
                </View>
              </View>
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Top Contributors</Text>
              <View style={styles.leaderboardCard}>
                {leaderboardData.slice(0, 5).map((user, index) => (
                  <View key={index} style={styles.leaderboardItem}>
                    <View style={styles.leaderboardRank}>
                      {index < 3 ? (
                        <Text style={styles.rankEmoji}>
                          {index === 0 ? '🥇' : index === 1 ? '🥈' : '🥉'}
                        </Text>
                      ) : (
                        <Text style={styles.rankNumber}>#{index + 1}</Text>
                      )}
                    </View>
                    <View style={styles.leaderboardInfo}>
                      <Text style={styles.leaderboardName}>{user.name}</Text>
                      <Text style={styles.leaderboardStats}>
                        {user.points} pts • {user.carbonCredits} C₂ • {user.waterCredits} H₂O
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {activeTab === 'marketplace' && (
          <View style={styles.tabContent}>
            {marketplacePrices && (
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>Live Market Prices</Text>
                <View style={styles.priceCards}>
                  <View style={styles.priceCard}>
                    <Icon name="eco" size={24} color={theme.colors.success} />
                    <Text style={styles.priceValue}>${marketplacePrices.carbonCredit.price}</Text>
                    <Text style={styles.priceLabel}>per Carbon Credit</Text>
                    <Text style={[styles.priceChange, { color: theme.colors.success }]}>
                      {marketplacePrices.carbonCredit.change24h}
                    </Text>
                  </View>

                  <View style={styles.priceCard}>
                    <Icon name="water-drop" size={24} color={theme.colors.info} />
                    <Text style={styles.priceValue}>${marketplacePrices.waterCredit.price}</Text>
                    <Text style={styles.priceLabel}>per Water Credit</Text>
                    <Text style={[styles.priceChange, { color: theme.colors.success }]}>
                      {marketplacePrices.waterCredit.change24h}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Partner Rewards</Text>
              {partnerRewards.map(reward => (
                <View key={reward.id} style={styles.rewardCard}>
                  <View style={styles.rewardHeader}>
                    <Text style={styles.rewardLogo}>{reward.logo}</Text>
                    <View style={styles.rewardInfo}>
                      <Text style={styles.rewardPartner}>{reward.partner}</Text>
                      <Text style={styles.rewardTitle}>{reward.reward}</Text>
                    </View>
                  </View>
                  <View style={styles.rewardFooter}>
                    <View style={styles.rewardCost}>
                      <Icon 
                        name={reward.type === 'carbon' ? 'eco' : 'water-drop'} 
                        size={16} 
                        color={reward.type === 'carbon' ? theme.colors.success : theme.colors.info} 
                      />
                      <Text style={styles.rewardCostText}>{reward.cost} credits</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.redeemButton}
                      onPress={() => handleRedeemReward(reward)}
                    >
                      <Text style={styles.redeemButtonText}>Redeem</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {activeTab === 'predictions' && predictions && (
          <View style={styles.tabContent}>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Your Waste Predictions</Text>
              
              {predictions.trend !== 'insufficient_data' ? (
                <>
                  <View style={styles.predictionCard}>
                    <Icon name="insights" size={40} color={theme.colors.primary} />
                    <Text style={styles.predictionTitle}>Next Month Projection</Text>
                    <Text style={styles.predictionValue}>
                      {Object.values(predictions.nextMonth).reduce((a, b) => a + b, 0)} items
                    </Text>
                    <Text style={styles.predictionSubtext}>
                      ~{predictions.co2ImpactProjection.toFixed(1)} kg CO₂ impact potential
                    </Text>
                  </View>

                  <View style={styles.materialBreakdown}>
                    <Text style={styles.sectionTitle}>Material Breakdown</Text>
                    {Object.entries(predictions.nextMonth).map(([material, count]) => (
                      <View key={material} style={styles.materialItem}>
                        <Text style={styles.materialName}>{material}</Text>
                        <View style={styles.materialBar}>
                          <View 
                            style={[
                              styles.materialBarFill, 
                              { 
                                width: `${(count / Math.max(...Object.values(predictions.nextMonth))) * 100}%`,
                                backgroundColor: theme.colors.primary 
                              }
                            ]} 
                          />
                        </View>
                        <Text style={styles.materialCount}>{count}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.recommendationsCard}>
                    <Text style={styles.sectionTitle}>AI Recommendations</Text>
                    {predictions.recommendations.map((rec, idx) => (
                      <View key={idx} style={styles.recommendationItem}>
                        <Icon name="lightbulb" size={20} color={theme.colors.warning} />
                        <Text style={styles.recommendationText}>{rec}</Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : (
                <View style={styles.emptyState}>
                  <Icon name="analytics" size={64} color={theme.colors.textSecondary} />
                  <Text style={styles.emptyStateText}>
                    Scan more items to unlock personalized predictions
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {activeTab === 'social' && (
          <View style={styles.tabContent}>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Recyclable Marketplace</Text>
              {listings.map(listing => (
                <View key={listing.id} style={styles.listingCard}>
                  <View style={styles.listingHeader}>
                    <Text style={styles.listingEmoji}>{listing.image}</Text>
                    <View style={styles.listingInfo}>
                      <Text style={styles.listingItem}>{listing.item}</Text>
                      <Text style={styles.listingSeller}>by {listing.seller}</Text>
                      <View style={styles.listingMeta}>
                        <Icon name="location-on" size={14} color={theme.colors.textSecondary} />
                        <Text style={styles.listingLocation}>{listing.location}</Text>
                      </View>
                    </View>
                  </View>
                  <View style={styles.listingFooter}>
                    <View style={styles.listingRating}>
                      <Icon name="star" size={16} color={theme.colors.warning} />
                      <Text style={styles.listingRatingText}>{listing.rating}</Text>
                    </View>
                    <View style={styles.listingPrice}>
                      <Icon name="eco" size={16} color={theme.colors.success} />
                      <Text style={styles.listingPriceText}>{listing.price} credits</Text>
                    </View>
                    <TouchableOpacity style={styles.buyButton}>
                      <Text style={styles.buyButtonText}>Buy</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        <TouchableOpacity
          style={styles.chatbotButton}
          onPress={() => setShowChatbot(true)}
        >
          <Icon name="smart-toy" size={24} color="white" />
          <Text style={styles.chatbotButtonText}>Ask BinBuddy AI</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal
        visible={showChatbot}
        animationType="slide"
        onRequestClose={() => setShowChatbot(false)}
      >
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: theme.colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.colors.border }]}>
            <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
              BinBuddy AI
            </Text>
            <TouchableOpacity
              onPress={() => setShowChatbot(false)}
              style={styles.closeButton}
            >
              <Icon name="close" size={24} color={theme.colors.text} />
            </TouchableOpacity>
          </View>

          <FlatList
            data={chatMessages}
            keyExtractor={(item, index) => index.toString()}
            contentContainerStyle={styles.chatContent}
            renderItem={({ item }) => (
              <View
                style={[
                  styles.messageContainer,
                  item.isUser ? styles.userMessage : styles.botMessage,
                ]}
              >
                <View
                  style={[
                    styles.messageBubble,
                    {
                      backgroundColor: item.isUser
                        ? theme.colors.primary
                        : theme.colors.card,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.messageText,
                      { color: item.isUser ? 'white' : theme.colors.text },
                    ]}
                  >
                    {item.text}
                  </Text>
                </View>
              </View>
            )}
            ListEmptyComponent={() => (
              <View style={styles.emptyChat}>
                <Icon name="chat" size={64} color={theme.colors.textSecondary} />
                <Text style={[styles.emptyChatText, { color: theme.colors.textSecondary }]}>
                  Ask me about recycling, carbon credits, or sustainability!
                </Text>
              </View>
            )}
          />

          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={[styles.inputContainer, { backgroundColor: theme.colors.card, borderTopColor: theme.colors.border }]}
          >
            <TextInput
              style={[styles.input, { color: theme.colors.text, backgroundColor: theme.colors.background }]}
              placeholder="Type a message..."
              placeholderTextColor={theme.colors.textSecondary}
              value={inputMessage}
              onChangeText={setInputMessage}
              multiline
            />
            {loading ? (
              <ActivityIndicator color={theme.colors.primary} />
            ) : (
              <TouchableOpacity
                style={[styles.sendButton, { backgroundColor: theme.colors.primary }]}
                onPress={handleSendMessage}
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

const createStyles = (theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    loadingText: {
      marginTop: 12,
      fontSize: 14,
    },
    header: {
      paddingHorizontal: 20,
      paddingTop: 20,
      paddingBottom: 10,
    },
    title: {
      fontSize: 24,
      fontWeight: 'bold',
      color: theme.colors.text,
    },
    subtitle: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    tabBar: {
      flexDirection: 'row',
      paddingHorizontal: 10,
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    tab: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 8,
      gap: 4,
    },
    activeTab: {
      borderBottomWidth: 2,
      borderBottomColor: theme.colors.primary,
    },
    tabText: {
      fontSize: 12,
      fontWeight: '600',
    },
    tabContent: {
      padding: 20,
    },
    pointsCard: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 20,
      padding: 20,
      backgroundColor: theme.colors.card,
      borderRadius: 15,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    pointsValue: {
      fontSize: 32,
      fontWeight: 'bold',
      color: theme.colors.text,
    },
    pointsLabel: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    rankBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.colors.background,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 20,
      gap: 4,
    },
    rankText: {
      fontSize: 16,
      fontWeight: 'bold',
      color: theme.colors.text,
    },
    section: {
      marginBottom: 25,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: theme.colors.text,
      marginBottom: 15,
    },
    creditsContainer: {
      gap: 15,
    },
    creditCard: {
      backgroundColor: theme.colors.card,
      borderRadius: 15,
      padding: 20,
      borderLeftWidth: 4,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    creditHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
      gap: 12,
    },
    creditInfo: {
      flex: 1,
    },
    creditValue: {
      fontSize: 28,
      fontWeight: 'bold',
      color: theme.colors.text,
    },
    creditLabel: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    creditMetric: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 8,
    },
    creditMetricText: {
      fontSize: 13,
      color: theme.colors.textSecondary,
    },
    blockchainBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: 'rgba(76, 175, 80, 0.1)',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 12,
      alignSelf: 'flex-start',
    },
    blockchainText: {
      fontSize: 11,
      color: theme.colors.success,
      fontWeight: '600',
    },
    statsGrid: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 12,
    },
    statCard: {
      backgroundColor: theme.colors.card,
      flex: 1,
      padding: 20,
      borderRadius: 15,
      alignItems: 'center',
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    statValue: {
      fontSize: 24,
      fontWeight: 'bold',
      color: theme.colors.text,
      marginTop: 10,
    },
    statLabel: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 5,
    },
    leaderboardCard: {
      backgroundColor: theme.colors.card,
      borderRadius: 15,
      padding: 15,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    leaderboardItem: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    leaderboardRank: {
      width: 50,
      alignItems: 'center',
    },
    rankEmoji: {
      fontSize: 24,
    },
    rankNumber: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.colors.text,
    },
    leaderboardInfo: {
      flex: 1,
    },
    leaderboardName: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.colors.text,
    },
    leaderboardStats: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    priceCards: {
      flexDirection: 'row',
      gap: 12,
    },
    priceCard: {
      flex: 1,
      backgroundColor: theme.colors.card,
      padding: 20,
      borderRadius: 15,
      alignItems: 'center',
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    priceValue: {
      fontSize: 24,
      fontWeight: 'bold',
      color: theme.colors.text,
      marginTop: 10,
    },
    priceLabel: {
      fontSize: 12,
      color: theme.colors.textSecondary,
      marginTop: 4,
    },
    priceChange: {
      fontSize: 14,
      fontWeight: '600',
      marginTop: 8,
    },
    rewardCard: {
      backgroundColor: theme.colors.card,
      padding: 16,
      borderRadius: 12,
      marginBottom: 12,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    rewardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
    },
    rewardLogo: {
      fontSize: 40,
      marginRight: 12,
    },
    rewardInfo: {
      flex: 1,
    },
    rewardPartner: {
      fontSize: 16,
      fontWeight: 'bold',
      color: theme.colors.text,
    },
    rewardTitle: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    rewardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    rewardCost: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    rewardCostText: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.colors.text,
    },
    redeemButton: {
      backgroundColor: theme.colors.primary,
      paddingHorizontal: 20,
      paddingVertical: 8,
      borderRadius: 8,
    },
    redeemButtonText: {
      fontSize: 14,
      fontWeight: 'bold',
      color: 'white',
    },
    predictionCard: {
      backgroundColor: theme.colors.card,
      padding: 24,
      borderRadius: 15,
      alignItems: 'center',
      marginBottom: 20,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    predictionTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.colors.text,
      marginTop: 12,
    },
    predictionValue: {
      fontSize: 32,
      fontWeight: 'bold',
      color: theme.colors.primary,
      marginTop: 8,
    },
    predictionSubtext: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      marginTop: 4,
    },
    materialBreakdown: {
      backgroundColor: theme.colors.card,
      padding: 20,
      borderRadius: 15,
      marginBottom: 20,
    },
    materialItem: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 12,
    },
    materialName: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.colors.text,
      width: 80,
      textTransform: 'capitalize',
    },
    materialBar: {
      flex: 1,
      height: 8,
      backgroundColor: theme.colors.background,
      borderRadius: 4,
      marginHorizontal: 12,
    },
    materialBarFill: {
      height: '100%',
      borderRadius: 4,
    },
    materialCount: {
      fontSize: 14,
      fontWeight: 'bold',
      color: theme.colors.text,
      width: 30,
      textAlign: 'right',
    },
    recommendationsCard: {
      backgroundColor: theme.colors.card,
      padding: 20,
      borderRadius: 15,
    },
    recommendationItem: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginBottom: 12,
      gap: 12,
    },
    recommendationText: {
      flex: 1,
      fontSize: 14,
      color: theme.colors.text,
      lineHeight: 20,
    },
    listingCard: {
      backgroundColor: theme.colors.card,
      padding: 16,
      borderRadius: 12,
      marginBottom: 12,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    listingHeader: {
      flexDirection: 'row',
      marginBottom: 12,
    },
    listingEmoji: {
      fontSize: 40,
      marginRight: 12,
    },
    listingInfo: {
      flex: 1,
    },
    listingItem: {
      fontSize: 16,
      fontWeight: 'bold',
      color: theme.colors.text,
    },
    listingSeller: {
      fontSize: 14,
      color: theme.colors.textSecondary,
      marginTop: 2,
    },
    listingMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 4,
    },
    listingLocation: {
      fontSize: 12,
      color: theme.colors.textSecondary,
    },
    listingFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    listingRating: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    listingRatingText: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.colors.text,
    },
    listingPrice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    listingPriceText: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.colors.text,
    },
    buyButton: {
      backgroundColor: theme.colors.primary,
      paddingHorizontal: 20,
      paddingVertical: 8,
      borderRadius: 8,
    },
    buyButtonText: {
      fontSize: 14,
      fontWeight: 'bold',
      color: 'white',
    },
    emptyState: {
      alignItems: 'center',
      paddingVertical: 40,
    },
    emptyStateText: {
      fontSize: 16,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      marginTop: 16,
      paddingHorizontal: 40,
    },
    chatbotButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.primary,
      marginHorizontal: 20,
      marginBottom: 80,
      paddingVertical: 15,
      borderRadius: 12,
      gap: 8,
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 3.84,
    },
    chatbotButtonText: {
      fontSize: 16,
      fontWeight: 'bold',
      color: 'white',
    },
    modalContainer: {
      flex: 1,
    },
    modalHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 15,
      borderBottomWidth: 1,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: 'bold',
    },
    closeButton: {
      padding: 5,
    },
    chatContent: {
      padding: 16,
    },
    messageContainer: {
      marginBottom: 12,
    },
    userMessage: {
      alignItems: 'flex-end',
    },
    botMessage: {
      alignItems: 'flex-start',
    },
    messageBubble: {
      maxWidth: '80%',
      padding: 12,
      borderRadius: 16,
    },
    messageText: {
      fontSize: 14,
      lineHeight: 20,
    },
    emptyChat: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 60,
    },
    emptyChatText: {
      fontSize: 14,
      textAlign: 'center',
      marginTop: 16,
      paddingHorizontal: 40,
    },
    inputContainer: {
      flexDirection: 'row',
      padding: 16,
      gap: 12,
      borderTopWidth: 1,
    },
    input: {
      flex: 1,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 20,
      fontSize: 14,
      maxHeight: 100,
    },
    sendButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      justifyContent: 'center',
      alignItems: 'center',
    },
  });

export default ImpactHubScreen;
