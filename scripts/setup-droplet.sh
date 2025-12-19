#!/bin/bash
# DUALEDGE - DigitalOcean Droplet Setup Script
# Run this on a fresh Ubuntu 22.04+ droplet

set -e

echo "╔════════════════════════════════════════════════════╗"
echo "║     🎮 DUALEDGE Droplet Setup Script               ║"
echo "╚════════════════════════════════════════════════════╝"
echo ""

# Update system
echo "📦 Updating system packages..."
sudo apt update && sudo apt upgrade -y

# Install Node.js 20.x LTS
echo "📦 Installing Node.js 20.x..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Verify installation
echo "✅ Node.js version: $(node -v)"
echo "✅ npm version: $(npm -v)"

# Install PM2 globally for process management
echo "📦 Installing PM2..."
sudo npm install -g pm2

# Install Nginx for reverse proxy
echo "📦 Installing Nginx..."
sudo apt install -y nginx

# Install Certbot for SSL
echo "📦 Installing Certbot for SSL..."
sudo apt install -y certbot python3-certbot-nginx

# Create app directory
echo "📁 Creating application directory..."
sudo mkdir -p /var/www/dualedge
sudo chown -R $USER:$USER /var/www/dualedge

# Configure firewall
echo "🔥 Configuring firewall..."
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable

echo ""
echo "╔════════════════════════════════════════════════════╗"
echo "║     ✅ Setup Complete!                             ║"
echo "╚════════════════════════════════════════════════════╝"
echo ""
echo "Next steps:"
echo "1. Upload your code to /var/www/dualedge"
echo "2. Run: cd /var/www/dualedge && npm install"
echo "3. Run: ./scripts/start-production.sh"
echo "4. Configure Nginx with your domain"
echo ""

