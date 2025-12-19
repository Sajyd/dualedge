// Leaderboard Model
const { query } = require('../config');

class Leaderboard {
    // ==================== GLOBAL LEADERBOARDS ====================
    
    static async getGlobalLeaderboard(limit = 100, offset = 0) {
        const result = await query(`
            SELECT 
                id, username, display_name, avatar_url,
                rank_points, rank_tier, level,
                total_kills, total_deaths, total_wins, total_matches,
                CASE WHEN total_deaths > 0 
                     THEN ROUND(total_kills::numeric / total_deaths, 2) 
                     ELSE total_kills END as kd_ratio,
                CASE WHEN total_matches > 0 
                     THEN ROUND(total_wins::numeric / total_matches * 100, 1) 
                     ELSE 0 END as win_rate,
                RANK() OVER (ORDER BY rank_points DESC) as rank
            FROM users
            WHERE is_banned = FALSE AND total_matches > 0
            ORDER BY rank_points DESC
            LIMIT $1 OFFSET $2
        `, [limit, offset]);
        
        return result.rows;
    }
    
    static async getKillsLeaderboard(limit = 100, offset = 0) {
        const result = await query(`
            SELECT 
                id, username, display_name, avatar_url,
                rank_tier, level, total_kills, total_deaths, total_matches,
                CASE WHEN total_deaths > 0 
                     THEN ROUND(total_kills::numeric / total_deaths, 2) 
                     ELSE total_kills END as kd_ratio,
                RANK() OVER (ORDER BY total_kills DESC) as rank
            FROM users
            WHERE is_banned = FALSE AND total_matches > 0
            ORDER BY total_kills DESC
            LIMIT $1 OFFSET $2
        `, [limit, offset]);
        
        return result.rows;
    }
    
    static async getWinsLeaderboard(limit = 100, offset = 0) {
        const result = await query(`
            SELECT 
                id, username, display_name, avatar_url,
                rank_tier, level, total_wins, total_losses, total_matches,
                CASE WHEN total_matches > 0 
                     THEN ROUND(total_wins::numeric / total_matches * 100, 1) 
                     ELSE 0 END as win_rate,
                RANK() OVER (ORDER BY total_wins DESC) as rank
            FROM users
            WHERE is_banned = FALSE AND total_matches > 0
            ORDER BY total_wins DESC
            LIMIT $1 OFFSET $2
        `, [limit, offset]);
        
        return result.rows;
    }
    
    static async getKDLeaderboard(limit = 100, offset = 0, minMatches = 10) {
        const result = await query(`
            SELECT 
                id, username, display_name, avatar_url,
                rank_tier, level, total_kills, total_deaths, total_matches,
                CASE WHEN total_deaths > 0 
                     THEN ROUND(total_kills::numeric / total_deaths, 2) 
                     ELSE total_kills END as kd_ratio,
                RANK() OVER (ORDER BY 
                    CASE WHEN total_deaths > 0 
                         THEN total_kills::numeric / total_deaths 
                         ELSE total_kills END DESC
                ) as rank
            FROM users
            WHERE is_banned = FALSE AND total_matches >= $3
            ORDER BY kd_ratio DESC
            LIMIT $1 OFFSET $2
        `, [limit, offset, minMatches]);
        
        return result.rows;
    }
    
    // ==================== TIME-BASED LEADERBOARDS ====================
    
    static async getWeeklyLeaderboard(limit = 100, offset = 0) {
        const result = await query(`
            SELECT 
                u.id, u.username, u.display_name, u.avatar_url, u.rank_tier,
                COUNT(mp.id) as matches_played,
                SUM(mp.kills) as kills,
                SUM(mp.deaths) as deaths,
                SUM(CASE WHEN mp.is_winner THEN 1 ELSE 0 END) as wins,
                SUM(mp.experience_earned) as xp_earned,
                SUM(mp.rank_change) as rank_change,
                RANK() OVER (ORDER BY SUM(mp.rank_change) DESC) as rank
            FROM match_participants mp
            JOIN users u ON mp.user_id = u.id
            JOIN matches m ON mp.match_id = m.id
            WHERE m.started_at >= CURRENT_DATE - INTERVAL '7 days'
              AND m.ended_at IS NOT NULL
              AND u.is_banned = FALSE
            GROUP BY u.id, u.username, u.display_name, u.avatar_url, u.rank_tier
            HAVING COUNT(mp.id) >= 3
            ORDER BY rank_change DESC
            LIMIT $1 OFFSET $2
        `, [limit, offset]);
        
        return result.rows;
    }
    
    static async getMonthlyLeaderboard(limit = 100, offset = 0) {
        const result = await query(`
            SELECT 
                u.id, u.username, u.display_name, u.avatar_url, u.rank_tier,
                COUNT(mp.id) as matches_played,
                SUM(mp.kills) as kills,
                SUM(mp.deaths) as deaths,
                SUM(CASE WHEN mp.is_winner THEN 1 ELSE 0 END) as wins,
                SUM(mp.experience_earned) as xp_earned,
                SUM(mp.rank_change) as rank_change,
                RANK() OVER (ORDER BY SUM(mp.rank_change) DESC) as rank
            FROM match_participants mp
            JOIN users u ON mp.user_id = u.id
            JOIN matches m ON mp.match_id = m.id
            WHERE m.started_at >= CURRENT_DATE - INTERVAL '30 days'
              AND m.ended_at IS NOT NULL
              AND u.is_banned = FALSE
            GROUP BY u.id, u.username, u.display_name, u.avatar_url, u.rank_tier
            HAVING COUNT(mp.id) >= 10
            ORDER BY rank_change DESC
            LIMIT $1 OFFSET $2
        `, [limit, offset]);
        
        return result.rows;
    }
    
