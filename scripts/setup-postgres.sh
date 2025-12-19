#!/bin/bash
# DUALEDGE - PostgreSQL Setup Script for DigitalOcean Droplet
# Run this on your droplet after the main setup

set -e

echo "╔════════════════════════════════════════════════════╗"
echo "║     📦 PostgreSQL Setup for DUALEDGE               ║"
echo "╚════════════════════════════════════════════════════╝"
echo ""

# Install PostgreSQL
echo "📦 Installing PostgreSQL..."
sudo apt update
sudo apt install -y postgresql postgresql-contrib

# Start PostgreSQL service
sudo systemctl start postgresql
sudo systemctl enable postgresql

# Create database and user
echo "🗄️ Creating database and user..."
sudo -u postgres psql << EOF
-- Create or update user with new password
DO \$\$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'dualedge') THEN
        CREATE ROLE dualedge WITH LOGIN PASSWORD 'dualedge_secure_pass_2025*';
    ELSE
        ALTER ROLE dualedge WITH PASSWORD 'dualedge_secure_pass_2025*';
    END IF;
END
\$\$;

-- Create database if it doesn't exist
SELECT 'CREATE DATABASE dualedge OWNER dualedge'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'dualedge')\gexec

-- Grant privileges
GRANT ALL PRIVILEGES ON DATABASE dualedge TO dualedge;

-- Connect to the database and grant schema privileges
\c dualedge
GRANT ALL ON SCHEMA public TO dualedge;
EOF

echo ""
echo "✅ PostgreSQL installed and configured!"
echo ""
echo "Database credentials:"
echo "  Host: localhost"
echo "  Port: 5432"
echo "  Database: dualedge"
echo "  User: dualedge"
echo "  Password: dualedge_secure_pass_2025*"
echo ""
echo "Next steps:"
echo "1. Update your .env file with these credentials"
echo "2. Run: cd /var/www/dualedge && npm run db:init"
echo ""

# Initialize the schema
echo "🗄️ Initializing database schema..."
cd /var/www/dualedge 2>/dev/null && node server/database/init.js || echo "Run 'npm run db:init' after uploading the code"

echo ""
echo "╔════════════════════════════════════════════════════╗"
echo "║     ✅ PostgreSQL Setup Complete!                  ║"
echo "╚════════════════════════════════════════════════════╝"

