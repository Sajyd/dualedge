// User Model
const { query, getClient } = require('../config');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

const SALT_ROUNDS = 12;

// Rank tier definitions
const RANK_TIERS = {
    bronze: { min: 0, max: 899, icon: '🥉', name: 'Bronze' },
    silver: { min: 900, max: 1199, icon: '🥈', name: 'Silver' },
    gold: { min: 1200, max: 1499, icon: '🥇', name: 'Gold' },
    platinum: { min: 1500, max: 1999, icon: '💎', name: 'Platinum' },
    diamond: { min: 2000, max: 2499, icon: '💠', name: 'Diamond' },
    master: { min: 2500, max: 2999, icon: '👑', name: 'Master' },
    grandmaster: { min: 3000, max: Infinity, icon: '🏆', name: 'Grandmaster' }
};

class User {
    // ==================== AUTHENTICATION ====================
    
    static async create(username, email, password) {
        const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
        
        const result = await query(`
            INSERT INTO users (username, email, password_hash, display_name)
            VALUES ($1, $2, $3, $1)
            RETURNING id, username, email, display_name, level, credits, rank_points, rank_tier, created_at
        `, [username.toLowerCase(), email.toLowerCase(), passwordHash]);
        
        return result.rows[0];
    }
    
    static async findByUsername(username) {
        const result = await query(`
            SELECT * FROM users WHERE username = $1
        `, [username.toLowerCase()]);
        return result.rows[0];
    }
    
    static async findByEmail(email) {
        const result = await query(`
            SELECT * FROM users WHERE email = $1
        `, [email.toLowerCase()]);
        return result.rows[0];
    }
    
    static async findById(id) {
        const result = await query(`
            SELECT * FROM users WHERE id = $1
        `, [id]);
        return result.rows[0];
    }
    
    static async findByDisplayName(displayName) {
        const result = await query(`
            SELECT * FROM users WHERE LOWER(display_name) = LOWER($1)
        `, [displayName]);
        return result.rows[0];
    }
    
    static async verifyPassword(user, password) {
        return await bcrypt.compare(password, user.password_hash);
    }
    
    static async updatePassword(userId, newPassword) {
        const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
        await query(`
            UPDATE users SET password_hash = $2 WHERE id = $1
        `, [userId, passwordHash]);
    }
    
    static async updateLastLogin(userId) {
        await query(`
            UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1
        `, [userId]);
    }
    
    // ==================== SESSIONS ====================
    
    static async createSession(userId, deviceInfo = null, ipAddress = null) {
        const token = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
        
        await query(`
            INSERT INTO sessions (user_id, token_hash, device_info, ip_address, expires_at)
            VALUES ($1, $2, $3, $4, $5)
        `, [userId, tokenHash, deviceInfo, ipAddress, expiresAt]);
        
        return token;
    }
    
    static async verifySession(token) {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        
        const result = await query(`
            SELECT s.*, u.id as user_id, u.username, u.display_name, u.is_banned
            FROM sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.token_hash = $1 AND s.expires_at > CURRENT_TIMESTAMP
        `, [tokenHash]);
        
        if (result.rows[0]) {
            // Update last used
            await query(`
                UPDATE sessions SET last_used_at = CURRENT_TIMESTAMP WHERE token_hash = $1
            `, [tokenHash]);
        }
        
        return result.rows[0];
    }
    
    static async deleteSession(token) {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        await query(`DELETE FROM sessions WHERE token_hash = $1`, [tokenHash]);
    }
    
    static async deleteAllSessions(userId) {
        await query(`DELETE FROM sessions WHERE user_id = $1`, [userId]);
    }
    
    // ==================== PROFILE ====================
    
    static async getProfile(userId) {
        const result = await query(`
            SELECT 
                id, username, email, display_name, avatar_url,
                level, experience, credits, premium_currency,
                rank_points, rank_tier, peak_rank_points,
                total_kills, total_deaths, total_wins, total_losses, total_matches,
                total_playtime_seconds, settings, unlocked_items, equipped_loadout,
                created_at, last_login_at, last_match_at
            FROM users WHERE id = $1
        `, [userId]);
        
        const user = result.rows[0];
        if (user) {
            user.kd_ratio = user.total_deaths > 0 
                ? (user.total_kills / user.total_deaths).toFixed(2) 
                : user.total_kills;
            user.win_rate = user.total_matches > 0 
                ? ((user.total_wins / user.total_matches) * 100).toFixed(1) 
                : 0;
            user.rank_info = RANK_TIERS[user.rank_tier] || RANK_TIERS.bronze;
        }
        
        return user;
    }
    
