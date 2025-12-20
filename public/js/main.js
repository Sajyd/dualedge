// DUALEDGE - Main Entry Point
// Version: 2.0 - Added progression system
import { Game } from './Game.js?v=2';
import { UIManager } from './UIManager.js';
import { NetworkManager } from './NetworkManager.js';
import { AuthManager } from './AuthManager.js';
import { PartySystem } from './PartySystem.js';
import { ProgressionSystem } from './ProgressionSystem.js';

class DualEdge {
    constructor() {
        this.game = null;
        this.auth = new AuthManager(this);
        this.progression = new ProgressionSystem(this);
        this.ui = new UIManager(this);
        this.network = new NetworkManager(this);
        this.party = new PartySystem(this);
        
        this.currentRoom = null;
        this.currentGameState = null; // Current game state for scoreboard
        this.player = null;
        this.playerName = '';
        this.selectedAbilities = ['doubleJump', 'dash']; // Default abilities
        
        // Player rank (fetched from server)
        this.playerRank = { elo: 1000, tier: 'Silver', icon: '🥈' };
        
        // Current game mode
        this.selectedGameMode = 'ffa';
        
        this.init();
    }
    
    init() {
        console.log('⚡ DUALEDGE initializing...');
        
        // Connect to server
        this.network.connect();
        
        // Check for mobile
        this.isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        if (this.isMobile) {
            document.getElementById('mobile-controls')?.classList.add('active');
        }
        
        // Check for editor test mode - skip lobby and load map directly
        // Uses both URL params and global flag set by inline script
        const urlParams = new URLSearchParams(window.location.search);
        const isEditorTest = urlParams.get('editorTest') === 'true' || window.EDITOR_TEST_MODE === true;
        
        if (isEditorTest) {
            console.log('🧪 Editor test mode detected');
            this.startEditorTestMode();
            return;
        }
        
        // Show menu when ready
        setTimeout(() => {
            this.ui.showScreen('menu');
            this.ui.updateAccountUI();
            this.ui.updatePlayerNameDisplay(); // Initialize player name (auto-generates for guests)
            this.progression.updateUI(); // Initialize progression display
            // Initialize party system after socket is connected
            this.party.initialize();
        }, 1500);
    }
    
    /**
     * Start the game directly with a test map from the editor
     * Skips lobby and matchmaking entirely
     */
    async startEditorTestMode() {
        console.log('🧪 Starting editor test mode...');
        
        // Get test map from global variable (set by inline script) or localStorage
        let testMapData = window.EDITOR_TEST_MAP_DATA;
        
        if (!testMapData) {
            const testMapJson = localStorage.getItem('editorTestMap');
            if (!testMapJson) {
                console.error('No test map found');
                alert('No test map found. Please use the Test button from the map editor.');
                window.location.href = '/';
                return;
            }
            
            try {
                testMapData = JSON.parse(testMapJson);
            } catch (e) {
                console.error('Invalid test map data:', e);
                alert('Invalid test map data.');
                window.location.href = '/';
                return;
            }
        }
        
        // Clear the test map from storage (single use)
        // localStorage.removeItem('editorTestMap'); // Keep it for refresh during testing
        
        console.log('🗺️ Loading test map:', testMapData.name);
        
        // Generate a player name if needed
        if (!this.playerName) {
            this.playerName = 'MapTester';
        }
        
        // Set up player data
        this.player = {
            id: `tester_${Date.now()}`,
            name: this.playerName,
            team: 'ffa'
        };
        
        // Determine spawn position from map data
        let spawnPos = { x: 0, y: 2, z: 0 };
        
        // Try to find a spawn point from the map
        if (testMapData.spawnPoints) {
            const spawns = testMapData.spawnPoints.random || 
                           testMapData.spawnPoints.spies || 
                           testMapData.spawnPoints.mercs || [];
            if (spawns.length > 0) {
                const spawn = spawns[Math.floor(Math.random() * spawns.length)];
                spawnPos = { x: spawn.x, y: spawn.y || 2, z: spawn.z };
            }
        }
        
        // Show game screen immediately
        this.ui.showScreen('game');
        
        // Create game instance
        if (!this.game) {
            const { Game } = await import('./Game.js');
            this.game = new Game(this, document.getElementById('game-canvas'));
        }
        
        // Player data
        const playerData = {
            id: this.player.id,
            name: this.playerName,
            team: 'ffa',
            x: spawnPos.x,
            y: spawnPos.y,
            z: spawnPos.z,
            abilities: ['doubleJump', 'dash'],
            weapon: 'pistol'
        };
        
        // Start game with default map first, then load the test map
        // This works around potential method caching issues
        await this.game.start(playerData, 'warehouse');
        
        // Now load the test map data through MapSystem
        if (this.game.mapSystem && typeof this.game.mapSystem.loadMapFromData === 'function') {
            await this.game.mapSystem.loadMapFromData(testMapData);
            console.log('🗺️ Test map loaded through MapSystem');
        } else {
            console.warn('MapSystem.loadMapFromData not available, using default map');
        }
        
        // Show crosshair
        document.getElementById('crosshair')?.classList.add('active');
        
        // Update ability HUD
        this.updateAbilityHUD();
        
        // Show test mode indicator
        this.showTestModeIndicator(testMapData.name);
        
        console.log('🎮 Editor test mode started successfully');
    }
    
