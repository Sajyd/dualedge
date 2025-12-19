-- DUALEDGE Database Schema
-- PostgreSQL 14+

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==================== USERS TABLE ====================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(32) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    display_name VARCHAR(32),
    avatar_url VARCHAR(500),
    
    -- Stats
    level INTEGER DEFAULT 1,
    experience INTEGER DEFAULT 0,
    credits INTEGER DEFAULT 1000,
    premium_currency INTEGER DEFAULT 0,
    
    -- Ranking
    rank_points INTEGER DEFAULT 1000,
    rank_tier VARCHAR(20) DEFAULT 'bronze',
    peak_rank_points INTEGER DEFAULT 1000,
    
    -- Game stats
    total_kills INTEGER DEFAULT 0,
    total_deaths INTEGER DEFAULT 0,
    total_wins INTEGER DEFAULT 0,
    total_losses INTEGER DEFAULT 0,
    total_matches INTEGER DEFAULT 0,
    total_playtime_seconds INTEGER DEFAULT 0,
    
    -- Settings stored as JSON
    settings JSONB DEFAULT '{}',
    unlocked_items JSONB DEFAULT '["doubleJump", "dash", "pistol"]',
    equipped_loadout JSONB DEFAULT '{"abilities": ["doubleJump", "dash"], "weapon": "pistol"}',
    
    -- Status
    is_banned BOOLEAN DEFAULT FALSE,
    ban_reason VARCHAR(255),
    ban_expires_at TIMESTAMP,
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP,
    last_match_at TIMESTAMP
);

-- ==================== MATCHES TABLE ====================
CREATE TABLE IF NOT EXISTS matches (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    game_mode VARCHAR(20) NOT NULL, -- ffa, tdm, ctf, koth
    map_id VARCHAR(50) NOT NULL,
    
    -- Match results
    winning_team VARCHAR(20), -- 'spies', 'mercs', or null for FFA
    winner_id UUID REFERENCES users(id), -- For FFA winner
    duration_seconds INTEGER,
    total_rounds INTEGER,
    
    -- Match data stored as JSON
    final_scores JSONB, -- Team scores or player scores
    player_stats JSONB, -- Array of player performance
    
    -- Timestamps
    started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==================== MATCH PARTICIPANTS TABLE ====================
CREATE TABLE IF NOT EXISTS match_participants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    
    -- Team info
    team VARCHAR(20), -- 'spies', 'mercs', or 'ffa'
    
    -- Performance
    kills INTEGER DEFAULT 0,
    deaths INTEGER DEFAULT 0,
    assists INTEGER DEFAULT 0,
    score INTEGER DEFAULT 0,
    damage_dealt INTEGER DEFAULT 0,
    damage_taken INTEGER DEFAULT 0,
    objectives_completed INTEGER DEFAULT 0,
    
    -- Rank changes
    rank_before INTEGER,
    rank_after INTEGER,
    rank_change INTEGER DEFAULT 0,
    
    -- Rewards
    experience_earned INTEGER DEFAULT 0,
    credits_earned INTEGER DEFAULT 0,
    
    -- Loadout used
    loadout JSONB,
    
    -- Result
    is_winner BOOLEAN DEFAULT FALSE,
    left_early BOOLEAN DEFAULT FALSE,
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(match_id, user_id)
);

-- ==================== SESSIONS TABLE (for auth tokens) ====================
CREATE TABLE IF NOT EXISTS sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    device_info VARCHAR(255),
    ip_address VARCHAR(45),
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==================== FRIENDSHIPS TABLE ====================
CREATE TABLE IF NOT EXISTS friendships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    friend_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(20) DEFAULT 'pending', -- pending, accepted, blocked
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    accepted_at TIMESTAMP,
    
    UNIQUE(user_id, friend_id),
    CHECK (user_id != friend_id)
);

-- ==================== LEADERBOARD CACHE TABLE ====================
-- For fast leaderboard queries (updated periodically)
CREATE TABLE IF NOT EXISTS leaderboard_cache (
    id SERIAL PRIMARY KEY,
    leaderboard_type VARCHAR(50) NOT NULL, -- 'global', 'weekly', 'monthly', 'mode_ffa', etc.
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rank INTEGER NOT NULL,
    score INTEGER NOT NULL,
    stats JSONB,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE(leaderboard_type, user_id)
);

