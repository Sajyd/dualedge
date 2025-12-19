// ProgressionSystem.js - Handles XP, Leveling, Challenges, and Ability Unlocks

export class ProgressionSystem {
    constructor(app) {
        this.app = app;
        
        // XP required per level (level * 100 base + compound growth)
        this.xpPerLevel = (level) => Math.floor(100 * level + 50 * Math.pow(level - 1, 1.5));
        
        // Default player data structure
        this.defaultData = {
            level: 1,
            experience: 0,
            totalKills: 0,
            totalDeaths: 0,
            totalWins: 0,
            totalMatches: 0,
            credits: 1000,
            unlockedAbilities: ['doubleJump', 'dash'],
            equippedAbilities: ['doubleJump', 'dash'],
            equippedWeapon: 'pistol',
            challenges: {
                kills: { current: 0, target: 5, xpReward: 100, completed: false },
                wins: { current: 0, target: 1, xpReward: 250, completed: false }
            },
            dailyChallengesReset: null
        };
        
        // Abilities are now obtained from loot crates, not level-unlocked
        // Starter abilities are given by default
        this.starterAbilities = ['doubleJump', 'dash'];
        
        // Level-up loot crate rewards
        // Every level: Basic crate
        // Every 10 levels: Rare crate bonus
        // Every 20 levels: Epic crate bonus
        this.levelRewards = {
            basicCrate: 1,      // Every level
            rareCrateInterval: 10,   // Every 10 levels
            epicCrateInterval: 20    // Every 20 levels
        };
        
        // Challenge definitions (can be expanded)
        this.challengeDefinitions = {
            kills: { 
                name: 'Get 5 Eliminations', 
                icon: '🎯', 
                target: 5, 
                xpReward: 100,
                resetDaily: true
            },
            wins: { 
                name: 'Win a Match', 
                icon: '💀', 
                target: 1, 
                xpReward: 250,
                resetDaily: true
            },
            headshots: {
                name: 'Get 3 Headshots',
                icon: '🎪',
                target: 3,
                xpReward: 150,
                resetDaily: true
            },
            matches: {
                name: 'Play 3 Matches',
                icon: '⚔️',
                target: 3,
                xpReward: 75,
                resetDaily: true
            }
        };
        
        // Current player data
        this.data = null;
        
        // Load data on initialization
        this.loadData();
    }
    
    // ==================== DATA PERSISTENCE ====================
    
    loadData() {
        if (this.app.auth?.isLoggedIn()) {
            // For logged-in users, data comes from server via auth
            this.loadFromServer();
        } else {
            // For guests, load from localStorage
            this.loadFromLocalStorage();
        }
    }
    
    loadFromLocalStorage() {
        const saved = localStorage.getItem('dualedge_guest_progress');
        if (saved) {
            try {
                this.data = { ...this.defaultData, ...JSON.parse(saved) };
                // Check if daily challenges need reset
                this.checkDailyReset();
            } catch (e) {
                console.error('Failed to load guest progress:', e);
                this.data = { ...this.defaultData };
            }
        } else {
            this.data = { ...this.defaultData };
        }
        
        // Initialize challenges if missing
        if (!this.data.challenges) {
            this.data.challenges = this.getDefaultChallenges();
        }
        
        this.save();
    }
    
    async loadFromServer() {
        try {
            const profile = await this.app.auth?.getProfile();
            if (profile) {
                this.data = {
                    level: profile.level || 1,
                    experience: profile.experience || 0,
                    totalKills: profile.total_kills || 0,
                    totalDeaths: profile.total_deaths || 0,
                    totalWins: profile.total_wins || 0,
                    totalMatches: profile.total_matches || 0,
                    credits: profile.credits || 1000,
                    unlockedAbilities: profile.unlocked_items || ['doubleJump', 'dash'],
                    equippedAbilities: profile.equipped_loadout?.abilities || ['doubleJump', 'dash'],
                    equippedWeapon: profile.equipped_loadout?.weapon || 'pistol',
                    challenges: profile.settings?.challenges || this.getDefaultChallenges(),
                    dailyChallengesReset: profile.settings?.dailyChallengesReset || null
                };
                this.checkDailyReset();
            } else {
                this.data = { ...this.defaultData };
            }
        } catch (error) {
            console.error('Failed to load progression from server:', error);
            this.data = { ...this.defaultData };
        }
    }
    
