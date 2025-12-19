#!/bin/bash
# DUALEDGE - Complete Setup for dualedge.io
# Run this on your DigitalOcean droplet as root

set -e

DOMAIN="dualedge.io"
APP_DIR="/var/www/dualedge"

echo "╔════════════════════════════════════════════════════╗"
echo "║     🎮 DUALEDGE Setup for ${DOMAIN}                ║"
echo "╚════════════════════════════════════════════════════╝"
echo ""

# =========================
# 1. SYSTEM UPDATE
# =========================
echo "📦 [1/7] Updating system..."
apt update && apt upgrade -y

# =========================
# 2. INSTALL NODE.JS
# =========================
echo "📦 [2/7] Installing Node.js 20..."
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
echo "✅ Node.js $(node -v) installed"

# =========================
# 3. INSTALL PM2
# =========================
echo "📦 [3/7] Installing PM2..."
npm install -g pm2
echo "✅ PM2 installed"

# =========================
# 4. INSTALL NGINX
# =========================
echo "📦 [4/7] Installing Nginx..."
apt install -y nginx
systemctl enable nginx
echo "✅ Nginx installed"

# =========================
# 5. INSTALL POSTGRESQL
# =========================
echo "📦 [5/7] Installing PostgreSQL..."
apt install -y postgresql postgresql-contrib
systemctl start postgresql
systemctl enable postgresql

# Create database and user
sudo -u postgres psql << EOF
-- Create or update user with new password
DO \$\$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'dualedge') THEN
        CREATE ROLE dualedge WITH LOGIN PASSWORD 'dualedge_secure_pass_2025';
    ELSE
        ALTER ROLE dualedge WITH PASSWORD 'dualedge_secure_pass_2025';
    END IF;
END
\$\$;
CREATE DATABASE dualedge OWNER dualedge;
GRANT ALL PRIVILEGES ON DATABASE dualedge TO dualedge;
\c dualedge
GRANT ALL ON SCHEMA public TO dualedge;
EOF
echo "✅ PostgreSQL installed and configured"

# =========================
# 6. CONFIGURE NGINX
# =========================
echo "🔧 [6/7] Configuring Nginx for ${DOMAIN}..."

cat > /etc/nginx/sites-available/dualedge << 'NGINXCONF'
upstream dualedge_backend {
    server 127.0.0.1:3001;
    keepalive 64;
}

server {
    listen 80;
    server_name dualedge.io www.dualedge.io play.dualedge.io;

    location / {
        proxy_pass http://dualedge_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
        proxy_buffering off;
        proxy_cache off;
    }

    location /socket.io/ {
        proxy_pass http://dualedge_backend/socket.io/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_buffering off;
    }

    location /health {
        proxy_pass http://dualedge_backend/health;
        access_log off;
    }
}
NGINXCONF

ln -sf /etc/nginx/sites-available/dualedge /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl restart nginx
echo "✅ Nginx configured"

# =========================
# 7. CONFIGURE FIREWALL
# =========================
echo "🔥 [7/7] Configuring firewall..."
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable
echo "✅ Firewall configured"

# =========================
# CREATE APP DIRECTORY
# =========================
mkdir -p ${APP_DIR}
mkdir -p /var/log/pm2

# =========================
# SET ENVIRONMENT VARIABLES
# =========================
cat >> /etc/environment << 'ENVVARS'
DB_HOST=localhost
DB_PORT=5432
DB_NAME=dualedge
DB_USER=dualedge
DB_PASSWORD=dualedge_secure_pass_2025
NODE_ENV=production
ENVVARS

echo ""
echo "╔════════════════════════════════════════════════════╗"
echo "║     ✅ Server Setup Complete!                      ║"
echo "╠════════════════════════════════════════════════════╣"
echo "║                                                    ║"
echo "║  Next steps:                                       ║"
echo "║                                                    ║"
echo "║  1. Point DNS for ${DOMAIN} to this droplet IP     ║"
echo "║                                                    ║"
echo "║  2. Upload code from your local machine:           ║"
echo "║     ./scripts/deploy.sh                            ║"
echo "║                                                    ║"
echo "║  3. Add SSL (after DNS propagates):                ║"
echo "║     certbot --nginx -d dualedge.io -d www.dualedge.io ║"
echo "║                                                    ║"
echo "║  4. Change DB password in /etc/environment         ║"
echo "║                                                    ║"
echo "╚════════════════════════════════════════════════════╝"
echo ""
echo "Database credentials:"
echo "  Host: localhost"
echo "  Database: dualedge"
echo "  User: dualedge"
echo "  Password: dualedge_secure_pass_2025"
echo ""
echo "⚠️  IMPORTANT: Change the database password!"
echo ""

