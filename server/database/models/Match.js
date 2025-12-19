// Match Model
const { query, getClient } = require('../config');

class Match {
    // ==================== MATCH CREATION ====================
    
    static async create(gameMode, mapId, maxPlayers) {
        const result = await query(`
            INSERT INTO matches (game_mode, map_id)
            VALUES ($1, $2)
            RETURNING id, game_mode, map_id, started_at
        `, [gameMode, mapId]);
        
        return result.rows[0];
    }
    
    static async findById(matchId) {
        const result = await query(`
            SELECT m.*, 
                   json_agg(json_build_object(
                       'user_id', mp.user_id,
                       'username', u.username,
                       'team', mp.team,
                       'kills', mp.kills,
                       'deaths', mp.deaths,
                       'score', mp.score,
                       'is_winner', mp.is_winner
                   )) as participants
            FROM matches m
            LEFT JOIN match_participants mp ON m.id = mp.match_id
            LEFT JOIN users u ON mp.user_id = u.id
            WHERE m.id = $1
            GROUP BY m.id
        `, [matchId]);
        
        return result.rows[0];
    }
    
    // ==================== PARTICIPANT MANAGEMENT ====================
    
    static async addParticipant(matchId, userId, team, loadout) {
        // Get user's current rank
        const userResult = await query(`
            SELECT rank_points FROM users WHERE id = $1
        `, [userId]);
        
        const rankBefore = userResult.rows[0]?.rank_points || 1000;
        
        const result = await query(`
            INSERT INTO match_participants (match_id, user_id, team, loadout, rank_before)
            VALUES ($1, $2, $3, $4, $5)
            ON CONFLICT (match_id, user_id) DO UPDATE SET team = $3
            RETURNING *
        `, [matchId, userId, team, JSON.stringify(loadout), rankBefore]);
        
        return result.rows[0];
    }
    
    static async updateParticipantStats(matchId, userId, stats) {
        const result = await query(`
            UPDATE match_participants SET
                kills = $3,
                deaths = $4,
                assists = $5,
                score = $6,
                damage_dealt = $7,
                damage_taken = $8,
                objectives_completed = $9
            WHERE match_id = $1 AND user_id = $2
            RETURNING *
        `, [
            matchId, userId,
            stats.kills || 0,
            stats.deaths || 0,
            stats.assists || 0,
            stats.score || 0,
            stats.damageDealt || 0,
            stats.damageTaken || 0,
            stats.objectives || 0
        ]);
        
        return result.rows[0];
    }
    
    static async markParticipantLeft(matchId, userId) {
        await query(`
            UPDATE match_participants SET left_early = TRUE
            WHERE match_id = $1 AND user_id = $2
        `, [matchId, userId]);
    }
    
    // ==================== MATCH END ====================
    