    // ==================== GAME MODE LEADERBOARDS ====================
    
    static async getGameModeLeaderboard(gameMode, limit = 100, offset = 0) {
        const result = await query(`
            SELECT 
                u.id, u.username, u.display_name, u.avatar_url, u.rank_tier,
                COUNT(mp.id) as matches_played,
                SUM(mp.kills) as kills,
                SUM(mp.deaths) as deaths,
                SUM(CASE WHEN mp.is_winner THEN 1 ELSE 0 END) as wins,
                CASE WHEN SUM(mp.deaths) > 0 
                     THEN ROUND(SUM(mp.kills)::numeric / SUM(mp.deaths), 2)
                     ELSE SUM(mp.kills) END as kd_ratio,
                ROUND(SUM(CASE WHEN mp.is_winner THEN 1 ELSE 0 END)::numeric / COUNT(mp.id) * 100, 1) as win_rate,
                RANK() OVER (ORDER BY SUM(CASE WHEN mp.is_winner THEN 1 ELSE 0 END) DESC) as rank
            FROM match_participants mp
            JOIN users u ON mp.user_id = u.id
            JOIN matches m ON mp.match_id = m.id
            WHERE m.game_mode = $3
              AND m.ended_at IS NOT NULL
              AND u.is_banned = FALSE
            GROUP BY u.id, u.username, u.display_name, u.avatar_url, u.rank_tier
            HAVING COUNT(mp.id) >= 5
            ORDER BY wins DESC
            LIMIT $1 OFFSET $2
        `, [limit, offset, gameMode]);
        
        return result.rows;
    }
    
    // ==================== USER RANKING ====================
    
    static async getUserRank(userId) {
        const result = await query(`
            SELECT rank FROM (
                SELECT id, RANK() OVER (ORDER BY rank_points DESC) as rank
                FROM users
                WHERE is_banned = FALSE AND total_matches > 0
            ) ranked
            WHERE id = $1
        `, [userId]);
        
        return result.rows[0]?.rank || null;
    }
    
    static async getUserStats(userId) {
        const result = await query(`
            SELECT 
                u.id, u.username, u.display_name, u.avatar_url,
                u.rank_points, u.rank_tier, u.peak_rank_points, u.level,
                u.total_kills, u.total_deaths, u.total_wins, u.total_losses, u.total_matches,
                u.total_playtime_seconds, u.experience, u.credits,
                CASE WHEN u.total_deaths > 0 
                     THEN ROUND(u.total_kills::numeric / u.total_deaths, 2) 
                     ELSE u.total_kills END as kd_ratio,
                CASE WHEN u.total_matches > 0 
                     THEN ROUND(u.total_wins::numeric / u.total_matches * 100, 1) 
                     ELSE 0 END as win_rate,
                (SELECT rank FROM (
                    SELECT id, RANK() OVER (ORDER BY rank_points DESC) as rank
                    FROM users WHERE is_banned = FALSE AND total_matches > 0
                ) r WHERE r.id = u.id) as global_rank,
                (SELECT COUNT(*) FROM users WHERE is_banned = FALSE AND total_matches > 0) as total_players
            FROM users u
            WHERE u.id = $1
        `, [userId]);
        
        return result.rows[0];
    }
    
    // ==================== SEARCH ====================
    
    static async searchPlayers(searchTerm, limit = 20) {
        const result = await query(`
            SELECT 
                id, username, display_name, avatar_url,
                rank_points, rank_tier, level, total_matches
            FROM users
            WHERE (username ILIKE $1 OR display_name ILIKE $1)
              AND is_banned = FALSE
            ORDER BY rank_points DESC
            LIMIT $2
        `, [`%${searchTerm}%`, limit]);
        
        return result.rows;
    }
    
    // ==================== CACHE MANAGEMENT ====================
    
    static async updateLeaderboardCache(type, entries) {
        // Clear existing cache for this type
        await query(`DELETE FROM leaderboard_cache WHERE leaderboard_type = $1`, [type]);
        
        // Insert new entries
        for (const entry of entries) {
            await query(`
                INSERT INTO leaderboard_cache (leaderboard_type, user_id, rank, score, stats)
                VALUES ($1, $2, $3, $4, $5)
            `, [type, entry.id, entry.rank, entry.rank_points || entry.score, JSON.stringify(entry)]);
        }
    }
    
    static async getCachedLeaderboard(type, limit = 100) {
        const result = await query(`
            SELECT lc.*, u.username, u.display_name, u.avatar_url, u.rank_tier
            FROM leaderboard_cache lc
            JOIN users u ON lc.user_id = u.id
            WHERE leaderboard_type = $1
            ORDER BY rank ASC
            LIMIT $2
        `, [type, limit]);
        
        return result.rows;
    }
}

module.exports = Leaderboard;

