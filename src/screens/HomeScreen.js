// src/screens/HomeScreen.js

import React, { useState, useEffect } from 'react';

import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from 'react-native';

import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../context/ThemeContext';
import AuthService from '../services/authService';
import DatabaseManager from '../database/database';

const HomeScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const [userData, setUserData] = useState(null);
  const [stats, setStats] = useState({
    totalScans: 0,
    recycledItems: 0,
    score: 0,
    weeklyScans: 0,
  });

  useEffect(() => {
    loadUserData();
    const unsubscribe = navigation.addListener('focus', loadUserData);
    return unsubscribe;
  }, [navigation]);

  const loadUserData = async () => {
    try {
      const user = AuthService.getCurrentUser();
      if (user) {
        const userData = await DatabaseManager.getUser(user.uid);
        const scans = await DatabaseManager.getUserScans(user.uid, 1000); // ✅ FIX: Get all scans

        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        const weeklyScans = scans.filter(
          scan => new Date(scan.created_at) > weekAgo,
        ).length;

        setUserData(userData);
        setStats({
          totalScans: scans.length,
          recycledItems: scans.filter(scan => scan.user_choice === 'recycle')
            .length,
          score: Math.round(userData?.score || 0), // ✅ FIX: Round the score
          weeklyScans,
        });
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  };

  const handleStartScan = () => {
    navigation.navigate('Camera');
  };

  const getEnvironmentalLevel = score => {
    if (score >= 100)
      return {
        level: 'Eco Champion',
        color: theme.colors.success,
        icon: 'forest',
      };
    if (score >= 50)
      return {
        level: 'Eco Warrior',
        color: theme.colors.primary,
        icon: 'yard',
      };
    if (score >= 20)
      return { level: 'Eco Friend', color: theme.colors.warning, icon: 'park' };
    return { level: 'Eco Starter', color: theme.colors.info, icon: 'wb-sunny' };
  };

  const currentLevel = getEnvironmentalLevel(stats.score);
  const styles = createStyles(theme);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Hello there! 👋</Text>
            <Text style={styles.subGreeting}>Ready to make a difference?</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
            <Icon name="person" size={32} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Level Card */}
        <View style={[styles.levelCard, { backgroundColor: currentLevel.color }]}>
          <View style={styles.levelContent}>
            <Icon name={currentLevel.icon} size={48} color="white" />
            <View style={styles.levelInfo}>
              <Text style={styles.levelTitle}>{currentLevel.level}</Text>
              <Text style={styles.levelScore}>{stats.score} points</Text>
            </View>
          </View>
          <Icon name="chevron-right" size={28} color="rgba(255,255,255,0.8)" />
        </View>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          <View style={styles.statCard}>
            <Icon name="scanner" size={32} color={theme.colors.primary} />
            <Text style={styles.statNumber}>{stats.totalScans}</Text>
            <Text style={styles.statLabel}>Items Scanned</Text>
          </View>

          <View style={styles.statCard}>
            <Icon name="recycling" size={32} color={theme.colors.success} />
            <Text style={styles.statNumber}>{stats.recycledItems}</Text>
            <Text style={styles.statLabel}>Items Recycled</Text>
          </View>

          <View style={styles.statCard}>
            <Icon name="calendar-today" size={32} color={theme.colors.warning} />
            <Text style={styles.statNumber}>{stats.weeklyScans}</Text>
            <Text style={styles.statLabel}>This Week</Text>
          </View>

          <View style={styles.statCard}>
            <Icon name="timeline" size={32} color={theme.colors.info} />
            <Text style={styles.statNumber}>
              {stats.totalScans > 0
                ? Math.round((stats.recycledItems / stats.totalScans) * 100)
                : 0}
              %
            </Text>
            <Text style={styles.statLabel}>Recycle Rate</Text>
          </View>
        </View>

        {/* Main Scan Button */}
        <View style={styles.scanSection}>
          <TouchableOpacity
            style={styles.scanButton}
            onPress={handleStartScan}
            activeOpacity={0.8}
          >
            <View style={styles.scanButtonInner}>
              <Icon name="camera-alt" size={56} color="white" />
              <Text style={styles.scanButtonText}>Scan Waste</Text>
              <Text style={styles.scanButtonSubtext}>Point & identify instantly</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Quick Tips */}
        <View style={styles.tipsSection}>
          <Text style={styles.sectionTitle}>💡 Daily Eco Tips</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.tipCard}>
              <Icon name="cleaning-services" size={28} color={theme.colors.primary} />
              <Text style={styles.tipText}>
                Clean containers before recycling for better processing
              </Text>
            </View>
            <View style={styles.tipCard}>
              <Icon name="compost" size={28} color={theme.colors.success} />
              <Text style={styles.tipText}>
                Compost organic waste to reduce landfill impact
              </Text>
            </View>
            <View style={styles.tipCard}>
              <Icon name="shopping-bag" size={28} color={theme.colors.warning} />
              <Text style={styles.tipText}>
                Use reusable bags to reduce plastic consumption
              </Text>
            </View>
          </ScrollView>
        </View>

        {/* Recent Activity */}
        <View style={styles.recentSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Scans</Text>
            <TouchableOpacity onPress={() => navigation.navigate('History')}>
              <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
          </View>

          {stats.totalScans === 0 ? (
            <View style={styles.emptyState}>
              <Icon name="inbox" size={56} color={theme.colors.textSecondary} />
              <Text style={styles.emptyStateText}>No scans yet</Text>
              <Text style={styles.emptyStateSubtext}>
                Start scanning to see your activity here
              </Text>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.activityCard}
              onPress={() => navigation.navigate('History')}
            >
              <Icon name="history" size={40} color={theme.colors.primary} />
              <View style={styles.activityInfo}>
                <Text style={styles.activityText}>
                  You've scanned {stats.totalScans} items and recycled{' '}
                  {stats.recycledItems} of them
                </Text>
                <Text style={styles.activitySubtext}>
                  Tap to see detailed history
                </Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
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
      paddingHorizontal: 24,
      paddingTop: 15,
      paddingBottom: 6,
    },
    greeting: {
      fontSize: 28,
      fontWeight: '800',
      color: theme.colors.text,
      letterSpacing: 0.3,
    },
    subGreeting: {
      fontSize: 16,
      color: theme.colors.textSecondary,
      marginTop: 4,
      fontWeight: '500',
    },
    levelCard: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginHorizontal: 20,
      marginVertical: 20,
      padding: 20,
      borderRadius: 28,
      elevation: 6,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.5,
      shadowRadius: 6,
    },
    levelContent: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    levelInfo: {
      marginLeft: 16,
    },
    levelTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: 'white',
      letterSpacing: 0.5,
    },
    levelScore: {
      fontSize: 15,
      color: 'rgba(255,255,255,0.95)',
      marginTop: 4,
      fontWeight: '500',
    },
    statsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      marginBottom: 0,
    },
    statCard: {
      backgroundColor: theme.colors.card,
      width: '44%',
      margin: 8,
      padding: 20,
      borderRadius: 18,
      alignItems: 'center',
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
    },
    statNumber: {
      fontSize: 28,
      fontWeight: '800',
      color: theme.colors.text,
      marginTop: 12,
      marginBottom: 6,
      letterSpacing: 0.5,
    },
    statLabel: {
      fontSize: 13,
      color: theme.colors.textSecondary,
      textAlign: 'center',
      fontWeight: '500',
    },
    scanSection: {
      alignItems: 'center',
      paddingVertical: 14,
      paddingHorizontal: 15,
    },
    scanButton: {
      width: 210,
      height: 210,
      borderRadius: 110,
      elevation: 10,
      shadowColor: theme.colors.primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.35,
      shadowRadius: 8,
    },
    scanButtonInner: {
      width: '100%',
      height: '100%',
      backgroundColor: theme.colors.primary,
      borderRadius: 110,
      justifyContent: 'center',
      alignItems: 'center',
    },
    scanButtonText: {
      color: 'white',
      fontSize: 22,
      fontWeight: '700',
      marginTop: 12,
      letterSpacing: 0.5,
    },
    scanButtonSubtext: {
      color: 'rgba(255,255,255,0.85)',
      fontSize: 13,
      marginTop: 6,
      fontWeight: '500',
    },
    tipsSection: {
      paddingBottom: 24,
    },
    sectionTitle: {
      fontSize: 20,
      fontWeight: '700',
      color: theme.colors.text,
      marginHorizontal: 24,
      marginBottom: 16,
      letterSpacing: 0.3,
    },
    tipCard: {
      backgroundColor: theme.colors.card,
      padding: 20,
      borderRadius: 16,
      marginLeft: 24,
      marginRight: 8,
      width: 240,
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
    },
    tipText: {
      fontSize: 14,
      color: theme.colors.text,
      marginTop: 12,
      lineHeight: 20,
      fontWeight: '500',
    },
    recentSection: {
      paddingHorizontal: 24,
      paddingBottom: 80,
    },
    sectionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 16,
    },
    viewAllText: {
      fontSize: 15,
      color: theme.colors.primary,
      fontWeight: '600',
    },
    emptyState: {
      alignItems: 'center',
      paddingVertical: 48,
    },
    emptyStateText: {
      fontSize: 18,
      fontWeight: '600',
      color: theme.colors.textSecondary,
      marginTop: 16,
    },
    emptyStateSubtext: {
      fontSize: 15,
      color: theme.colors.textSecondary,
      marginTop: 8,
      textAlign: 'center',
      fontWeight: '400',
    },
    activityCard: {
      backgroundColor: theme.colors.surface,
      flexDirection: 'row',
      alignItems: 'center',
      padding: 24,
      borderRadius: 16,
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
    },
    activityInfo: {
      flex: 1,
      marginLeft: 16,
    },
    activityText: {
      fontSize: 15,
      color: theme.colors.text,
      lineHeight: 22,
      fontWeight: '500',
    },
    activitySubtext: {
      fontSize: 13,
      color: theme.colors.textSecondary,
      marginTop: 6,
      fontWeight: '500',
    },
  });

export default HomeScreen;
