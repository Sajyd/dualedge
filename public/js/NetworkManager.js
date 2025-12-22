// Network Manager - Handles all socket.io communications
export class NetworkManager {
    constructor(app) {
        this.app = app;
        this.socket = null;
        this.connected = false;
        
        // Matchmaking state
        this.inQueue = false;
        this.currentQueueMode = null;
        this.queueStartTime = null;
    }
    
    connect() {
        // Connect to the server (use same origin - the page is served from the game server)
        this.socket = io();
        
        this.setupEventListeners();
    }
    
    setupEventListeners() {
        // Connection events
        this.socket.on('connect', () => {
            console.log('✅ Connected to server');
            this.connected = true;
            
            // Get player rank on connect
            this.getPlayerRank();
        });
        
        this.socket.on('disconnect', () => {
            console.log('❌ Disconnected from server');
            this.connected = false;
            this.inQueue = false;
        });
        
        // ==================== MATCHMAKING EVENTS ====================
        
        this.socket.on('queueJoined', (data) => {
            console.log('🔍 Joined queue:', data);
            this.inQueue = true;
            this.currentQueueMode = data.gameMode;
            this.queueStartTime = Date.now();
            
            if (this.app.ui) {
                this.app.ui.showQueueScreen(data);
            }
            if (this.app.onQueueJoined) {
                this.app.onQueueJoined(data);
            }
        });
        
        this.socket.on('queueLeft', (data) => {
            console.log('❌ Left queue:', data.reason);
            this.inQueue = false;
            this.currentQueueMode = null;
            this.queueStartTime = null;
            
            if (this.app.ui) {
                this.app.ui.hideQueueScreen(data.reason);
            }
        });
        
        this.socket.on('queueError', (data) => {
            console.error('Queue error:', data.message);
            if (this.app.ui) {
                this.app.ui.showNotification(data.message, 'error');
            }
        });
        
        this.socket.on('queueStatus', (data) => {
            if (this.app.ui) {
                this.app.ui.updateQueueStatus(data);
            }
        });
        
        this.socket.on('queueStats', (data) => {
            if (this.app.ui) {
                this.app.ui.updateQueueStats(data);
            }
        });
        
        this.socket.on('matchFound', (data) => {
            console.log('🎮 Match found!', data);
            this.inQueue = false;
            
            if (this.app.ui) {
                this.app.ui.showMatchFound(data);
            }
            if (this.app.onMatchFound) {
                this.app.onMatchFound(data);
            }
        });
        
        this.socket.on('matchmakingError', (data) => {
            console.error('Matchmaking error:', data.message);
            this.inQueue = false;
            
            if (this.app.ui) {
                this.app.ui.showNotification(data.message, 'error');
                this.app.ui.hideQueueScreen();
            }
        });
        
        this.socket.on('playerRank', (data) => {
            console.log('🏆 Player rank:', data);
            if (this.app.onPlayerRank) {
                this.app.onPlayerRank(data);
            }
            if (this.app.ui) {
                this.app.ui.updatePlayerRank(data);
            }
        });
        
        // Active games list for browse games feature
        this.socket.on('activeGamesList', (data) => {
            console.log('📋 Active games list:', data);
            if (this.app.ui) {
                this.app.ui.updateActiveGamesList(data.games);
            }
        });
        
        // Error when joining an active game
        this.socket.on('joinActiveGameError', (data) => {
            console.error('❌ Join active game error:', data.message);
            if (this.app.ui) {
                this.app.ui.showNotification(data.message, 'error');
            }
        });
        
        // ==================== ROOM EVENTS ====================
        
        this.socket.on('roomCreated', (data) => {
            console.log('🏠 Room created:', data);
            // Auto-join the created room
            this.joinRoom(data.roomId, this.app.playerName);
        });
        
        this.socket.on('joinedRoom', (data) => {
            console.log('✅ Joined room:', data);
            this.app.onRoomJoined(data);
        });
        
        this.socket.on('joinError', (data) => {
            console.error('❌ Join error:', data.message);
            alert(data.message);
            this.app.ui.showScreen('menu');
        });
        
        this.socket.on('playerJoined', (data) => {
            console.log('👤 Player joined:', data);
            this.app.onRoomStateUpdate(data.roomState);
        });
        
        this.socket.on('playerLeft', (data) => {
            console.log('👋 Player left:', data);
            this.app.onPlayerLeft(data);
            if (data.roomState) {
                this.app.onRoomStateUpdate(data.roomState);
            }
        });
        
        this.socket.on('playerDisconnected', (data) => {
            console.log('🔌 Player disconnected:', data.playerName);
            this.app.onPlayerDisconnected(data);
            if (data.roomState) {
                this.app.onRoomStateUpdate(data.roomState);
            }
        });
        
        this.socket.on('roomStateUpdate', (roomState) => {
            this.app.onRoomStateUpdate(roomState);
        });
        
        // Lobby countdown
        this.socket.on('lobbyCountdown', (data) => {
            console.log(`⏱️ Lobby countdown: ${data.countdown}s (${data.readyPlayers}/${data.totalPlayers} ready)`);
            if (this.app.ui) {
                this.app.ui.updateLobbyCountdown(data);
            }
        });
        
        // ==================== GAME EVENTS ====================
        
        this.socket.on('gameStart', (gameState) => {
            console.log('🎮 Game starting:', gameState);
            this.app.startGame(gameState);
        });
        
        this.socket.on('playerMoved', (data) => {
            this.app.onPlayerMoved(data);
        });
        
        this.socket.on('playerDash', (data) => {
            if (this.app.game) {
                this.app.game.onRemotePlayerDash(data);
            }
        });
        
        this.socket.on('abilityUsed', (data) => {
            if (this.app.game) {
                this.app.game.onRemoteAbilityUsed(data);
            }
        });
        
        this.socket.on('actionResult', (result) => {
            this.app.onActionResult(result);
        });
        
        this.socket.on('bombUpdate', (data) => {
            this.app.onBombUpdate(data);
        });
        
        this.socket.on('timerUpdate', (data) => {
            this.app.onTimerUpdate(data);
        });
        
        this.socket.on('gameOver', (data) => {
            console.log('🏁 Game over:', data);
            this.app.gameOver(data);
        });
        
        this.socket.on('returnToLobby', () => {
            console.log('🔙 Returning to lobby');
            this.app.returnToLobby();
        });
        
        // Game state updates (includes player stats for scoreboard)
        this.socket.on('gameStateUpdate', (data) => {
            if (this.app.currentGameState) {
                // Merge updated player stats into game state
                this.app.currentGameState = { ...this.app.currentGameState, ...data };
            }
        });
        
        // ==================== COMBAT EVENTS ====================
        
        this.socket.on('projectileFired', (data) => {
            if (this.app.game) {
                this.app.game.onRemoteProjectile(data);
            }
        });
        
        this.socket.on('trapPlaced', (data) => {
            if (this.app.game) {
                this.app.game.onRemoteTrap(data);
            }
        });
        
        this.socket.on('trapTriggered', (data) => {
            if (this.app.game) {
                this.app.game.onRemoteTrapTriggered(data);
            }
        });
        
        this.socket.on('grenadeThrown', (data) => {
            if (this.app.game) {
                this.app.game.onRemoteGrenade(data);
            }
        });
        
        this.socket.on('grenadeDetonated', (data) => {
            if (this.app.game) {
                this.app.game.onRemoteGrenadeDetonated(data);
            }
        });
        
        this.socket.on('sonarPulse', (data) => {
            if (this.app.game) {
                this.app.game.onRemoteSonarPulse(data);
            }
        });
        
        this.socket.on('playerDamaged', (data) => {
            if (this.app.game) {
                this.app.game.onPlayerDamaged(data);
            }
        });
        
        this.socket.on('playerKilled', (data) => {
            if (this.app.game) {
                this.app.game.onPlayerKilled(data);
            }
        });
        
        this.socket.on('playerStunned', (data) => {
            if (this.app.game) {
                this.app.game.onPlayerStunned(data);
            }
        });
        
        // Death and Respawn events
        this.socket.on('playerDied', (data) => {
            if (this.app.game) {
                this.app.game.onOtherPlayerDied(data);
            }
        });
        
        this.socket.on('respawnStart', (data) => {
            if (this.app.game) {
                this.app.game.onRespawnStart(data);
            }
        });
        
        this.socket.on('playerRespawned', (data) => {
            if (this.app.game) {
                this.app.game.onOtherPlayerRespawned(data);
            }
        });
        
        // ==================== CTF EVENTS ====================
        
        this.socket.on('flagPickedUp', (data) => {
            console.log(`🚩 ${data.carrierName} picked up ${data.team} flag`);
            if (this.app.game) {
                this.app.game.onFlagPickedUp(data);
            }
            if (this.app.ui) {
                this.app.ui.showNotification(`${data.carrierName} has the ${data.team} flag!`, 'warning');
            }
        });
        
        this.socket.on('flagDropped', (data) => {
            console.log(`🚩 ${data.team} flag dropped`);
            if (this.app.game) {
                this.app.game.onFlagDropped(data);
            }
        });
        
        this.socket.on('flagCaptured', (data) => {
            console.log(`🏆 ${data.capturerName} captured the flag!`);
            if (this.app.game) {
                this.app.game.onFlagCaptured(data);
            }
            if (this.app.ui) {
                this.app.ui.showNotification(`${data.capturerName} CAPTURED THE FLAG!`, 'success');
                this.app.ui.updateScores(data.scores);
            }
        });
        
        this.socket.on('flagReturned', (data) => {
            console.log(`🚩 ${data.team} flag returned to base`);
            if (this.app.game) {
                this.app.game.onFlagReturned(data);
            }
        });
        
        this.socket.on('captureBlocked', (data) => {
            if (this.app.ui) {
                this.app.ui.showNotification(data.reason, 'warning');
            }
        });
        
        // ==================== KOTH EVENTS ====================
        
        this.socket.on('hillCaptured', (data) => {
            console.log(`👑 ${data.team} captured the hill!`);
            if (this.app.game) {
                this.app.game.onHillCaptured(data);
            }
            if (this.app.ui) {
                this.app.ui.showNotification(`${data.team.toUpperCase()} controls the hill!`, 'info');
            }
        });
        
        this.socket.on('hillContested', (data) => {
            if (this.app.game) {
                this.app.game.onHillContested(data);
            }
        });
        
        this.socket.on('hillUpdate', (data) => {
            if (this.app.game) {
                this.app.game.onHillUpdate(data);
            }
            if (this.app.ui) {
                this.app.ui.updateHillControl(data);
            }
        });
        
        // ==================== BOMB EVENTS (TDM) ====================
        
        this.socket.on('bombDefused', (data) => {
            if (this.app.game) {
                this.app.game.onBombDefused(data);
            }
        });
        
        this.socket.on('bombDefuseAlert', (data) => {
            if (this.app.game) {
                this.app.game.onBombDefuseAlert(data);
            }
        });
        
        // ==================== GRAB EVENTS ====================
        
        this.socket.on('playerGrabbed', (data) => {
            if (this.app.game) {
                this.app.game.onPlayerGrabbed(data);
            }
        });
        
        this.socket.on('grabReleased', (data) => {
            if (this.app.game) {
                this.app.game.onGrabReleasedEvent(data);
            }
        });
        
        this.socket.on('grabPositionUpdate', (data) => {
            if (this.app.game) {
                this.app.game.onGrabPositionUpdate(data);
            }
        });
        
        // For other players to see grabbed merc being moved
        this.socket.on('playerGrabPosition', (data) => {
            if (this.app.game) {
                this.app.game.onOtherPlayerGrabPosition(data);
            }
        });
        
        this.socket.on('playerKnockedOut', (data) => {
            if (this.app.game) {
                this.app.game.onPlayerKnockedOut(data);
            }
        });
        
        // Chat
        this.socket.on('chatMessage', (data) => {
            console.log('💬 Chat:', data);
            // Could implement chat UI here
        });
        
        // ==================== MAP SYSTEM ====================
        
        // Map changed by admin
        this.socket.on('mapChanged', (data) => {
            console.log('🗺️ Map changed:', data);
            if (this.app.ui) {
                this.app.ui.onMapChanged(data);
            }
            if (this.app.onMapChanged) {
                this.app.onMapChanged(data);
            }
        });
        
        // Map change error
        this.socket.on('mapChangeError', (data) => {
            console.error('Map change error:', data.message);
            if (this.app.ui) {
                this.app.ui.showNotification(data.message, 'error');
            }
        });
        
        // Map list received
        this.socket.on('mapList', (data) => {
            console.log('📋 Map list received:', data);
            if (this.app.onMapListReceived) {
                this.app.onMapListReceived(data);
            }
        });
        
        // Map voting started
        this.socket.on('mapVoteStart', (data) => {
            console.log('🗳️ Map voting started:', data);
            if (this.app.ui) {
                this.app.ui.showMapVoting(data);
            }
        });
        
        // Map voting update
        this.socket.on('mapVoteUpdate', (data) => {
            if (this.app.ui) {
                this.app.ui.updateMapVoting(data);
            }
        });
        
        // Map voting ended
        this.socket.on('mapVoteEnd', (data) => {
            console.log('🗳️ Map voting ended:', data);
            if (this.app.ui) {
                this.app.ui.hideMapVoting(data);
            }
            if (this.app.onMapVoteEnd) {
                this.app.onMapVoteEnd(data);
            }
        });
        
        // Vote error
        this.socket.on('voteError', (data) => {
            console.error('Vote error:', data.message);
            if (this.app.ui) {
                this.app.ui.showNotification(data.message, 'error');
            }
        });
        
        // Admin transferred
        this.socket.on('adminTransferred', (data) => {
            console.log('👑 Admin transferred:', data);
            if (this.app.ui) {
                this.app.ui.showNotification(data.message, 'success');
            }
        });
    }
    