    /**
     * Show a visual indicator that we're in test mode
     */
    showTestModeIndicator(mapName) {
        const indicator = document.createElement('div');
        indicator.id = 'test-mode-indicator';
        indicator.innerHTML = `
            <div style="
                position: fixed;
                top: 10px;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(255, 170, 0, 0.9);
                color: #000;
                padding: 8px 20px;
                border-radius: 4px;
                font-family: 'Exo 2', sans-serif;
                font-weight: 700;
                font-size: 14px;
                z-index: 10000;
                display: flex;
                align-items: center;
                gap: 10px;
                box-shadow: 0 2px 10px rgba(0,0,0,0.3);
            ">
                <span>🧪</span>
                <span>TEST MODE: ${mapName}</span>
                <button onclick="window.close()" style="
                    background: #333;
                    color: #fff;
                    border: none;
                    padding: 4px 10px;
                    border-radius: 3px;
                    cursor: pointer;
                    font-size: 12px;
                ">EXIT</button>
            </div>
        `;
        document.body.appendChild(indicator);
    }
    
    // ==================== MATCHMAKING ====================
    
    /**
     * Start matchmaking with selected game mode
     */
    startMatchmaking() {
        // Use default abilities if none selected
        if (!this.selectedAbilities || this.selectedAbilities.filter(a => a).length < 2) {
            this.selectedAbilities = ['doubleJump', 'dash'];
        }
        
        console.log(`🔍 Starting matchmaking for ${this.selectedGameMode}...`);
        
        // If in a party with others, use party matchmaking (leader only)
        if (this.party.hasParty()) {
            if (!this.party.isLeader) {
                this.ui.showNotification('Only the party leader can start matchmaking', 'error');
                return;
            }
            if (!this.party.allReady()) {
                this.ui.showNotification('All party members must be ready', 'error');
                return;
            }
            // Update party game mode and start party matchmaking
            this.party.setGameMode(this.selectedGameMode);
            this.party.startMatchmaking();
        } else {
            // Solo matchmaking - create a party first
            this.party.createParty();
            // Then join queue normally
            this.network.joinQueue(this.selectedGameMode, []);
        }
    }
    
    /**
     * Called when player joins the matchmaking queue
     */
    onQueueJoined(data) {
        console.log('Joined queue:', data);
        this.playerRank = data.rank;
    }
    
    /**
     * Called when a match is found (stores data)
     */
    onMatchFound(data) {
        console.log('Match found:', data);
        
        // Store match info
        this.currentRoom = {
            id: data.roomId,
            gameMode: data.gameMode,
            currentMapId: data.mapId,
            currentMapName: data.mapName
        };
        
        // Store player team assignment
        if (data.team) {
            this.player = { team: data.team };
        }
    }
    
    /**
     * Called to join the game directly after match is found (no lobby)
     */
    onMatchFoundJoinGame(data) {
        console.log('🎮 Joining game directly:', data);
        
        // Store match info
        this.currentRoom = {
            id: data.roomId,
            gameMode: data.gameMode,
            currentMapId: data.mapId,
            currentMapName: data.mapName,
            inProgress: data.inProgress
        };
        
        // Store player info
        this.player = {
            id: this.network?.socket?.id,
            name: this.playerName,
            team: data.team || 'ffa'
        };
        
        // IMPORTANT: Actually join the server-side game room!
        // This registers us with the GameRoom so we can see other players
        this.network.joinMatch(data.roomId, this.playerName, data.team);
    }
    
