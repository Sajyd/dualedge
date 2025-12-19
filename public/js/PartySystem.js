// DUALEDGE - Party System
// Handles party creation, joining, and management via Socket.IO

export class PartySystem {
    constructor(app) {
        this.app = app;
        this.partyCode = null;
        this.members = [];
        this.maxMembers = 4;
        this.isLeader = false;
        this.leaderId = null;
        this.gameMode = 'ffa';
        this.status = 'idle'; // idle, queuing, in_game
        
        // Generate a unique player ID if not exists
        this.playerId = localStorage.getItem('dualedge_player_id') || this.generatePlayerId();
        localStorage.setItem('dualedge_player_id', this.playerId);
    }
    
    generatePlayerId() {
        return 'player_' + Math.random().toString(36).substring(2, 15);
    }
    
    /**
     * Initialize party system - connect socket events
     */
    initialize() {
        const socket = this.app.network?.socket;
        if (!socket) {
            console.warn('Cannot initialize party system - no socket connection');
            return;
        }
        
        // Listen for party updates from server
        socket.on('partyUpdate', (party) => {
            this.handlePartyUpdate(party);
        });
        
        socket.on('partyCreated', (data) => {
            if (data.success) {
                this.handlePartyUpdate(data.party);
                console.log('🎉 Party created:', data.party.code);
            }
        });
        
        socket.on('partyJoined', (data) => {
            if (data.success) {
                this.handlePartyUpdate(data.party);
                console.log('👥 Joined party:', data.party.code);
                this.app.ui?.showNotification(`Joined party ${data.party.code}!`, 'success');
            }
        });
        
        socket.on('partyLeft', () => {
            this.resetPartyState();
            this.onPartyUpdated();
        });
        
        socket.on('partyKicked', (data) => {
            this.resetPartyState();
            this.onPartyUpdated();
            this.app.ui?.showNotification(data.reason || 'You were removed from the party', 'error');
        });
        
        socket.on('partyError', (data) => {
            console.error('Party error:', data.error);
            this.app.ui?.showNotification(data.error, 'error');
        });
        
        socket.on('partyInfo', (data) => {
            if (data.party) {
                this.handlePartyUpdate(data.party);
            }
        });
        
        socket.on('readyToggled', (data) => {
            if (data.success) {
                const member = this.members.find(m => m.id === socket.id);
                if (member) member.ready = data.ready;
                this.onPartyUpdated();
            }
        });
        
        // Party matchmaking started (for non-leaders)
        socket.on('partyMatchmakingStarted', (data) => {
            console.log('🔍 Party matchmaking started by leader');
            this.status = 'queuing';
            this.onPartyUpdated();
            // Show queue screen for party members
            this.app.ui?.showQueueScreen({
                gameMode: data.gameMode,
                partyCode: data.partyCode
            });
        });
    }
    
    /**
     * Handle party update from server
     */
    handlePartyUpdate(party) {
        if (!party) return;
        
        const socket = this.app.network?.socket;
        
        this.partyCode = party.code;
        this.members = party.members;
        this.leaderId = party.leaderId;
        this.isLeader = socket?.id === party.leaderId;
        this.gameMode = party.gameMode || 'ffa';
        this.status = party.status || 'idle';
        this.maxMembers = party.maxMembers || 4;
        
        this.onPartyUpdated();
    }
    
    /**
     * Reset party state
     */
    resetPartyState() {
        this.partyCode = null;
        this.members = [];
        this.isLeader = false;
        this.leaderId = null;
        this.gameMode = 'ffa';
        this.status = 'idle';
    }
    
    /**
     * Create a new party with the local player as leader
     */
    createParty() {
        const socket = this.app.network?.socket;
        if (!socket) return null;
        
        const playerName = localStorage.getItem('dualedge_name') || 'Player';
        socket.emit('createParty', { playerName });
        
        return true;
    }
    
    /**
     * Join an existing party by code
     */
    joinParty(code) {
        const socket = this.app.network?.socket;
        if (!socket) {
            return Promise.reject(new Error('Not connected'));
        }
        
        const playerName = localStorage.getItem('dualedge_name') || 'Player';
        socket.emit('joinParty', { code: code.toUpperCase().trim(), playerName });
        
        return Promise.resolve(true);
    }
    