    // ==================== MATCHMAKING ACTIONS ====================
    
    joinQueue(gameMode, partyMembers = []) {
        if (this.inQueue) {
            console.log('Already in queue');
            return;
        }
        
        this.socket.emit('joinQueue', {
            playerName: this.app.playerName,
            gameMode: gameMode,
            partyMembers: partyMembers
        });
    }
    
    leaveQueue() {
        this.socket.emit('leaveQueue');
        this.inQueue = false;
        this.currentQueueMode = null;
        this.queueStartTime = null;
    }
    
    getQueueStatus() {
        this.socket.emit('getQueueStatus');
    }
    
    getQueueStats() {
        this.socket.emit('getQueueStats');
    }
    
    getPlayerRank() {
        this.socket.emit('getPlayerRank');
    }
    
    joinMatch(roomId, playerName, team) {
        // Include userId if logged in for stats tracking
        const userId = this.app.auth?.getUserId() || null;
        this.socket.emit('joinMatch', { roomId, playerName, team, userId });
    }
    
    // ==================== ROOM ACTIONS ====================
    
    createRoom(name, options = {}) {
        this.socket.emit('createRoom', { 
            name,
            gameMode: options.gameMode || 'ffa',
            mapId: options.mapId,
            maxPlayers: options.maxPlayers || 12
        });
    }
    
