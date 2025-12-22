const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const GameRoom = require('./GameRoom');
const MatchmakingSystem = require('./MatchmakingSystem');
const PartyManager = require('./PartyManager');

// Database and routes
const { initDatabase } = require('./database/init');
const { authRoutes, leaderboardRoutes, paymentRoutes, mapsRoutes } = require('./routes');
const db = require('./database/config');

// Environment configuration
const PORT = process.env.PORT || 3001;
const NODE_ENV = process.env.NODE_ENV || 'development';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';

const app = express();
const server = http.createServer(app);

// Socket.IO configuration optimized for production
const io = new Server(server, {
    cors: {
        origin: CORS_ORIGIN === '*' ? '*' : CORS_ORIGIN.split(','),
        methods: ["GET", "POST"],
        credentials: true
    },
    // Production optimizations
    pingTimeout: 60000,
    pingInterval: 25000,
    transports: ['websocket', 'polling'],
    allowUpgrades: true,
    perMessageDeflate: {
        threshold: 1024
    }
});

// Trust proxy for load balancers (Railway, Render, DigitalOcean)
app.set('trust proxy', 1);

// Security headers
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
});

// JSON parsing
app.use(express.json());

// Health check endpoint for load balancers and uptime monitoring
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: NODE_ENV,
        connections: io.engine.clientsCount || 0
    });
});