-- ==================== DAILY CHALLENGES TABLE ====================
CREATE TABLE IF NOT EXISTS daily_challenges (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    challenge_type VARCHAR(50) NOT NULL,
    description TEXT,
    target_value INTEGER NOT NULL,
    current_value INTEGER DEFAULT 0,
    reward_credits INTEGER DEFAULT 100,
    reward_experience INTEGER DEFAULT 50,
    is_completed BOOLEAN DEFAULT FALSE,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP
);

-- ==================== INDEXES ====================

-- Users indexes
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_rank_points ON users(rank_points DESC);
CREATE INDEX IF NOT EXISTS idx_users_total_kills ON users(total_kills DESC);
CREATE INDEX IF NOT EXISTS idx_users_total_wins ON users(total_wins DESC);
CREATE INDEX IF NOT EXISTS idx_users_level ON users(level DESC);

-- Matches indexes
CREATE INDEX IF NOT EXISTS idx_matches_game_mode ON matches(game_mode);
CREATE INDEX IF NOT EXISTS idx_matches_started_at ON matches(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_map_id ON matches(map_id);

-- Match participants indexes
CREATE INDEX IF NOT EXISTS idx_match_participants_user ON match_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_match_participants_match ON match_participants(match_id);

-- Sessions indexes
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- Leaderboard cache indexes
CREATE INDEX IF NOT EXISTS idx_leaderboard_type_rank ON leaderboard_cache(leaderboard_type, rank);

-- ==================== FUNCTIONS ====================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger for users table
DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Function to calculate rank tier from points
CREATE OR REPLACE FUNCTION get_rank_tier(points INTEGER)
RETURNS VARCHAR(20) AS $$
BEGIN
    RETURN CASE
        WHEN points >= 3000 THEN 'grandmaster'
        WHEN points >= 2500 THEN 'master'
        WHEN points >= 2000 THEN 'diamond'
        WHEN points >= 1500 THEN 'platinum'
        WHEN points >= 1200 THEN 'gold'
        WHEN points >= 900 THEN 'silver'
        ELSE 'bronze'
    END;
END;
$$ LANGUAGE plpgsql;

-- Function to calculate level from experience
CREATE OR REPLACE FUNCTION get_level_from_xp(xp INTEGER)
RETURNS INTEGER AS $$
BEGIN
    -- Each level requires more XP: level * 100
    RETURN FLOOR((-1 + SQRT(1 + 8 * xp / 100.0)) / 2) + 1;
END;
$$ LANGUAGE plpgsql;

-- ==================== VIEWS ====================

-- Global leaderboard view
CREATE OR REPLACE VIEW v_global_leaderboard AS
SELECT 
    u.id,
    u.username,
    u.display_name,
    u.avatar_url,
    u.rank_points,
    u.rank_tier,
    u.level,
    u.total_kills,
    u.total_deaths,
    u.total_wins,
    u.total_matches,
    CASE WHEN u.total_deaths > 0 
         THEN ROUND(u.total_kills::numeric / u.total_deaths, 2) 
         ELSE u.total_kills END as kd_ratio,
    CASE WHEN u.total_matches > 0 
         THEN ROUND(u.total_wins::numeric / u.total_matches * 100, 1) 
         ELSE 0 END as win_rate,
    RANK() OVER (ORDER BY u.rank_points DESC) as global_rank
FROM users u
WHERE u.is_banned = FALSE
ORDER BY u.rank_points DESC;

-- Weekly stats view (matches from last 7 days)
CREATE OR REPLACE VIEW v_weekly_stats AS
SELECT 
    mp.user_id,
    u.username,
    u.display_name,
    COUNT(mp.id) as matches_played,
    SUM(mp.kills) as kills,
    SUM(mp.deaths) as deaths,
    SUM(CASE WHEN mp.is_winner THEN 1 ELSE 0 END) as wins,
    SUM(mp.experience_earned) as xp_earned,
    SUM(mp.rank_change) as rank_change
FROM match_participants mp
JOIN users u ON mp.user_id = u.id
JOIN matches m ON mp.match_id = m.id
WHERE m.started_at >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY mp.user_id, u.username, u.display_name;

