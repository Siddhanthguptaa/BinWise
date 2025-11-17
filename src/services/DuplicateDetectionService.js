// src/services/DuplicateDetectionService.js
import AsyncStorage from '@react-native-async-storage/async-storage';
import crypto from 'crypto-js';

/**
 * IMPROVED Hybrid Duplicate Detection System
 * FINAL FIX: Cleanup happens only on register, not on check
 */
class DuplicateDetectionService {
  constructor() {
    this.COOLDOWN_MINUTES = 5;
    this.STORAGE_KEY = '@binwise_scan_signatures';
    this.scanSignatures = [];
  }

  async initialize() {
    try {
      const stored = await AsyncStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        this.scanSignatures = JSON.parse(stored);
        console.log(`✅ [DUPLICATE] Loaded ${this.scanSignatures.length} scan signatures`);
      } else {
        this.scanSignatures = [];
      }
    } catch (error) {
      console.error('❌ [DUPLICATE] Failed to load signatures:', error);
      this.scanSignatures = [];
    }
  }

  generateImageHash(base64Image) {
    try {
      if (!base64Image || base64Image.length < 500) {
        return null;
      }

      const sampleSize = 500;
      const samples = [];
      
      const positions = [
        0,
        Math.floor(base64Image.length * 0.25),
        Math.floor(base64Image.length * 0.5),
        Math.floor(base64Image.length * 0.75),
        base64Image.length - sampleSize
      ];

      positions.forEach(pos => {
        if (pos >= 0 && pos + sampleSize <= base64Image.length) {
          samples.push(base64Image.substring(pos, pos + sampleSize));
        }
      });

      const compositeHash = samples.map(s => crypto.SHA256(s).toString().substring(0, 8)).join('');
      return crypto.SHA256(compositeHash).toString().substring(0, 16);
    } catch (error) {
      console.error('❌ [DUPLICATE] Image hash failed:', error);
      return null;
    }
  }

  generateItemFingerprint(itemData) {
    const {
      item_name = 'unknown',
      material_type = 'other',
      recyclability_score = 0,
    } = itemData;

    const normalizedName = item_name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .trim();

    const roundedScore = Math.round(recyclability_score / 2) * 2;
    const composite = `${normalizedName}_${material_type.toLowerCase()}_${roundedScore}`;
    return crypto.MD5(composite).toString().substring(0, 12);
  }

  generateMockTxHash(userId, itemFingerprint, timestamp) {
    const roundedTime = this.roundToInterval(timestamp, this.COOLDOWN_MINUTES);
    const txData = `${userId}_${itemFingerprint}_${roundedTime}`;
    return crypto.SHA256(txData).toString().substring(0, 20);
  }

  roundToInterval(timestamp, minutes) {
    const ms = minutes * 60 * 1000;
    return Math.floor(timestamp / ms) * ms;
  }

  calculateHashSimilarity(hash1, hash2) {
    if (!hash1 || !hash2 || hash1.length !== hash2.length) {
      return 0;
    }

    let matches = 0;
    for (let i = 0; i < hash1.length; i++) {
      if (hash1[i] === hash2[i]) matches++;
    }

    return matches / hash1.length;
  }

  /**
   * MAIN METHOD: Check if scan is duplicate
   * ✅ FIXED: Don't cleanup during check - just filter expired ones
   */
  async checkDuplicate(userId, base64Image, itemData) {
    await this.initialize();

    const now = Date.now();
    const cooldownMs = this.COOLDOWN_MINUTES * 60 * 1000;

    const imageHash = this.generateImageHash(base64Image);
    const itemFingerprint = this.generateItemFingerprint(itemData);
    const mockTxHash = this.generateMockTxHash(userId, itemFingerprint, now);

    // ✅ FIX: Filter valid signatures without modifying storage
    const validSignatures = this.scanSignatures.filter(sig => {
      const age = now - sig.timestamp;
      return age < cooldownMs;
    });

    console.log('🔍 [DUPLICATE] Checking:', {
      totalStored: this.scanSignatures.length,
      validWithinWindow: validSignatures.length,
      imageHash: imageHash?.substring(0, 8),
      itemFingerprint,
    });

    let bestMatch = null;
    let highestConfidence = 0;

    validSignatures.forEach((sig, index) => {
      const timeDiff = now - sig.timestamp;
      
      // Only check same user
      if (sig.userId !== userId) return;

      let confidence = 0;
      let matchReasons = [];

      // 1. Item fingerprint exact match (40 points)
      const itemMatch = sig.itemFingerprint === itemFingerprint;
      if (itemMatch) {
        confidence += 40;
        matchReasons.push('item_metadata');
      }

      // 2. Image hash fuzzy match (35 points if >70% similar)
      if (imageHash && sig.imageHash) {
        const similarity = this.calculateHashSimilarity(imageHash, sig.imageHash);
        if (similarity >= 0.7) {
          confidence += Math.floor(similarity * 35);
          matchReasons.push(`image_${Math.floor(similarity * 100)}%`);
        }
      }

      // 3. Mock tx hash match (25 points)
      const txMatch = sig.mockTxHash === mockTxHash;
      if (txMatch) {
        confidence += 25;
        matchReasons.push('blockchain_tx');
      }

      const ageMinutes = Math.floor(timeDiff / 60000);
      console.log(`   [${index + 1}/${validSignatures.length}] ${sig.itemName}: confidence=${confidence}, age=${ageMinutes}min`);

      if (confidence > highestConfidence) {
        highestConfidence = confidence;
        bestMatch = {
          ...sig,
          confidence,
          matchReasons,
          timeDiff,
        };
      }
    });

    const DUPLICATE_THRESHOLD = 60;

    if (bestMatch && highestConfidence >= DUPLICATE_THRESHOLD) {
      const ageMinutes = Math.floor(bestMatch.timeDiff / 60000);
      console.log(`⚠️ [DUPLICATE] MATCH! confidence=${highestConfidence}, age=${ageMinutes}min`);
      console.log(`   Reasons: ${bestMatch.matchReasons.join(', ')}`);
      
      return {
        isDuplicate: true,
        matchedScan: bestMatch,
        ageMinutes,
        confidence: highestConfidence,
        matchReasons: bestMatch.matchReasons,
      };
    }

    console.log('✅ [DUPLICATE] No match - unique scan');
    return { isDuplicate: false, matchedScan: null };
  }

  /**
   * Register a new scan signature
   * ✅ FIXED: Cleanup happens HERE, not during check
   */
  async registerScan(userId, base64Image, itemData) {
    await this.initialize();

    // ✅ Cleanup expired signatures BEFORE registering
    await this.cleanupExpiredSignatures();

    const now = Date.now();
    const imageHash = this.generateImageHash(base64Image);
    const itemFingerprint = this.generateItemFingerprint(itemData);
    const mockTxHash = this.generateMockTxHash(userId, itemFingerprint, now);

    const signature = {
      userId,
      imageHash,
      itemFingerprint,
      mockTxHash,
      timestamp: now,
      itemName: itemData.item_name || 'Unknown',
      materialType: itemData.material_type || 'other',
    };

    this.scanSignatures.push(signature);
    await this.persistSignatures();

    console.log('✅ [DUPLICATE] Registered scan:', {
      item: signature.itemName,
      totalNow: this.scanSignatures.length,
      txHash: mockTxHash.substring(0, 10),
    });
  }

  /**
   * Clean up signatures older than cooldown period
   */
  async cleanupExpiredSignatures() {
    const now = Date.now();
    const cooldownMs = this.COOLDOWN_MINUTES * 60 * 1000;
    const before = this.scanSignatures.length;

    this.scanSignatures = this.scanSignatures.filter(sig => {
      const age = now - sig.timestamp;
      return age < cooldownMs;
    });

    if (before !== this.scanSignatures.length) {
      await this.persistSignatures();
      console.log(`🧹 [DUPLICATE] Cleaned ${before - this.scanSignatures.length} expired (older than ${this.COOLDOWN_MINUTES}min)`);
    }
  }

  async persistSignatures() {
    try {
      await AsyncStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.scanSignatures));
    } catch (error) {
      console.error('❌ [DUPLICATE] Failed to persist:', error);
    }
  }

  async getUserRecentScans(userId, limit = 10) {
    await this.initialize();
    return this.scanSignatures
      .filter(sig => sig.userId === userId)
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, limit)
      .map(sig => ({
        itemName: sig.itemName,
        materialType: sig.materialType,
        ageMinutes: Math.floor((Date.now() - sig.timestamp) / 60000),
        txHash: sig.mockTxHash.substring(0, 10),
      }));
  }

  async clearAll() {
    this.scanSignatures = [];
    await AsyncStorage.removeItem(this.STORAGE_KEY);
    console.log('🗑️ [DUPLICATE] All signatures cleared');
  }
}

export default new DuplicateDetectionService();
