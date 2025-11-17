// src/services/CarbonCreditsService.js

class CarbonCreditsService {
  constructor() {
    this.blockchainTransactions = []; // Mock blockchain ledger
    this.creditExchangeRate = 0.05; // 1 carbon credit = $0.05 (mock)
  }

  // ===== NEW POINT CALCULATION SYSTEM =====
  /**
   * Calculate points based on carbon & water credits + reusability logic
   * NEW RULES:
   * - Disposal (throw) of low reusability (≤5): +1 point
   * - Disposal (throw) of high reusability (>5): DEDUCT (carbon + water credits)
   * - Reuse (recycle) any score: +(carbon + water credits)
   * - Reuse (recycle) low reusability (≤5): BONUS +2 points
   * - Duplicate scan: -1 point + warning
   */
  calculatePoints(choice, reusabilityScore, carbonCredits, waterCredits, isDuplicate = false) {
    // Duplicate scan penalty
    if (isDuplicate) {
      console.log('⚠️ [POINTS] Duplicate scan detected: 0 point');
      return {
        points: 0,
        reason: 'duplicate_scan_penalty',
        warning: '⚠️ Duplicate scan detected! You\'ve already scanned this item recently.',
      };
    }

    const baseCredits = carbonCredits + waterCredits;

    if (choice === 'throw') {
      // Disposal logic
      if (reusabilityScore <= 5) {
        // Proper disposal of hard-to-reuse item
        console.log('✅ [POINTS] Proper disposal of low-reusability item: +1');
        return {
          points: 1,
          reason: 'proper_disposal',
          carbonCredits: 0,
          waterCredits: 0,
        };
      } else {
        // Penalty for wasting reusable item
        const penalty = -(baseCredits);
        console.log(`❌ [POINTS] Wasting reusable item (score ${reusabilityScore}): ${penalty} points`);
        return {
          points: penalty,
          reason: 'waste_penalty',
          carbonCredits: 0,
          waterCredits: 0,
        };
      }
    } else if (choice === 'recycle') {
      // Reuse/recycle logic
      let totalPoints = baseCredits;
      let bonus = 0;

      if (reusabilityScore <= 5) {
        // Bonus for creatively reusing low-reusability item
        bonus = 2;
        totalPoints += bonus;
        console.log(`🌟 [POINTS] Creative reuse bonus: +${bonus} points`);
      }

      console.log(`♻️ [POINTS] Reuse reward: ${totalPoints} points (base: ${baseCredits}, bonus: ${bonus})`);
      return {
        points: totalPoints,
        reason: reusabilityScore <= 5 ? 'creative_reuse' : 'standard_reuse',
        carbonCredits,
        waterCredits,
        bonus,
      };
    }

    return { points: 0, reason: 'no_action' };
  }

  // ===== CARBON & WATER CREDITS CALCULATION =====
  calculateCarbonCredits(scans) {
    if (!scans || scans.length === 0) {
      return {
        totalCredits: 0,
        waterCredits: 0,
        co2Reduced: 0,
        waterSaved: 0,
        breakdown: [],
        summary: 'No scans available for carbon credit calculation.',
        blockchainVerified: false,
      };
    }

    console.log('💚 [CARBON] Calculating credits locally for', scans.length, 'scans');

    let totalCo2 = 0; // kg CO2e
    let totalWater = 0; // liters
    const breakdown = [];

    // Material-specific carbon and water savings
    const materialImpact = {
      // METALS (Highest impact)
      aluminum: { co2: 8.0, water: 95, credits: 8.0 },
      aluminium: { co2: 8.0, water: 95, credits: 8.0 },
      metal: { co2: 8.0, water: 90, credits: 8.0 },

      // E-WASTE (Very high impact)
      electronic: { co2: 5.0, water: 80, credits: 5.0 },

      // PLASTICS (High impact)
      plastic: { co2: 1.1, water: 25, credits: 1.1 },

      // TEXTILES (Moderate-high)
      textile: { co2: 1.5, water: 35, credits: 1.5 },

      // PAPER (Moderate)
      paper: { co2: 0.5, water: 20, credits: 0.5 },

      // GLASS (Low-moderate)
      glass: { co2: 0.3, water: 10, credits: 0.3 },

      // ORGANIC (Low but methane prevention)
      organic: { co2: 0.4, water: 15, credits: 0.4 },

      // CARDBOARD (Low)
      cardboard: { co2: 0.3, water: 12, credits: 0.3 },

      // OTHER (Conservative estimate)
      other: { co2: 0.5, water: 10, credits: 0.5 },
    };

    scans.forEach(scan => {
      const choice = scan.userChoice || scan.user_choice || scan.userchoice;
      const material = (
        scan.materialType ||
        scan.material_type ||
        scan.materialtype ||
        'other'
      ).toLowerCase().trim();

      const recyclability =
        scan.recyclabilityScore ||
        scan.recyclability_score ||
        scan.recyclabilityscore ||
        5;

      // Get base impact
      const impact = materialImpact[material] || {
        co2: recyclability >= 8 ? 1.2 : recyclability >= 5 ? 0.7 : 0.4,
        water: recyclability >= 8 ? 30 : recyclability >= 5 ? 18 : 10,
        credits: recyclability >= 8 ? 1.2 : recyclability >= 5 ? 0.7 : 0.4,
      };

      let itemCo2 = 0;
      let itemWater = 0;
      let itemCredits = 0;

      if (choice === 'recycle') {
        // Full credits for recycling/reusing
        itemCo2 = impact.co2;
        itemWater = impact.water;
        itemCredits = impact.credits / 1000; // Convert to tonnes
      } else if (choice === 'compost' && material === 'organic') {
        // Bonus for composting
        itemCo2 = impact.co2 * 1.2;
        itemWater = impact.water * 1.2;
        itemCredits = (impact.credits * 1.2) / 1000;
      } else {
        // No credits for disposal
        itemCo2 = 0;
        itemWater = 0;
        itemCredits = 0;
      }

      totalCo2 += itemCo2;
      totalWater += itemWater;

      breakdown.push({
        item: scan.itemName || scan.item_name || 'Unknown Item',
        material,
        creditsEarned: itemCredits,
        waterSaved: itemWater,
        co2Saved: itemCo2,
        action: choice,
        timestamp: scan.timestamp || scan.created_at || new Date().toISOString(),
      });
    });

    const totalCredits = totalCo2 / 1000; // Carbon credits in tonnes
    const waterCredits = totalWater / 100; // Water credits (1 credit = 100L saved)

    console.log('✅ [CARBON] Calculation complete:');
    console.log(`  Carbon Credits: ${totalCredits.toFixed(3)} tonnes`);
    console.log(`  Water Credits: ${waterCredits.toFixed(2)} units`);

    return {
      totalCredits: parseFloat(totalCredits.toFixed(3)),
      waterCredits: parseFloat(waterCredits.toFixed(2)),
      co2Reduced: parseFloat(totalCo2.toFixed(2)),
      waterSaved: totalWater,
      breakdown,
      summary: `Calculated for ${scans.length} recycled items`,
      blockchainVerified: true, // Mock
    };
  }

