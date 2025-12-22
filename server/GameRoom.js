class GameRoom {
    constructor(id, name, io, options = {}) {
        this.id = id;
        this.name = name;
        this.io = io;
        this.maxPlayers = options.maxPlayers || 12;
        this.players = new Map();
        this.status = 'waiting'; // waiting, countdown, playing, voting, ended
        this.roundTime = 300; // 5 minutes per round
        this.roundTimer = null;
        this.currentRound = 0;
        this.maxRounds = 5;
        
        // ==================== GAME MODE SYSTEM ====================
        this.gameMode = options.gameMode || 'ffa'; // ffa, tdm, ctf, koth
        this.gameModeConfig = this.getGameModeConfig(this.gameMode);
        
        // Scores based on game mode
        this.scores = this.initializeScores();
        
        // Admin (first player to join or matchmaking system)
        this.adminId = null;
        
        // Lobby countdown
        this.lobbyCountdown = null;
        this.lobbyCountdownTime = 10; // 10 seconds countdown
        this.currentCountdown = 0;
        
        // Respawn timers
        this.respawnTimers = new Map();
        this.respawnDelay = 5000; // 5 seconds
        
        // ==================== MAP SYSTEM ====================
        this.currentMapId = options.mapId || 'warehouse'; // Default map
        this.availableMaps = this.getMapDefinitions();
        
        // Map voting system
        this.mapVotes = new Map(); // playerId -> mapId
        this.votingMaps = []; // Maps available for voting (3 random)
        this.votingTimer = null;
        this.votingDuration = 15; // 15 seconds to vote
        this.currentVotingTime = 0;
        
        // Get current map config
        this.mapConfig = this.getMapConfig(this.currentMapId);
        
        // 3 Bomb system - use map config (for TDM bomb mode)
        this.bombs = this.gameMode === 'tdm' ? this.initBombs() : [];
        
        // ==================== CTF MODE ====================
        this.flags = {
            spies: { position: null, carrier: null, atBase: true, captureCount: 0 },
            mercs: { position: null, carrier: null, atBase: true, captureCount: 0 }
        };
        if (this.gameMode === 'ctf') {
            this.initFlags();
        }
        
        // ==================== KOTH MODE ====================
        this.hill = {
            position: null,
            controllingTeam: null,
            contestedBy: [],
            controlTime: { spies: 0, mercs: 0 },
            captureProgress: 0,
            winTime: 120 // 2 minutes of control to win
        };
        if (this.gameMode === 'koth') {
            this.initHill();
        }
        
        // ==================== FFA MODE ====================
        this.ffaScoreLimit = 25; // First to 25 kills wins
        
        // Created from matchmaking
        this.isMatchmade = options.isMatchmade || false;
    }
    
    // ==================== GAME MODE CONFIGURATION ====================
    
    getGameModeConfig(mode) {
        const configs = {
            ffa: {
                name: 'Free For All',
                description: 'Every player for themselves. First to reach the kill limit wins!',
                icon: '⚔️',
                teamBased: false,
                scoreLimit: 25,
                timeLimit: 600, // 10 minutes
                respawnDelay: 3000,
                friendlyFire: true
            },
            tdm: {
                name: 'Team Deathmatch',
                description: 'Two teams battle for supremacy. Highest team kills wins!',
                icon: '👥',
                teamBased: true,
                scoreLimit: 50,
                timeLimit: 600,
                respawnDelay: 5000,
                friendlyFire: false
            },
            ctf: {
                name: 'Capture The Flag',
                description: 'Steal the enemy flag and return it to your base!',
                icon: '🚩',
                teamBased: true,
                scoreLimit: 3, // Captures to win
                timeLimit: 900, // 15 minutes
                respawnDelay: 5000,
                friendlyFire: false
            },
            koth: {
                name: 'King of the Hill',
                description: 'Control the hill for the longest time to win!',
                icon: '👑',
                teamBased: true,
                scoreLimit: 120, // Seconds of hill control
                timeLimit: 600,
                respawnDelay: 5000,
                friendlyFire: false
            }
        };
        return configs[mode] || configs.ffa;
    }
    
    initializeScores() {
        if (this.gameMode === 'ffa') {
            return {}; // Individual player scores stored in player objects
        }
        return { spies: 0, mercs: 0 };
    }
    
    // ==================== CTF MODE METHODS ====================
    
    initFlags() {
        if (this.mapConfig.flagPoints) {
            this.flags.spies.position = { ...this.mapConfig.flagPoints.spies };
            this.flags.mercs.position = { ...this.mapConfig.flagPoints.mercs };
        } else {
            // Default flag positions if not defined
            this.flags.spies.position = { x: 0, y: 1, z: 35 };
            this.flags.mercs.position = { x: 0, y: 1, z: -35 };
        }
        
        this.flags.spies.basePosition = { ...this.flags.spies.position };
        this.flags.mercs.basePosition = { ...this.flags.mercs.position };
    }
    
    handleFlagPickup(socketId) {
        const player = this.players.get(socketId);
        if (!player || !player.alive) return { success: false };
        
        const enemyTeam = player.team === 'spy' ? 'mercs' : 'spies';
        const flag = this.flags[enemyTeam];
        
        // Check if close enough to enemy flag
        const dist = this.getDistance(player.position, flag.position);
        if (dist > 3 || flag.carrier) return { success: false };
        
        // Pick up flag
        flag.carrier = socketId;
        flag.atBase = false;
        
        this.io.to(this.id).emit('flagPickedUp', {
            team: enemyTeam,
            carrier: socketId,
            carrierName: player.name
        });
        
        console.log(`🚩 ${player.name} picked up ${enemyTeam} flag`);
        return { success: true, team: enemyTeam };
    }
    
    handleFlagCapture(socketId) {
        const player = this.players.get(socketId);
        if (!player || !player.alive) return { success: false };
        
        const myTeam = player.team === 'spy' ? 'spies' : 'mercs';
        const enemyTeam = player.team === 'spy' ? 'mercs' : 'spies';
        const enemyFlag = this.flags[enemyTeam];
        const myFlag = this.flags[myTeam];
        
        // Check if carrying enemy flag and at own base
        if (enemyFlag.carrier !== socketId) return { success: false };
        
        const dist = this.getDistance(player.position, myFlag.basePosition);
        if (dist > 5) return { success: false };
        
        // Must have own flag at base to capture
        if (!myFlag.atBase) {
            this.io.to(socketId).emit('captureBlocked', {
                reason: 'Your flag must be at base to capture!'
            });
            return { success: false };
        }
        
        // Capture!
        this.scores[myTeam]++;
        enemyFlag.carrier = null;
        enemyFlag.atBase = true;
        enemyFlag.position = { ...enemyFlag.basePosition };
        enemyFlag.captureCount++;
        player.captures = (player.captures || 0) + 1;
        
        this.io.to(this.id).emit('flagCaptured', {
            team: myTeam,
            capturer: socketId,
            capturerName: player.name,
            scores: this.scores
        });
        
        console.log(`🏆 ${player.name} captured the flag! ${myTeam}: ${this.scores[myTeam]}`);
        
        // Check for win
        if (this.scores[myTeam] >= this.gameModeConfig.scoreLimit) {
            return { 
                success: true, 
                gameOver: true, 
                winner: myTeam,
                reason: `${myTeam} captured ${this.gameModeConfig.scoreLimit} flags!`
            };
        }
        
        return { success: true };
    }
    
    handleFlagDrop(socketId) {
        const player = this.players.get(socketId);
        
        // Check both flags
        for (const [team, flag] of Object.entries(this.flags)) {
            if (flag.carrier === socketId) {
                flag.carrier = null;
                flag.position = player ? { ...player.position } : flag.position;
                
                this.io.to(this.id).emit('flagDropped', {
                    team: team,
                    position: flag.position
                });
                
                console.log(`🚩 ${team} flag dropped`);
                
                // Auto-return after 30 seconds
                setTimeout(() => {
                    if (!flag.carrier && !flag.atBase) {
                        this.returnFlag(team);
                    }
                }, 30000);
            }
        }
    }
    
    returnFlag(team) {
        const flag = this.flags[team];
        if (flag.atBase || flag.carrier) return;
        
        flag.position = { ...flag.basePosition };
        flag.atBase = true;
        
        this.io.to(this.id).emit('flagReturned', { team });
        console.log(`🚩 ${team} flag returned to base`);
    }
    
    handleFlagReturn(socketId) {
        const player = this.players.get(socketId);
        if (!player || !player.alive) return { success: false };
        
        const myTeam = player.team === 'spy' ? 'spies' : 'mercs';
        const flag = this.flags[myTeam];
        
        // Check if close to own dropped flag
        if (flag.atBase || flag.carrier) return { success: false };
        
        const dist = this.getDistance(player.position, flag.position);
        if (dist > 3) return { success: false };
        
        this.returnFlag(myTeam);
        return { success: true };
    }
    
    // ==================== KOTH MODE METHODS ====================
    
    initHill() {
        // Hill position is usually center of map
        this.hill.position = { x: 0, y: 1, z: 0 };
        this.hill.radius = 8; // 8 unit radius
        
        // Start hill control timer
        this.hillTimer = setInterval(() => {
            this.updateHillControl();
        }, 1000);
    }
    
    updateHillControl() {
        if (this.status !== 'playing') return;
        
        // Get players on hill
        const playersOnHill = { spies: [], mercs: [] };
        
        this.players.forEach((player, id) => {
            if (!player.alive) return;
            
            const dist = this.getDistance(player.position, this.hill.position);
            if (dist <= this.hill.radius) {
                const team = player.team === 'spy' ? 'spies' : 'mercs';
                playersOnHill[team].push(id);
            }
        });
        
        const spyCount = playersOnHill.spies.length;
        const mercCount = playersOnHill.mercs.length;
        
        // Determine hill control
        if (spyCount > 0 && mercCount > 0) {
            // Contested
            this.hill.controllingTeam = null;
            this.hill.contestedBy = [...playersOnHill.spies, ...playersOnHill.mercs];
            
            this.io.to(this.id).emit('hillContested', {
                spyCount,
                mercCount
            });
        } else if (spyCount > 0) {
            // Spies control
            if (this.hill.controllingTeam !== 'spies') {
                this.hill.controllingTeam = 'spies';
                this.io.to(this.id).emit('hillCaptured', { team: 'spies' });
            }
            this.hill.controlTime.spies++;
            this.scores.spies = this.hill.controlTime.spies;
            
        } else if (mercCount > 0) {
            // Mercs control
            if (this.hill.controllingTeam !== 'mercs') {
                this.hill.controllingTeam = 'mercs';
                this.io.to(this.id).emit('hillCaptured', { team: 'mercs' });
            }
            this.hill.controlTime.mercs++;
            this.scores.mercs = this.hill.controlTime.mercs;
        } else {
            // No one on hill
            this.hill.controllingTeam = null;
            this.hill.contestedBy = [];
        }
        
        // Broadcast control time update
        this.io.to(this.id).emit('hillUpdate', {
            controllingTeam: this.hill.controllingTeam,
            controlTime: this.hill.controlTime,
            scores: this.scores
        });
        
        // Check for win
        if (this.hill.controlTime.spies >= this.hill.winTime) {
            this.endRound('spies', 'Spies controlled the hill for 2 minutes!');
        } else if (this.hill.controlTime.mercs >= this.hill.winTime) {
            this.endRound('mercs', 'Mercs controlled the hill for 2 minutes!');
        }
    }
    
    // ==================== FFA MODE METHODS ====================
    
    checkFFAWin() {
        let topPlayer = null;
        let topKills = 0;
        
        this.players.forEach((player, id) => {
            if (player.kills >= this.ffaScoreLimit && player.kills > topKills) {
                topPlayer = { id, player };
                topKills = player.kills;
            }
        });
        
        if (topPlayer) {
            this.io.to(this.id).emit('gameOver', {
                winner: topPlayer.id,
                winnerName: topPlayer.player.name,
                reason: `${topPlayer.player.name} reached ${this.ffaScoreLimit} kills!`,
                gameMode: 'ffa',
                scores: this.getFFAScoreboard()
            });
            this.endGame();
            return true;
        }
        return false;
    }
    
    getFFAScoreboard() {
        const scoreboard = [];
        this.players.forEach((player, id) => {
            scoreboard.push({
                id,
                name: player.name,
                kills: player.kills,
                deaths: player.deaths,
                kd: player.deaths > 0 ? (player.kills / player.deaths).toFixed(2) : player.kills.toFixed(2)
            });
        });
        return scoreboard.sort((a, b) => b.kills - a.kills);
    }
    
    // ==================== MAP DEFINITIONS (SERVER SIDE) ====================
    
    getMapDefinitions() {
        return {
            warehouse: {
                id: 'warehouse',
                name: 'Industrial Warehouse',
                description: 'Multi-floor industrial complex with catwalks and obstacles',
                thumbnail: '🏭',
                spawnPoints: {
                    spies: [
                        { x: -8, y: 1, z: 26 },
                        { x: 0, y: 1, z: 26 },
                        { x: 8, y: 1, z: 26 },
                        { x: -4, y: 1, z: 28 }
                    ],
                    mercs: [
                        { x: -8, y: 1, z: -26 },
                        { x: 0, y: 1, z: -26 },
                        { x: 8, y: 1, z: -26 },
                        { x: 4, y: 1, z: -28 }
                    ]
                },
                randomSpawns: [
                    { x: 15, y: 1, z: 15 },
                    { x: -15, y: 1, z: -15 },
                    { x: 15, y: 1, z: -15 },
                    { x: -15, y: 1, z: 15 },
                    { x: 25, y: 1, z: 0 },
                    { x: -25, y: 1, z: 0 },
                    { x: 0, y: 1, z: 25 },
                    { x: 0, y: 1, z: -25 },
                    { x: 35, y: 5, z: 35 },
                    { x: -35, y: 5, z: -35 },
                    { x: 0, y: 4, z: 5 },
                    { x: -35, y: 7, z: 35 },
                    { x: 35, y: 7, z: -35 }
                ],
                flagPoints: {
                    spies: { x: 0, y: 1, z: 35 },
                    mercs: { x: 0, y: 1, z: -35 }
                },
                hillPosition: { x: 0, y: 1, z: 0 },
                bombs: [
                    { id: 'bomb_A', name: 'BOMB A', position: { x: -30, y: 1, z: -20 } },
                    { id: 'bomb_B', name: 'BOMB B', position: { x: 0, y: 6.5, z: 5 } },
                    { id: 'bomb_C', name: 'BOMB C', position: { x: -25, y: 10.5, z: -15 } }
                ]
            },
            
            desert_outpost: {
                id: 'desert_outpost',
                name: 'Desert Outpost',
                description: 'Abandoned military outpost in a scorching desert',
                thumbnail: '🏜️',
                spawnPoints: {
                    spies: [
                        { x: -35, y: 1, z: 35 },
                        { x: -30, y: 1, z: 38 },
                        { x: -40, y: 1, z: 32 },
                        { x: -32, y: 1, z: 40 }
                    ],
                    mercs: [
                        { x: 35, y: 1, z: -35 },
                        { x: 30, y: 1, z: -38 },
                        { x: 40, y: 1, z: -32 },
                        { x: 32, y: 1, z: -40 }
                    ]
                },
                randomSpawns: [
                    { x: 0, y: 1, z: 0 },
                    { x: 20, y: 1, z: 20 },
                    { x: -20, y: 1, z: -20 },
                    { x: 20, y: 1, z: -20 },
                    { x: -20, y: 1, z: 20 },
                    { x: 0, y: 4, z: 15 },
                    { x: 0, y: 4, z: -15 },
                    { x: 25, y: 1, z: 0 },
                    { x: -25, y: 1, z: 0 },
                    { x: 10, y: 6, z: 0 },
                    { x: -10, y: 6, z: 0 }
                ],
                flagPoints: {
                    spies: { x: -38, y: 1, z: 38 },
                    mercs: { x: 38, y: 1, z: -38 }
                },
                hillPosition: { x: 0, y: 1, z: 0 },
                bombs: [
                    { id: 'bomb_A', name: 'BOMB A', position: { x: 0, y: 1, z: 0 } },
                    { id: 'bomb_B', name: 'BOMB B', position: { x: -20, y: 4, z: 15 } },
                    { id: 'bomb_C', name: 'BOMB C', position: { x: 20, y: 1, z: -15 } }
                ]
            },
            
            cyber_city: {
                id: 'cyber_city',
                name: 'Neon District',
                description: 'Futuristic urban cityscape with neon lights',
                thumbnail: '🌃',
                spawnPoints: {
                    spies: [
                        { x: -40, y: 1, z: 0 },
                        { x: -38, y: 1, z: 5 },
                        { x: -38, y: 1, z: -5 },
                        { x: -42, y: 1, z: 0 }
                    ],
                    mercs: [
                        { x: 40, y: 1, z: 0 },
                        { x: 38, y: 1, z: 5 },
                        { x: 38, y: 1, z: -5 },
                        { x: 42, y: 1, z: 0 }
                    ]
                },
                randomSpawns: [
                    { x: 0, y: 1, z: 0 },
                    { x: 15, y: 1, z: 15 },
                    { x: -15, y: 1, z: -15 },
                    { x: 15, y: 1, z: -15 },
                    { x: -15, y: 1, z: 15 },
                    { x: 0, y: 8, z: 20 },
                    { x: 0, y: 8, z: -20 },
                    { x: 20, y: 5, z: 0 },
                    { x: -20, y: 5, z: 0 },
                    { x: 0, y: 12, z: 0 }
                ],
                flagPoints: {
                    spies: { x: -42, y: 1, z: 0 },
                    mercs: { x: 42, y: 1, z: 0 }
                },
                hillPosition: { x: 0, y: 6, z: 0 },
                bombs: [
                    { id: 'bomb_A', name: 'BOMB A', position: { x: -15, y: 1, z: 0 } },
                    { id: 'bomb_B', name: 'BOMB B', position: { x: 0, y: 8, z: 0 } },
                    { id: 'bomb_C', name: 'BOMB C', position: { x: 15, y: 1, z: 0 } }
                ]
            }
        };
    }
    
    getMapConfig(mapId) {
        const map = this.availableMaps[mapId] || this.availableMaps.warehouse;
        return {
            spawnPoints: map.spawnPoints,
            randomSpawns: map.randomSpawns,
            flagPoints: map.flagPoints,
            hillPosition: map.hillPosition
        };
    }
    
    getMapName() {
        return this.availableMaps[this.currentMapId]?.name || 'Unknown';
    }
    
    getMapList() {
        return Object.values(this.availableMaps).map(m => ({
            id: m.id,
            name: m.name,
            description: m.description,
            thumbnail: m.thumbnail
        }));
    }
    
    initBombs() {
        const map = this.availableMaps[this.currentMapId] || this.availableMaps.warehouse;
        return map.bombs.map(bomb => ({
            ...bomb,
                defuseProgress: 0,
                defuseTime: 8,
                isBeingDefused: false,
                defusingPlayer: null,
                defused: false
        }));
    }

    // ==================== MAP SELECTION (ADMIN) ====================
    
    setMap(socketId, mapId) {
        // Only admin can change map in lobby
        if (socketId !== this.adminId) {
            return { success: false, message: 'Only the host can change the map' };
        }
        
        if (this.status !== 'waiting' && this.status !== 'countdown') {
            return { success: false, message: 'Cannot change map during a match' };
        }
        
        if (!this.availableMaps[mapId]) {
            return { success: false, message: 'Invalid map' };
        }
        
        this.currentMapId = mapId;
        this.mapConfig = this.getMapConfig(mapId);
        this.bombs = this.gameMode === 'tdm' ? this.initBombs() : [];
        
        // Reinitialize mode-specific elements
        if (this.gameMode === 'ctf') this.initFlags();
        if (this.gameMode === 'koth') this.initHill();
        
        // Update all player positions to new spawn points
        this.players.forEach((player, pid) => {
            const spawnPoints = this.getSpawnForPlayer(player);
            const spawnIndex = Math.floor(Math.random() * spawnPoints.length);
            player.position = { ...spawnPoints[spawnIndex] };
        });
        
        return { 
            success: true, 
            mapId: mapId,
            mapName: this.availableMaps[mapId].name
        };
    }

    // ==================== MAP VOTING ====================
    
    startMapVoting() {
        if (this.votingTimer) return;
        
        this.status = 'voting';
        this.mapVotes.clear();
        
        // Select 3 random maps for voting (excluding current if possible)
        const mapIds = Object.keys(this.availableMaps);
        const availableForVote = mapIds.filter(id => id !== this.currentMapId);
        
        // Shuffle and pick 3 (or all if less than 3)
        this.votingMaps = this.shuffleArray(availableForVote).slice(0, 3);
        
        // If we have less than 3, add current map back
        if (this.votingMaps.length < 3 && !this.votingMaps.includes(this.currentMapId)) {
            this.votingMaps.push(this.currentMapId);
        }
        
        this.currentVotingTime = this.votingDuration;
        
        console.log(`Room ${this.id}: Starting map vote with options: ${this.votingMaps.join(', ')}`);
        
        // Send voting start to all players
        this.io.to(this.id).emit('mapVoteStart', {
            maps: this.votingMaps.map(id => ({
                id: id,
                name: this.availableMaps[id].name,
                thumbnail: this.availableMaps[id].thumbnail,
                description: this.availableMaps[id].description
            })),
            duration: this.votingDuration
        });
        
        // Start voting timer
        this.votingTimer = setInterval(() => {
            this.currentVotingTime--;
            
            this.io.to(this.id).emit('mapVoteUpdate', {
                countdown: this.currentVotingTime,
                votes: this.getVoteCounts()
            });
            
            if (this.currentVotingTime <= 0) {
                this.endMapVoting();
            }
        }, 1000);
    }
    
    castMapVote(socketId, mapId) {
        if (this.status !== 'voting') {
            return { success: false, message: 'Voting is not active' };
        }
        
        if (!this.votingMaps.includes(mapId)) {
            return { success: false, message: 'Invalid map selection' };
        }
        
        const player = this.players.get(socketId);
        if (!player) {
            return { success: false, message: 'Player not found' };
        }
        
        this.mapVotes.set(socketId, mapId);
        
        // Broadcast vote update
        this.io.to(this.id).emit('mapVoteUpdate', {
            countdown: this.currentVotingTime,
            votes: this.getVoteCounts(),
            playerVoted: {
                playerId: socketId,
                playerName: player.name,
                mapId: mapId
            }
        });
        
        return { success: true, mapId: mapId };
    }
    
    getVoteCounts() {
        const counts = {};
        this.votingMaps.forEach(mapId => {
            counts[mapId] = 0;
        });
        
        this.mapVotes.forEach(mapId => {
            if (counts[mapId] !== undefined) {
                counts[mapId]++;
            }
        });
        
        return counts;
    }
    
    endMapVoting() {
        if (this.votingTimer) {
            clearInterval(this.votingTimer);
            this.votingTimer = null;
        }
        
        // Count votes and determine winner
        const voteCounts = this.getVoteCounts();
        let winningMapId = this.votingMaps[0]; // Default to first option
        let maxVotes = 0;
        
        for (const [mapId, count] of Object.entries(voteCounts)) {
            if (count > maxVotes) {
                maxVotes = count;
                winningMapId = mapId;
            }
        }
        
        // If tie, random selection among tied maps
        const tiedMaps = Object.entries(voteCounts)
            .filter(([_, count]) => count === maxVotes)
            .map(([mapId, _]) => mapId);
        
        if (tiedMaps.length > 1) {
            winningMapId = tiedMaps[Math.floor(Math.random() * tiedMaps.length)];
        }
        
        // Set the new map
        this.currentMapId = winningMapId;
        this.mapConfig = this.getMapConfig(winningMapId);
        this.bombs = this.gameMode === 'tdm' ? this.initBombs() : [];
        
        // Reinitialize mode-specific elements
        if (this.gameMode === 'ctf') this.initFlags();
        if (this.gameMode === 'koth') this.initHill();
        
        console.log(`Room ${this.id}: Map vote ended. Winner: ${this.availableMaps[winningMapId].name}`);
        
        // Notify all players of voting result
        this.io.to(this.id).emit('mapVoteEnd', {
            winningMapId: winningMapId,
            winningMapName: this.availableMaps[winningMapId].name,
            votes: voteCounts,
            autoStart: true
        });
        
        // Clear voting state
        this.mapVotes.clear();
        this.votingMaps = [];
        
        // Reset all players for the new game
        this.players.forEach(player => {
            player.ready = true; // Auto-ready all players
            player.alive = true;
            player.health = 100;
        });
        
        // Automatically start the game on the new map after a brief delay
        setTimeout(() => {
            if (this.players.size > 0) {
                this.startGame();
                this.io.to(this.id).emit('gameStart', this.getGameState());
                console.log(`Room ${this.id}: Game auto-started on map ${this.availableMaps[winningMapId].name}`);
            }
        }, 4000); // 4 second delay to show winning map
    }
    
    shuffleArray(array) {
        const shuffled = [...array];
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        return shuffled;
    }

    // ==================== PLAYER MANAGEMENT ====================

    getSpawnForPlayer(player) {
        if (this.gameMode === 'ffa') {
            return this.mapConfig.randomSpawns;
        }
        return this.mapConfig.spawnPoints[player.team === 'spy' ? 'spies' : 'mercs'];
    }

    addPlayer(socketId, name, team, options = {}) {
        // First player becomes admin (unless matchmade)
        if (this.players.size === 0 && !this.isMatchmade) {
            this.adminId = socketId;
        }
        
        // Auto-balance teams for team modes
        if (!team && this.gameModeConfig.teamBased) {
            const spyCount = this.getTeamCount('spy');
            const mercCount = this.getTeamCount('merc');
            team = spyCount <= mercCount ? 'spy' : 'merc';
        }

        // For FFA, no team assignment
        if (this.gameMode === 'ffa') {
            team = null;
        }

        const spawnPoints = this.getSpawnForPlayer({ team });
        const spawnIndex = Math.floor(Math.random() * spawnPoints.length);

        const player = {
            id: socketId,
            name: name || `Player_${socketId.substring(0, 4)}`,
            team: team,
            ready: this.isMatchmade ? true : false, // Auto-ready for matchmade games
            alive: true,
            health: 100,
            position: { ...spawnPoints[spawnIndex] },
            rotation: { x: 0, y: 0, z: 0 },
            kills: 0,
            deaths: 0,
            assists: 0,
            captures: 0, // For CTF
            hillTime: 0, // For KOTH
            isAdmin: socketId === this.adminId,
            rank: options.rank || 1000, // Elo rating
            userId: options.userId || null // Database user ID for stats tracking
        };

        this.players.set(socketId, player);
        return player;
    }

    removePlayer(socketId) {
        const player = this.players.get(socketId);
        const wasPlaying = this.status === 'playing';
        const wasAdmin = socketId === this.adminId;
        
        // Handle CTF flag drop
        if (this.gameMode === 'ctf') {
            this.handleFlagDrop(socketId);
        }
        
        this.players.delete(socketId);
        
        // Transfer admin to next player
        if (wasAdmin && this.players.size > 0) {
            const nextAdmin = this.players.keys().next().value;
            this.adminId = nextAdmin;
            const newAdminPlayer = this.players.get(nextAdmin);
            if (newAdminPlayer) {
                newAdminPlayer.isAdmin = true;
                
                // Notify new admin
                this.io.to(nextAdmin).emit('adminTransferred', { 
                    message: 'You are now the host' 
                });
                
                // Broadcast room state update so everyone sees the new host
                this.io.to(this.id).emit('roomStateUpdate', this.getState());
            }
        }
        
        // Clear respawn timer
        if (this.respawnTimers.has(socketId)) {
            clearTimeout(this.respawnTimers.get(socketId));
            this.respawnTimers.delete(socketId);
        }
        
        // Clear map vote
        this.mapVotes.delete(socketId);
        
        // Stop defuse if defusing player leaves (TDM bomb mode)
        if (this.bombs) {
        this.bombs.forEach(bomb => {
            if (bomb.defusingPlayer === socketId) {
                bomb.isBeingDefused = false;
                bomb.defusingPlayer = null;
            }
        });
        }
        
        // Handle lobby countdown if in countdown phase
        if (this.status === 'countdown' || this.status === 'waiting') {
            if (this.players.size === 0) {
                this.stopLobbyCountdown();
                this.status = 'waiting';
            }
        }
        
        // Handle voting phase
        if (this.status === 'voting') {
            // Broadcast updated vote counts
            this.io.to(this.id).emit('mapVoteUpdate', {
                countdown: this.currentVotingTime,
                votes: this.getVoteCounts()
            });
        }
        
        // Check win/lose conditions if game was in progress
        if (wasPlaying) {
            return this.checkWinConditionOnDisconnect(player);
        }
        
        return null;
    }
    
    checkWinConditionOnDisconnect(disconnectedPlayer) {
        if (this.players.size === 0) {
            return {
                gameOver: true,
                winner: 'none',
                reason: 'All players disconnected'
            };
        }
        
        // For FFA, just continue
        if (this.gameMode === 'ffa') {
            return null;
        }
        
        const spyCount = this.getTeamCount('spy');
        const mercCount = this.getTeamCount('merc');
        
        if (spyCount === 0 && mercCount > 0) {
            return {
                gameOver: true,
                winner: 'mercs',
                reason: 'All spies disconnected!',
                scores: this.scores
            };
        }
        
        if (mercCount === 0 && spyCount > 0) {
            return {
                gameOver: true,
                winner: 'spies',
                reason: 'All mercs disconnected!',
                scores: this.scores
            };
        }
        
        return null;
    }

    getPlayer(socketId) {
        return this.players.get(socketId);
    }

    getPlayerCount() {
        return this.players.size;
    }

    getTeamCount(team) {
        let count = 0;
        this.players.forEach(player => {
            if (player.team === team) count++;
        });
        return count;
    }
    
    getTeamCounts() {
        let spies = 0;
        let mercs = 0;
        this.players.forEach(player => {
            if (player.team === 'spy') spies++;
            else if (player.team === 'merc') mercs++;
        });
        return { spies, mercs };
    }
    
    getAverageRank() {
        if (this.players.size === 0) return 1000;
        let total = 0;
        this.players.forEach(player => {
            total += player.rank || 1000;
        });
        return Math.floor(total / this.players.size);
    }

    setPlayerReady(socketId) {
        const player = this.players.get(socketId);
        if (player) {
            player.ready = true;
        }
    }

    switchPlayerTeam(socketId, newTeam) {
        if (this.gameMode === 'ffa') return; // No teams in FFA
        
        const player = this.players.get(socketId);
        if (player && this.status === 'waiting') {
            player.team = newTeam;
            player.ready = false;
            
            const spawnPoints = this.getSpawnForPlayer(player);
            const spawnIndex = Math.floor(Math.random() * spawnPoints.length);
            player.position = { ...spawnPoints[spawnIndex] };
        }
    }

    canStart() {
        // For matchmade games, allow starting with 1 player (solo start feature)
        const minPlayers = this.isMatchmade ? 1 : (this.gameModeConfig.teamBased ? 2 : 2);
        if (this.players.size < minPlayers) return false;
        
        let allReady = true;
        this.players.forEach(player => {
            if (!player.ready) allReady = false;
        });

        return allReady;
    }
    
    startLobbyCountdown() {
        if (this.lobbyCountdown) return;
        if (this.status !== 'waiting') return;
        
        this.status = 'countdown';
        this.currentCountdown = this.lobbyCountdownTime;
        
        console.log(`Room ${this.id}: Starting lobby countdown (${this.lobbyCountdownTime}s)`);
        
        this.lobbyCountdown = setInterval(() => {
            this.currentCountdown--;
            
            this.io.to(this.id).emit('lobbyCountdown', { 
                countdown: this.currentCountdown,
                totalPlayers: this.players.size,
                readyPlayers: this.getReadyCount()
            });
            
            if (this.currentCountdown <= 0) {
                this.stopLobbyCountdown();
                
                this.players.forEach(player => {
                    player.ready = true;
                });
                
                this.startGame();
                this.io.to(this.id).emit('gameStart', this.getGameState());
            }
        }, 1000);
    }
    
    stopLobbyCountdown() {
        if (this.lobbyCountdown) {
            clearInterval(this.lobbyCountdown);
            this.lobbyCountdown = null;
        }
    }
    
    getReadyCount() {
        let count = 0;
        this.players.forEach(player => {
            if (player.ready) count++;
        });
        return count;
    }

    startGame() {
        this.stopLobbyCountdown();
        this.status = 'playing';
        this.startedAt = Date.now();
        this.currentRound++;
        this.resetRound();
        
        // Set respawn delay based on game mode
        this.respawnDelay = this.gameModeConfig.respawnDelay;
        
        // Set round time based on game mode
        this.roundTime = this.gameModeConfig.timeLimit;
        
        this.roundTimer = setInterval(() => {
            this.roundTime--;
            this.io.to(this.id).emit('timerUpdate', { time: this.roundTime });
            
            if (this.roundTime <= 0) {
                clearInterval(this.roundTimer);
                this.roundTimer = null;
                
                this.handleTimeUp();
            }
        }, 1000);
    }
    
    handleTimeUp() {
        if (this.gameMode === 'ffa') {
            // FFA: Player with most kills wins
            const scoreboard = this.getFFAScoreboard();
            const winner = scoreboard[0];
                this.io.to(this.id).emit('gameOver', { 
                winner: winner?.id,
                winnerName: winner?.name,
                reason: 'Time up! Highest kills wins!',
                gameMode: 'ffa',
                scores: scoreboard
            });
        } else if (this.gameMode === 'koth') {
            // KOTH: Team with most hill time wins
            const winner = this.hill.controlTime.spies > this.hill.controlTime.mercs ? 'spies' : 
                          this.hill.controlTime.mercs > this.hill.controlTime.spies ? 'mercs' : 'tie';
            this.io.to(this.id).emit('gameOver', {
                winner: winner,
                reason: 'Time up! Longest hill control wins!',
                    scores: this.scores
                });
        } else {
            // TDM/CTF: Team with most kills/captures wins
            const winner = this.scores.spies > this.scores.mercs ? 'spies' : 
                          this.scores.mercs > this.scores.spies ? 'mercs' : 'tie';
            this.io.to(this.id).emit('gameOver', {
                winner: winner,
                reason: 'Time up!',
                scores: this.scores
            });
        }
                this.endGame();
    }

    resetRound() {
        this.roundTime = this.gameModeConfig.timeLimit;
        
        // Reset bombs (TDM mode)
        if (this.gameMode === 'tdm') {
        this.bombs = this.initBombs();
        }
        
        // Reset flags (CTF mode)
        if (this.gameMode === 'ctf') {
            this.initFlags();
        }
        
        // Reset hill (KOTH mode)
        if (this.gameMode === 'koth') {
            this.hill.controlTime = { spies: 0, mercs: 0 };
            this.hill.controllingTeam = null;
            this.hill.contestedBy = [];
        }
        
        // Reset scores for new round
        this.scores = this.initializeScores();

        // Reset all players
        this.players.forEach((player, socketId) => {
            player.alive = true;
            player.health = 100;
            player.kills = 0;
            player.deaths = 0;
            player.captures = 0;
            player.hillTime = 0;
            
            const spawnPoints = this.getSpawnForPlayer(player);
            const spawnIndex = Math.floor(Math.random() * spawnPoints.length);
            player.position = { ...spawnPoints[spawnIndex] };
        });
        
        this.respawnTimers.forEach(timer => clearTimeout(timer));
        this.respawnTimers.clear();
    }
    
    endRound(winner, reason) {
        this.io.to(this.id).emit('gameOver', {
            winner: winner,
            reason: reason,
            scores: this.scores,
            gameMode: this.gameMode
        });
        this.endGame();
    }

    endGame() {
        if (this.status === 'ended' || this.status === 'voting') return;
        
        this.status = 'ended';
        this.endedAt = Date.now();
        
        this.stopLobbyCountdown();
        
        if (this.roundTimer) {
            clearInterval(this.roundTimer);
            this.roundTimer = null;
        }
        
        if (this.hillTimer) {
            clearInterval(this.hillTimer);
            this.hillTimer = null;
        }
        
        this.respawnTimers.forEach(timer => clearTimeout(timer));
        this.respawnTimers.clear();
        
        // Save match results to database
        this.saveMatchToDatabase();
        
        // Start map voting if there are players
        if (this.players.size > 0) {
            setTimeout(() => {
                if (this.players.size > 0) {
                    this.startMapVoting();
                }
            }, 3000);
        }
    }
    
    async saveMatchToDatabase() {
        try {
            // Dynamic import to avoid breaking if DB isn't available
            const Match = require('./database/models/Match');
            const User = require('./database/models/User');
            
            // Determine winner
            let winningTeam = null;
            let winnerId = null;
            
            if (this.gameMode === 'ffa') {
                // FFA: winner is player with most kills
                let topPlayer = null;
                let topKills = 0;
                this.players.forEach((player, id) => {
                    if (player.kills > topKills) {
                        topKills = player.kills;
                        topPlayer = { id, ...player };
                    }
                });
                if (topPlayer) winnerId = topPlayer.userId || null;
            } else {
                // Team modes
                winningTeam = this.scores.spies > this.scores.mercs ? 'spies' : 
                             this.scores.mercs > this.scores.spies ? 'mercs' : null;
            }
            
            // Calculate duration
            const duration = this.startedAt ? Math.floor((this.endedAt - this.startedAt) / 1000) : 0;
            
            // Prepare player stats
            const playerStats = [];
            this.players.forEach((player, id) => {
                const isWinner = this.gameMode === 'ffa' 
                    ? (id === winnerId) 
                    : (player.team === winningTeam?.replace('s', ''));
                
                playerStats.push({
                    oduserId: player.userId || null,
                    name: player.name,
                    team: player.team,
                    kills: player.kills || 0,
                    deaths: player.deaths || 0,
                    isWinner,
                    leftEarly: false
                });
            });
            
            // Only save if there were authenticated players
            const hasAuthPlayers = playerStats.some(p => p.oduserId);
            if (!hasAuthPlayers) {
                console.log(`📊 Match ${this.id}: No authenticated players, skipping DB save`);
                return;
            }
            
            // Create match record (if Match model exists)
            if (Match && typeof Match.create === 'function') {
                const match = await Match.create(this.gameMode, this.currentMapId, this.maxPlayers);
                
                // End the match with results
                if (typeof Match.endMatch === 'function') {
                    await Match.endMatch(match.id, {
                        winningTeam,
                        winnerId,
                        duration,
                        rounds: this.currentRound,
                        scores: this.scores,
                        playerStats,
                        players: playerStats
                    });
                }
                
                console.log(`📊 Match ${this.id} saved to database`);
            }
        } catch (error) {
            // Don't crash if DB isn't available
            console.log(`⚠️ Could not save match to DB: ${error.message}`);
        }
    }

    // Respawn system
    startRespawnTimer(socketId) {
        const player = this.players.get(socketId);
        if (!player) return;
        
        if (this.respawnTimers.has(socketId)) {
            clearTimeout(this.respawnTimers.get(socketId));
        }
        
        this.io.to(socketId).emit('respawnStart', { delay: this.respawnDelay / 1000 });
        
        const timer = setTimeout(() => {
            this.respawnPlayer(socketId);
        }, this.respawnDelay);
        
        this.respawnTimers.set(socketId, timer);
    }
    
    respawnPlayer(socketId) {
        const player = this.players.get(socketId);
        if (!player || this.status !== 'playing') return;
        
        player.alive = true;
        player.health = 100;
        
        // Use random spawn points for respawn
        const spawnPoints = this.mapConfig.randomSpawns || this.getSpawnForPlayer(player);
        const spawnIndex = Math.floor(Math.random() * spawnPoints.length);
        player.position = { ...spawnPoints[spawnIndex] };
        
        this.io.to(this.id).emit('playerRespawned', {
            playerId: socketId,
            position: player.position,
            health: player.health
        });
        
        this.respawnTimers.delete(socketId);
    }

    updatePlayerPosition(socketId, data) {
        const player = this.players.get(socketId);
        if (player && player.alive) {
            player.position = data.position;
            player.rotation = data.rotation;
        }
    }

    handlePlayerAction(socketId, data) {
        const player = this.players.get(socketId);
        if (!player || !player.alive) return null;

        switch (data.action) {
            case 'shoot':
                return this.handleShoot(player, data);
            case 'melee':
                return this.handleMelee(player, data);
            case 'flagPickup':
                return this.handleFlagPickup(socketId);
            case 'flagCapture':
                return this.handleFlagCapture(socketId);
            case 'flagReturn':
                return this.handleFlagReturn(socketId);
            default:
                return null;
        }
    }

    handleShoot(shooter, data) {
        const result = {
            type: 'shoot',
            shooterId: shooter.id,
            origin: data.origin,
            direction: data.direction
        };

        this.players.forEach((target, targetId) => {
            // Skip self
            if (targetId === shooter.id) return;
            
            // FFA: can hit anyone, Team modes: only hit enemies
            if (this.gameModeConfig.teamBased && target.team === shooter.team) return;
            
            if (target.alive && this.checkHit(data.origin, data.direction, target.position)) {
                    const damage = 25;
                    target.health -= damage;
                    result.hit = {
                        playerId: targetId,
                        damage,
                        remainingHealth: target.health
                    };

                    if (target.health <= 0) {
                        target.alive = false;
                        target.deaths++;
                        shooter.kills++;
                        result.kill = { playerId: targetId };
                        
                    // Update team score for TDM
                    if (this.gameMode === 'tdm') {
                        const shooterTeam = shooter.team === 'spy' ? 'spies' : 'mercs';
                        this.scores[shooterTeam]++;
                        
                        if (this.scores[shooterTeam] >= this.gameModeConfig.scoreLimit) {
                            result.gameOver = {
                                winner: shooterTeam,
                                reason: `${shooterTeam} reached ${this.gameModeConfig.scoreLimit} kills!`
                            };
                        }
                    }
                    
                    // Check FFA win
                    if (this.gameMode === 'ffa' && shooter.kills >= this.ffaScoreLimit) {
                        result.gameOver = {
                            winner: shooter.id,
                            winnerName: shooter.name,
                            reason: `${shooter.name} reached ${this.ffaScoreLimit} kills!`,
                            gameMode: 'ffa'
                        };
                    }
                    
                    // Handle CTF flag drop on death
                    if (this.gameMode === 'ctf') {
                        this.handleFlagDrop(targetId);
                    }
                    
                    this.startRespawnTimer(targetId);
                }
            }
        });

        return result;
    }

    handleMelee(attacker, data) {
        const result = {
            type: 'melee',
            attackerId: attacker.id
        };

        this.players.forEach((target, targetId) => {
            // Skip self
            if (targetId === attacker.id) return;
            
            // FFA: can hit anyone, Team modes: only hit enemies (unless friendly fire)
            if (this.gameModeConfig.teamBased && !this.gameModeConfig.friendlyFire && target.team === attacker.team) return;
            
            if (target.alive) {
                const distance = this.getDistance(attacker.position, target.position);
                if (distance < 2) {
                    const damage = 100; // Melee is lethal
                        target.health -= damage;
                        result.hit = {
                            playerId: targetId,
                            damage,
                        remainingHealth: Math.max(0, target.health)
                        };

                        if (target.health <= 0) {
                            target.alive = false;
                            target.deaths++;
                            attacker.kills++;
                            result.kill = { playerId: targetId };
                        
                        // Update team score for TDM
                        if (this.gameMode === 'tdm') {
                            const attackerTeam = attacker.team === 'spy' ? 'spies' : 'mercs';
                            this.scores[attackerTeam]++;
                        }
                        
                        // Check FFA win
                        if (this.gameMode === 'ffa') {
                            this.checkFFAWin();
                        }
                        
                        // Handle CTF flag drop
                        if (this.gameMode === 'ctf') {
                            this.handleFlagDrop(targetId);
                        }
                        
                        this.startRespawnTimer(targetId);
                    }
                }
            }
        });

        return result;
    }

    handleBombInteraction(socketId, data) {
        // Only in TDM mode with bombs
        if (this.gameMode !== 'tdm') return { success: false };
        
        const player = this.players.get(socketId);
        if (!player || !player.alive || player.team !== 'spy') {
            return { success: false, message: 'Cannot interact with bomb' };
        }

        let nearestBomb = null;
        let nearestDist = Infinity;
        
        this.bombs.forEach(bomb => {
            if (bomb.defused) return;
            const dist = this.getDistance(player.position, bomb.position);
            if (dist < nearestDist) {
                nearestDist = dist;
                nearestBomb = bomb;
            }
        });
        
        if (!nearestBomb || nearestDist > 3) {
            return { success: false, message: 'Too far from bomb' };
        }

        if (data.action === 'startDefuse') {
            this.bombs.forEach(b => {
                if (b.defusingPlayer === socketId) {
                    b.isBeingDefused = false;
                    b.defusingPlayer = null;
                }
            });
            
            nearestBomb.isBeingDefused = true;
            nearestBomb.defusingPlayer = socketId;
            
            return { 
                success: true, 
                defusing: true, 
                bombId: nearestBomb.id,
                bombName: nearestBomb.name,
                progress: nearestBomb.defuseProgress / nearestBomb.defuseTime
            };
        } else if (data.action === 'defuseProgress') {
            if (nearestBomb.defusingPlayer === socketId) {
                nearestBomb.defuseProgress += 0.05;
                
                if (nearestBomb.defuseProgress >= nearestBomb.defuseTime) {
                    nearestBomb.defused = true;
                    nearestBomb.isBeingDefused = false;
                    nearestBomb.defusingPlayer = null;
                    
                    const allDefused = this.bombs.every(b => b.defused);
                    if (allDefused) {
                        this.scores.spies++;
                        return { 
                            success: true, 
                            bombDefused: true, 
                            bombId: nearestBomb.id,
                            bombName: nearestBomb.name,
                            allDefused: true,
                            scores: this.scores
                        };
                    }
                    
                    return { 
                        success: true, 
                        bombDefused: true, 
                        bombId: nearestBomb.id,
                        bombName: nearestBomb.name,
                        allDefused: false,
                        bombsRemaining: this.bombs.filter(b => !b.defused).length
                    };
                }
                
                return { 
                    success: true, 
                    bombId: nearestBomb.id,
                    progress: nearestBomb.defuseProgress / nearestBomb.defuseTime 
                };
            }
        } else if (data.action === 'stopDefuse') {
            this.bombs.forEach(bomb => {
                if (bomb.defusingPlayer === socketId) {
                    bomb.isBeingDefused = false;
                    bomb.defusingPlayer = null;
                    bomb.defuseProgress = 0;
                }
            });
            return { success: true, defusing: false, progressReset: true };
        }

        return { success: false };
    }

    checkHit(origin, direction, targetPos) {
        const dx = targetPos.x - origin.x;
        const dy = targetPos.y - origin.y;
        const dz = targetPos.z - origin.z;
        
        const len = Math.sqrt(direction.x ** 2 + direction.y ** 2 + direction.z ** 2);
        const normDir = {
            x: direction.x / len,
            y: direction.y / len,
            z: direction.z / len
        };

        const dot = dx * normDir.x + dy * normDir.y + dz * normDir.z;
        if (dot < 0) return false;

        const closestPoint = {
            x: origin.x + normDir.x * dot,
            y: origin.y + normDir.y * dot,
            z: origin.z + normDir.z * dot
        };

        const dist = this.getDistance(closestPoint, targetPos);
        return dist < 1;
    }

    getDistance(pos1, pos2) {
        return Math.sqrt(
            (pos1.x - pos2.x) ** 2 +
            (pos1.y - pos2.y) ** 2 +
            (pos1.z - pos2.z) ** 2
        );
    }

    areAllTeamDead(team) {
        let allDead = true;
        this.players.forEach(player => {
            if (player.team === team && player.alive) {
                allDead = false;
            }
        });
        return allDead;
    }

    applyDamage(targetId, damage, attackerId) {
        const target = this.players.get(targetId);
        const attacker = this.players.get(attackerId);
        
        if (!target || !target.alive) return null;
        
        // Check friendly fire
        if (this.gameModeConfig.teamBased && !this.gameModeConfig.friendlyFire && 
            attacker && target.team === attacker.team) {
            return null;
        }
        
        target.health -= damage;
        
        const result = {
            targetId,
            attackerId,
            attackerName: attacker?.name || 'Unknown',
            damage,
            remainingHealth: Math.max(0, target.health),
            killed: false
        };
        
        if (target.health <= 0) {
            target.health = 0;
            target.alive = false;
            target.deaths++;
            if (attacker) attacker.kills++;
            result.killed = true;
            
            // Update team score for TDM
            if (this.gameMode === 'tdm' && attacker) {
                const attackerTeam = attacker.team === 'spy' ? 'spies' : 'mercs';
                this.scores[attackerTeam]++;
                
                if (this.scores[attackerTeam] >= this.gameModeConfig.scoreLimit) {
                    result.gameOver = {
                        winner: attackerTeam,
                        reason: `${attackerTeam} reached ${this.gameModeConfig.scoreLimit} kills!`
                    };
                }
            }
            
            // Check FFA win
            if (this.gameMode === 'ffa' && attacker && attacker.kills >= this.ffaScoreLimit) {
                result.gameOver = {
                    winner: attacker.id,
                    winnerName: attacker.name,
                    reason: `${attacker.name} reached ${this.ffaScoreLimit} kills!`,
                    gameMode: 'ffa'
                };
            }
            
            // Handle CTF flag drop
            if (this.gameMode === 'ctf') {
                this.handleFlagDrop(targetId);
            }
            
            this.startRespawnTimer(targetId);
        }
        
        return result;
    }

    getState() {
        const players = [];
        this.players.forEach((player, id) => {
            players.push({ ...player });
        });

        return {
            id: this.id,
            name: this.name,
            status: this.status,
            players,
            scores: this.scores,
            currentRound: this.currentRound,
            maxRounds: this.maxRounds,
            adminId: this.adminId,
            currentMapId: this.currentMapId,
            currentMapName: this.availableMaps[this.currentMapId]?.name || 'Unknown',
            mapList: this.getMapList(),
            gameMode: this.gameMode,
            gameModeConfig: this.gameModeConfig
        };
    }

    getGameState() {
        const state = {
            ...this.getState(),
            roundTime: this.roundTime,
            mapConfig: this.mapConfig,
            currentMapId: this.currentMapId
        };
        
        // Add mode-specific state
        if (this.gameMode === 'tdm') {
            state.bombs = this.bombs;
        }
        
        if (this.gameMode === 'ctf') {
            state.flags = {
                spies: {
                    position: this.flags.spies.position,
                    carrier: this.flags.spies.carrier,
                    atBase: this.flags.spies.atBase
                },
                mercs: {
                    position: this.flags.mercs.position,
                    carrier: this.flags.mercs.carrier,
                    atBase: this.flags.mercs.atBase
                }
            };
        }
        
        if (this.gameMode === 'koth') {
            state.hill = {
                position: this.hill.position,
                radius: this.hill.radius,
                controllingTeam: this.hill.controllingTeam,
                controlTime: this.hill.controlTime,
                winTime: this.hill.winTime
            };
        }
        
        return state;
    }
}

module.exports = GameRoom;
