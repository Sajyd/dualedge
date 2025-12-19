// Database Configuration
const { Pool } = require('pg');

// Database connection configuration
const config = {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    database: process.env.DB_NAME || 'dualedge',
    user: process.env.DB_USER || 'dualedge',
    password: process.env.DB_PASSWORD || 'dualedge_secure_pass_2025*',
    // Connection pool settings
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
};

// Create connection pool
const pool = new Pool(config);

// Test connection on startup
pool.on('connect', () => {
    console.log('📦 Database: Connected to PostgreSQL');
});

pool.on('error', (err) => {
    console.error('❌ Database: Unexpected error', err);
});

// Query helper with error handling
async function query(text, params) {
    const start = Date.now();
    try {
        const result = await pool.query(text, params);
        const duration = Date.now() - start;
        if (process.env.NODE_ENV === 'development') {
            console.log('📊 Query:', { text: text.substring(0, 50), duration: `${duration}ms`, rows: result.rowCount });
        }
        return result;
    } catch (error) {
        console.error('❌ Query error:', error.message);
        throw error;
    }
}

// Get a client from the pool for transactions
async function getClient() {
    return await pool.connect();
}

// Close all connections (for graceful shutdown)
async function close() {
    await pool.end();
    console.log('📦 Database: Connection pool closed');
}

module.exports = {
    pool,
    query,
    getClient,
    close,
    config
};

