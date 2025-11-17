// src/database/database.js

import SQLite from 'react-native-sqlite-storage';

SQLite.DEBUG(false);
SQLite.enablePromise(true);

class DatabaseManager {
  constructor() {
    this.db = null;
  }

  // Initialize database
  async initDatabase() {
    try {
      this.db = await SQLite.openDatabase({
        name: 'BinWise.db',
        location: 'default',
      });
      await this.createTables();
      console.log('Database initialized successfully');
    } catch (error) {
      console.error('Database initialization error:', error);
      throw error;
    }
  }

  // Create tables
  async createTables() {
    const createUsersTable = `
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        firebase_uid TEXT UNIQUE,
        email TEXT,
        display_name TEXT,
        score INTEGER DEFAULT 0,
        carbon_credits REAL DEFAULT 0.0,
        water_saved INTEGER DEFAULT 0,
        co2_reduced REAL DEFAULT 0.0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;

    const createScansTable = `
      CREATE TABLE IF NOT EXISTS scans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        item_name TEXT,
        biodegradable BOOLEAN,
        recyclability_score INTEGER,
        material_type TEXT,
        user_choice TEXT,
        score_change INTEGER,
        confidence REAL,
        gemini_analysis TEXT,
        reuse_suggestions TEXT,
        image_path TEXT,
        carbon_credits_earned REAL DEFAULT 0.0,
        water_saved INTEGER DEFAULT 0,
        co2_reduced REAL DEFAULT 0.0,
         is_duplicate BOOLEAN DEFAULT 0,
        duplicate_warning_shown BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id)
      )
    `;

    const createEducationTable = `
      CREATE TABLE IF NOT EXISTS education_content (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT,
        content TEXT,
        category TEXT,
        is_custom BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `;

    const createCarbonCreditsTable = `
      CREATE TABLE IF NOT EXISTS carbon_credits_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        scan_id INTEGER,
        credits_earned REAL,
        calculation_details TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users (id),
        FOREIGN KEY (scan_id) REFERENCES scans (id)
      )
    `;

    await this.db.executeSql(createUsersTable);
    await this.db.executeSql(createScansTable);
    await this.db.executeSql(createEducationTable);
    await this.db.executeSql(createCarbonCreditsTable);
    await this.addNewColumnsIfNotExist();
    await this.insertDefaultEducationContent();
  }

  // Add new columns to existing tables (for backward compatibility)
  async addNewColumnsIfNotExist() {
    try {
      await this.db.executeSql('ALTER TABLE users ADD COLUMN carbon_credits REAL DEFAULT 0.0').catch(() => {});
      await this.db.executeSql('ALTER TABLE users ADD COLUMN water_saved INTEGER DEFAULT 0').catch(() => {});
      await this.db.executeSql('ALTER TABLE users ADD COLUMN co2_reduced REAL DEFAULT 0.0').catch(() => {});
      await this.db.executeSql('ALTER TABLE scans ADD COLUMN material_type TEXT').catch(() => {});
      await this.db.executeSql('ALTER TABLE scans ADD COLUMN carbon_credits_earned REAL DEFAULT 0.0').catch(() => {});
      await this.db.executeSql('ALTER TABLE scans ADD COLUMN water_saved INTEGER DEFAULT 0').catch(() => {});
      await this.db.executeSql('ALTER TABLE scans ADD COLUMN co2_reduced REAL DEFAULT 0.0').catch(() => {});
      await this.db.executeSql('ALTER TABLE scans ADD COLUMN is_duplicate BOOLEAN DEFAULT 0').catch(() => {});
    await this.db.executeSql('ALTER TABLE scans ADD COLUMN duplicate_warning_shown BOOLEAN DEFAULT 0').catch(() => {});
    } catch (error) {
      console.log('Columns may already exist or other error:', error.message);
    }
  }

  // Insert default education content
  async insertDefaultEducationContent() {
    const defaultContent = [
      {
        title: 'Plastic Recycling Basics',
        content: 'Learn about different types of plastics and how to recycle them properly. Look for recycling codes on plastic items.',
        category: 'recycling',
      },
      {
        title: 'Composting Organic Waste',
        content: 'Turn your organic waste into nutrient-rich compost for your garden. Include fruit peels, vegetable scraps, and coffee grounds.',
        category: 'composting',
      },
      {
        title: 'Electronic Waste Disposal',
        content: 'E-waste contains harmful materials but also valuable metals. Take electronic items to certified e-waste recycling centers.',
        category: 'electronics',
      },
      {
        title: 'Reduce, Reuse, Recycle',
        content: 'The 3 Rs hierarchy: First try to reduce consumption, then reuse items, and finally recycle what cannot be reused.',
        category: 'general',
      },
    ];

    for (const content of defaultContent) {
      try {
        await this.db.executeSql(
          'INSERT OR IGNORE INTO education_content (title, content, category, is_custom) VALUES (?, ?, ?, 0)',
          [content.title, content.content, content.category],
        );
      } catch (error) {
        console.error('Error inserting default education content:', error);
      }
    }
  }

  // Create user
  async createUser(firebaseUid, email, displayName = '') {
    try {
      const result = await this.db.executeSql(
        'INSERT OR REPLACE INTO users (firebase_uid, email, display_name) VALUES (?, ?, ?)',
        [firebaseUid, email, displayName],
      );
      return result[0].insertId;
    } catch (error) {
      console.error('Create user error:', error);
      throw error;
    }
  }

  // Get user
  async getUser(firebaseUid) {
    try {
      const result = await this.db.executeSql(
        'SELECT * FROM users WHERE firebase_uid = ?',
        [firebaseUid],
      );
      return result[0].rows.length > 0 ? result[0].rows.item(0) : null;
    } catch (error) {
      console.error('Get user error:', error);
      return null;
    }
  }

  // ===== NEW METHOD: Get All Users =====
  async getAllUsers() {
    try {
      const result = await this.db.executeSql(
        'SELECT * FROM users ORDER BY score DESC',
        [],
      );
      
      const users = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        const user = result[0].rows.item(i);
        users.push({
          userId: user.firebase_uid,
          displayName: user.display_name || 'Anonymous User',
          email: user.email,
          score: user.score || 0,
          carbonCredits: user.carbon_credits || 0,
          waterSaved: user.water_saved || 0,
          co2Reduced: user.co2_reduced || 0,
          createdAt: user.created_at,
          updatedAt: user.updated_at,
        });
      }
      
      console.log(`✅ [DATABASE] Retrieved ${users.length} users`);
      return users;
    } catch (error) {
      console.error('❌ [DATABASE] Get all users error:', error);
      return [];
    }
  }

  // Update user score
  async updateUserScore(firebaseUid, scoreChange) {
    try {
      await this.db.executeSql(
        'UPDATE users SET score = score + ?, updated_at = CURRENT_TIMESTAMP WHERE firebase_uid = ?',
        [scoreChange, firebaseUid],
      );
    } catch (error) {
      console.error('Update score error:', error);
      throw error;
    }
  }

  // Save scan result with carbon credits data
  async saveScanResult(firebaseUid, scanData) {
    try {
      const user = await this.getUser(firebaseUid);
      if (!user) throw new Error('User not found');

      const carbonCredits = scanData.carbon_credits_earned || 0;
      const waterSaved = scanData.water_saved || 0;
      const co2Reduced = scanData.co2_reduced || 0;

      const result = await this.db.executeSql(
        `INSERT INTO scans
        (user_id, item_name, biodegradable, recyclability_score, user_choice, score_change, confidence, gemini_analysis, reuse_suggestions, image_path, carbon_credits_earned, water_saved, co2_reduced)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user.id,
          scanData.item_name,
          scanData.biodegradable ? 1 : 0,
          scanData.recyclability_score,
          scanData.user_choice,
          scanData.score_change,
          scanData.confidence || 0.9,
          scanData.gemini_analysis || '',
          JSON.stringify(scanData.reuse_suggestions || []),
          scanData.image_path,
          carbonCredits,
          waterSaved,
          co2Reduced,
        ],
      );

      await this.updateUserCarbonCredits(firebaseUid, carbonCredits, waterSaved, co2Reduced);
      return result[0].insertId;
    } catch (error) {
      console.error('Save scan error:', error);
      throw error;
    }
  }

  // Update user's carbon credits and environmental impact
  async updateUserCarbonCredits(firebaseUid, carbonCredits, waterSaved, co2Reduced) {
    try {
      await this.db.executeSql(
        `UPDATE users SET
        carbon_credits = carbon_credits + ?,
        water_saved = water_saved + ?,
        co2_reduced = co2_reduced + ?,
        updated_at = CURRENT_TIMESTAMP
        WHERE firebase_uid = ?`,
        [carbonCredits, waterSaved, co2Reduced, firebaseUid],
      );
    } catch (error) {
      console.error('Update user carbon credits error:', error);
      throw error;
    }
  }

  // Get user scans
  async getUserScans(firebaseUid, limit = 50) {
    try {
      const user = await this.getUser(firebaseUid);
      if (!user) return [];

      const result = await this.db.executeSql(
        `SELECT * FROM scans WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
        [user.id, limit],
      );

      const scans = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        const scan = result[0].rows.item(i);
        scan.reuse_suggestions = JSON.parse(scan.reuse_suggestions || '[]');
        scans.push(scan);
      }

      return scans;
    } catch (error) {
      console.error('Get user scans error:', error);
      return [];
    }
  }

  // Get leaderboard data (top users by carbon credits)
  async getLeaderboard(limit = 10) {
    try {
      const result = await this.db.executeSql(
        'SELECT display_name, score, carbon_credits, water_saved, co2_reduced FROM users WHERE carbon_credits > 0 ORDER BY carbon_credits DESC LIMIT ?',
        [limit],
      );

      const leaderboard = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        const user = result[0].rows.item(i);
        leaderboard.push({
          id: i + 1,
          name: user.display_name || 'EcoWarrior',
          score: user.score,
          carbonCredits: Math.round(user.carbon_credits * 100) / 100,
          waterSaved: user.water_saved,
          co2Reduced: Math.round(user.co2_reduced * 100) / 100,
        });
      }

      return leaderboard;
    } catch (error) {
      console.error('Get leaderboard error:', error);
      return [];
    }
  }

  // Get user's environmental impact stats
  async getUserImpactStats(firebaseUid) {
    try {
      const user = await this.getUser(firebaseUid);
      const scans = await this.getUserScans(firebaseUid);

      if (!user) return null;

      return {
        totalScans: scans.length,
        carbonCredits: Math.round((user.carbon_credits || 0) * 100) / 100,
        waterSaved: user.water_saved || 0,
        co2Reduced: Math.round((user.co2_reduced || 0) * 100) / 100,
        treesEquivalent: Math.floor(scans.length / 20),
        score: user.score,
      };
    } catch (error) {
      console.error('Get user impact stats error:', error);
      return null;
    }
  }

  // Get scan statistics by category
  async getScanStatistics(firebaseUid) {
    try {
      const user = await this.getUser(firebaseUid);
      if (!user) return null;

      const result = await this.db.executeSql(
        `SELECT
        COUNT(*) as total_scans,
        SUM(CASE WHEN biodegradable = 1 THEN 1 ELSE 0 END) as biodegradable_items,
        SUM(CASE WHEN user_choice = 'recycle' THEN 1 ELSE 0 END) as recycled_items,
        AVG(recyclability_score) as avg_recyclability,
        SUM(carbon_credits_earned) as total_credits,
        SUM(water_saved) as total_water_saved,
        SUM(co2_reduced) as total_co2_reduced
        FROM scans WHERE user_id = ?`,
        [user.id],
      );

      if (result[0].rows.length > 0) {
        const stats = result[0].rows.item(0);
        return {
          totalScans: stats.total_scans,
          biodegradableItems: stats.biodegradable_items,
          recycledItems: stats.recycled_items,
          averageRecyclability: Math.round(stats.avg_recyclability * 10) / 10,
          totalCredits: Math.round(stats.total_credits * 100) / 100,
          totalWaterSaved: stats.total_water_saved,
          totalCo2Reduced: Math.round(stats.total_co2_reduced * 100) / 100,
        };
      }

      return null;
    } catch (error) {
      console.error('Get scan statistics error:', error);
      return null;
    }
  }

  // Get top performing items (highest carbon credit earners)
  async getTopPerformingItems(firebaseUid, limit = 5) {
    try {
      const user = await this.getUser(firebaseUid);
      if (!user) return [];

      const result = await this.db.executeSql(
        `SELECT item_name, carbon_credits_earned, water_saved, co2_reduced, user_choice, created_at
        FROM scans WHERE user_id = ? AND carbon_credits_earned > 0
        ORDER BY carbon_credits_earned DESC LIMIT ?`,
        [user.id, limit],
      );

      const topItems = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        const item = result[0].rows.item(i);
        topItems.push({
          itemName: item.item_name,
          creditsEarned: Math.round(item.carbon_credits_earned * 100) / 100,
          waterSaved: item.water_saved,
          co2Reduced: Math.round(item.co2_reduced * 100) / 100,
          choice: item.user_choice,
          date: item.created_at,
        });
      }

      return topItems;
    } catch (error) {
      console.error('Get top performing items error:', error);
      return [];
    }
  }

  // Update carbon credits for existing scan
  async updateScanCarbonCredits(scanId, carbonCredits, waterSaved, co2Reduced) {
    try {
      await this.db.executeSql(
        `UPDATE scans SET
        carbon_credits_earned = ?,
        water_saved = ?,
        co2_reduced = ?
        WHERE id = ?`,
        [carbonCredits, waterSaved, co2Reduced, scanId],
      );
    } catch (error) {
      console.error('Update scan carbon credits error:', error);
      throw error;
    }
  }

  // Recalculate all user carbon credits
  async recalculateUserCarbonCredits(firebaseUid) {
    try {
      const user = await this.getUser(firebaseUid);
      if (!user) throw new Error('User not found');

      const result = await this.db.executeSql(
        `SELECT
        SUM(carbon_credits_earned) as total_credits,
        SUM(water_saved) as total_water,
        SUM(co2_reduced) as total_co2
        FROM scans WHERE user_id = ?`,
        [user.id],
      );

      if (result[0].rows.length > 0) {
        const totals = result[0].rows.item(0);
        await this.db.executeSql(
          `UPDATE users SET
          carbon_credits = ?,
          water_saved = ?,
          co2_reduced = ?,
          updated_at = CURRENT_TIMESTAMP
          WHERE firebase_uid = ?`,
          [
            totals.total_credits || 0,
            totals.total_water || 0,
            totals.total_co2 || 0,
            firebaseUid,
          ],
        );
      }
    } catch (error) {
      console.error('Recalculate user carbon credits error:', error);
      throw error;
    }
  }

  // Get monthly carbon credits trend
  async getMonthlyCarbonTrend(firebaseUid, months = 6) {
    try {
      const user = await this.getUser(firebaseUid);
      if (!user) return [];

      const result = await this.db.executeSql(
        `SELECT
        strftime('%Y-%m', created_at) as month,
        SUM(carbon_credits_earned) as credits,
        COUNT(*) as scans
        FROM scans
        WHERE user_id = ?
        AND created_at >= date('now', '-${months} months')
        GROUP BY strftime('%Y-%m', created_at)
        ORDER BY month DESC`,
        [user.id],
      );

      const trend = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        const row = result[0].rows.item(i);
        trend.push({
          month: row.month,
          credits: Math.round(row.credits * 100) / 100,
          scans: row.scans,
        });
      }

      return trend;
    } catch (error) {
      console.error('Get monthly carbon trend error:', error);
      return [];
    }
  }

  // Get education content
  async getEducationContent() {
    try {
      const result = await this.db.executeSql(
        'SELECT * FROM education_content ORDER BY created_at DESC',
      );

      const content = [];
      for (let i = 0; i < result[0].rows.length; i++) {
        content.push(result[0].rows.item(i));
      }

      return content;
    } catch (error) {
      console.error('Get education content error:', error);
      return [];
    }
  }

  // Add education content
  async addEducationContent(title, content, category) {
    try {
      const result = await this.db.executeSql(
        'INSERT INTO education_content (title, content, category, is_custom) VALUES (?, ?, ?, 1)',
        [title, content, category],
      );
      return result[0].insertId;
    } catch (error) {
      console.error('Add education content error:', error);
      throw error;
    }
  }

  // Update education content
  async updateEducationContent(id, title, content, category) {
    try {
      await this.db.executeSql(
        'UPDATE education_content SET title = ?, content = ?, category = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        [title, content, category, id],
      );
    } catch (error) {
      console.error('Update education content error:', error);
      throw error;
    }
  }

  // Delete education content
  async deleteEducationContent(id) {
    try {
      await this.db.executeSql(
        'DELETE FROM education_content WHERE id = ? AND is_custom = 1',
        [id],
      );
    } catch (error) {
      console.error('Delete education content error:', error);
      throw error;
    }
  }

  // Database maintenance and cleanup
  async cleanupOldData(daysToKeep = 365) {
    try {
      await this.db.executeSql(
        `DELETE FROM scans WHERE created_at < date('now', '-${daysToKeep} days')`,
      );
      await this.db.executeSql(
        `DELETE FROM carbon_credits_history WHERE created_at < date('now', '-${daysToKeep} days')`,
      );
      console.log(`Cleaned up data older than ${daysToKeep} days`);
    } catch (error) {
      console.error('Cleanup old data error:', error);
    }
  }

  // Get database info for debugging
  async getDatabaseInfo() {
    try {
      const users = await this.db.executeSql('SELECT COUNT(*) as count FROM users');
      const scans = await this.db.executeSql('SELECT COUNT(*) as count FROM scans');
      const education = await this.db.executeSql('SELECT COUNT(*) as count FROM education_content');

      return {
        users: users[0].rows.item(0).count,
        scans: scans[0].rows.item(0).count,
        education: education[0].rows.item(0).count,
      };
    } catch (error) {
      console.error('Get database info error:', error);
      return null;
    }
  }
}

export default new DatabaseManager();