    /**
     * Called when player rank is received from server
     */
    onPlayerRank(data) {
        this.playerRank = data;
    }
    
    // ==================== GAME FLOW ====================
    
    quickPlay() {
        // Use default abilities if none selected
        if (!this.selectedAbilities || this.selectedAbilities.filter(a => a).length < 2) {
            this.selectedAbilities = ['doubleJump', 'dash'];
        }
        
        // Use matchmaking system directly
        this.startMatchmaking();
    }
    
    leaveRoom() {
        this.network.leaveRoom();
        this.currentRoom = null;
        this.player = null;
        this.ui.showScreen('menu');
    }
    
    toggleReady() {
        if (this.currentRoom) {
            this.network.playerReady();
            const btn = document.getElementById('btn-ready');
            btn.classList.toggle('is-ready');
            btn.textContent = btn.classList.contains('is-ready') ? 'WAITING...' : 'READY UP';
        }
    }
    
    // ==================== MAP SYSTEM ====================
    
    selectMap(mapId) {
        this.network.selectMap(mapId);
    }
    
    voteForMap(mapId) {
        this.network.voteForMap(mapId);
    }
    
    onMapChanged(data) {
        console.log(`🗺️ Map changed to: ${data.mapName}`);
        // Update current room state
        if (this.currentRoom) {
            this.currentRoom.currentMapId = data.mapId;
            this.currentRoom.currentMapName = data.mapName;
        }
    }
    
    onMapVoteEnd(data) {
        console.log(`🗳️ Map vote winner: ${data.winningMapName}`);
        // Store selected map for next game
        if (this.currentRoom) {
            this.currentRoom.currentMapId = data.winningMapId;
            this.currentRoom.currentMapName = data.winningMapName;
        }
    }
    
    // ==================== GAME ====================
    
    startGame(gameState) {
        console.log('🎮 Starting game with state:', gameState);
        
        // Store game state for scoreboard access
        this.currentGameState = gameState;
        
        this.ui.showScreen('game');
        
        // Initialize Three.js game
        if (!this.game) {
            this.game = new Game(this, document.getElementById('game-canvas'));
        }
        
        // Get map ID from game state
        const mapId = gameState?.currentMapId || this.currentRoom?.currentMapId || 'warehouse';
        
        // Get game mode from game state
        const gameMode = gameState?.gameMode || this.currentRoom?.gameMode || 'ffa';
        
        // Find our player's spawn position from game state
        let spawnPos = { x: 0, y: 2, z: 0 };
        if (gameState?.players) {
            const myPlayer = gameState.players.find(p => p.id === this.player?.id);
            if (myPlayer && myPlayer.position) {
                spawnPos = myPlayer.position;
            }
        }
        
        // Update player team from game state
        if (gameState?.players) {
            const myPlayer = gameState.players.find(p => p.id === this.player?.id);
            if (myPlayer) {
                this.player = myPlayer;
            }
        }
        
        // Start with player data including selected abilities and weapon
        const playerData = {
            id: this.player?.id || `player_${Date.now()}`,
            name: this.playerName,
            team: this.player?.team,
            x: spawnPos.x,
            y: spawnPos.y || 2,
            z: spawnPos.z,
            abilities: this.selectedAbilities,
            weapon: this.selectedWeapon || 'pistol'
        };
        
        // Start game with map ID and game mode
        this.game.start(playerData, mapId, gameMode);
        
        // Add all other players from game state
        if (gameState?.players) {
            gameState.players.forEach(p => {
                if (p.id !== this.player?.id) {
                    this.game.addPlayer({
                        id: p.id,
                        name: p.name,
                        x: p.position?.x || 0,
                        y: p.position?.y || 2,
                        z: p.position?.z || 0,
                        rotation: p.rotation?.y || 0,
                        team: p.team
                    });
                }
            });
        }
        
        // Show crosshair
        document.getElementById('crosshair')?.classList.add('active');
        
        // Update HUD with ability icons
        this.updateAbilityHUD();
        
        // Initialize game mode specific HUD
        this.initGameModeHUD(gameMode, gameState);
    }
    