    getDefaultChallenges() {
        const challenges = {};
        for (const [key, def] of Object.entries(this.challengeDefinitions)) {
            challenges[key] = {
                current: 0,
                target: def.target,
                xpReward: def.xpReward,
                completed: false
            };
        }
        return challenges;
    }
    
    checkDailyReset() {
        const now = new Date();
        const today = now.toDateString();
        
        if (this.data.dailyChallengesReset !== today) {
            // Reset daily challenges
            for (const [key, def] of Object.entries(this.challengeDefinitions)) {
                if (def.resetDaily && this.data.challenges[key]) {
                    this.data.challenges[key].current = 0;
                    this.data.challenges[key].completed = false;
                }
            }
            this.data.dailyChallengesReset = today;
            this.save();
        }
    }
    
    save() {
        if (this.app.auth?.isLoggedIn()) {
            this.saveToServer();
        } else {
            this.saveToLocalStorage();
        }
    }
    
    saveToLocalStorage() {
        try {
            localStorage.setItem('dualedge_guest_progress', JSON.stringify(this.data));
        } catch (e) {
            console.error('Failed to save guest progress:', e);
        }
    }
    
    async saveToServer() {
        try {
            await fetch('/api/auth/profile', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    ...this.app.auth?.getAuthHeaders()
                },
                body: JSON.stringify({
                    settings: {
                        challenges: this.data.challenges,
                        dailyChallengesReset: this.data.dailyChallengesReset
                    },
                    equippedLoadout: {
                        abilities: this.data.equippedAbilities,
                        weapon: this.data.equippedWeapon
                    }
                })
            });
        } catch (error) {
            console.error('Failed to save progression to server:', error);
        }
    }
    
    // ==================== XP & LEVELING ====================
    
    addXP(amount, reason = '') {
        if (!this.data) return;
        
        const oldLevel = this.data.level;
        this.data.experience += amount;
        
        // Check for level ups
        while (this.data.experience >= this.getXPForNextLevel()) {
            this.data.experience -= this.getXPForNextLevel();
            this.data.level++;
            this.onLevelUp(this.data.level);
        }
        
        // Emit XP gain event
        document.dispatchEvent(new CustomEvent('xpGained', {
            detail: { amount, reason, newTotal: this.data.experience, level: this.data.level }
        }));
        
        if (this.data.level > oldLevel) {
            document.dispatchEvent(new CustomEvent('levelUp', {
                detail: { oldLevel, newLevel: this.data.level }
            }));
        }
        
        this.save();
        this.updateUI();
    }
    
    getXPForNextLevel() {
        return this.xpPerLevel(this.data.level);
    }
    
    getXPProgress() {
        return {
            current: this.data.experience,
            required: this.getXPForNextLevel(),
            percentage: (this.data.experience / this.getXPForNextLevel()) * 100
        };
    }
    
    onLevelUp(newLevel) {
        console.log(`🎉 Level Up! Now level ${newLevel}`);
        
        const rewards = [];
        
        // Always give a basic loot crate
        if (this.app.ui) {
            this.app.ui.addCrateToInventory('basic_crate');
            rewards.push('📦 Basic Crate');
        }
        
        // Every 10 levels: Rare crate
        if (newLevel % this.levelRewards.rareCrateInterval === 0) {
            if (this.app.ui) {
                this.app.ui.addCrateToInventory('rare_crate');
                rewards.push('🎁 Rare Crate');
            }
        }
        
        // Every 20 levels: Epic crate
        if (newLevel % this.levelRewards.epicCrateInterval === 0) {
            if (this.app.ui) {
                this.app.ui.addCrateToInventory('epic_crate');
                rewards.push('💎 Epic Crate');
            }
        }
        
        // Award bonus coins (smaller amount since crates are the main reward)
        const coinBonus = newLevel * 25;
        if (this.app.ui) {
            this.app.ui.addCoins(coinBonus);
        }
        rewards.push(`🪙 ${coinBonus} Coins`);
        
        // Show notification with all rewards
        if (this.app.ui) {
            this.app.ui.showNotification(`Level ${newLevel}! ${rewards.join(', ')}`, 'success');
        }
    }
    
    unlockAbility(abilityId) {
        // Abilities are now unlocked through loot crates via UIManager
        // This method is kept for compatibility but delegates to UIManager
        if (this.app.ui) {
            const added = this.app.ui.addItemToInventory('abilities', abilityId);
            if (added) {
                document.dispatchEvent(new CustomEvent('abilityUnlocked', {
                    detail: { ability: abilityId }
                }));
                
                this.app.ui.showNotification(`New ability unlocked: ${this.getAbilityName(abilityId)}!`, 'success');
            }
        }
    }
    
    getAbilityName(id) {
        const names = {
            doubleJump: 'Double Jump',
            dash: 'Dash',
            highJump: 'High Jump',
            slideBoost: 'Slide Boost',
            wallClimb: 'Wall Climb',
            grapple: 'Grappling Hook',
            shield: 'Energy Shield',
            groundPound: 'Ground Pound',
            invisibility: 'Cloak',
            trap: 'Proximity Trap'
        };
        return names[id] || id;
    }
    
    isAbilityUnlocked(abilityId) {
        // Check if ability is owned in UIManager inventory
        if (this.app.ui) {
            return this.app.ui.getOwnedItems().abilities.includes(abilityId);
        }
        // Fallback to starter abilities
        return this.starterAbilities.includes(abilityId);
    }
    
    getUnlockLevel(abilityId) {
        // Abilities no longer have level requirements - they're from loot crates
        // Return 1 for starter abilities, 0 for others (obtainable anytime via crates)
        return this.starterAbilities.includes(abilityId) ? 1 : 0;
    }
    
    // Reset daily challenges (called from shop when purchasing reset)
    resetDailyChallenges() {
        for (const [key, def] of Object.entries(this.challengeDefinitions)) {
            if (def.resetDaily && this.data.challenges[key]) {
                this.data.challenges[key].current = 0;
                this.data.challenges[key].completed = false;
            }
        }
        this.data.dailyChallengesReset = new Date().toDateString();
        this.save();
        this.updateChallengeUI();
    }
    
    // ==================== CHALLENGES ====================
    
    updateChallenge(challengeId, increment = 1) {
        if (!this.data?.challenges?.[challengeId]) return;
        
        const challenge = this.data.challenges[challengeId];
        if (challenge.completed) return;
        
        challenge.current = Math.min(challenge.current + increment, challenge.target);
        
        // Check completion
        if (challenge.current >= challenge.target && !challenge.completed) {
            this.completeChallenge(challengeId);
        }
        
        this.save();
        this.updateChallengeUI();
    }
    
    completeChallenge(challengeId) {
        const challenge = this.data.challenges[challengeId];
        if (!challenge || challenge.completed) return;
        
        challenge.completed = true;
        
        // Award XP
        this.addXP(challenge.xpReward, `Challenge: ${challengeId}`);
        
        // Show notification
        const def = this.challengeDefinitions[challengeId];
        if (this.app.ui && def) {
            this.app.ui.showNotification(`Challenge Complete: ${def.name}! +${challenge.xpReward} XP`, 'success');
        }
        
        document.dispatchEvent(new CustomEvent('challengeCompleted', {
            detail: { challengeId, xpReward: challenge.xpReward }
        }));
    }
    
    // ==================== STAT TRACKING ====================
    
    recordKill() {
        if (!this.data) return;
        this.data.totalKills++;
        this.updateChallenge('kills');
        this.addXP(25, 'Kill');
        this.save();
    }
    
    recordDeath() {
        if (!this.data) return;
        this.data.totalDeaths++;
        this.save();
    }
    
    recordWin() {
        if (!this.data) return;
        this.data.totalWins++;
        this.updateChallenge('wins');
        this.addXP(100, 'Win');
        this.save();
    }
    
    recordMatchPlayed() {
        if (!this.data) return;
        this.data.totalMatches++;
        this.updateChallenge('matches');
        this.addXP(10, 'Match Completed');
        this.save();
    }
    
    recordHeadshot() {
        if (!this.data) return;
        this.updateChallenge('headshots');
        this.addXP(10, 'Headshot Bonus');
    }
    
    // ==================== UI UPDATES ====================
    
    updateUI() {
        this.updateLevelDisplay();
        this.updateChallengeUI();
    }
    
    updateLevelDisplay() {
        // Update level display in left panel
        const levelEl = document.getElementById('player-level');
        const progressFill = document.getElementById('xp-progress-fill');
        const xpText = document.getElementById('xp-progress-text');
        
        const level = this.data?.level || 1;
        
        if (levelEl) {
            levelEl.textContent = level;
        }
        
        const progress = this.getXPProgress();
        if (progressFill) {
            progressFill.style.width = `${progress.percentage}%`;
        }
        if (xpText) {
            xpText.textContent = `${progress.current}/${progress.required} XP`;
        }
    }
    
    updateChallengeUI() {
        if (!this.data?.challenges) return;
        
        // Update kills challenge
        const killsProgress = document.getElementById('challenge-kills-progress');
        const killsItem = document.getElementById('challenge-kills');
        if (killsProgress && this.data.challenges.kills) {
            const c = this.data.challenges.kills;
            killsProgress.textContent = c.completed ? '✓' : `${c.current}/${c.target}`;
            killsItem?.classList.toggle('completed', c.completed);
        }
        
        // Update wins challenge
        const winsProgress = document.getElementById('challenge-wins-progress');
        const winsItem = document.getElementById('challenge-wins');
        if (winsProgress && this.data.challenges.wins) {
            const c = this.data.challenges.wins;
            winsProgress.textContent = c.completed ? '✓' : `${c.current}/${c.target}`;
            winsItem?.classList.toggle('completed', c.completed);
        }
    }
    
    // ==================== DATA GETTERS ====================
    
    getLevel() {
        return this.data?.level || 1;
    }
    
    getCredits() {
        return this.data?.credits || 0;
    }
    
    addCredits(amount) {
        if (!this.data) return;
        this.data.credits += amount;
        this.save();
    }
    
    spendCredits(amount) {
        if (!this.data || this.data.credits < amount) return false;
        this.data.credits -= amount;
        this.save();
        return true;
    }
    
    getStats() {
        return {
            level: this.data?.level || 1,
            experience: this.data?.experience || 0,
            kills: this.data?.totalKills || 0,
            deaths: this.data?.totalDeaths || 0,
            wins: this.data?.totalWins || 0,
            matches: this.data?.totalMatches || 0,
            kdRatio: this.data?.totalDeaths > 0 
                ? (this.data.totalKills / this.data.totalDeaths).toFixed(2) 
                : this.data?.totalKills || 0
        };
    }
    
    // Migrate guest data to account after login
    async migrateGuestData() {
        const guestData = localStorage.getItem('dualedge_guest_progress');
        if (!guestData || !this.app.auth?.isLoggedIn()) return;
        
        try {
            const guest = JSON.parse(guestData);
            
            // Merge with server data (keep higher values)
            if (guest.totalKills > 0 || guest.totalWins > 0) {
                await fetch('/api/auth/merge-guest-stats', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...this.app.auth?.getAuthHeaders()
                    },
                    body: JSON.stringify({
                        kills: guest.totalKills,
                        deaths: guest.totalDeaths,
                        wins: guest.totalWins,
                        matches: guest.totalMatches,
                        experience: guest.experience
                    })
                });
                
                // Clear guest data after migration
                localStorage.removeItem('dualedge_guest_progress');
                
                // Reload from server
                await this.loadFromServer();
                
                if (this.app.ui) {
                    this.app.ui.showNotification('Guest progress merged with your account!', 'success');
                }
            }
        } catch (error) {
            console.error('Failed to migrate guest data:', error);
        }
    }
}

