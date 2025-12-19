#!/bin/bash
# DUALEDGE - Start Production Server with PM2

set -e

APP_DIR="/var/www/dualedge"
APP_NAME="dualedge"

cd $APP_DIR

echo "🎮 Starting DUALEDGE in production mode..."

# Stop existing instance if running
pm2 delete $APP_NAME 2>/dev/null || true

# Start with PM2
pm2 start server/index.js \
    --name $APP_NAME \
    --env production \
    -i max \
    --max-memory-restart 500M \
    --time

# Save PM2 configuration
pm2 save

# Setup PM2 to start on boot
pm2 startup systemd -u $USER --hp $HOME

echo ""
echo "✅ DUALEDGE is now running!"
echo ""
echo "Useful commands:"
echo "  pm2 status          - Check status"
echo "  pm2 logs dualedge   - View logs"
echo "  pm2 restart dualedge - Restart server"
echo "  pm2 monit           - Monitor resources"
echo ""

