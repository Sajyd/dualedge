// MatchmakingSystem.js - Handles matchmaking queues and rank-based matching

class MatchmakingSystem {
    constructor(io, createGameRoom) {
        this.io = io;
        this.createGameRoom = createGameRoom;
        
        // Queues for each game mode
        this.queues = {
            ffa: [],      // Free for all (up to 12 players)
            tdm: [],      // Team Deathmatch (6v6)
            ctf: [],      // Capture the Flag (6v6)
            koth: [],     // King of the Hill (6v6)
            random: []    // Random mode selection
        };
        
        // Player data storage (in production, this would be a database)
        this.playerRanks = new Map(); // socketId -> { rank, elo, wins, losses }
        
        // Active matches
        this.activeMatches = new Map(); // matchId -> GameRoom
        
        // Matchmaking settings
        this.settings = {
            maxPlayers: {
                ffa: 12,
                tdm: 12,
                ctf: 12,
                koth: 12
            },
            minPlayers: {
                ffa: 2,
                tdm: 4,
                ctf: 4,
                koth: 4
            },
            rankRange: 300,        // Initial Elo range for matching
            rankExpansion: 50,     // Expand range every X seconds
            maxRankRange: 1000,    // Maximum rank range
            queueTimeout: 120,     // Max queue time in seconds
            matchmakingInterval: 2000,  // Check for matches every 2 seconds
            soloStartTimeout: 15   // Start game alone after 15 seconds if no players found
        };
        
        // Rank tiers
        this.rankTiers = [
            { name: 'Bronze', minElo: 0, icon: '🥉' },
            { name: 'Silver', minElo: 1000, icon: '🥈' },
            { name: 'Gold', minElo: 1500, icon: '🥇' },
            { name: 'Platinum', minElo: 2000, icon: '💎' },
            { name: 'Diamond', minElo: 2500, icon: '💠' },
            { name: 'Master', minElo: 3000, icon: '👑' },
            { name: 'Champion', minElo: 3500, icon: '🏆' }
        ];
        
        // Available maps
        this.maps = ['warehouse', 'desert_outpost', 'cyber_city'];
        
        // Start matchmaking loop
        this.startMatchmaking();
    }
    
    // ==================== QUEUE MANAGEMENT ====================
    
    /**
     * Add a player or party to the queue
     * @param {string} socketId - Player's socket ID
     * @param {object} playerData - { name, partyMembers?, gameMode }
     * @returns {object} Queue status
     */
    joinQueue(socketId, playerData) {
        const { name, partyMembers = [], gameMode = 'ffa' } = playerData;
        
        // Validate game mode
        const validModes = ['ffa', 'tdm', 'ctf', 'koth', 'random'];
        const mode = validModes.includes(gameMode) ? gameMode : 'ffa';
        
        // Check if already in queue
        if (this.isInQueue(socketId)) {
            return { success: false, message: 'Already in queue' };
        }
        
        // Get or create player rank
        const rank = this.getPlayerRank(socketId);
        
        // Create queue entry
        const queueEntry = {
            leaderId: socketId,
            leaderName: name,
            members: [{ socketId, name, rank: rank.elo }],
            partySize: 1,
            gameMode: mode,
            rank: rank.elo,
            queueTime: Date.now(),
            rankRangeExpansion: 0
        };
        
        // Add party members if any
        if (partyMembers && partyMembers.length > 0) {
            for (const member of partyMembers) {
                if (member.socketId !== socketId) {
                    const memberRank = this.getPlayerRank(member.socketId);
                    queueEntry.members.push({
                        socketId: member.socketId,
                        name: member.name,
                        rank: memberRank.elo
                    });
                    queueEntry.partySize++;
                }
            }
            // Use average rank for party
            const totalElo = queueEntry.members.reduce((sum, m) => sum + m.rank, 0);
            queueEntry.rank = Math.floor(totalElo / queueEntry.members.length);
        }
        
        // Add to appropriate queue(s)
        if (mode === 'random') {
            // Add to all queues for random mode
            const randomMode = this.getRandomMode();
            queueEntry.actualMode = randomMode;
            this.queues[randomMode].push(queueEntry);
        } else {
            this.queues[mode].push(queueEntry);
        }
        
        console.log(`🔍 ${name} joined ${mode} queue (Elo: ${queueEntry.rank}, Party: ${queueEntry.partySize})`);
        
        // Notify player
        this.io.to(socketId).emit('queueJoined', {
            gameMode: mode,
            rank: rank,
            estimatedWait: this.estimateWaitTime(mode),
            queuePosition: this.queues[mode === 'random' ? queueEntry.actualMode : mode].length
        });
        
        // Broadcast queue update to party members
        for (const member of queueEntry.members) {
            if (member.socketId !== socketId) {
                this.io.to(member.socketId).emit('queueJoined', {
                    gameMode: mode,
                    rank: this.getPlayerRank(member.socketId),
                    estimatedWait: this.estimateWaitTime(mode),
                    partyLeader: name
                });
            }
        }
        
        return { 
            success: true, 
            gameMode: mode,
            rank: rank,
            queuePosition: this.queues[mode === 'random' ? queueEntry.actualMode : mode].length
        };
    }
    
