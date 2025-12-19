#!/bin/bash
# DUALEDGE - Deploy to dualedge.io (DigitalOcean Droplet)
# Run this from your LOCAL machine

set -e

# Configuration - CHANGE THIS TO YOUR DROPLET IP
DROPLET_IP="64.226.121.220"
DROPLET_USER="root"
APP_DIR="/var/www/dualedge"
DOMAIN="dualedge.io"

echo "╔════════════════════════════════════════════════════╗"
echo "║     🚀 Deploying DUALEDGE to ${DOMAIN}             ║"
echo "╚════════════════════════════════════════════════════╝"
echo ""

if [ "$DROPLET_IP" == "YOUR_DROPLET_IP" ]; then
    echo "❌ Error: Please edit this script and set your DROPLET_IP"
    echo "   Edit: scripts/deploy.sh"
    exit 1
fi

echo "📤 Syncing files to droplet..."
rsync -avz --progress \
    --exclude 'node_modules' \
    --exclude '.git' \
    --exclude '.DS_Store' \
    --exclude 'ios' \
    --exclude 'android' \
    --exclude '*.log' \
    ./ ${DROPLET_USER}@${DROPLET_IP}:${APP_DIR}/

echo "📦 Installing dependencies and restarting..."
ssh ${DROPLET_USER}@${DROPLET_IP} << 'ENDSSH'
cd /var/www/dualedge

# Install dependencies
npm install --production

# Set database environment variables if not already set
export DB_HOST="${DB_HOST:-localhost}"
export DB_PORT="${DB_PORT:-5432}"
export DB_NAME="${DB_NAME:-dualedge}"
export DB_USER="${DB_USER:-dualedge}"
export DB_PASSWORD="${DB_PASSWORD:-dualedge_secure_pass_2025}"

# Check if PostgreSQL is installed and running
if command -v psql &> /dev/null; then
    if systemctl is-active --quiet postgresql; then
        echo "✅ PostgreSQL is running"
    else
        echo "⚠️ PostgreSQL installed but not running - starting it..."
        sudo systemctl start postgresql
        sleep 2
    fi
    
    # Check if dualedge database exists, create if not
    if sudo -u postgres psql -lqt | cut -d \| -f 1 | grep -qw dualedge; then
        echo "✅ Database 'dualedge' exists"
        # Ensure password is up to date
        sudo -u postgres psql -c "ALTER USER dualedge WITH PASSWORD '$DB_PASSWORD';"
    else
        echo "📦 Creating database and user..."
        sudo -u postgres psql -c "CREATE USER dualedge WITH PASSWORD '$DB_PASSWORD';" 2>/dev/null || \
            sudo -u postgres psql -c "ALTER USER dualedge WITH PASSWORD '$DB_PASSWORD';"
        sudo -u postgres psql -c "CREATE DATABASE dualedge OWNER dualedge;" 2>/dev/null || true
        sudo -u postgres psql -d dualedge -c "GRANT ALL ON SCHEMA public TO dualedge;" 2>/dev/null || true
    fi
    
    # Initialize database schema
    DB_HOST=$DB_HOST DB_PORT=$DB_PORT DB_NAME=$DB_NAME DB_USER=$DB_USER DB_PASSWORD=$DB_PASSWORD \
        npm run db:init || echo "⚠️ Database init had warnings (may be OK if tables exist)"
else
    echo "⚠️ PostgreSQL not installed - run scripts/setup-postgres.sh first for full functionality"
    echo "   Game will still work but stats won't be saved"
fi

# Restart with PM2 and pass env vars
pm2 delete dualedge 2>/dev/null || true
DB_HOST=$DB_HOST DB_PORT=$DB_PORT DB_NAME=$DB_NAME DB_USER=$DB_USER DB_PASSWORD=$DB_PASSWORD \
    pm2 start ecosystem.config.js --env production
pm2 save

echo ""
echo "✅ Server restarted!"
ENDSSH

echo ""
echo "╔════════════════════════════════════════════════════╗"
echo "║     ✅ Deployment Complete!                        ║"
echo "╠════════════════════════════════════════════════════╣"
echo "║  🌐 Game: https://${DOMAIN}                        ║"
echo "║  💚 Health: https://${DOMAIN}/health               ║"
echo "║  📊 Stats: https://${DOMAIN}/api/stats             ║"
echo "╚════════════════════════════════════════════════════╝"
echo ""
