// Database Initialization
const fs = require('fs');
const path = require('path');
const { pool, query } = require('./config');

async function initDatabase() {
    console.log('📦 Initializing database...');
    
    try {
        // Test connection
        await query('SELECT NOW()');
        console.log('✅ Database connection successful');
        
        // Read schema file
        const schemaPath = path.join(__dirname, 'schema.sql');
        const schema = fs.readFileSync(schemaPath, 'utf8');
        
        // Execute the entire schema as one transaction
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query(schema);
            await client.query('COMMIT');
            console.log('✅ Database schema initialized');
        } catch (error) {
            await client.query('ROLLBACK');
            // If it fails, try to run individual key statements
            console.warn('⚠️ Full schema failed, trying individual statements...');
            await runIndividualStatements(client);
        } finally {
            client.release();
        }
        
        return true;
    } catch (error) {
        console.error('❌ Database initialization failed:', error.message);
        return false;
    }
}

async function runIndividualStatements(client) {
    // Core table creation statements
    const statements = [
        // Extensions
        `CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`,
        `CREATE EXTENSION IF NOT EXISTS "pgcrypto"`,
        
        // Users table
        `CREATE TABLE IF NOT EXISTS users (
            id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            username VARCHAR(32) UNIQUE NOT NULL,
            email VARCHAR(255) UNIQUE NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            display_name VARCHAR(32),
            avatar_url VARCHAR(500),
            level INTEGER DEFAULT 1,
            experience INTEGER DEFAULT 0,
            credits INTEGER DEFAULT 1000,
            premium_currency INTEGER DEFAULT 0,
            rank_points INTEGER DEFAULT 1000,
            rank_tier VARCHAR(20) DEFAULT 'bronze',
            peak_rank_points INTEGER DEFAULT 1000,
            total_kills INTEGER DEFAULT 0,
            total_deaths INTEGER DEFAULT 0,
            total_wins INTEGER DEFAULT 0,
            total_losses INTEGER DEFAULT 0,
            total_matches INTEGER DEFAULT 0,
            total_playtime_seconds INTEGER DEFAULT 0,
            settings JSONB DEFAULT '{}',
            unlocked_items JSONB DEFAULT '["doubleJump", "dash", "pistol"]',
            equipped_loadout JSONB DEFAULT '{"abilities": ["doubleJump", "dash"], "weapon": "pistol"}',
            is_banned BOOLEAN DEFAULT FALSE,
            ban_reason VARCHAR(255),
            ban_expires_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_login_at TIMESTAMP,
            last_match_at TIMESTAMP
        )`,
        
        // Matches table
        `CREATE TABLE IF NOT EXISTS matches (
            id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            game_mode VARCHAR(20) NOT NULL,
            map_id VARCHAR(50) NOT NULL,
            winning_team VARCHAR(20),
            winner_id UUID REFERENCES users(id),
            duration_seconds INTEGER,
            total_rounds INTEGER,
            final_scores JSONB,
            player_stats JSONB,
            started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            ended_at TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        
        // Match participants table
        `CREATE TABLE IF NOT EXISTS match_participants (
            id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            team VARCHAR(20),
            kills INTEGER DEFAULT 0,
            deaths INTEGER DEFAULT 0,
            assists INTEGER DEFAULT 0,
            score INTEGER DEFAULT 0,
            damage_dealt INTEGER DEFAULT 0,
            damage_taken INTEGER DEFAULT 0,
            objectives_completed INTEGER DEFAULT 0,
            rank_before INTEGER,
            rank_after INTEGER,
            rank_change INTEGER DEFAULT 0,
            experience_earned INTEGER DEFAULT 0,
            credits_earned INTEGER DEFAULT 0,
            loadout JSONB,
            is_winner BOOLEAN DEFAULT FALSE,
            left_early BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(match_id, user_id)
        )`,
        
        // Sessions table
        `CREATE TABLE IF NOT EXISTS sessions (
            id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash VARCHAR(255) NOT NULL UNIQUE,
            device_info VARCHAR(255),
            ip_address VARCHAR(45),
            expires_at TIMESTAMP NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            last_used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        
        // Friendships table
        `CREATE TABLE IF NOT EXISTS friendships (
            id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            friend_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            status VARCHAR(20) DEFAULT 'pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            accepted_at TIMESTAMP,
            UNIQUE(user_id, friend_id)
        )`,
        
        // Leaderboard cache table
        `CREATE TABLE IF NOT EXISTS leaderboard_cache (
            id SERIAL PRIMARY KEY,
            leaderboard_type VARCHAR(50) NOT NULL,
            user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            rank INTEGER NOT NULL,
            score INTEGER NOT NULL,
            stats JSONB,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(leaderboard_type, user_id)
        )`,
        
        // Indexes
        `CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)`,
        `CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`,
        `CREATE INDEX IF NOT EXISTS idx_users_rank_points ON users(rank_points DESC)`,
        `CREATE INDEX IF NOT EXISTS idx_matches_game_mode ON matches(game_mode)`,
        `CREATE INDEX IF NOT EXISTS idx_matches_started_at ON matches(started_at DESC)`,
        `CREATE INDEX IF NOT EXISTS idx_match_participants_user ON match_participants(user_id)`,
        `CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash)`,
        `CREATE INDEX IF NOT EXISTS idx_leaderboard_type_rank ON leaderboard_cache(leaderboard_type, rank)`
    ];
    
    for (const stmt of statements) {
        try {
            await client.query(stmt);
        } catch (error) {
            if (!error.message.includes('already exists')) {
                console.warn(`⚠️ ${error.message.substring(0, 80)}`);
            }
        }
    }
    
    console.log('✅ Core tables created');
}

// Run if called directly
if (require.main === module) {
    initDatabase()
        .then(success => {
            if (success) {
                console.log('🎮 Database ready for DUALEDGE!');
            }
            process.exit(success ? 0 : 1);
        });
}

module.exports = { initDatabase };