    initGameModeHUD(gameMode, gameState) {
        // Add game mode specific UI elements
        const gameHud = document.getElementById('game-hud');
        if (!gameHud) return;
        
        // Remove any existing mode-specific elements
        const existingModeUI = document.getElementById('mode-specific-hud');
        if (existingModeUI) existingModeUI.remove();
        
        const modeHud = document.createElement('div');
        modeHud.id = 'mode-specific-hud';
        modeHud.className = 'mode-specific-hud';
        
        if (gameMode === 'ctf') {
            modeHud.innerHTML = `
                <div class="ctf-hud">
                    <div class="flag-status">
                        <div class="flag spies">
                            <span class="flag-icon">🚩</span>
                            <span class="flag-label">SPIES</span>
                            <span class="flag-state" id="spy-flag-state">AT BASE</span>
                        </div>
                        <div class="score-display">
                            <span id="spy-score">${gameState?.scores?.spies || 0}</span>
                            <span class="score-divider">-</span>
                            <span id="merc-score">${gameState?.scores?.mercs || 0}</span>
                        </div>
                        <div class="flag mercs">
                            <span class="flag-icon">🚩</span>
                            <span class="flag-label">MERCS</span>
                            <span class="flag-state" id="merc-flag-state">AT BASE</span>
                        </div>
                    </div>
                </div>
            `;
        } else if (gameMode === 'koth') {
            modeHud.innerHTML = `
                <div class="koth-hud">
                    <div class="hill-control">
                        <div class="hill-team spies">
                            <div class="hill-bar" id="spy-hill-time" style="width: 0%"></div>
                            <span class="hill-label">SPIES</span>
                        </div>
                        <div class="hill-indicator" id="hill-indicator">NEUTRAL</div>
                        <div class="hill-team mercs">
                            <div class="hill-bar" id="merc-hill-time" style="width: 0%"></div>
                            <span class="hill-label">MERCS</span>
                        </div>
                    </div>
                </div>
            `;
        } else if (gameMode === 'tdm') {
            modeHud.innerHTML = `
                <div class="tdm-hud">
                    <div class="team-scores">
                        <div class="team-score spies">
                            <span class="team-name">SPIES</span>
                            <span class="team-score-value" id="spy-score">${gameState?.scores?.spies || 0}</span>
                        </div>
                        <span class="score-divider">VS</span>
                        <div class="team-score mercs">
                            <span class="team-name">MERCS</span>
                            <span class="team-score-value" id="merc-score">${gameState?.scores?.mercs || 0}</span>
                        </div>
                    </div>
                </div>
            `;
        } else if (gameMode === 'ffa') {
            modeHud.innerHTML = `
                <div class="ffa-hud">
                    <div class="ffa-position">
                        <span class="position-label">POSITION</span>
                        <span class="position-value" id="ffa-position">-</span>
                    </div>
                    <div class="ffa-leader">
                        <span class="leader-label">LEADER</span>
                        <span class="leader-name" id="ffa-leader">-</span>
                        <span class="leader-kills" id="ffa-leader-kills">0</span>
                    </div>
                </div>
            `;
        }
        
        gameHud.appendChild(modeHud);
    }
    
    updateAbilityHUD() {
        const abilities = this.ui.getAbilityDefinitions();
        
        this.selectedAbilities.forEach((abilityId, index) => {
            const ability = abilities.find(a => a.id === abilityId);
            const iconEl = document.getElementById(`ability-${index + 1}-icon`);
            if (iconEl && ability) {
                iconEl.textContent = ability.icon;
            }
        });
    }
    
    quitGame() {
        if (this.game) {
            this.game.stop();
            this.game = null;
        }
        this.leaveRoom();
    }
    
    gameOver(data) {
        if (this.game) {
            this.game.stop();
            this.game = null;
        }
        
        // Determine if this player won
        const myTeam = this.player?.team;
        const gameMode = this.currentRoom?.gameMode || data.gameMode || 'ffa';
        
        let isWinner = false;
        if (gameMode === 'ffa') {
            isWinner = data.winner === this.player?.id;
        } else {
            isWinner = data.winner && data.winner !== 'none' && data.winner === myTeam + 's';
        }
        
        // Update progression system
        if (this.progression) {
            this.progression.recordMatchPlayed();
            if (isWinner) {
                this.progression.recordWin();
            }
        }
        
        // Show notification about game end reason
        if (data.reason) {
            const notifType = isWinner ? 'success' : (data.winner === 'none' ? 'warning' : 'error');
            this.ui.showNotification(data.reason, notifType);
        }
        
        this.ui.showGameOver({
            kills: this.player?.kills || data.kills || 0,
            deaths: this.player?.deaths || data.deaths || 0,
            winner: data.winner,
            winnerName: data.winnerName,
            isWinner: isWinner,
            reason: data.reason,
            gameMode: gameMode,
            scores: data.scores
        });
    }
    