    /**
     * Remove a player from the queue
     */
    leaveQueue(socketId) {
        let removed = false;
        
        for (const mode of Object.keys(this.queues)) {
            const queue = this.queues[mode];
            const index = queue.findIndex(entry => 
                entry.leaderId === socketId || 
                entry.members.some(m => m.socketId === socketId)
            );
            
            if (index !== -1) {
                const entry = queue[index];
                
                // Notify all party members
                for (const member of entry.members) {
                    this.io.to(member.socketId).emit('queueLeft', {
                        reason: member.socketId === socketId ? 'You left the queue' : 'Party leader left the queue'
                    });
                }
                
                queue.splice(index, 1);
                removed = true;
                console.log(`❌ Player left ${mode} queue`);
                break;
            }
        }
        
        return removed;
    }
    
    /**
     * Check if a player is in any queue
     */
    isInQueue(socketId) {
        for (const queue of Object.values(this.queues)) {
            if (queue.some(entry => 
                entry.leaderId === socketId || 
                entry.members.some(m => m.socketId === socketId)
            )) {
                return true;
            }
        }
        return false;
    }
    
    /**
     * Get queue status for a player
     */
    getQueueStatus(socketId) {
        for (const [mode, queue] of Object.entries(this.queues)) {
            const index = queue.findIndex(entry => 
                entry.leaderId === socketId || 
                entry.members.some(m => m.socketId === socketId)
            );
            
            if (index !== -1) {
                const entry = queue[index];
                const waitTime = Math.floor((Date.now() - entry.queueTime) / 1000);
                
                return {
                    inQueue: true,
                    gameMode: entry.gameMode,
                    waitTime: waitTime,
                    queuePosition: index + 1,
                    totalInQueue: queue.length,
                    estimatedWait: this.estimateWaitTime(mode)
                };
            }
        }
        
        return { inQueue: false };
    }
    
    // ==================== MATCHMAKING LOGIC ====================
    
    /**
     * Start the matchmaking loop
     */
    startMatchmaking() {
        setInterval(() => {
            this.processQueues();
        }, this.settings.matchmakingInterval);
        
        console.log('🎮 Matchmaking system started');
    }
    
    /**
     * Process all queues and create matches
     */
    processQueues() {
        for (const [mode, queue] of Object.entries(this.queues)) {
            if (queue.length === 0) continue;
            
            // Update rank range expansion for entries
            const now = Date.now();
            for (const entry of queue) {
                const waitSeconds = (now - entry.queueTime) / 1000;
                entry.rankRangeExpansion = Math.min(
                    Math.floor(waitSeconds / 10) * this.settings.rankExpansion,
                    this.settings.maxRankRange - this.settings.rankRange
                );
            }
            
            // Try to create matches
            this.tryCreateMatch(mode, queue);
        }
    }
    
