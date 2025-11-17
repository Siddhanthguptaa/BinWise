// src/services/ImpactCacheService.js
import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_KEY = '@binwise_impact_cache';
const CACHE_EXPIRY = 5 * 60 * 1000; // 5 minutes

class ImpactCacheService {
  // Save dashboard data to cache
  async saveDashboardCache(data) {
    try {
      const cacheData = {
        data,
        timestamp: Date.now(),
      };
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cacheData));
      console.log('✅ [CACHE] Dashboard data saved');
    } catch (error) {
      console.error('❌ [CACHE] Save failed:', error);
    }
  }

  // Get cached dashboard data
  async getDashboardCache() {
    try {
      const cached = await AsyncStorage.getItem(CACHE_KEY);
      if (!cached) {
        console.log('ℹ️ [CACHE] No cached data found');
        return null;
      }

      const { data, timestamp } = JSON.parse(cached);
      const age = Date.now() - timestamp;

      // Return cache even if expired (it's better than loading screen)
      console.log(`📦 [CACHE] Loaded (age: ${Math.round(age / 1000)}s)`);
      return {
        data,
        isStale: age > CACHE_EXPIRY,
      };
    } catch (error) {
      console.error('❌ [CACHE] Read failed:', error);
      return null;
    }
  }

  // Clear cache
  async clearCache() {
    try {
      await AsyncStorage.removeItem(CACHE_KEY);
      console.log('🗑️ [CACHE] Cleared');
    } catch (error) {
      console.error('❌ [CACHE] Clear failed:', error);
    }
  }
}

export default new ImpactCacheService();