  // ===== BLOCKCHAIN SIMULATION (MOCK) =====
  async verifyCreditsOnBlockchain(credits, userId) {
    await new Promise(resolve => setTimeout(resolve, 1500));

    const transaction = {
      txHash: this.generateMockTxHash(),
      timestamp: new Date().toISOString(),
      userId,
      carbonCredits: credits.totalCredits,
      waterCredits: credits.waterCredits,
      status: 'confirmed',
      blockNumber: Math.floor(Math.random() * 1000000) + 500000,
      gasUsed: '0.00021 ETH',
      networkFee: '$0.15',
    };

    this.blockchainTransactions.push(transaction);
    console.log('⛓️ [BLOCKCHAIN] Transaction verified:', transaction.txHash);
    return transaction;
  }

  generateMockTxHash() {
    const chars = '0123456789abcdef';
    let hash = '0x';
    for (let i = 0; i < 64; i++) {
      hash += chars[Math.floor(Math.random() * chars.length)];
    }
    return hash;
  }

  async getBlockchainHistory(userId) {
    return this.blockchainTransactions.filter(tx => tx.userId === userId);
  }

  // ===== MARKETPLACE & REWARDS (MOCK) =====
  async getMarketplacePrices() {
    return {
      carbonCredit: { price: 0.05, change24h: '+2.3%', volume24h: '1.2M credits' },
      waterCredit: { price: 0.08, change24h: '+1.8%', volume24h: '800K credits' },
      lastUpdated: new Date().toISOString(),
    };
  }

  async getPartnerRewards() {
    return [
      { id: 1, partner: 'EcoStore', reward: '$5 discount', cost: 100, type: 'carbon', logo: '🌿' },
      { id: 2, partner: 'GreenMarket', reward: '10% off', cost: 150, type: 'carbon', logo: '🛒' },
      { id: 3, partner: 'WaterConserve', reward: 'Free filter', cost: 50, type: 'water', logo: '💧' },
      { id: 4, partner: 'Plant Initiative', reward: '1 tree', cost: 200, type: 'carbon', logo: '🌳' },
    ];
  }

  async redeemCredits(userId, rewardId, creditType, amount) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    return {
      id: Date.now(),
      userId,
      rewardId,
      creditType,
      amount,
      status: 'pending',
      timestamp: new Date().toISOString(),
      estimatedDelivery: '2-3 business days',
    };
  }

  // ===== ANALYTICS =====
  async predictFutureWaste(historicalScans) {
    if (!historicalScans || historicalScans.length < 5) {
      return {
        nextMonth: { plastic: 0, paper: 0, metal: 0, organic: 0 },
        trend: 'insufficient_data',
        recommendations: ['Scan more items to get personalized predictions'],
      };
    }

    const recentScans = historicalScans.slice(-30);
    const materialCounts = {};

    recentScans.forEach(scan => {
      const material = scan.materialType || scan.material_type || scan.materialtype || 'other';
      materialCounts[material] = (materialCounts[material] || 0) + 1;
    });

    const projection = {};
    Object.keys(materialCounts).forEach(material => {
      projection[material] = Math.round(materialCounts[material] * 2.5);
    });

    const topMaterial = Object.keys(materialCounts).reduce((a, b) =>
      materialCounts[a] > materialCounts[b] ? a : b
    );

    return {
      nextMonth: projection,
      trend: 'increasing',
      co2ImpactProjection: Object.values(projection).reduce((a, b) => a + b, 0) * 0.6,
      recommendations: [
        `You tend to dispose ${topMaterial} items frequently.`,
        `Projected to scan ${Object.values(projection).reduce((a, b) => a + b, 0)} items next month`,
        'Try weekly challenges to reduce waste',
      ],
    };
  }

  async getRecyclableListings() {
    return [
      { id: 1, seller: 'EcoWarrior123', item: 'Clean bottles (x50)', price: 25, location: 'Delhi', image: '♻️', rating: 4.8 },
      { id: 2, seller: 'GreenDreamer', item: 'Cardboard bulk', price: 40, location: 'Mumbai', image: '📦', rating: 4.9 },
      { id: 3, seller: 'UpcycleArtist', item: 'Upcycled tote', price: 60, location: 'Bangalore', image: '👜', rating: 5.0 },
    ];
  }
}

export default new CarbonCreditsService();