// API endpoint for server stats
app.get('/api/stats', (req, res) => {
    res.json({
        players: io.engine.clientsCount || 0,
        rooms: gameRooms.size,
        uptime: process.uptime(),
        version: require('../package.json').version
    });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api', paymentRoutes);
app.use('/api/maps', mapsRoutes);

// Serve static files - disable caching for JS files to ensure latest code is served
app.use(express.static(path.join(__dirname, '../public'), {
    maxAge: 0, // Disable caching for development
    etag: false,
    setHeaders: (res, path) => {
        // Disable caching for JavaScript files
        if (path.endsWith('.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        }
    }
}));

// Game rooms storage
const gameRooms = new Map();
const playerRooms = new Map();

// Create game room function for matchmaking
function createMatchmadeRoom(gameMode, mapId, maxPlayers) {
    const roomId = uuidv4().substring(0, 8).toUpperCase();
    const room = new GameRoom(roomId, `Match ${roomId}`, io, {
        gameMode: gameMode,
        mapId: mapId,
        maxPlayers: maxPlayers,
        isMatchmade: true
    });
    gameRooms.set(roomId, room);
    console.log(`🎮 Created matchmade room: ${roomId} (${gameMode} on ${mapId})`);
    return room;
}

// Initialize matchmaking system
const matchmaking = new MatchmakingSystem(io, createMatchmadeRoom);

// Initialize party manager
const partyManager = new PartyManager(io);

// Socket.io connection handling
io.on('connection', (socket) => {
    console.log(`Player connected: ${socket.id}`);

    // ==================== MATCHMAKING EVENTS ====================
    
    // Join matchmaking queue
    socket.on('joinQueue', (data) => {
        const result = matchmaking.joinQueue(socket.id, {
            name: data.playerName || 'Player',
            gameMode: data.gameMode || 'ffa',
            partyMembers: data.partyMembers || []
        });
        
        if (!result.success) {
            socket.emit('queueError', { message: result.message });
        }
    });
    
    // Leave matchmaking queue
    socket.on('leaveQueue', () => {
        matchmaking.leaveQueue(socket.id);
    });
    
    // Get queue status
    socket.on('getQueueStatus', () => {
        const status = matchmaking.getQueueStatus(socket.id);
        socket.emit('queueStatus', status);
    });
    
    // Get queue statistics
    socket.on('getQueueStats', () => {
        socket.emit('queueStats', matchmaking.getQueueStats());
    });
    
    // Get player rank
    socket.on('getPlayerRank', () => {
        const rank = matchmaking.getPlayerRank(socket.id);
        socket.emit('playerRank', rank);
    });
    
    // Get list of active games with free slots
    socket.on('getActiveGames', () => {
        const games = matchmaking.getActiveGames();
        socket.emit('activeGamesList', { games });
    });
    
    // Join a specific active game
    socket.on('joinActiveGame', (data) => {
        const { roomId, playerName } = data;
        const result = matchmaking.joinActiveGame(socket.id, roomId, playerName);
        
        if (result.success) {
            // Emit matchFound to trigger the same join flow as matchmaking
            socket.emit('matchFound', {
                roomId: result.roomId,
                gameMode: result.gameMode,
                mapId: result.mapId,
                mapName: result.mapName,
                team: result.team,
                inProgress: result.inProgress,
                playerCount: result.playerCount,
                players: [],
                countdown: 0
            });
        } else {
            socket.emit('joinActiveGameError', { message: result.message });
        }
    });
    
    // Join matched game
    socket.on('joinMatch', (data) => {
        const { roomId, playerName, team, userId } = data;
        const room = gameRooms.get(roomId);
        
        if (!room) {
            socket.emit('joinError', { message: 'Match not found' });
            return;
        }
        
        // Get player rank for matchmaking
        const rank = matchmaking.getPlayerRank(socket.id);
        
        // Store user ID on socket for tracking
        if (userId) {
            socket.userId = userId;
        }
        
        const player = room.addPlayer(socket.id, playerName, team, { 
            rank: rank.elo,
            userId: userId || socket.userId || null
        });
        
        if (player) {
            playerRooms.set(socket.id, roomId);
            socket.join(roomId);
            
            socket.emit('joinedRoom', {
                roomId,
                player,
                roomState: room.getState(),
                isMatchmade: true
            });
            
            io.to(roomId).emit('playerJoined', { player, roomState: room.getState() });
            
            // Check if all players joined and start game
            if (room.isMatchmade && room.canStart()) {
                room.startGame();
                io.to(roomId).emit('gameStart', room.getGameState());
            }
        }
    });

    // ==================== PARTY EVENTS ====================
    
    // Create a new party
    socket.on('createParty', (data) => {
        const result = partyManager.createParty(socket.id, data?.playerName || 'Player');
        socket.emit('partyCreated', result);
    });
    
    // Join a party by code
    socket.on('joinParty', (data) => {
        const result = partyManager.joinParty(socket.id, data.code, data.playerName);
        if (result.success) {
            socket.emit('partyJoined', result);
        } else {
            socket.emit('partyError', { error: result.error });
        }
    });
    
    // Leave current party
    socket.on('leaveParty', () => {
        const result = partyManager.leaveParty(socket.id);
        socket.emit('partyLeft', result);
    });
    
    // Toggle ready state
    socket.on('partyReady', () => {
        const result = partyManager.toggleReady(socket.id);
        socket.emit('readyToggled', result);
    });
    
    // Kick a player (leader only)
    socket.on('partyKick', (data) => {
        const result = partyManager.kickPlayer(socket.id, data.targetId);
        if (!result.success) {
            socket.emit('partyError', { error: result.error });
        }
    });
    
    // Set party game mode (leader only)
    socket.on('setPartyGameMode', (data) => {
        const result = partyManager.setGameMode(socket.id, data.gameMode);
        if (!result.success) {
            socket.emit('partyError', { error: result.error });
        }
    });
    
    // Get current party info
    socket.on('getParty', () => {
        const party = partyManager.getPlayerParty(socket.id);
        socket.emit('partyInfo', { party });
    });
    
    // Start matchmaking for party (leader only)
    socket.on('partyStartMatchmaking', (data) => {
        const result = partyManager.startMatchmaking(socket.id);
        
        if (!result.success) {
            socket.emit('partyError', { error: result.error });
            return;
        }
        
        // Format party members for matchmaking
        const formattedMembers = result.partyMembers.map(m => ({
            socketId: m.id,
            name: m.name
        }));
        
        // Add party to matchmaking queue
        const queueResult = matchmaking.joinQueue(socket.id, {
            name: data?.playerName || 'Player',
            gameMode: result.gameMode,
            partyMembers: formattedMembers,
            partyCode: result.partyCode
        });
        
        if (!queueResult.success) {
            partyManager.cancelMatchmaking(socket.id);
            socket.emit('partyError', { error: queueResult.message || 'Failed to start matchmaking' });
        } else {
            // Notify all party members that matchmaking started
            result.partyMembers.forEach(member => {
                io.to(member.id).emit('partyMatchmakingStarted', {
                    gameMode: result.gameMode,
                    partyCode: result.partyCode
                });
            });
        }
    });
    
    // Cancel matchmaking for party
    socket.on('partyCancelMatchmaking', () => {
        partyManager.cancelMatchmaking(socket.id);
        matchmaking.leaveQueue(socket.id);
    });

    // ==================== ROOM BROWSER EVENTS ====================
    
    // Get list of available rooms (custom games only)
    socket.on('getRooms', () => {
        const roomList = [];
        gameRooms.forEach((room, id) => {
            // Only show non-matchmade rooms in browser
            if (!room.isMatchmade) {
            roomList.push({
                id: id,
                name: room.name,
                players: room.getPlayerCount(),
                maxPlayers: room.maxPlayers,
                    status: room.status,
                    gameMode: room.gameMode,
                    mapName: room.getMapName()
            });
            }
        });
        socket.emit('roomList', roomList);
    });

    // Create a new custom game room
    socket.on('createRoom', (data) => {
        const roomId = uuidv4().substring(0, 6).toUpperCase();
        const room = new GameRoom(roomId, data.name || `Room ${roomId}`, io, {
            gameMode: data.gameMode || 'ffa',
            mapId: data.mapId || 'warehouse',
            maxPlayers: data.maxPlayers || 12
        });
        gameRooms.set(roomId, room);
        
        socket.emit('roomCreated', { 
            roomId, 
            name: room.name,
            gameMode: room.gameMode
        });
        io.emit('roomListUpdated');
    });

    // Join a game room
    socket.on('joinRoom', (data) => {
        const { roomId, playerName, team } = data;
        const room = gameRooms.get(roomId);

        if (!room) {
            socket.emit('joinError', { message: 'Room not found' });
            return;
        }

        if (room.getPlayerCount() >= room.maxPlayers) {
            socket.emit('joinError', { message: 'Room is full' });
            return;
        }

        const player = room.addPlayer(socket.id, playerName, team);
        if (player) {
            playerRooms.set(socket.id, roomId);
            socket.join(roomId);
            socket.emit('joinedRoom', {
                roomId,
                player,
                roomState: room.getState()
            });
            io.to(roomId).emit('playerJoined', { player, roomState: room.getState() });
            io.emit('roomListUpdated');
        }
    });

    // Switch team
    socket.on('switchTeam', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'waiting') {
                room.switchPlayerTeam(socket.id, data.team);
                io.to(roomId).emit('roomStateUpdate', room.getState());
            }
        }
    });

    // Player ready
    socket.on('playerReady', () => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room) {
                room.setPlayerReady(socket.id);
                io.to(roomId).emit('roomStateUpdate', room.getState());
                
                // Start lobby countdown when first player is ready
                if (room.status === 'waiting' && room.getReadyCount() >= 1) {
                    room.startLobbyCountdown();
                }
                
                // If all players are ready, start immediately
                if (room.canStart()) {
                    room.stopLobbyCountdown();
                    room.startGame();
                    io.to(roomId).emit('gameStart', room.getGameState());
                }
            }
        }
    });

    // ==================== GAME EVENTS ====================

    // Player movement
    socket.on('playerMove', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                room.updatePlayerPosition(socket.id, data);
                socket.to(roomId).emit('playerMoved', {
                    playerId: socket.id,
                    ...data
                });
            }
        }
    });

    // Player action (shoot, interact, etc.)
    socket.on('playerAction', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                const result = room.handlePlayerAction(socket.id, data);
                if (result) {
                    io.to(roomId).emit('actionResult', result);
                    
                    // Check for game over conditions
                    if (result.gameOver) {
                        io.to(roomId).emit('gameOver', result.gameOver);
                        room.endGame();
                    }
                }
            }
        }
    });

    // Projectile fired (broadcast to all players)
    socket.on('projectileFired', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                // Broadcast to all other players in the room
                socket.to(roomId).emit('projectileFired', {
                    playerId: socket.id,
                    origin: data.origin,
                    direction: data.direction
                });
            }
        }
    });

    // Trap placed (broadcast to all players)
    socket.on('trapPlaced', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                socket.to(roomId).emit('trapPlaced', {
                    playerId: socket.id,
                    position: data.position,
                    rotation: data.rotation,
                    trapId: data.trapId
                });
            }
        }
    });

    // Trap triggered (broadcast to all players)
    socket.on('trapTriggered', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                io.to(roomId).emit('trapTriggered', {
                    trapId: data.trapId,
                    position: data.position,
                    triggeredBy: socket.id
                });
            }
        }
    });

    // Grenade thrown (broadcast to all players)
    socket.on('grenadeThrown', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                socket.to(roomId).emit('grenadeThrown', {
                    playerId: socket.id,
                    type: data.type,
                    position: data.position,
                    velocity: data.velocity,
                    grenadeId: data.grenadeId
                });
            }
        }
    });

    // Grenade detonated (broadcast effects to all players)
    socket.on('grenadeDetonated', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                socket.to(roomId).emit('grenadeDetonated', {
                    type: data.type,
                    position: data.position,
                    grenadeId: data.grenadeId
                });
            }
        }
    });

    // Sonar pulse (visual effect for all players)
    socket.on('sonarPulse', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                socket.to(roomId).emit('sonarPulse', {
                    playerId: socket.id,
                    position: data.position
                });
            }
        }
    });
    
    // Player dash (broadcast to all players)
    socket.on('playerDash', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                socket.to(roomId).emit('playerDash', {
                    playerId: socket.id,
                    direction: data.direction
                });
            }
        }
    });
    
    // Ability used (broadcast to all players)
    socket.on('abilityUsed', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                socket.to(roomId).emit('abilityUsed', {
                    playerId: socket.id,
                    ability: data.ability,
                    data: data.data
                });
            }
        }
    });

    // Player hit by projectile (damage sync)
    socket.on('playerHit', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                const result = room.applyDamage(data.targetId, data.damage, socket.id);
                if (result) {
                    io.to(roomId).emit('playerDamaged', result);
                    
                    if (result.killed) {
                        const killer = room.getPlayer(socket.id);
                        const victim = room.getPlayer(data.targetId);
                        
                        io.to(roomId).emit('playerKilled', {
                            killerId: socket.id,
                            killerName: killer?.name || 'Unknown',
                            victimId: data.targetId,
                            victimName: victim?.name || 'Unknown',
                            weapon: data.weapon || 'unknown',
                            headshot: data.bodyPart === 'head'
                        });
                        
                        // Broadcast updated game state for scoreboard
                        io.to(roomId).emit('gameStateUpdate', room.getGameState());
                        
                        // Check for game over
                        if (result.gameOver) {
                            io.to(roomId).emit('gameOver', result.gameOver);
                            room.endGame();
                        }
                    }
                }
            }
        }
    });
    
    // Player death (broadcast to all players so they can hide the dead player)
    socket.on('playerDeath', () => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                const player = room.getPlayer(socket.id);
                if (player) {
                    player.alive = false;
                    // Broadcast to all other players that this player died
                    socket.to(roomId).emit('playerDied', {
                        playerId: socket.id,
                        playerName: player.name
                    });
                }
            }
        }
    });
    
    // Player respawn (broadcast new position to all players)
    socket.on('playerRespawn', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                const player = room.getPlayer(socket.id);
                if (player) {
                    player.alive = true;
                    player.health = 100;
                    player.position = data.position;
                    
                    // Broadcast to all other players that this player respawned
                    socket.to(roomId).emit('playerRespawned', {
                        playerId: socket.id,
                        position: data.position,
                        health: player.health
                    });
                }
            }
        }
    });
    
    // Electro stun (spy stuns merc)
    socket.on('electroStun', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                // Broadcast stun to all players
                io.to(roomId).emit('playerStunned', {
                    targetId: data.targetId,
                    duration: data.duration,
                    stunnedBy: socket.id
                });
            }
        }
    });
    
    // ==================== CTF EVENTS ====================
    
    socket.on('flagPickup', () => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing' && room.gameMode === 'ctf') {
                room.handleFlagPickup(socket.id);
            }
        }
    });
    
    socket.on('flagCapture', () => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing' && room.gameMode === 'ctf') {
                const result = room.handleFlagCapture(socket.id);
                if (result.gameOver) {
                    io.to(roomId).emit('gameOver', result.gameOver);
                    room.endGame();
                }
            }
        }
    });
    
    socket.on('flagReturn', () => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing' && room.gameMode === 'ctf') {
                room.handleFlagReturn(socket.id);
            }
        }
    });
    
    // ==================== GRAB EVENTS ====================
    
    socket.on('grabMerc', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                io.to(roomId).emit('playerGrabbed', {
                    targetId: data.targetId,
                    grabberId: socket.id
                });
            }
        }
    });
    
    socket.on('grabKill', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                // Kill the grabbed player
                const result = room.applyDamage(data.targetId, 100, socket.id);
                if (result) {
                    io.to(roomId).emit('playerDamaged', result);
                    io.to(roomId).emit('grabReleased', { targetId: data.targetId });
                    
                    if (result.killed) {
                        const killer = room.getPlayer(socket.id);
                        const victim = room.getPlayer(data.targetId);
                        
                        io.to(roomId).emit('playerKilled', {
                            killerId: socket.id,
                            killerName: killer?.name || 'Unknown',
                            victimId: data.targetId,
                            victimName: victim?.name || 'Unknown',
                            weapon: 'grab',
                            headshot: false
                        });
                        
                        // Broadcast updated game state for scoreboard
                        io.to(roomId).emit('gameStateUpdate', room.getGameState());
                        
                        if (result.gameOver) {
                            io.to(roomId).emit('gameOver', result.gameOver);
                            room.endGame();
                        }
                    }
                }
            }
        }
    });
    
    socket.on('grabStun', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                // Release grab and apply knockout
                io.to(roomId).emit('grabReleased', { targetId: data.targetId });
                io.to(roomId).emit('playerKnockedOut', {
                    targetId: data.targetId,
                    duration: data.duration,
                    knockedOutBy: socket.id
                });
            }
        }
    });
    
    socket.on('grabRelease', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                io.to(roomId).emit('grabReleased', { targetId: data.targetId });
            }
        }
    });
    
    // Grab position update (spy moves, merc follows)
    socket.on('grabPosition', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing') {
                // Send position update to the grabbed merc
                io.to(data.targetId).emit('grabPositionUpdate', {
                    targetId: data.targetId,
                    grabberId: socket.id,
                    position: data.position
                });
                
                // Also broadcast to other players for visual sync
                socket.to(roomId).emit('playerGrabPosition', {
                    targetId: data.targetId,
                    position: data.position
                });
            }
        }
    });

    // Bomb interaction (defuse attempt) - TDM mode only
    socket.on('bombInteract', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'playing' && room.gameMode === 'tdm') {
                const result = room.handleBombInteraction(socket.id, data);
                
                // Send progress update to defusing player
                if (result.progress !== undefined) {
                    io.to(socket.id).emit('bombUpdate', result);
                }
                
                // Alert mercs when spy starts defusing
                if (result.defusing && data.action === 'startDefuse') {
                    const player = room.getPlayer(socket.id);
                    // Send alert to all mercs
                    room.players.forEach((p, pid) => {
                        if (p.team === 'merc' && p.alive) {
                            io.to(pid).emit('bombDefuseAlert', {
                                bombId: result.bombId,
                                bombName: result.bombName,
                                spyName: player.name
                            });
                        }
                    });
                }
                
                // Bomb was defused
                if (result.bombDefused) {
                    io.to(roomId).emit('bombDefused', {
                        bombId: result.bombId,
                        bombName: result.bombName,
                        allDefused: result.allDefused,
                        bombsRemaining: result.bombsRemaining
                    });
                    
                    // Check if all bombs defused (spies win)
                    if (result.allDefused) {
                        io.to(roomId).emit('gameOver', { 
                            winner: 'spies', 
                            reason: 'All bombs defused!',
                            scores: result.scores
                        });
                        room.endGame();
                    }
                }
            }
        }
    });

    // ==================== MAP SYSTEM ====================
    
    // Admin selects map in lobby
    socket.on('selectMap', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room) {
                const result = room.setMap(socket.id, data.mapId);
                if (result.success) {
                    // Notify all players about map change
                    io.to(roomId).emit('mapChanged', {
                        mapId: result.mapId,
                        mapName: result.mapName
                    });
                    io.to(roomId).emit('roomStateUpdate', room.getState());
                } else {
                    socket.emit('mapChangeError', { message: result.message });
                }
            }
        }
    });
    
    // Get available maps
    socket.on('getMaps', () => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room) {
                socket.emit('mapList', {
                    maps: room.getMapList(),
                    currentMapId: room.currentMapId
                });
            }
        }
    });
    
    // Player votes for a map
    socket.on('voteMap', (data) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'voting') {
                const result = room.castMapVote(socket.id, data.mapId);
                if (!result.success) {
                    socket.emit('voteError', { message: result.message });
                }
            }
        }
    });
    
    // Skip map vote (admin only)
    socket.on('skipMapVote', () => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room && room.status === 'voting' && socket.id === room.adminId) {
                room.endMapVoting();
            }
        }
    });

    // Chat message
    socket.on('chatMessage', (message) => {
        const roomId = playerRooms.get(socket.id);
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room) {
                const player = room.getPlayer(socket.id);
                if (player) {
                    io.to(roomId).emit('chatMessage', {
                        playerId: socket.id,
                        playerName: player.name,
                        team: player.team,
                        message
                    });
                }
            }
        }
    });

    // Disconnect handling
    socket.on('disconnect', () => {
        console.log(`Player disconnected: ${socket.id}`);
        
        // Leave party if in one
        partyManager.handleDisconnect(socket.id);
        
        // Leave matchmaking queue if in one
        matchmaking.handleDisconnect(socket.id);
        
        const roomId = playerRooms.get(socket.id);
        
        if (roomId) {
            const room = gameRooms.get(roomId);
            if (room) {
                // Get player info before removing
                const player = room.getPlayer(socket.id);
                const playerName = player?.name || 'Unknown';
                
                // Remove player and check win conditions
                const result = room.removePlayer(socket.id);
                
                // Notify all players in room about disconnection
                io.to(roomId).emit('playerDisconnected', { 
                    playerId: socket.id,
                    playerName: playerName,
                    roomState: room.getState()
                });
                
                // Also send playerLeft for backwards compatibility
                io.to(roomId).emit('playerLeft', { 
                    playerId: socket.id, 
                    roomState: room.getState() 
                });
                
                // Check if game should end due to disconnection
                if (result && result.gameOver) {
                    io.to(roomId).emit('gameOver', {
                        winner: result.winner,
                        reason: result.reason,
                        scores: result.scores || room.scores
                    });
                    room.endGame();
                }
                
                // Remove empty rooms
                if (room.getPlayerCount() === 0) {
                    // Clean up room timers
                    room.stopLobbyCountdown();
                    if (room.roundTimer) {
                        clearInterval(room.roundTimer);
                    }
                    if (room.hillTimer) {
                        clearInterval(room.hillTimer);
                    }
                    gameRooms.delete(roomId);
                    console.log(`Room ${roomId} deleted (empty)`);
                }
                
                io.emit('roomListUpdated');
            }
            playerRooms.delete(socket.id);
        }
    });
});