    /**
     * Try to create a match from the queue
     */
    tryCreateMatch(mode, queue) {
        if (queue.length < 1) return;
        
        const minPlayers = this.settings.minPlayers[mode];
        const maxPlayers = this.settings.maxPlayers[mode];
        const now = Date.now();
        
        // Sort by queue time (oldest first)
        queue.sort((a, b) => a.queueTime - b.queueTime);
        
        // FIRST: Try to fill existing in-progress matches
        for (let i = 0; i < queue.length; i++) {
            const entry = queue[i];
            const joinedMatch = this.tryJoinExistingMatch(mode, entry);
            
            if (joinedMatch) {
                // Remove from queue
                queue.splice(i, 1);
                i--; // Adjust index after removal
                continue;
            }
        }
        
        // SECOND: Try to form a new match from remaining queue
        let matchPlayers = [];
        let usedIndices = [];
        
        for (let i = 0; i < queue.length && matchPlayers.length < maxPlayers; i++) {
            const entry = queue[i];
            
            // Check if entry fits in current match
            if (matchPlayers.length + entry.partySize > maxPlayers) continue;
            
            // Check rank compatibility with existing match players
            if (matchPlayers.length > 0) {
                const avgRank = matchPlayers.reduce((sum, p) => sum + p.rank, 0) / matchPlayers.length;
                const rankDiff = Math.abs(entry.rank - avgRank);
                const allowedRange = this.settings.rankRange + entry.rankRangeExpansion;
                
                if (rankDiff > allowedRange) continue;
            }
            
            // Add all members of this entry
            matchPlayers.push(...entry.members.map(m => ({
                ...m,
                isLeader: m.socketId === entry.leaderId,
                partyId: entry.leaderId
            })));
            usedIndices.push(i);
        }
        
        // Check if we have enough players OR if solo player has been waiting long enough
        const shouldStartMatch = matchPlayers.length >= minPlayers || 
            (matchPlayers.length >= 1 && this.shouldStartSoloMatch(queue, usedIndices));
        
        if (shouldStartMatch) {
            // Remove matched entries from queue (in reverse order to maintain indices)
            for (let i = usedIndices.length - 1; i >= 0; i--) {
                queue.splice(usedIndices[i], 1);
            }
            
            // Create the match
            this.createMatch(mode, matchPlayers);
        }
    }
    
    /**
     * Check if we should start a match with fewer than minimum players
     * This happens when a player has been waiting for too long
     */
    shouldStartSoloMatch(queue, usedIndices) {
        if (usedIndices.length === 0) return false;
        
        const now = Date.now();
        const soloTimeout = this.settings.soloStartTimeout * 1000;
        
        // Check if the oldest player in the match candidates has waited long enough
        const oldestEntry = queue[usedIndices[0]];
        const waitTime = now - oldestEntry.queueTime;
        
        if (waitTime >= soloTimeout) {
            console.log(`⏰ Solo start triggered: Player ${oldestEntry.leaderName} waited ${Math.floor(waitTime/1000)}s`);
            return true;
        }
        
        return false;
    }
    
    /**
     * Try to join an existing in-progress match
     * @returns {boolean} true if joined successfully
     */
    tryJoinExistingMatch(mode, queueEntry) {
        const maxPlayers = this.settings.maxPlayers[mode];
        
        for (const [matchId, room] of this.activeMatches) {
            // Check if match is same mode and has room
            if (room.gameMode !== mode) continue;
            if (room.status === 'ended') continue;
            
            const currentPlayers = room.getPlayerCount ? room.getPlayerCount() : 
                (room.players ? room.players.size : 0);
            
            // Check if there's room for the party
            if (currentPlayers + queueEntry.partySize > maxPlayers) continue;
            
            // Check rank compatibility (wider range for in-progress games)
            const roomAvgRank = room.getAverageRank ? room.getAverageRank() : 1000;
            const rankDiff = Math.abs(queueEntry.rank - roomAvgRank);
            const allowedRange = this.settings.rankRange + queueEntry.rankRangeExpansion + 200; // More lenient for in-progress
            
            if (rankDiff > allowedRange) continue;
            
            // Found a suitable match - add players
            console.log(`🔄 ${queueEntry.leaderName} joining in-progress match ${matchId}`);
            
            // Determine team for team-based modes
            let team = null;
            if (mode !== 'ffa' && room.getTeamCounts) {
                const counts = room.getTeamCounts();
                team = counts.spies <= counts.mercs ? 'spies' : 'mercs';
            }
            
            // Notify all members they're joining
            for (const member of queueEntry.members) {
                this.io.to(member.socketId).emit('matchFound', {
                    roomId: matchId,
                    gameMode: mode,
                    mapId: room.currentMapId || room.mapId,
                    mapName: room.getMapName ? room.getMapName() : (room.currentMapId || 'Unknown'),
                    team: team,
                    inProgress: true,
                    playerCount: currentPlayers,
                    players: [], // Don't send full player list for in-progress
                    countdown: 0 // Join immediately
                });
            }
            
            return true;
        }
        
        return false;
    }
    
