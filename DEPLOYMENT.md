# DUALEDGE Deployment Guide

This guide explains how to deploy DUALEDGE to various cloud hosting platforms.

> ⚠️ **Important**: DUALEDGE uses WebSockets (Socket.IO) for real-time multiplayer. This means **Vercel and similar serverless platforms are NOT supported** because they don't maintain persistent connections.

## Recommended Platforms

### 🚂 Railway (Recommended - Easiest)

1. Create a [Railway](https://railway.app) account
2. Connect your GitHub repository
3. Railway will auto-detect the Node.js app
4. Deploy! The `railway.toml` configuration is already included

**One-click deploy:**
```bash
# Install Railway CLI
npm i -g @railway/cli

# Login and deploy
railway login
railway init
railway up
```

### 🎨 Render

1. Create a [Render](https://render.com) account
2. Create a new "Web Service"
3. Connect your GitHub repository
4. Render will use the `render.yaml` configuration automatically

**Settings (if manual):**
- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/health`

### 🪰 Fly.io

1. Install [Fly CLI](https://fly.io/docs/hands-on/install-flyctl/)
2. Run deployment:

```bash
fly auth login
fly launch  # Use existing fly.toml when prompted
fly deploy
```

### 🌊 DigitalOcean App Platform

1. Create a [DigitalOcean](https://digitalocean.com) account
2. Go to App Platform → Create App
3. Connect your GitHub repository
4. Select "Dockerfile" as the build method
5. Deploy!

**Or use the CLI:**
```bash
doctl apps create --spec .do/app.yaml
```

### 🐳 Docker (Self-hosted / VPS)

Build and run with Docker:

```bash
# Build the image
docker build -t dualedge .

# Run the container
docker run -d \
  --name dualedge \
  -p 3001:3001 \
  -e NODE_ENV=production \
  dualedge
```

Or with Docker Compose, create `docker-compose.yml`:

```yaml
version: '3.8'
services:
  dualedge:
    build: .
    ports:
      - "3001:3001"
    environment:
      - NODE_ENV=production
      - PORT=3001
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-q", "--spider", "http://localhost:3001/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

Then run:
```bash
docker-compose up -d
```

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3001` |
| `NODE_ENV` | Environment mode | `development` |
| `CORS_ORIGIN` | Allowed origins (comma-separated) | `*` |

## Health Check

All deployments include a health check endpoint at `/health` that returns:

```json
{
  "status": "healthy",
  "timestamp": "2024-01-15T12:00:00.000Z",
  "uptime": 3600,
  "environment": "production",
  "connections": 42
}
```

## Server Stats API

Get real-time server stats at `/api/stats`:

```json
{
  "players": 24,
  "rooms": 3,
  "uptime": 86400,
  "version": "1.0.0"
}
```

## Scaling Considerations

For high player counts (100+), consider:

1. **Vertical Scaling**: Increase CPU/RAM on your instance
2. **Redis Adapter**: Use Socket.IO Redis adapter for horizontal scaling
3. **Load Balancer**: Enable sticky sessions for WebSocket connections

## Troubleshooting

### WebSocket Connection Failed
- Ensure your platform supports WebSockets
- Check if a proxy/CDN is stripping upgrade headers
- Verify CORS settings match your domain

### High Latency
- Choose a server region close to your players
- Consider multiple regional deployments
- Enable compression in Socket.IO (already configured)

### Memory Issues
- Monitor with `/health` endpoint
- Implement room cleanup for empty games
- Consider increasing instance memory

