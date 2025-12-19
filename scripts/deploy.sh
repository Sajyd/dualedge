#!/bin/bash
# DUALEDGE - Deploy to dualedge.io (DigitalOcean Droplet)
# Run this from your LOCAL machine

set -e

# Configuration - CHANGE THIS TO YOUR DROPLET IP
DROPLET_IP="64.226.121.220"
DROPLET_USER="root"
APP_DIR="/var/www/dualedge"
DOMAIN="dualedge.io"

# Determine project root directory (one level up from this script)
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
PROJECT_ROOT="$( dirname "$SCRIPT_DIR" )"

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
# Use PROJECT_ROOT as source to ensure package.json and other root files are included
# Added --checksum to ensure files are updated based on content, not just timestamp
rsync -avz --progress --delete --checksum \
    --exclude 'node_modules' \
    --exclude '.git' \
    --exclude '.DS_Store' \
    --exclude 'ios' \
    --exclude 'android' \
    --exclude '*.log' \
    --exclude '.env' \
    "${PROJECT_ROOT}/" ${DROPLET_USER}@${DROPLET_IP}:${APP_DIR}/

echo "📦 Installing dependencies and restarting..."
ssh ${DROPLET_USER}@${DROPLET_IP} << 'ENDSSH'
set -e
cd /var/www/dualedge

echo "🔹 Installing npm dependencies..."
npm install --production

# Set database environment variables
export DB_HOST="${DB_HOST:-localhost}"
export DB_PORT="${DB_PORT:-5432}"
export DB_NAME="${DB_NAME:-dualedge}"
export DB_USER="${DB_USER:-dualedge}"
export DB_PASSWORD="${DB_PASSWORD:-dualedge_secure_pass_2025*}"

echo "🔹 Checking database..."
if command -v psql &> /dev/null; then
    if ! systemctl is-active --quiet postgresql; then
        echo "⚠️ Starting PostgreSQL..."
        sudo systemctl start postgresql
        sleep 2
    fi
    
    # Update password and ensure DB exists
    sudo -u postgres psql -c "ALTER USER dualedge WITH PASSWORD '$DB_PASSWORD';" 2>/dev/null || \
    sudo -u postgres psql -c "CREATE USER dualedge WITH PASSWORD '$DB_PASSWORD';"
    
    sudo -u postgres psql -lqt | cut -d \| -f 1 | grep -qw dualedge || \
    sudo -u postgres psql -c "CREATE DATABASE dualedge OWNER dualedge;"
    
    # Initialize schema
    echo "🔹 Initializing schema..."
    DB_HOST=$DB_HOST DB_PORT=$DB_PORT DB_NAME=$DB_NAME DB_USER=$DB_USER DB_PASSWORD=$DB_PASSWORD \
        npm run db:init || echo "⚠️ Schema init warning"
fi

echo "🔹 Restarting application with PM2..."
# Fresh start to ensure NO caching
pm2 stop dualedge 2>/dev/null || true
pm2 delete dualedge 2>/dev/null || true
sudo fuser -k 3001/tcp 2>/dev/null || true

# Fresh start from filesystem
DB_HOST=$DB_HOST DB_PORT=$DB_PORT DB_NAME=$DB_NAME DB_USER=$DB_USER DB_PASSWORD=$DB_PASSWORD \
    NODE_ENV=production \
    pm2 start ecosystem.config.js --env production --update-env

pm2 save

echo "🔹 Verifying server is running..."
sleep 3
pm2 status dualedge

echo "🔹 Recent server logs:"
pm2 logs dualedge --lines 15 --nostream

echo ""
echo "✅ DEPLOYMENT SUCCESSFUL! Changes are now live."
echo "💡 If you don't see changes in browser, please clear your browser cache (Ctrl+F5)."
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