    static async updateProfile(userId, updates) {
        const allowedFields = ['display_name', 'avatar_url', 'settings', 'equipped_loadout'];
        const setClause = [];
        const values = [];
        let paramIndex = 1;
        
        for (const [key, value] of Object.entries(updates)) {
            if (allowedFields.includes(key)) {
                setClause.push(`${key} = $${paramIndex}`);
                values.push(typeof value === 'object' ? JSON.stringify(value) : value);
                paramIndex++;
            }
        }
        
        if (setClause.length === 0) return null;
        
        values.push(userId);
        const result = await query(`
            UPDATE users SET ${setClause.join(', ')}
            WHERE id = $${paramIndex}
            RETURNING id, username, display_name, avatar_url, settings, equipped_loadout
        `, values);
        
        return result.rows[0];
    }
    
    // ==================== STATS & RANKING ====================
    
    static async updateStats(userId, stats) {
        const client = await getClient();
        
        try {
            await client.query('BEGIN');
            
            // Update stats
            const result = await client.query(`
                UPDATE users SET
                    total_kills = total_kills + $2,
                    total_deaths = total_deaths + $3,
                    total_wins = total_wins + $4,
                    total_losses = total_losses + $5,
                    total_matches = total_matches + 1,
                    total_playtime_seconds = total_playtime_seconds + $6,
                    experience = experience + $7,
                    credits = credits + $8,
                    rank_points = GREATEST(0, rank_points + $9),
                    last_match_at = CURRENT_TIMESTAMP
                WHERE id = $1
                RETURNING rank_points, experience
            `, [
                userId,
                stats.kills || 0,
                stats.deaths || 0,
                stats.won ? 1 : 0,
                stats.won ? 0 : 1,
                stats.playtime || 0,
                stats.experience || 0,
                stats.credits || 0,
                stats.rankChange || 0
            ]);
            
            const newRankPoints = result.rows[0].rank_points;
            const newExperience = result.rows[0].experience;
            
            // Update rank tier based on new points
            const newTier = this.getRankTierFromPoints(newRankPoints);
            
            // Update level based on experience
            const newLevel = this.getLevelFromXp(newExperience);
            
            // Update peak rank if needed
            await client.query(`
                UPDATE users SET 
                    rank_tier = $2,
                    level = $3,
                    peak_rank_points = GREATEST(peak_rank_points, $4)
                WHERE id = $1
            `, [userId, newTier, newLevel, newRankPoints]);
            
            await client.query('COMMIT');
            
            return { rankPoints: newRankPoints, tier: newTier, level: newLevel };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
    
    static getRankTierFromPoints(points) {
        for (const [tier, info] of Object.entries(RANK_TIERS)) {
            if (points >= info.min && points <= info.max) {
                return tier;
            }
        }
        return 'bronze';
    }
    
    static getLevelFromXp(xp) {
        // Each level requires (level * 100) XP
        return Math.floor((-1 + Math.sqrt(1 + 8 * xp / 100)) / 2) + 1;
    }
    
    static getRankInfo(tier) {
        return RANK_TIERS[tier] || RANK_TIERS.bronze;
    }
    
    // ==================== INVENTORY ====================
    
    static async unlockItem(userId, itemId) {
        const result = await query(`
            UPDATE users 
            SET unlocked_items = unlocked_items || $2::jsonb
            WHERE id = $1 AND NOT (unlocked_items ? $3)
            RETURNING unlocked_items
        `, [userId, JSON.stringify([itemId]), itemId]);
        
        return result.rows[0];
    }
    
    static async hasItem(userId, itemId) {
        const result = await query(`
            SELECT unlocked_items ? $2 as has_item
            FROM users WHERE id = $1
        `, [userId, itemId]);
        
        return result.rows[0]?.has_item || false;
    }
    
    static async spendCredits(userId, amount) {
        const result = await query(`
            UPDATE users 
            SET credits = credits - $2
            WHERE id = $1 AND credits >= $2
            RETURNING credits
        `, [userId, amount]);
        
        return result.rows[0];
    }
    
    static async addCredits(userId, amount) {
        const result = await query(`
            UPDATE users SET credits = credits + $2 WHERE id = $1 RETURNING credits
        `, [userId, amount]);
        
        return result.rows[0];
    }
    
    static async addWins(userId, amount) {
        const result = await query(`
            UPDATE users SET total_wins = total_wins + $2 WHERE id = $1 RETURNING total_wins
        `, [userId, amount]);
        
        return result.rows[0];
    }
    
    static async addExperience(userId, amount) {
        const result = await query(`
            UPDATE users SET experience = experience + $2 WHERE id = $1 RETURNING experience, level
        `, [userId, amount]);
        
        const user = result.rows[0];
        if (user) {
            // Recalculate level based on new experience
            const newLevel = this.getLevelFromXp(user.experience);
            if (newLevel !== user.level) {
                await query(`UPDATE users SET level = $2 WHERE id = $1`, [userId, newLevel]);
            }
        }
        
        return result.rows[0];
    }
}

module.exports = User;
module.exports.RANK_TIERS = RANK_TIERS;