    returnToLobby() {
        if (this.game) {
            this.game.stop();
            this.game = null;
        }
        
        // Reset ready button
        const btn = document.getElementById('btn-ready');
        if (btn) {
            btn.classList.remove('is-ready');
            btn.textContent = 'READY UP';
        }
        
        // Show lobby
        this.ui.showScreen('lobby');
        if (this.currentRoom) {
            this.ui.updateLobby(this.currentRoom);
        }
        
        this.ui.showNotification('Match ended - returning to lobby', 'info');
    }
    
    // ==================== NETWORK CALLBACKS ====================
    
    onRoomJoined(data) {
        this.currentRoom = data.roomState;
        this.player = data.player;
        
        // Check if it's a matchmade game
        if (data.isMatchmade) {
            // For matchmade games, skip lobby - wait for gameStart event
            // The server will emit 'gameStart' when all matched players have joined
            console.log('🎮 Joined matchmade game, waiting for gameStart...');
            this.ui.showNotification('Connecting to match...', 'info');
            // Don't show lobby - game will start automatically via gameStart event
        } else {
            // For custom games, show the lobby
            this.ui.showScreen('lobby');
            this.ui.updateLobby(data.roomState);
            document.getElementById('room-name').textContent = data.roomState?.name || 'ARENA';
            document.getElementById('room-code').textContent = data.roomId || 'XXXX';
        }
    }
    
    onRoomStateUpdate(roomState) {
        this.currentRoom = roomState;
        
        // Update game state for scoreboard if game is in progress
        if (roomState.status === 'playing') {
            this.currentGameState = roomState;
        }
        
        this.ui.updateLobby(roomState);
    }
    
    onPlayerMoved(data) {
        if (this.game && data.playerId !== this.player?.id) {
            this.game.updatePlayer({
                id: data.playerId,
                position: data.position,
                rotation: data.rotation,
                state: data.state
            });
        }
    }
    
    onPlayerJoined(data) {
        if (this.game && data.player) {
            this.game.addPlayer({
                id: data.player.id,
                name: data.player.name,
                x: data.player.position?.x || 0,
                y: data.player.position?.y || 2,
                z: data.player.position?.z || 0,
                rotation: data.player.rotation?.y || 0,
                team: data.player.team
            });
        }
    }
    
    onPlayerLeft(data) {
        if (this.game) {
            this.game.removePlayer(data.playerId || data.id);
        }
    }
    
    onPlayerDisconnected(data) {
        console.log(`Player ${data.playerName} disconnected`);
        
        // Remove from game if in match
        if (this.game) {
            this.game.removePlayer(data.playerId);
            
            // Show notification
            this.ui.showNotification(`${data.playerName} disconnected`, 'warning');
        }
        
        // Update lobby if in lobby
        if (this.ui.currentScreen === 'lobby' && data.roomState) {
            this.ui.updateLobby(data.roomState);
        }
    }
    
    onActionResult(result) {
        if (this.game) {
            // Handle action results (hits, kills, etc.)
            if (result.type === 'hit') {
                this.ui.showHitMarker();
            }
            if (result.type === 'kill') {
                this.ui.addKillFeedEntry(result.killer, result.victim, result.weapon);
            }
        }
    }
    
    onTimerUpdate(data) {
        this.ui.updateTimer(data.time);
    }
    
    onPlayerHit(data) {
        if (this.game && data.targetId === this.player?.id) {
            this.game.takeDamage(data.damage);
        }
    }
    
    // Handle projectile from another player
    onRemoteProjectile(data) {
        if (this.game && data.playerId !== this.player?.id) {
            this.game.onRemoteProjectile(data);
        }
    }
    
    // Handle player damaged notification
    onPlayerDamaged(data) {
        if (this.game) {
            this.game.onPlayerDamaged(data);
        }
    }
    
    // Handle player killed
    onPlayerKilled(data) {
        if (this.game) {
            this.game.onPlayerKilled(data);
        }
    }
    
    // Handle bomb update
    onBombUpdate(data) {
        if (this.game) {
            this.game.onBombUpdate(data);
        }
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.dualEdge = new DualEdge();
});