    static async endMatch(matchId, results) {
        const client = await getClient();
        
        try {
            await client.query('BEGIN');
            
            // Update match record
            await client.query(`
                UPDATE matches SET
                    winning_team = $2,
                    winner_id = $3,
                    duration_seconds = $4,
                    total_rounds = $5,
                    final_scores = $6,
                    player_stats = $7,
                    ended_at = CURRENT_TIMESTAMP
                WHERE id = $1
            `, [
                matchId,
                results.winningTeam,
                results.winnerId,
                results.duration,
                results.rounds,
                JSON.stringify(results.scores),
                JSON.stringify(results.playerStats)
            ]);
            
            // Update each participant
            for (const player of results.players) {
                const rankChange = this.calculateRankChange(player, results);
                const xpEarned = this.calculateXpEarned(player, results);
                const creditsEarned = this.calculateCreditsEarned(player, results);
                
                // Update participant record
                await client.query(`
                    UPDATE match_participants SET
                        is_winner = $3,
                        rank_change = $4,
                        rank_after = rank_before + $4,
                        experience_earned = $5,
                        credits_earned = $6
                    WHERE match_id = $1 AND user_id = $2
                `, [matchId, player.oduserId, player.isWinner, rankChange, xpEarned, creditsEarned]);
                
                // Update user stats
                if (!player.isGuest) {
                    await client.query(`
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
                            peak_rank_points = GREATEST(peak_rank_points, rank_points + $9),
                            last_match_at = CURRENT_TIMESTAMP
                        WHERE id = $1
                    `, [
                        player.userId,
                        player.kills,
                        player.deaths,
                        player.isWinner ? 1 : 0,
                        player.isWinner ? 0 : 1,
                        results.duration,
                        xpEarned,
                        creditsEarned,
                        rankChange
                    ]);
                    
                    // Update rank tier
                    await client.query(`
                        UPDATE users SET rank_tier = get_rank_tier(rank_points)
                        WHERE id = $1
                    `, [player.userId]);
                }
            }
            
            await client.query('COMMIT');
            
            return { success: true };
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
    
    // ==================== RANK CALCULATION ====================
    
    static calculateRankChange(player, matchResult) {
        const BASE_CHANGE = 25;
        let change = 0;
        
        if (player.isWinner) {
            change = BASE_CHANGE;
            // Bonus for good K/D
            if (player.deaths > 0 && player.kills / player.deaths > 2) {
                change += 5;
            }
            // Bonus for MVP
            if (player.isMvp) {
                change += 10;
            }
        } else {
            change = -BASE_CHANGE;
            // Less penalty for good performance
            if (player.deaths > 0 && player.kills / player.deaths > 1) {
                change += 10;
            }
            // Penalty for leaving early
            if (player.leftEarly) {
                change -= 15;
            }
        }
        
        return change;
    }
    
    static calculateXpEarned(player, matchResult) {
        let xp = 50; // Base XP for completing match
        
        xp += player.kills * 10;
        xp += player.assists * 5;
        xp += player.objectives * 20;
        
        if (player.isWinner) {
            xp += 100;
        }
        
        if (player.isMvp) {
            xp += 50;
        }
        
        // Penalty for leaving early
        if (player.leftEarly) {
            xp = Math.floor(xp * 0.25);
        }
        
        return xp;
    }
    
    static calculateCreditsEarned(player, matchResult) {
        let credits = 25; // Base credits
        
        credits += player.kills * 5;
        
        if (player.isWinner) {
            credits += 50;
        }
        
        if (player.leftEarly) {
            credits = 0;
        }
        
        return credits;
    }
    
    // ==================== MATCH HISTORY ====================
    
    static async getUserMatchHistory(userId, limit = 20, offset = 0) {
        const result = await query(`
            SELECT 
                m.id, m.game_mode, m.map_id, m.winning_team, m.duration_seconds,
                m.started_at, m.ended_at,
                mp.team, mp.kills, mp.deaths, mp.score, mp.is_winner,
                mp.rank_change, mp.experience_earned, mp.credits_earned
            FROM match_participants mp
            JOIN matches m ON mp.match_id = m.id
            WHERE mp.user_id = $1 AND m.ended_at IS NOT NULL
            ORDER BY m.started_at DESC
            LIMIT $2 OFFSET $3
        `, [userId, limit, offset]);
        
        return result.rows;
    }
    
    static async getRecentMatches(limit = 10) {
        const result = await query(`
            SELECT 
                m.*,
                json_agg(json_build_object(
                    'username', u.username,
                    'team', mp.team,
                    'kills', mp.kills,
                    'deaths', mp.deaths,
                    'is_winner', mp.is_winner
                ) ORDER BY mp.score DESC) as top_players
            FROM matches m
            LEFT JOIN match_participants mp ON m.id = mp.match_id
            LEFT JOIN users u ON mp.user_id = u.id
            WHERE m.ended_at IS NOT NULL
            GROUP BY m.id
            ORDER BY m.ended_at DESC
            LIMIT $1
        `, [limit]);
        
        return result.rows;
    }
}

module.exports = Match;