    /**
     * Create a match with the given players
     */
    createMatch(mode, players) {
        // Select random map
        const mapId = this.maps[Math.floor(Math.random() * this.maps.length)];
        
        // Create game room
        const room = this.createGameRoom(mode, mapId, players.length);
        
        if (!room) {
            console.error('Failed to create game room');
            // Notify players
            for (const player of players) {
                this.io.to(player.socketId).emit('matchmakingError', {
                    message: 'Failed to create match, please try again'
                });
            }
            return;
        }
        
        this.activeMatches.set(room.id, room);
        
        // Assign teams for team-based modes
        let teams = { team1: [], team2: [] };
        if (mode !== 'ffa') {
            teams = this.assignTeams(players, mode);
        }
        
        // Notify all players - join immediately (no countdown)
        for (const player of players) {
            const team = mode === 'ffa' ? null : 
                (teams.team1.some(p => p.socketId === player.socketId) ? 'spies' : 'mercs');
            
            this.io.to(player.socketId).emit('matchFound', {
                roomId: room.id,
                gameMode: mode,
                mapId: mapId,
                mapName: room.getMapName ? room.getMapName() : mapId,
                team: team,
                inProgress: false,
                playerCount: players.length,
                players: players.map(p => ({
                    name: p.name,
                    rank: p.rank,
                    team: mode === 'ffa' ? null :
                        (teams.team1.some(t => t.socketId === p.socketId) ? 'spies' : 'mercs')
                })),
                countdown: 0 // Join immediately - no waiting
            });
        }
        
        console.log(`🎮 Match created: ${mode} on ${mapId} with ${players.length} players`);
        
        // Return room info for server to handle joining
        return {
            roomId: room.id,
            players: players,
            teams: teams,
            gameMode: mode,
            mapId: mapId
        };
    }
    
    /**
     * Assign players to teams for team-based modes
     */
    assignTeams(players, mode) {
        const teams = { team1: [], team2: [] };
        
        // Group by party
        const parties = new Map();
        for (const player of players) {
            const partyId = player.partyId || player.socketId;
            if (!parties.has(partyId)) {
                parties.set(partyId, []);
            }
            parties.get(partyId).push(player);
        }
        
        // Sort parties by size (larger parties first for better balance)
        const sortedParties = [...parties.values()].sort((a, b) => b.length - a.length);
        
        // Assign parties to teams trying to balance size
        for (const party of sortedParties) {
            if (teams.team1.length <= teams.team2.length) {
                teams.team1.push(...party);
            } else {
                teams.team2.push(...party);
            }
        }
        
        return teams;
    }
    
    // ==================== RANK SYSTEM ====================
    
    /**
     * Get or create player rank data
     */
    getPlayerRank(socketId) {
        if (!this.playerRanks.has(socketId)) {
            // New player starts at 1000 Elo (Silver tier)
            this.playerRanks.set(socketId, {
                elo: 1000,
                tier: 'Silver',
                icon: '🥈',
                wins: 0,
                losses: 0,
                streak: 0
            });
        }
        return this.playerRanks.get(socketId);
    }
    
    /**
     * Update player rank after a match
     */
    updateRank(socketId, won, opponentAvgElo) {
        const rank = this.getPlayerRank(socketId);
        
        // K-factor (how much rating changes)
        const K = 32;
        
        // Expected score calculation
        const expected = 1 / (1 + Math.pow(10, (opponentAvgElo - rank.elo) / 400));
        
        // Actual score
        const actual = won ? 1 : 0;
        
        // Calculate new Elo
        const eloChange = Math.round(K * (actual - expected));
        rank.elo = Math.max(0, rank.elo + eloChange);
        
        // Update stats
        if (won) {
            rank.wins++;
            rank.streak = Math.max(0, rank.streak) + 1;
        } else {
            rank.losses++;
            rank.streak = Math.min(0, rank.streak) - 1;
        }
        
        // Update tier
        for (let i = this.rankTiers.length - 1; i >= 0; i--) {
            if (rank.elo >= this.rankTiers[i].minElo) {
                rank.tier = this.rankTiers[i].name;
                rank.icon = this.rankTiers[i].icon;
                break;
            }
        }
        
        this.playerRanks.set(socketId, rank);
        
        return {
            ...rank,
            eloChange: eloChange
        };
    }
    
