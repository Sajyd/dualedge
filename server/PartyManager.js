// PartyManager.js - Server-side party management with real-time sync

class PartyManager {
    constructor(io) {
        this.io = io;
        this.parties = new Map(); // partyCode -> partyData
        this.playerParties = new Map(); // socketId -> partyCode
        this.maxPartySize = 4;
    }

    /**
     * Create a new party
     */
    createParty(socketId, playerName) {
        // Leave existing party first
        this.leaveParty(socketId);
        
        const partyCode = this.generateCode();
        const party = {
            code: partyCode,
            leaderId: socketId,
            members: [{
                id: socketId,
                name: playerName || 'Player',
                isLeader: true,
                ready: true, // Leader is always ready
                slot: 0
            }],
            createdAt: Date.now(),
            gameMode: 'ffa',
            status: 'idle' // idle, queuing, in_game
        };
        
        this.parties.set(partyCode, party);
        this.playerParties.set(socketId, partyCode);
        
        // Join socket room for party
        const socket = this.io.sockets.sockets.get(socketId);
        if (socket) {
            socket.join(`party:${partyCode}`);
        }
        
        console.log(`🎉 Party created: ${partyCode} by ${playerName}`);
        
        return {
            success: true,
            party: this.getPartyInfo(partyCode)
        };
    }

    /**
     * Join an existing party by code
     */
    joinParty(socketId, partyCode, playerName) {
        const code = partyCode.toUpperCase().trim();
        const party = this.parties.get(code);
        
        if (!party) {
            return { success: false, error: 'Party not found' };
        }
        
        if (party.members.length >= this.maxPartySize) {
            return { success: false, error: 'Party is full' };
        }
        
        if (party.status === 'queuing' || party.status === 'in_game') {
            return { success: false, error: 'Party is already in a game' };
        }
        
        // Check if already in party
        if (party.members.some(m => m.id === socketId)) {
            return { success: false, error: 'Already in this party' };
        }
        
        // Leave existing party first
        this.leaveParty(socketId);
        
        // Add to party
        const newMember = {
            id: socketId,
            name: playerName || 'Player',
            isLeader: false,
            ready: false,
            slot: party.members.length
        };
        
        party.members.push(newMember);
        this.playerParties.set(socketId, code);
        
        // Join socket room
        const socket = this.io.sockets.sockets.get(socketId);
        if (socket) {
            socket.join(`party:${code}`);
        }
        
        console.log(`👥 ${playerName} joined party: ${code}`);
        
        // Notify all party members
        this.broadcastPartyUpdate(code);
        
        return {
            success: true,
            party: this.getPartyInfo(code)
        };
    }

    /**
     * Leave current party
     */
    leaveParty(socketId) {
        const partyCode = this.playerParties.get(socketId);
        if (!partyCode) return { success: true };
        
        const party = this.parties.get(partyCode);
        if (!party) {
            this.playerParties.delete(socketId);
            return { success: true };
        }
        
        // Leave socket room
        const socket = this.io.sockets.sockets.get(socketId);
        if (socket) {
            socket.leave(`party:${partyCode}`);
        }
        
        // Remove from party
        const memberIndex = party.members.findIndex(m => m.id === socketId);
        const wasLeader = memberIndex >= 0 && party.members[memberIndex].isLeader;
        party.members = party.members.filter(m => m.id !== socketId);
        this.playerParties.delete(socketId);
        
        // If party is empty, delete it
        if (party.members.length === 0) {
            this.parties.delete(partyCode);
            console.log(`🗑️ Party ${partyCode} deleted (empty)`);
            return { success: true };
        }
        
        // If leader left, assign new leader at random
        if (wasLeader && party.members.length > 0) {
            const randomIndex = Math.floor(Math.random() * party.members.length);
            const newLeader = party.members[randomIndex];
            newLeader.isLeader = true;
            newLeader.ready = true; // Leaders are always ready
            party.leaderId = newLeader.id;
            console.log(`👑 New random leader assigned in ${partyCode}: ${newLeader.name}`);
        }
        
        // Reassign slots
        party.members.forEach((m, i) => m.slot = i);
        
        // Notify remaining members
        this.broadcastPartyUpdate(partyCode);
        
        return { success: true };
    }

    /**
     * Toggle ready state
     */
    toggleReady(socketId) {
        const partyCode = this.playerParties.get(socketId);
        if (!partyCode) return { success: false, error: 'Not in a party' };
        
        const party = this.parties.get(partyCode);
        if (!party) return { success: false, error: 'Party not found' };
        
        const member = party.members.find(m => m.id === socketId);
        if (!member) return { success: false, error: 'Not a party member' };
        
        // Leaders are always ready
        if (member.isLeader) {
            return { success: true, ready: true };
        }
        
        member.ready = !member.ready;
        
        // Notify all members
        this.broadcastPartyUpdate(partyCode);
        
        return { success: true, ready: member.ready };
    }

