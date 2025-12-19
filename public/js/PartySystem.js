// DUALEDGE - Party System
// Handles party creation, joining, and management

export class PartySystem {
    constructor(app) {
        this.app = app;
        this.partyId = null;
        this.partyCode = null;
        this.members = [];
        this.maxMembers = 4;
        this.isLeader = false;
        this.leaderId = null;
        
        // Party state
        this.invites = [];
        this.pendingInvite = null;
        
        // Generate a unique player ID if not exists
        this.playerId = localStorage.getItem('dualedge_player_id') || this.generatePlayerId();
        localStorage.setItem('dualedge_player_id', this.playerId);
    }
    
    generatePlayerId() {
        return 'player_' + Math.random().toString(36).substring(2, 15);
    }
    
    generatePartyCode() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let code = '';
        for (let i = 0; i < 6; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return code;
    }
    
    /**
     * Create a new party with the local player as leader
     */
    createParty() {
        const playerName = localStorage.getItem('dualedge_name') || 'Player';
        
        this.partyId = 'party_' + Date.now();
        this.partyCode = this.generatePartyCode();
        this.isLeader = true;
        this.leaderId = this.playerId;
        
        this.members = [{
            id: this.playerId,
            name: playerName,
            isLeader: true,
            ready: false,
            skin: 'default',
            slot: 0
        }];
        
        this.savePartyState();
        this.onPartyUpdated();
        
        console.log('🎉 Party created:', this.partyCode);
        return this.partyCode;
    }
    
    /**
     * Join an existing party by code
     */
    async joinParty(code) {
        // In a real implementation, this would connect to a server
        // For now, we simulate local party joining
        const playerName = localStorage.getItem('dualedge_name') || 'Player';
        
        // Check if party exists (in real app, would query server)
        const savedParty = localStorage.getItem(`dualedge_party_${code}`);
        if (!savedParty) {
            throw new Error('Party not found');
        }
        
        const partyData = JSON.parse(savedParty);
        
        if (partyData.members.length >= this.maxMembers) {
            throw new Error('Party is full');
        }
        
        // Add self to party
        this.partyId = partyData.partyId;
        this.partyCode = code;
        this.isLeader = false;
        this.leaderId = partyData.leaderId;
        
        const newMember = {
            id: this.playerId,
            name: playerName,
            isLeader: false,
            ready: false,
            skin: 'default',
            slot: partyData.members.length
        };
        
        partyData.members.push(newMember);
        this.members = partyData.members;
        
        this.savePartyState();
        this.onPartyUpdated();
        
        console.log('🎉 Joined party:', code);
        return true;
    }
    
    /**
     * Leave the current party
     */
    leaveParty() {
        if (!this.partyId) return;
        
        // Remove self from members
        this.members = this.members.filter(m => m.id !== this.playerId);
        
        // If leader leaves, assign new leader
        if (this.isLeader && this.members.length > 0) {
            this.members[0].isLeader = true;
            this.leaderId = this.members[0].id;
        }
        
        this.savePartyState();
        
        // Reset local state
        this.partyId = null;
        this.partyCode = null;
        this.isLeader = false;
        this.leaderId = null;
        this.members = [];
        
        this.onPartyUpdated();
        
        console.log('👋 Left party');
    }
    
    /**
     * Invite a player to the party
     */
    invitePlayer(playerId) {
        if (!this.partyId) {
            this.createParty();
        }
        
        // In real app, would send invite via server
        console.log('📨 Invite sent to:', playerId);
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
        
        this.members = this.members.filter(m => m.id !== playerId);
        
        // Reassign slots
        this.members.forEach((m, i) => m.slot = i);
        
        this.savePartyState();
        this.onPartyUpdated();
        
        console.log('🚫 Player kicked:', playerId);
        return true;
    }
    
    /**
     * Toggle ready state
     */
    toggleReady() {
        const member = this.members.find(m => m.id === this.playerId);
        if (member) {
            member.ready = !member.ready;
            this.savePartyState();
            this.onPartyUpdated();
        }
        return member?.ready || false;
    }
    
    /**
     * Check if all members are ready
     */
    allReady() {
        return this.members.length > 0 && this.members.every(m => m.ready);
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
     * Update player skin
     */
    updateSkin(skin) {
        const member = this.members.find(m => m.id === this.playerId);
        if (member) {
            member.skin = skin;
            this.savePartyState();
            this.onPartyUpdated();
        }
    }
    
    /**
     * Save party state to localStorage (simulating server sync)
     */
    savePartyState() {
        if (this.partyCode) {
            const partyData = {
                partyId: this.partyId,
                partyCode: this.partyCode,
                leaderId: this.leaderId,
                members: this.members
            };
            localStorage.setItem(`dualedge_party_${this.partyCode}`, JSON.stringify(partyData));
        }
    }
    
    /**
     * Called when party state changes
     */
    onPartyUpdated() {
        // Dispatch event for UI to update
        const event = new CustomEvent('partyUpdated', {
            detail: {
                partyId: this.partyId,
                partyCode: this.partyCode,
                members: this.members,
                isLeader: this.isLeader,
                maxMembers: this.maxMembers
            }
        });
        document.dispatchEvent(event);
    }
    
    /**
     * Get party info for display
     */
    getPartyInfo() {
        return {
            partyId: this.partyId,
            partyCode: this.partyCode,
            members: this.members,
            isLeader: this.isLeader,
            leaderId: this.leaderId,
            maxMembers: this.maxMembers,
            memberCount: this.members.length
        };
    }
    
    /**
     * Initialize party system - create solo party by default
     */
    initialize() {
        // Auto-create a party for the player
        if (!this.partyId) {
            this.createParty();
        }
    }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
    window.PartySystem = PartySystem;
}

