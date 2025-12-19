// PM2 Ecosystem Configuration for dualedge.io
// https://pm2.keymetrics.io/docs/usage/application-declaration/

module.exports = {
  apps: [{
    name: 'dualedge',
    script: 'server/index.js',
    cwd: '/var/www/dualedge',
    instances: 1,  // Single instance for WebSocket consistency (or use sticky sessions with multiple)
    exec_mode: 'fork',
    env: {
      NODE_ENV: 'development',
      PORT: 3001
    },
    env_production: {
      NODE_ENV: 'production',
      PORT: 3001,
      // Database config (set these on server)
      DB_HOST: 'localhost',
      DB_PORT: 5432,
      DB_NAME: 'dualedge',
      DB_USER: 'dualedge',
      // DB_PASSWORD should be set via environment, not in file
    },
    // Restart if memory exceeds 500MB
    max_memory_restart: '500M',
    // Log configuration
    error_file: '/var/log/pm2/dualedge-error.log',
    out_file: '/var/log/pm2/dualedge-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true,
    // Auto restart on crash
    autorestart: true,
    // Watch for file changes (disable in production)
    watch: false,
    // Graceful shutdown
    kill_timeout: 5000,
    wait_ready: true,
    listen_timeout: 10000,
    // Restart delay
    restart_delay: 1000
  }]
};

