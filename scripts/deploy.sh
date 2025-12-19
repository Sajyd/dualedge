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

# Initialize database (if PostgreSQL is running)
npm run db:init 2>/dev/null || echo "⚠️ Database not available"

# Restart with PM2
pm2 delete dualedge 2>/dev/null || true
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