    joinRoom(roomId, playerName, team = null) {
        this.socket.emit('joinRoom', { roomId, playerName, team });
    }
    
    leaveRoom() {
        // Socket disconnection handles this
        this.socket.disconnect();
        this.socket.connect();
    }
    
    playerReady() {
        this.socket.emit('playerReady');
    }
    
    switchTeam(team) {
        this.socket.emit('switchTeam', { team });
    }
    
    // ==================== GAME ACTIONS ====================
    
    sendPlayerMove(position, rotation, state = {}) {
        this.socket.emit('playerMove', { position, rotation, state });
    }
    
    sendPlayerAction(action, data = {}) {
        this.socket.emit('playerAction', { action, ...data });
    }
    
    sendBombInteract(action) {
        this.socket.emit('bombInteract', { action });
    }
    
    sendChatMessage(message) {
        this.socket.emit('chatMessage', message);
    }
    
    // Combat actions
    sendProjectileFired(origin, direction) {
        this.socket.emit('projectileFired', { origin, direction });
    }
    
    sendTrapPlaced(position, rotation, trapId) {
        this.socket.emit('trapPlaced', { position, rotation, trapId });
    }
    
    sendTrapTriggered(trapId, position) {
        this.socket.emit('trapTriggered', { trapId, position });
    }
    