    /**
     * Kick a player (leader only)
     */
    kickPlayer(socketId, targetId) {
        const partyCode = this.playerParties.get(socketId);
        if (!partyCode) return { success: false, error: 'Not in a party' };
        
        const party = this.parties.get(partyCode);
        if (!party) return { success: false, error: 'Party not found' };
        
        // Only leader can kick
        if (party.leaderId !== socketId) {
            return { success: false, error: 'Only the leader can kick players' };
        }
        
        // Can't kick yourself
        if (targetId === socketId) {
            return { success: false, error: 'Cannot kick yourself' };
        }
        
        // Find and remove target
        const targetIndex = party.members.findIndex(m => m.id === targetId);
        if (targetIndex === -1) {
            return { success: false, error: 'Player not in party' };
        }
        
        const targetSocket = this.io.sockets.sockets.get(targetId);
        if (targetSocket) {
            targetSocket.leave(`party:${partyCode}`);
            targetSocket.emit('partyKicked', { reason: 'You were removed from the party' });
        }
        
        party.members.splice(targetIndex, 1);
        this.playerParties.delete(targetId);
        
        // Reassign slots
        party.members.forEach((m, i) => m.slot = i);
        
        // Notify remaining members
        this.broadcastPartyUpdate(partyCode);
        
        return { success: true };
    }

    /**
     * Set party game mode (leader only)
     */
    setGameMode(socketId, gameMode) {
        const partyCode = this.playerParties.get(socketId);
        if (!partyCode) return { success: false, error: 'Not in a party' };
        
        const party = this.parties.get(partyCode);
        if (!party) return { success: false, error: 'Party not found' };
        
        if (party.leaderId !== socketId) {
            return { success: false, error: 'Only the leader can change game mode' };
        }
        
        party.gameMode = gameMode;
        this.broadcastPartyUpdate(partyCode);
        
        return { success: true };
    }

    /**
     * Start matchmaking for party (leader only)
     */
    startMatchmaking(socketId) {
        const partyCode = this.playerParties.get(socketId);
        if (!partyCode) return { success: false, error: 'Not in a party' };
        
        const party = this.parties.get(partyCode);
        if (!party) return { success: false, error: 'Party not found' };
        
        if (party.leaderId !== socketId) {
            return { success: false, error: 'Only the leader can start matchmaking' };
        }
        
        // Check if all members are ready (except leader who is always ready)
        const allReady = party.members.every(m => m.isLeader || m.ready);
        if (!allReady) {
            return { success: false, error: 'Not all party members are ready' };
        }
        
        party.status = 'queuing';
        this.broadcastPartyUpdate(partyCode);
        
        return {
            success: true,
            partyMembers: party.members.map(m => ({
                id: m.id,
                name: m.name
            })),
            gameMode: party.gameMode,
            partyCode: partyCode
        };
    }

    /**
     * Cancel matchmaking for party
     */
    cancelMatchmaking(socketId) {
        const partyCode = this.playerParties.get(socketId);
        if (!partyCode) return { success: false };
        
        const party = this.parties.get(partyCode);
        if (!party) return { success: false };
        
        party.status = 'idle';
        this.broadcastPartyUpdate(partyCode);
        
        return { success: true };
    }

    /**
     * Set party status (for matchmaking integration)
     */
    setPartyStatus(partyCode, status) {
        const party = this.parties.get(partyCode);
        if (party) {
            party.status = status;
            this.broadcastPartyUpdate(partyCode);
        }
    }

    /**
     * Get party info for a player
     */
    getPlayerParty(socketId) {
        const partyCode = this.playerParties.get(socketId);
        if (!partyCode) return null;
        return this.getPartyInfo(partyCode);
    }

    /**
     * Get party info by code
     */
    getPartyInfo(partyCode) {
        const party = this.parties.get(partyCode);
        if (!party) return null;
        
        return {
            code: party.code,
            leaderId: party.leaderId,
            members: party.members,
            gameMode: party.gameMode,
            status: party.status,
            maxMembers: this.maxPartySize
        };
    }

    /**
     * Broadcast party update to all members
     */
    broadcastPartyUpdate(partyCode) {
        const partyInfo = this.getPartyInfo(partyCode);
        if (!partyInfo) return;
        
        this.io.to(`party:${partyCode}`).emit('partyUpdate', partyInfo);
    }

    /**
     * Generate unique party code
     */
    generateCode() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // Removed ambiguous chars
        let code;
        do {
            code = '';
            for (let i = 0; i < 6; i++) {
                code += chars.charAt(Math.floor(Math.random() * chars.length));
            }
        } while (this.parties.has(code));
        return code;
    }

    /**
     * Handle player disconnect
     */
    handleDisconnect(socketId) {
        this.leaveParty(socketId);
    }

    /**
     * Get all party member socket IDs
     */
    getPartyMemberIds(partyCode) {
        const party = this.parties.get(partyCode);
        if (!party) return [];
        return party.members.map(m => m.id);
    }
}

module.exports = PartyManager;