// Graceful shutdown handling
async function gracefulShutdown(signal) {
    console.log(`🛑 ${signal} received. Shutting down gracefully...`);
    
    // Close database connections
    try {
        await db.close();
    } catch (err) {
        console.error('Error closing database:', err);
    }
    
    server.close(() => {
        console.log('✅ Server closed');
        process.exit(0);
    });
    
    // Force close after 10s
    setTimeout(() => {
        console.error('⚠️ Forcing shutdown');
        process.exit(1);
    }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Start server with database initialization
async function startServer() {
    // Initialize database (optional - continues if DB not available)
    const dbReady = await initDatabase().catch(err => {
        console.warn('⚠️ Database not available, running without persistence');
        console.warn('   Guest mode only - stats will not be saved');
        return false;
    });
    
    server.listen(PORT, '0.0.0.0', () => {
        console.log('');
        console.log('╔════════════════════════════════════════════════════╗');
        console.log('║           ⚡ DUALEDGE SERVER STARTED ⚡            ║');
        console.log('╠════════════════════════════════════════════════════╣');
        console.log(`║  🌐 Port: ${String(PORT).padEnd(40)}║`);
        console.log(`║  🔧 Environment: ${NODE_ENV.padEnd(33)}║`);
        console.log(`║  🗄️  Database: ${(dbReady ? 'Connected' : 'Offline').padEnd(35)}║`);
        console.log(`║  🎮 Game Modes: FFA, TDM, CTF, KOTH${' '.repeat(16)}║`);
        console.log(`║  🔍 Matchmaking: Active${' '.repeat(27)}║`);
        console.log(`║  💚 Health: /health${' '.repeat(31)}║`);
        console.log(`║  🔑 Auth API: /api/auth${' '.repeat(27)}║`);
        console.log(`║  🏆 Leaderboard: /api/leaderboard${' '.repeat(17)}║`);
        console.log(`║  🗺️  Maps API: /api/maps${' '.repeat(27)}║`);
        console.log(`║  🛠️  Map Editor: /map-editor/${' '.repeat(21)}║`);
        console.log('╚════════════════════════════════════════════════════╝');
        console.log('');
    });
}

startServer();