    sendGrenadeThrown(type, position, velocity, grenadeId) {
        this.socket.emit('grenadeThrown', { type, position, velocity, grenadeId });
    }
    
    sendGrenadeDetonated(type, position, grenadeId) {
        this.socket.emit('grenadeDetonated', { type, position, grenadeId });
    }
    
    sendSonarPulse(position) {
        this.socket.emit('sonarPulse', { position });
    }
    
    sendPlayerHit(targetId, damage, bodyPart = 'torso') {
        this.socket.emit('playerHit', { targetId, damage, bodyPart });
    }
    
    sendMeleeDamage(targetId, damage, isBackstab = false) {
        this.socket.emit('playerHit', { 
            targetId, 
            damage, 
            bodyPart: isBackstab ? 'head' : 'torso', // Backstab counts as headshot for damage
            weapon: 'knife',
            isBackstab 
        });
    }
    
    sendDashDamage(targetId, damage) {
        this.socket.emit('playerHit', { 
            targetId, 
            damage, 
            bodyPart: 'torso',
            weapon: 'dash'
        });
    }
    
    // Death and respawn
    sendPlayerDeath() {
        this.socket.emit('playerDeath');
    }
    
    sendPlayerRespawn(spawnPoint) {
        this.socket.emit('playerRespawn', { position: spawnPoint });
    }
    