    /**
     * Get rank tier info
     */
    getRankTier(elo) {
        for (let i = this.rankTiers.length - 1; i >= 0; i--) {
            if (elo >= this.rankTiers[i].minElo) {
                return this.rankTiers[i];
            }
        }
        return this.rankTiers[0];
    }
    
    // ==================== UTILITIES ====================
    
    getRandomMode() {
        const modes = ['ffa', 'tdm', 'ctf', 'koth'];
        return modes[Math.floor(Math.random() * modes.length)];
    }
    
    estimateWaitTime(mode) {
        const queueSize = this.queues[mode]?.length || 0;
        const minPlayers = this.settings.minPlayers[mode];
        
        if (queueSize >= minPlayers) return 5;
        if (queueSize === 0) return 60;
        
        // Rough estimate based on queue size
        return Math.max(10, 60 - (queueSize * 10));
    }
    
    /**
     * Handle player disconnect
     */
    handleDisconnect(socketId) {
        this.leaveQueue(socketId);
    }
    
    /**
     * Get all queue stats
     */
    getQueueStats() {
        const stats = {};
        for (const [mode, queue] of Object.entries(this.queues)) {
            stats[mode] = {
                playersInQueue: queue.reduce((sum, e) => sum + e.partySize, 0),
                partiesInQueue: queue.length
            };
        }
        return stats;
    }
    
    /**
     * Get list of active games with free slots that can be joined
     */
    getActiveGames() {
        const games = [];
        
        for (const [matchId, room] of this.activeMatches) {
            // Skip ended matches
            if (room.status === 'ended') continue;
            
            const currentPlayers = room.getPlayerCount ? room.getPlayerCount() : 
                (room.players ? room.players.size : 0);
            const maxPlayers = this.settings.maxPlayers[room.gameMode] || 12;
            const freeSlots = maxPlayers - currentPlayers;
            
            // Only include games with free slots
            if (freeSlots > 0) {
                games.push({
                    roomId: matchId,
                    gameMode: room.gameMode,
                    gameModeName: room.gameModeConfig?.name || room.gameMode.toUpperCase(),
                    gameModeIcon: room.gameModeConfig?.icon || '⚔️',
                    mapId: room.currentMapId || room.mapId,
                    mapName: room.getMapName ? room.getMapName() : (room.currentMapId || 'Unknown'),
                    currentPlayers: currentPlayers,
                    maxPlayers: maxPlayers,
                    freeSlots: freeSlots,
                    status: room.status,
                    averageRank: room.getAverageRank ? room.getAverageRank() : 1000
                });
            }
        }
        
        // Sort by number of players (more populated games first)
        games.sort((a, b) => b.currentPlayers - a.currentPlayers);
        
        return games;
    }
    
    /**
     * Attempt to join a specific active game
     */
    joinActiveGame(socketId, roomId, playerName) {
        const room = this.activeMatches.get(roomId);
        
        if (!room) {
            return { success: false, message: 'Game not found' };
        }
        
        if (room.status === 'ended') {
            return { success: false, message: 'Game has ended' };
        }
        
        const currentPlayers = room.getPlayerCount ? room.getPlayerCount() : 
            (room.players ? room.players.size : 0);
        const maxPlayers = this.settings.maxPlayers[room.gameMode] || 12;
        
        if (currentPlayers >= maxPlayers) {
            return { success: false, message: 'Game is full' };
        }
        
        // Determine team for team-based modes
        let team = null;
        if (room.gameMode !== 'ffa' && room.getTeamCounts) {
            const counts = room.getTeamCounts();
            team = (counts.spies || 0) <= (counts.mercs || 0) ? 'spy' : 'merc';
        }
        
        console.log(`🎮 ${playerName} joining active game ${roomId} via browse`);
        
        return {
            success: true,
            roomId: roomId,
            gameMode: room.gameMode,
            mapId: room.currentMapId || room.mapId,
            mapName: room.getMapName ? room.getMapName() : (room.currentMapId || 'Unknown'),
            team: team,
            inProgress: room.status === 'playing',
            playerCount: currentPlayers
        };
    }
}

module.exports = MatchmakingSystem;

