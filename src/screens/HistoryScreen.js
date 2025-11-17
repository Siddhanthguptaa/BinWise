import React, { useState, useEffect } from 'react';

import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';

import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../context/ThemeContext';
import AuthService from '../services/authService';
import DatabaseManager from '../database/database';

const HistoryScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, recycled, disposed

  useEffect(() => {
    loadScanHistory();
    const unsubscribe = navigation.addListener('focus', loadScanHistory);
    return unsubscribe;
  }, [navigation]);

  const loadScanHistory = async () => {
    try {
      setLoading(true);
      const user = AuthService.getCurrentUser();
      if (user) {
        const userScans = await DatabaseManager.getUserScans(user.uid, 1000);
        setScans(userScans);
      }
    } catch (error) {
      console.error('Error loading scan history:', error);
      Alert.alert('Error', 'Failed to load scan history');
    } finally {
      setLoading(false);
    }
  };

  const getFilteredScans = () => {
    switch (filter) {
      case 'recycled':
        return scans.filter(scan => scan.user_choice === 'recycle');
      case 'disposed':
        return scans.filter(scan => scan.user_choice === 'throw');
      default:
        return scans;
    }
  };

  const formatDate = dateString => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  // Normalize a scan row into the shape DetectionResult expects
  const toDetectionItem = scan => {
    let reuseSuggestions = scan.reuse_suggestions;
    if (typeof reuseSuggestions === 'string') {
      try {
        reuseSuggestions = JSON.parse(reuseSuggestions);
      } catch {
        reuseSuggestions = [];
      }
    }
    return {
      item_name: scan.item_name ?? scan.name ?? 'Unknown Item',
      biodegradable: !!scan.biodegradable,
      recyclability_score: Number(scan.recyclability_score ?? 0),
      material_type: scan.material_type ?? 'other',
      confidence: Number(scan.confidence ?? 0),
      environmental_impact: scan.environmental_impact ?? '',
      disposal_method: scan.disposal_method ?? '',
      reuse_suggestions: Array.isArray(reuseSuggestions) ? reuseSuggestions : [],
      recycling_tips: scan.recycling_tips ?? '',
      decomposition_time: scan.decomposition_time ?? '',
      image_path: scan.image_path ?? '',
      full_analysis: scan.gemini_analysis ?? '',
      // anything else DetectionResult reads will just be optional
    };
  };

  const renderScanItem = ({ item }) => (
    <TouchableOpacity
      style={styles.scanItem}
      onPress={() =>
        navigation.navigate('DetectionResult', { scannedItem: toDetectionItem(item), readonly:true, })
      }
      activeOpacity={0.85}
    >
      {item.image_path ? (
        <Image source={{ uri: item.image_path }} style={styles.scanImage} />
      ) : null}
      <View style={styles.scanContent}>
        <View style={styles.scanHeader}>
          <Text style={styles.itemName}>{item.item_name}</Text>
        </View>
        <View style={styles.scanDetails}>
          <View style={styles.detailRow}>
            <Icon
              name={item.biodegradable ? 'eco' : 'warning'}
              size={16}
              color={item.biodegradable ? theme.colors.success : theme.colors.warning}
            />
            <Text style={styles.detailText}>
              {item.biodegradable ? 'Biodegradable' : 'Non-biodegradable'}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <Icon name="autorenew" size={16} color={theme.colors.primary} />
            <Text style={styles.detailText}>{item.recyclability_score}/10 Reusability</Text>
          </View>
        </View>
        <View style={styles.scanFooter}>
          <Text style={styles.scanDate}>{formatDate(item.created_at)}</Text>
          <View
            style={[
              styles.scoreChange,
              {
                backgroundColor:
                  item.score_change > 0
                    ? theme.colors.success + '20'
                    : theme.colors.error + '20',
              },
            ]}
          >
            <Text
              style={[
                styles.scoreChangeText,
                {
                  color: item.score_change > 0 ? theme.colors.success : theme.colors.error,
                },
              ]}
            >
              {item.score_change > 0 ? '+' : ''}
              {item.score_change} pts
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );

  const renderFilterButton = (filterType, label, icon) => (
    <TouchableOpacity
      style={[
        styles.filterButton,
        filter === filterType && { backgroundColor: theme.colors.primary },
      ]}
      onPress={() => setFilter(filterType)}
    >
      <Icon
        name={icon}
        size={18}
        color={filter === filterType ? 'white' : theme.colors.text}
      />
      <Text
        style={[
          styles.filterText,
          { color: filter === filterType ? 'white' : theme.colors.text },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  const filteredScans = getFilteredScans();
  const styles = createStyles(theme);

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Scan History</Text>
      </View>

      {/* Stats Summary */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>{scans.length}</Text>
          <Text style={styles.summaryLabel}>Total Scans</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>
            {scans.filter(s => s.user_choice === 'recycle').length}
          </Text>
          <Text style={styles.summaryLabel}>Reused</Text>
        </View>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>
            {scans.reduce((sum, scan) => sum + Math.max(0, scan.score_change), 0)}
          </Text>
          <Text style={styles.summaryLabel}>Points Earned</Text>
        </View>
      </View>

      {/* Filter Buttons */}
      <View style={styles.filterContainer}>
        {renderFilterButton('all', 'All', 'list')}
        {renderFilterButton('recycled', 'Reused', 'autorenew')}
        {renderFilterButton('disposed', 'Disposed', 'delete')}
      </View>

      {/* Scan List */}
      {loading ? (
        <View style={styles.centerContent}>
          <Icon name="history" size={64} color={theme.colors.textSecondary} />
          <Text style={styles.loadingText}>Loading history...</Text>
        </View>
      ) : filteredScans.length === 0 ? (
        <View style={styles.centerContent}>
          <Icon name="inbox" size={64} color={theme.colors.textSecondary} />
          <Text style={styles.emptyTitle}>
            {filter === 'all'
              ? 'No scans yet'
              : filter === 'recycled'
              ? 'No reused items'
              : 'No disposed items'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {filter === 'all'
              ? 'Start scanning items to see your history here'
              : filter === 'recycled'
              ? 'Items you choose to reuse will appear here'
              : 'Items you choose to dispose will appear here'}
          </Text>
          {filter === 'all' && (
            <TouchableOpacity
              style={styles.startScanButton}
              onPress={() => navigation.navigate('Home')}
            >
              <Text style={styles.startScanText}>Start Scanning</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={filteredScans}
          renderItem={renderScanItem}
          keyExtractor={item => item.id.toString()}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
};

const createStyles = theme =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: theme.colors.background },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 20,
    },
    headerTitle: { fontSize: 24, fontWeight: 'bold', color: theme.colors.text },
    summaryCard: {
      backgroundColor: theme.colors.card,
      flexDirection: 'row',
      marginHorizontal: 20,
      marginBottom: 20,
      borderRadius: 15,
      padding: 20,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
    },
    summaryItem: { flex: 1, alignItems: 'center' },
    summaryNumber: { fontSize: 24, fontWeight: 'bold', color: theme.colors.text },
    summaryLabel: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 5 },
    filterContainer: { flexDirection: 'row', paddingHorizontal: 20, marginBottom: 20 },
    filterButton: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      marginRight: 10,
      backgroundColor: theme.colors.surface,
    },
    filterText: { marginLeft: 6, fontSize: 14, fontWeight: '600' },
    centerContent: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 },
    loadingText: { fontSize: 16, color: theme.colors.textSecondary, marginTop: 15 },
    emptyTitle: { fontSize: 20, fontWeight: 'bold', color: theme.colors.text, marginTop: 20, marginBottom: 10 },
    emptySubtitle: { fontSize: 16, color: theme.colors.textSecondary, textAlign: 'center', lineHeight: 22 },
    startScanButton: {
      backgroundColor: theme.colors.primary,
      paddingHorizontal: 24,
      paddingVertical: 12,
      borderRadius: 20,
      marginTop: 20,
    },
    startScanText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
    listContainer: { paddingHorizontal: 20, paddingBottom: 100 },
    scanItem: {
      backgroundColor: theme.colors.card,
      borderRadius: 15,
      marginBottom: 20,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.22,
      shadowRadius: 2.22,
      overflow: 'hidden',
    },
    scanImage: { width: '100%', height: 120, backgroundColor: theme.colors.surface },
    scanContent: { padding: 20 },
    scanHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    itemName: { fontSize: 18, fontWeight: 'bold', color: theme.colors.text, flex: 1 },
    choiceBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
    scanDetails: { marginBottom: 10 },
    detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
    detailText: { marginLeft: 8, fontSize: 14, color: theme.colors.text },
    scanFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    scanDate: { fontSize: 12, color: theme.colors.textSecondary },
    scoreChange: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
    scoreChangeText: { fontSize: 12, fontWeight: 'bold' },
  });

export default HistoryScreen;