    sendElectroStun(targetId, duration) {
        this.socket.emit('electroStun', { targetId, duration });
    }
    
    // ==================== CTF ACTIONS ====================
    
    sendFlagPickup() {
        this.socket.emit('flagPickup');
    }
    
    sendFlagCapture() {
        this.socket.emit('flagCapture');
    }
    
    sendFlagReturn() {
        this.socket.emit('flagReturn');
    }
    
    // ==================== GRAB ACTIONS ====================
    
    sendGrabMerc(targetId) {
        this.socket.emit('grabMerc', { targetId });
    }
    
    sendGrabKill(targetId) {
        this.socket.emit('grabKill', { targetId });
    }
    
    sendGrabStun(targetId, duration) {
        this.socket.emit('grabStun', { targetId, duration });
    }
    
    sendGrabRelease(targetId) {
        this.socket.emit('grabRelease', { targetId });
    }
    
    sendGrabPosition(targetId, position) {
        this.socket.emit('grabPosition', { targetId, position });
    }
    
    // ==================== MAP SYSTEM ====================
    
    selectMap(mapId) {
        this.socket.emit('selectMap', { mapId });
    }
    
    getMaps() {
        this.socket.emit('getMaps');
    }
    
    voteForMap(mapId) {
        this.socket.emit('voteMap', { mapId });
    }
    
    skipMapVote() {
        this.socket.emit('skipMapVote');
    }
    
    // ==================== BROWSE GAMES ====================
    
    getActiveGames() {
        this.socket.emit('getActiveGames');
    }
    
    joinActiveGame(roomId) {
        this.socket.emit('joinActiveGame', { 
            roomId, 
            playerName: this.app.playerName 
        });
    }
}