    /**
     * Leave the current party
     */
    leaveParty() {
        const socket = this.app.network?.socket;
        if (!socket) return;
        
        socket.emit('leaveParty');
        this.resetPartyState();
        this.onPartyUpdated();
    }
    
    /**
     * Toggle ready state
     */
    toggleReady() {
        const socket = this.app.network?.socket;
        if (!socket) return false;
        
        socket.emit('partyReady');
        return true;
    }
    
    /**
     * Kick a player from the party (leader only)
     */
    kickPlayer(playerId) {
        if (!this.isLeader) {
            console.error('Only party leader can kick players');
            return false;
        }
        
        const socket = this.app.network?.socket;
        if (!socket) return false;
        
        socket.emit('partyKick', { targetId: playerId });
        return true;
    }
    
    /**
     * Set game mode (leader only)
     */
    setGameMode(gameMode) {
        if (!this.isLeader) {
            console.error('Only party leader can change game mode');
            return false;
        }
        
        const socket = this.app.network?.socket;
        if (!socket) return false;
        
        socket.emit('setPartyGameMode', { gameMode });
        return true;
    }
    
    /**
     * Start matchmaking (leader only)
     */
    startMatchmaking() {
        if (!this.isLeader) {
            this.app.ui?.showNotification('Only the party leader can start matchmaking', 'error');
            return false;
        }
        
        // Check if all members are ready
        const allReady = this.allReady();
        if (!allReady) {
            this.app.ui?.showNotification('All party members must be ready', 'error');
            return false;
        }
        
        const socket = this.app.network?.socket;
        if (!socket) return false;
        
        const playerName = localStorage.getItem('dualedge_name') || 'Player';
        socket.emit('partyStartMatchmaking', { playerName });
        
        return true;
    }
    
    /**
     * Cancel matchmaking
     */
    cancelMatchmaking() {
        const socket = this.app.network?.socket;
        if (!socket) return;
        
        socket.emit('partyCancelMatchmaking');
    }
    
    /**
     * Check if all members are ready
     */
    allReady() {
        if (this.members.length === 0) return false;
        return this.members.every(m => m.isLeader || m.ready);
    }
    
    /**
     * Check if in a party with others
     */
    hasParty() {
        return this.partyCode && this.members.length > 1;
    }
    
    /**
     * Check if solo
     */
    isSolo() {
        return !this.partyCode || this.members.length <= 1;
    }
    
    /**
     * Get member at slot
     */
    getMemberAtSlot(slot) {
        return this.members.find(m => m.slot === slot) || null;
    }
    
    /**
     * Get empty slots
     */
    getEmptySlots() {
        const occupied = new Set(this.members.map(m => m.slot));
        const empty = [];
        for (let i = 0; i < this.maxMembers; i++) {
            if (!occupied.has(i)) {
                empty.push(i);
            }
        }
        return empty;
    }
    
    /**
     * Called when party state changes
     */
    onPartyUpdated() {
        // Dispatch event for UI to update
        const event = new CustomEvent('partyUpdated', {
            detail: this.getPartyInfo()
        });
        document.dispatchEvent(event);
        
        // Update lobby scene if available
        if (this.app.lobbyScene) {
            this.app.lobbyScene.updatePartyDisplay(this.getPartyInfo());
        }
    }
    
    /**
     * Get party info for display
     */
    getPartyInfo() {
        return {
            partyCode: this.partyCode,
            members: this.members,
            isLeader: this.isLeader,
            leaderId: this.leaderId,
            maxMembers: this.maxMembers,
            memberCount: this.members.length,
            gameMode: this.gameMode,
            status: this.status,
            allReady: this.allReady()
        };
    }
    
    /**
     * Get current party code
     */
    getCode() {
        return this.partyCode;
    }
    
    /**
     * Refresh party from server
     */
    refresh() {
        const socket = this.app.network?.socket;
        if (socket) {
            socket.emit('getParty');
        }
    }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
    window.PartySystem = PartySystem;
}
