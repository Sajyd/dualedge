// DUALEDGE - UI Manager
// Handles all UI screens, shop, ability selection

import { LobbyScene } from './LobbyScene.js';
import { PartySystem } from './PartySystem.js';

export class UIManager {
    constructor(app) {
        this.app = app;
        this.currentScreen = 'loading';
        this.screens = ['loading', 'menu', 'ability', 'shop', 'options', 'lobby', 'game', 'gameover', 'queue'];
        
        // Loadout selection state
        this.selectedAbilities = [null, null];
        this.selectedWeapon = 'pistol'; // Default weapon
        this.selectedCharacterSkin = 'default'; // Default character skin
        this.selectedGunSkin = 'gun_default'; // Default gun skin
        this.currentSlot = 0;
        
        // Death screen loadout state
        this.deathSelectedAbilities = [null, null];
        this.deathCurrentSlot = 0;
        
        // Shop state
        this.currentShopTab = 'abilities';
        
        // Options state
        this.currentOptionsTab = 'keybindings';
        this.keybindingSystem = null;
        this.pendingKeybindAction = null;
        
        // Lobby scene for 3D character display
        this.lobbyScene = null;
        
        // Party system
        this.partySystem = null;
        
        // Game mode selection
        this.selectedGameMode = 'ffa'; // Default game mode
        this.gameModes = {
            ffa: { name: 'Free For All', icon: '⚔️', desc: 'Every player for themselves' },
            tdm: { name: 'Team Deathmatch', icon: '👥', desc: 'Two teams battle for kills' },
            ctf: { name: 'Capture The Flag', icon: '🚩', desc: 'Steal the enemy flag' },
            koth: { name: 'King of the Hill', icon: '👑', desc: 'Control the hill to win' },
            random: { name: 'Random Mode', icon: '🎲', desc: 'Random game mode' }
        };
        
        // Player rank
        this.playerRank = { elo: 1000, tier: 'Silver', icon: '🥈' };
        
        // Queue state
        this.queueTimer = null;
        this.queueStartTime = null;
        
        this.setupEventListeners();
    }
    
    setupEventListeners() {
        // Wait for DOM
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.bindEvents());
        } else {
            this.bindEvents();
        }
    }
    
    bindEvents() {
        // Menu buttons
        this.bindClick('btn-play', () => this.onPlayClick());
        this.bindClick('btn-cancel-queue', () => this.cancelQueue());
        this.bindClick('btn-shop', () => this.showScreen('shop'));
        this.bindClick('btn-loadout', () => this.showScreen('ability'));
        this.bindClick('btn-options', () => this.showScreen('options'));
        
        // Account & Leaderboard
        this.bindClick('btn-account', () => this.showAuthModal());
        this.bindClick('btn-leaderboard', () => this.showLeaderboardModal());
        this.bindClick('auth-modal-close', () => this.hideAuthModal());
        this.bindClick('leaderboard-modal-close', () => this.hideLeaderboardModal());
        this.bindClick('tab-login', () => this.showAuthTab('login'));
        this.bindClick('tab-register', () => this.showAuthTab('register'));
        this.bindClick('btn-play-guest', () => this.playAsGuest());
        
        // Auth form submissions
        this.setupAuthForms();
        this.setupLeaderboardTabs();
        this.setupProgressionListeners();
        
        // Ability screen
        this.bindClick('btn-back-ability', () => this.showScreen('menu'));
        this.bindClick('btn-confirm-abilities', () => this.onConfirmAbilities());
        
        // Shop
        this.bindClick('btn-back-shop', () => this.showScreen('menu'));
        this.setupShopTabs();
        
        // Options
        this.bindClick('btn-back-options', () => this.showScreen('menu'));
        this.bindClick('btn-reset-keybindings', () => this.resetKeybindings());
        this.setupOptionsTabs();
        
        // Lobby
        this.bindClick('btn-leave-room', () => this.app.leaveRoom());
        this.bindClick('btn-ready', () => this.app.toggleReady());
        
        // Game
        this.bindClick('btn-resume', () => this.app.game?.togglePause());
        this.bindClick('btn-quit', () => this.app.quitGame());
        
        // Game Over
        this.bindClick('btn-continue', () => this.showScreen('menu'));
        
        // Slot selection
        document.querySelectorAll('.selected-slot').forEach(slot => {
            slot.addEventListener('click', () => {
                this.currentSlot = parseInt(slot.dataset.slot) - 1;
                document.querySelectorAll('.selected-slot').forEach(s => s.classList.remove('active'));
                slot.classList.add('active');
            });
        });
        
        // --- New Lobby/Party Event Listeners ---
        
        // Party system events
        this.bindClick('btn-copy-code', () => this.copyPartyCode());
        this.bindClick('btn-join-party', () => this.showJoinPartyModal());
        this.bindClick('btn-cancel-join', () => this.hideJoinPartyModal());
        this.bindClick('btn-confirm-join', () => this.joinPartyFromModal());
        this.bindClick('btn-leave-party', () => this.app.party?.leaveParty());
        
        // Browse games modal
        this.bindClick('btn-browse-games', () => this.showBrowseGamesModal());
        this.bindClick('browse-games-modal-close', () => this.hideBrowseGamesModal());
        this.bindClick('btn-refresh-games', () => this.refreshActiveGames());
        
        // Close browse games modal on overlay click
        const browseGamesModal = document.getElementById('browse-games-modal');
        if (browseGamesModal) {
            browseGamesModal.addEventListener('click', (e) => {
                if (e.target === browseGamesModal) this.hideBrowseGamesModal();
            });
        }
        
        // Game mode selection
        this.setupGameModeCards();
        
        // Party slot clicks
        document.querySelectorAll('.party-slot').forEach(slot => {
            slot.addEventListener('click', () => {
                if (!slot.classList.contains('filled')) {
                    this.onPartySlotClick(parseInt(slot.dataset.slot));
                }
            });
        });
        
        // Listen for party updates
        document.addEventListener('partyUpdated', (e) => this.onPartyUpdated(e.detail));
        
        // Load saved loadout from localStorage
        this.loadSavedLoadout();
        
        // Note: Player name display will be initialized in main.js init() after auth is ready
    }
    
    bindClick(id, handler) {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('click', handler);
        }
    }
    
    setupGameModeCards() {
        const header = document.getElementById('mode-selector-header');
        const selector = document.getElementById('game-mode-selector');
        
        if (header && selector) {
            header.addEventListener('click', (e) => {
                e.stopPropagation(); // Prevent document listener from immediately closing it
                selector.classList.toggle('open');
            });
        }

        // Close when clicking outside
        document.addEventListener('click', (e) => {
            if (selector && selector.classList.contains('open') && !selector.contains(e.target)) {
                selector.classList.remove('open');
            }
        });
    }
    
    showScreen(screenName) {
        if (!this.screens.includes(screenName)) {
            console.error(`Unknown screen: ${screenName}`);
            return;
        }
        
        // Exit pointer lock when showing any UI screen (not the game screen)
        if (screenName !== 'game' && document.pointerLockElement) {
            document.exitPointerLock();
        }
        
        // Hide all screens
        this.screens.forEach(name => {
            const screen = document.getElementById(`${name}-screen`);
            if (screen) {
                screen.classList.remove('active');
            }
        });
        
        // Show requested screen
        const screen = document.getElementById(`${screenName}-screen`);
        if (screen) {
            screen.classList.add('active');
            this.currentScreen = screenName;
        }
        
        // Screen-specific setup
        if (screenName === 'ability') {
            this.populateLoadoutWeaponGrid();
            this.populateAbilityGrid();
            this.populateCharacterSkinsGrid();
            this.populateGunSkinsGrid();
        } else if (screenName === 'shop') {
            this.populateShop();
        } else if (screenName === 'options') {
            this.initializeOptionsScreen();
        } else if (screenName === 'menu') {
            this.updateMenuCredits();
            this.initializeLobbyScreen();
        } else if (screenName === 'game') {
            // Stop lobby scene when entering game
            if (this.lobbyScene) {
                this.lobbyScene.stop();
            }
        }
        
        // Start/stop lobby scene based on screen
        if (screenName !== 'menu' && this.lobbyScene) {
            this.lobbyScene.stop();
        }
        
        console.log(`📺 Screen: ${screenName}`);
    }
    
    // ==================== MENU ====================
    
    onPlayClick() {
        // Player name is now set automatically (either from auth or guest generation)
        // No need for manual input validation - just ensure we have a name
        if (!this.app.playerName) {
            this.updatePlayerNameDisplay(); // This will generate a guest name if needed
        }
        
        // Check if in a party with others (not leader)
        if (this.app.party?.hasParty() && !this.app.party.isLeader) {
            // Party member - toggle ready status
            this.app.party.toggleReady();
            return;
        }
        
        // Check if abilities are selected, if not use defaults
        if (!this.app.selectedAbilities || this.app.selectedAbilities.filter(a => a).length < 2) {
            // Use default abilities
            this.app.selectedAbilities = ['doubleJump', 'dash'];
        }
        
        // Leader or solo - Start matchmaking
        this.app.startMatchmaking();
    }
    
    updateMenuCredits() {
        // Update both currency displays
        this.updateCurrencyDisplays();
        
        // Also update legacy credits display if it exists
        const el = document.getElementById('menu-credits');
        if (el) el.textContent = this.getCoins().toLocaleString();
    }
    
    // ==================== LOBBY SCREEN ====================
    
    initializeLobbyScreen() {
        // Initialize lobby 3D scene
        if (!this.lobbyScene) {
            const canvas = document.getElementById('lobby-canvas');
            if (canvas) {
                this.lobbyScene = new LobbyScene(canvas);
            }
        }
        
        // Start the lobby scene
        if (this.lobbyScene) {
            this.lobbyScene.start();
        }
        
        // Use the party system from app (already initialized)
        this.partySystem = this.app.party;
        
        // Create a party automatically so the player has a code to share
        if (this.partySystem && !this.partySystem.partyCode) {
            // Wait a bit for socket to be fully ready
            setTimeout(() => {
                if (!this.partySystem.partyCode) {
                    this.partySystem.createParty();
                }
            }, 500);
        }
        
        // Update UI with current party state
        this.updatePartyUI();
        this.populateGameModes();
        this.updateGameModeUI();
        this.updateCurrencyDisplays();
    }
    
    // ==================== PARTY SYSTEM ====================
    
    onPartyUpdated(partyInfo) {
        this.updatePartyUI();
        
        // Update lobby scene with party members
        if (this.lobbyScene && partyInfo.members) {
            this.lobbyScene.updatePartyDisplay(partyInfo.members);
        }
    }
    
    updatePartyUI() {
        if (!this.partySystem) {
            this.partySystem = this.app.party;
        }
        if (!this.partySystem) return;
        
        const partyInfo = this.partySystem.getPartyInfo();
        const socket = this.app.network?.socket;
        const mySocketId = socket?.id;
        const isSolo = partyInfo.members.length < 2;
        
        // Update party code display
        const codeEl = document.getElementById('party-code');
        if (codeEl) {
            codeEl.textContent = partyInfo.partyCode || '------';
        }
        
        // Filter out local player from slots display
        const otherMembers = partyInfo.members.filter(m => m.id !== mySocketId);
        
        // Update party slots
        for (let i = 0; i < 4; i++) {
            const slot = document.getElementById(`party-slot-${i + 1}`);
            if (!slot) continue;
            
            // Fill slots with other members sequentially
            const member = isSolo ? null : otherMembers[i];
            const slotContent = slot.querySelector('.slot-content');
            const slotLabel = slot.querySelector('.slot-label');
            
            if (member) {
                // Slot is filled by another member
                const isLeader = member.isLeader;
                slot.classList.add('filled');
                slot.classList.remove('is-me'); // Never "me" in these slots now
                slot.classList.toggle('is-leader', isLeader);
                
                if (slotContent) {
                    const statusText = isLeader ? '👑 LEADER' : (member.ready ? '✓ READY' : 'NOT READY');
                    const statusClass = (member.ready || isLeader) ? 'ready' : '';
                    
                    slotContent.innerHTML = `
                        <div class="slot-member-info">
                            <span class="slot-member-name">${this.escapeHtml(member.name)}</span>
                            <span class="slot-member-status ${statusClass}">${statusText}</span>
                        </div>
                        ${partyInfo.isLeader ? `<button class="kick-btn" onclick="app.party.kickPlayer('${member.id}')">✕</button>` : ''}
                    `;
                }
                if (slotLabel) {
                    slotLabel.textContent = isLeader ? '👑 HOST' : 'MEMBER';
                }
            } else {
                // Slot is empty
                slot.classList.remove('filled', 'is-me', 'is-leader');
                if (slotContent) {
                    slotContent.innerHTML = '<span class="slot-icon">+</span>';
                }
                if (slotLabel) {
                    slotLabel.textContent = 'INVITE';
                }
            }
        }
        
        // Update player status display (only for parties)
        const localMember = partyInfo.members.find(m => m.id === mySocketId);
        const statusEl = document.getElementById('player-status');
        if (statusEl) {
            if (isSolo || !localMember) {
                statusEl.classList.add('hidden');
            } else {
                statusEl.classList.remove('hidden');
                if (localMember.isLeader) {
                    statusEl.textContent = '👑 HOST';
                    statusEl.classList.add('ready');
                } else {
                    statusEl.textContent = localMember.ready ? '✓ READY' : 'NOT READY';
            statusEl.classList.toggle('ready', localMember.ready);
                }
            }
        }
        
        // Update play button based on leader status
        const playBtn = document.getElementById('btn-play');
        const leavePartyBtn = document.getElementById('btn-leave-party');
        const modeSelector = document.getElementById('game-mode-selector');
        const playContent = playBtn?.querySelector('.matchmaking-content');
        
        // Show/hide leave party button (only if in a party with others)
        if (partyInfo.members.length > 1) {
            leavePartyBtn?.classList.remove('hidden');
        } else {
            leavePartyBtn?.classList.add('hidden');
        }

        // Show/hide mode selector (only host can see it if in a party)
        if (partyInfo.members.length > 1 && !partyInfo.isLeader) {
            modeSelector?.classList.add('hidden');
        } else {
            modeSelector?.classList.remove('hidden');
        }
        
        if (partyInfo.members.length > 1) {
            // In a party with others
            if (partyInfo.isLeader) {
                // Leader - show PLAY! but only enable if all ready
                if (playContent) playContent.innerHTML = '🎮 PLAY!';
                playBtn?.classList.remove('is-member');
                
                const notAllReady = !partyInfo.allReady;
                playBtn?.classList.toggle('disabled', notAllReady);
                
                if (notAllReady) {
                    playBtn?.setAttribute('title', 'Waiting for all party members to ready up');
                } else {
                    playBtn?.removeAttribute('title');
                }
            } else {
                // Member - show Ready button
                if (playContent) {
                    playContent.innerHTML = localMember?.ready ? '✓ READY' : 'READY UP';
                }
                playBtn?.classList.add('is-member');
                playBtn?.classList.remove('disabled');
                playBtn?.setAttribute('title', 'Toggle ready status');
            }
        } else {
            // Solo - normal play button
            if (playContent) playContent.innerHTML = '🎮 PLAY!';
            playBtn?.classList.remove('is-member', 'disabled');
            playBtn?.removeAttribute('title');
        }
        
        // Update party status indicator
        this.updatePartyStatusIndicator(partyInfo);
    }
    
    updatePartyStatusIndicator(partyInfo) {
        let indicator = document.getElementById('party-status-indicator');
        
        if (partyInfo.status === 'queuing') {
            if (!indicator) {
                indicator = document.createElement('div');
                indicator.id = 'party-status-indicator';
                indicator.className = 'party-status-indicator';
                document.querySelector('.lobby-content')?.appendChild(indicator);
            }
            indicator.innerHTML = '🔍 Finding match...';
            indicator.classList.add('queuing');
        } else if (indicator) {
            indicator.remove();
        }
    }
    
    onPartySlotClick(slot) {
        // For now, show notification about invite functionality
        this.showNotification('Invite friends by sharing your party code!', 'info');
        
        // Copy party code to clipboard
        this.copyPartyCode();
    }
    
    copyPartyCode() {
        if (!this.partySystem) {
            this.partySystem = this.app.party;
        }
        if (!this.partySystem) return;
        
        // Create party if none exists
        if (!this.partySystem.partyCode) {
            this.partySystem.createParty();
            // Wait for party to be created then copy
            setTimeout(() => this.copyPartyCode(), 500);
            return;
        }
        
        const code = this.partySystem.partyCode;
        if (code) {
            navigator.clipboard.writeText(code).then(() => {
                this.showNotification('Party code copied to clipboard!', 'success');
            }).catch(() => {
                this.showNotification(`Party code: ${code}`, 'info');
            });
        }
    }
    
    showJoinPartyModal() {
        const modal = document.getElementById('party-join-modal');
        const input = document.getElementById('party-code-input');
        
        if (modal) {
            modal.classList.add('active');
            if (input) {
                input.value = '';
                input.focus();
            }
        }
    }
    
    hideJoinPartyModal() {
        const modal = document.getElementById('party-join-modal');
        if (modal) {
            modal.classList.remove('active');
        }
    }
    
    async joinPartyFromModal() {
        const input = document.getElementById('party-code-input');
        if (!this.partySystem) {
            this.partySystem = this.app.party;
        }
        if (!input || !this.partySystem) return;
        
        const code = input.value.trim().toUpperCase();
        if (code.length !== 6) {
            this.showNotification('Please enter a valid 6-character party code', 'warning');
            return;
        }
        
        try {
            // The joinParty will trigger partyJoined event which updates the UI
            this.partySystem.joinParty(code);
            this.hideJoinPartyModal();
            // UI will be updated when partyJoined/partyUpdate events are received
        } catch (error) {
            this.showNotification(error.message || 'Failed to join party', 'error');
        }
    }
    
    // ==================== BROWSE GAMES MODAL ====================
    
    showBrowseGamesModal() {
        const modal = document.getElementById('browse-games-modal');
        if (modal) {
            modal.classList.remove('hidden');
            // Request the list of active games
            this.refreshActiveGames();
        }
    }
    
    hideBrowseGamesModal() {
        const modal = document.getElementById('browse-games-modal');
        if (modal) {
            modal.classList.add('hidden');
        }
    }
    
    refreshActiveGames() {
        const listEl = document.getElementById('browse-games-list');
        if (listEl) {
            listEl.innerHTML = '<div class="browse-games-loading">Loading active games...</div>';
        }
        
        // Request games from server
        if (this.app.network) {
            this.app.network.getActiveGames();
        }
    }
    
    updateActiveGamesList(games) {
        const listEl = document.getElementById('browse-games-list');
        if (!listEl) return;
        
        if (!games || games.length === 0) {
            listEl.innerHTML = `
                <div class="browse-games-empty">
                    <span class="empty-icon">🎮</span>
                    <span class="empty-text">No active games with free slots</span>
                    <span class="empty-hint">Start a new match using the PLAY button</span>
                </div>
            `;
            return;
        }
        
        listEl.innerHTML = games.map(game => `
            <div class="browse-game-item" data-room-id="${game.roomId}">
                <div class="game-info">
                    <div class="game-mode">
                        <span class="game-mode-icon">${game.gameModeIcon}</span>
                        <span class="game-mode-name">${game.gameModeName}</span>
                    </div>
                    <div class="game-map">
                        <span class="map-label">Map:</span>
                        <span class="map-name">${game.mapName}</span>
                    </div>
                </div>
                <div class="game-status">
                    <div class="game-players">
                        <span class="players-count">${game.currentPlayers}/${game.maxPlayers}</span>
                        <span class="players-label">Players</span>
                    </div>
                    <div class="game-slots">
                        <span class="slots-count">${game.freeSlots}</span>
                        <span class="slots-label">Slots Free</span>
                    </div>
                    <span class="game-status-badge ${game.status}">${game.status === 'playing' ? 'IN PROGRESS' : game.status.toUpperCase()}</span>
                </div>
                <button class="btn btn-primary btn-join-game">JOIN</button>
            </div>
        `).join('');
        
        // Add click handlers for join buttons
        listEl.querySelectorAll('.browse-game-item').forEach(item => {
            const joinBtn = item.querySelector('.btn-join-game');
            const roomId = item.dataset.roomId;
            
            if (joinBtn && roomId) {
                joinBtn.addEventListener('click', () => this.joinActiveGame(roomId));
            }
        });
    }
    
    joinActiveGame(roomId) {
        if (this.app.network) {
            this.hideBrowseGamesModal();
            this.showNotification('Joining game...', 'info');
            this.app.network.joinActiveGame(roomId);
        }
    }
    
    // ==================== GAME MODE SELECTION ====================
    
    cycleGameMode() {
        const modeKeys = Object.keys(this.gameModes);
        const currentIndex = modeKeys.indexOf(this.selectedGameMode);
        const nextIndex = (currentIndex + 1) % modeKeys.length;
        this.selectedGameMode = modeKeys[nextIndex];
        this.updateGameModeUI();
    }
    
    selectGameMode(mode) {
        if (this.gameModes[mode]) {
            this.selectedGameMode = mode;
            this.updateGameModeUI();
            
            // Close the selector
            const selector = document.getElementById('game-mode-selector');
            if (selector) {
                selector.classList.remove('open');
            }

            // Update the app's selected game mode
            if (this.app) {
                this.app.selectedGameMode = mode;
            }
        }
    }
    
    updateGameModeUI() {
        const mode = this.gameModes[this.selectedGameMode];
        if (!mode) return;
        
        // Update accordion header
        const currentModeIcon = document.querySelector('.current-mode-display .mode-icon');
        const currentModeName = document.querySelector('.current-mode-display .mode-name');
        
        if (currentModeIcon) currentModeIcon.textContent = mode.icon;
        if (currentModeName) currentModeName.textContent = mode.name;
        
        // Update queue screen/other UI that might use .mode-name
        const legacyModeName = document.querySelector('.mode-name:not(.current-mode-display .mode-name)');
        const legacyModeIcon = document.querySelector('.mode-icon:not(.current-mode-display .mode-icon)');
        const legacyModeDesc = document.querySelector('.mode-desc');
        
        if (legacyModeName) legacyModeName.textContent = mode.name;
        if (legacyModeIcon) legacyModeIcon.textContent = mode.icon;
        if (legacyModeDesc) legacyModeDesc.textContent = mode.desc;
        
        // Update mode cards if they exist
        document.querySelectorAll('.game-mode-card').forEach(card => {
            card.classList.toggle('selected', card.dataset.mode === this.selectedGameMode);
        });
    }
    
    populateGameModes() {
        const container = document.getElementById('game-mode-grid');
        if (!container) return;
        
        container.innerHTML = Object.entries(this.gameModes).map(([id, mode]) => `
            <div class="game-mode-card ${id === this.selectedGameMode ? 'selected' : ''}" data-mode="${id}">
                <span class="mode-card-icon">${mode.icon}</span>
                <div class="mode-card-info">
                    <span class="mode-card-name">${mode.name}</span>
                    <span class="mode-card-desc">${mode.desc}</span>
                </div>
            </div>
        `).join('');
        
        // Add click handlers
        container.querySelectorAll('.game-mode-card').forEach(card => {
            card.addEventListener('click', (e) => {
                e.stopPropagation(); // Prevent header click from triggering
                this.selectGameMode(card.dataset.mode);
            });
        });
    }
    
    // ==================== MATCHMAKING QUEUE (Non-blocking) ====================
    
    showQueueScreen(data) {
        // Non-blocking: Just update the play button to show searching state
        this.isInQueue = true;
        this.queueStartTime = Date.now();
        
        const playBtn = document.getElementById('btn-play');
        const cancelBtn = document.getElementById('btn-cancel-queue');
        const queueTimer = document.getElementById('queue-timer');
        const matchmakingText = document.getElementById('matchmaking-text');
        const matchmakingIcon = document.getElementById('matchmaking-icon');
        const matchmakingSpinner = document.getElementById('matchmaking-spinner');
        
        // Update play button to searching state
        if (playBtn) {
            playBtn.classList.add('searching');
        }
        
        // Show spinner, hide icon and text
        if (matchmakingIcon) matchmakingIcon.style.display = 'none';
        if (matchmakingText) matchmakingText.textContent = 'SEARCHING...';
        if (matchmakingSpinner) matchmakingSpinner.classList.remove('hidden');
        
        // Show cancel button and timer
        if (cancelBtn) cancelBtn.classList.remove('hidden');
        if (queueTimer) queueTimer.classList.remove('hidden');
        
        // Start the queue timer
        this.startQueueTimer();
        
        // Show notification
        const mode = this.gameModes[data?.gameMode] || this.gameModes[this.app.selectedGameMode];
        this.showNotification(`Searching for ${mode?.name || 'match'}...`, 'info');
    }
    
    updateQueueInfo(data) {
        // Update queue status display if needed
        if (data.estimatedWait) {
            const queueLabel = document.querySelector('.queue-label');
            if (queueLabel) queueLabel.textContent = `~${data.estimatedWait}s wait`;
        }
    }
    
    updateQueueStatus(data) {
        if (!data.inQueue) {
            this.hideQueueScreen();
            return;
        }
        this.updateQueueInfo(data);
    }
    
    updateQueueStats(stats) {
        console.log('Queue stats:', stats);
    }
    
    startQueueTimer() {
        if (this.queueTimer) {
            clearInterval(this.queueTimer);
        }
        
        const timeEl = document.getElementById('queue-time');
        
        this.queueTimer = setInterval(() => {
            if (!this.queueStartTime) return;
            
            const elapsed = Math.floor((Date.now() - this.queueStartTime) / 1000);
            const minutes = Math.floor(elapsed / 60);
            const seconds = elapsed % 60;
            
            if (timeEl) {
                timeEl.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;
            }
        }, 1000);
    }
    
    hideQueueScreen(reason) {
        if (this.queueTimer) {
            clearInterval(this.queueTimer);
            this.queueTimer = null;
        }
        this.queueStartTime = null;
        this.isInQueue = false;
        
        const playBtn = document.getElementById('btn-play');
        const cancelBtn = document.getElementById('btn-cancel-queue');
        const queueTimer = document.getElementById('queue-timer');
        const matchmakingText = document.getElementById('matchmaking-text');
        const matchmakingIcon = document.getElementById('matchmaking-icon');
        const matchmakingSpinner = document.getElementById('matchmaking-spinner');
        
        // Reset play button
        if (playBtn) {
            playBtn.classList.remove('searching');
        }
        
        // Reset content
        if (matchmakingIcon) matchmakingIcon.style.display = '';
        if (matchmakingText) matchmakingText.textContent = 'PLAY!';
        if (matchmakingSpinner) matchmakingSpinner.classList.add('hidden');
        
        // Hide cancel button and timer
        if (cancelBtn) cancelBtn.classList.add('hidden');
        if (queueTimer) queueTimer.classList.add('hidden');
        
        // Reset timer display
        const timeEl = document.getElementById('queue-time');
        if (timeEl) timeEl.textContent = '0:00';
        
        if (reason) {
            this.showNotification(reason, 'info');
        }
    }
    
    cancelQueue() {
        if (this.app.network) {
            this.app.network.leaveQueue();
        }
        this.hideQueueScreen('Matchmaking cancelled');
    }
    
    // ==================== AUTH MODAL ====================
    
    // Guest name prefixes matching game theme
    guestNamePrefixes = ['dualedge', 'edge', 'dual', 'guest', 'player'];
    defaultGuestAvatar = '🎮';
    
    generateGuestName() {
        const prefix = this.guestNamePrefixes[Math.floor(Math.random() * this.guestNamePrefixes.length)];
        // Generate a random 8-digit number for uniqueness
        const number = Math.floor(10000000 + Math.random() * 90000000);
        return `${prefix}_${number}`;
    }
    
    setupAuthForms() {
        const loginForm = document.getElementById('login-form');
        const registerForm = document.getElementById('register-form');
        
        if (loginForm) {
            loginForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.handleLogin();
            });
        }
        
        if (registerForm) {
            registerForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                await this.handleRegister();
            });
        }
        
        // Profile management buttons
        this.bindClick('btn-save-profile', () => this.handleSaveProfile());
        this.bindClick('btn-logout', () => this.handleLogout());
        
        // Avatar picker
        const avatarPicker = document.getElementById('avatar-picker');
        if (avatarPicker) {
            avatarPicker.querySelectorAll('.avatar-option').forEach(option => {
                option.addEventListener('click', () => {
                    this.selectAvatar(option.dataset.avatar);
                });
            });
        }
        
        // Close modal on overlay click
        const authModal = document.getElementById('auth-modal');
        if (authModal) {
            authModal.addEventListener('click', (e) => {
                if (e.target === authModal) this.hideAuthModal();
            });
        }
    }
    
    showAuthModal() {
        const modal = document.getElementById('auth-modal');
        if (modal) {
            modal.classList.remove('hidden');
            // If logged in, show profile instead
            if (this.app.auth?.isLoggedIn()) {
                this.showProfileView();
            } else {
                this.showAuthTab('login');
            }
        }
    }
    
    hideAuthModal() {
        const modal = document.getElementById('auth-modal');
        if (modal) {
            modal.classList.add('hidden');
        }
        // Clear errors
        this.hideAuthError('login');
        this.hideAuthError('register');
        this.hideAuthError('profile');
        this.hideAuthSuccess('profile');
    }
    
    showAuthTab(tab) {
        const loginForm = document.getElementById('login-form');
        const registerForm = document.getElementById('register-form');
        const profileForm = document.getElementById('profile-form');
        const loginTab = document.getElementById('tab-login');
        const registerTab = document.getElementById('tab-register');
        const authTabs = document.getElementById('auth-tabs');
        const authFooter = document.getElementById('auth-footer');
        const title = document.getElementById('auth-modal-title');
        
        // Show tabs and footer for login/register views
        authTabs?.classList.remove('hidden');
        authFooter?.classList.remove('hidden');
        profileForm?.classList.add('hidden');
        
        if (tab === 'login') {
            loginForm?.classList.remove('hidden');
            registerForm?.classList.add('hidden');
            loginTab?.classList.add('active');
            registerTab?.classList.remove('active');
            if (title) title.textContent = 'LOGIN';
        } else {
            loginForm?.classList.add('hidden');
            registerForm?.classList.remove('hidden');
            loginTab?.classList.remove('active');
            registerTab?.classList.add('active');
            if (title) title.textContent = 'CREATE ACCOUNT';
        }
    }
    
    async handleLogin() {
        const username = document.getElementById('login-username')?.value;
        const password = document.getElementById('login-password')?.value;
        
        if (!username || !password) {
            this.showAuthError('login', 'Please fill in all fields');
            return;
        }
        
        const result = await this.app.auth?.login(username, password);
        
        if (result?.success) {
            this.hideAuthModal();
            this.updateAccountUI();
            this.updatePlayerNameDisplay();
            this.showNotification(`Welcome back, ${result.user.displayName || result.user.username}!`, 'success');
        } else {
            this.showAuthError('login', result?.error || 'Login failed');
        }
    }
    
    async handleRegister() {
        const username = document.getElementById('register-username')?.value;
        const email = document.getElementById('register-email')?.value;
        const password = document.getElementById('register-password')?.value;
        
        if (!username || !email || !password) {
            this.showAuthError('register', 'Please fill in all fields');
            return;
        }
        
        const result = await this.app.auth?.register(username, email, password);
        
        if (result?.success) {
            this.hideAuthModal();
            this.updateAccountUI();
            this.updatePlayerNameDisplay();
            this.showNotification(`Account created! Welcome, ${result.user.username}!`, 'success');
        } else {
            this.showAuthError('register', result?.error || 'Registration failed');
        }
    }
    
    playAsGuest() {
        this.hideAuthModal();
        // Generate and set guest name
        const guestName = this.generateGuestName();
        const nameDisplay = document.getElementById('player-name');
        if (nameDisplay) {
            nameDisplay.textContent = guestName;
        }
        this.app.playerName = guestName;
        localStorage.setItem('dualedge_guest_name', guestName);
        
        // Set default guest avatar
        const avatar = document.getElementById('account-avatar');
        if (avatar) avatar.textContent = this.defaultGuestAvatar;
        
        this.showNotification('Playing as guest - progress saved locally', 'info');
    }
    
    async handleSaveProfile() {
        const displayName = document.getElementById('profile-displayname')?.value?.trim();
        const currentPassword = document.getElementById('profile-current-password')?.value;
        const newPassword = document.getElementById('profile-new-password')?.value;
        
        // Collect avatar
        const avatarDisplay = document.getElementById('profile-avatar-display');
        const avatar = avatarDisplay?.textContent || '👤';
        
        this.hideAuthError('profile');
        this.hideAuthSuccess('profile');
        
        // Validate: if changing password, both fields required
        if ((currentPassword || newPassword) && (!currentPassword || !newPassword)) {
            this.showAuthError('profile', 'Both current and new password required to change password');
            return;
        }
        
        if (newPassword && newPassword.length < 6) {
            this.showAuthError('profile', 'New password must be at least 6 characters');
            return;
        }
        
        try {
            const result = await this.app.auth?.updateProfile({
                displayName,
                avatar,
                currentPassword,
                newPassword
            });
            
            if (result?.success) {
                this.showAuthSuccess('profile', 'Profile updated successfully!');
                this.updateAccountUI();
                this.updatePlayerNameDisplay();
                // Clear password fields
                document.getElementById('profile-current-password').value = '';
                document.getElementById('profile-new-password').value = '';
            } else {
                this.showAuthError('profile', result?.error || 'Failed to update profile');
            }
        } catch (error) {
            this.showAuthError('profile', 'Failed to update profile');
        }
    }
    
    async handleLogout() {
        await this.app.auth?.logout();
        this.hideAuthModal();
        this.updateAccountUI();
        
        // Generate new guest name
        const guestName = this.generateGuestName();
        const nameDisplay = document.getElementById('player-name');
        if (nameDisplay) {
            nameDisplay.textContent = guestName;
        }
        this.app.playerName = guestName;
        localStorage.setItem('dualedge_guest_name', guestName);
        localStorage.removeItem('dualedge_name');
        
        this.showNotification('You have been logged out', 'info');
    }
    
    selectAvatar(avatar) {
        const avatarDisplay = document.getElementById('profile-avatar-display');
        if (avatarDisplay) {
            avatarDisplay.textContent = avatar;
        }
        // Highlight selected avatar
        const avatarPicker = document.getElementById('avatar-picker');
        if (avatarPicker) {
            avatarPicker.querySelectorAll('.avatar-option').forEach(option => {
                option.classList.toggle('selected', option.dataset.avatar === avatar);
            });
        }
    }
    
    showAuthError(form, message) {
        const errorEl = document.getElementById(`${form}-error`);
        if (errorEl) {
            errorEl.textContent = message;
            errorEl.classList.remove('hidden');
        }
    }
    
    hideAuthError(form) {
        const errorEl = document.getElementById(`${form}-error`);
        if (errorEl) {
            errorEl.classList.add('hidden');
        }
    }
    
    showAuthSuccess(form, message) {
        const successEl = document.getElementById(`${form}-success`);
        if (successEl) {
            successEl.textContent = message;
            successEl.classList.remove('hidden');
        }
    }
    
    hideAuthSuccess(form) {
        const successEl = document.getElementById(`${form}-success`);
        if (successEl) {
            successEl.classList.add('hidden');
        }
    }
    
    updateAccountUI() {
        const btn = document.getElementById('btn-account');
        const avatar = document.getElementById('account-avatar');
        const name = document.getElementById('account-name');
        
        if (this.app.auth?.isLoggedIn()) {
            btn?.classList.add('logged-in');
            const userAvatar = this.app.auth.user?.avatar || '✓';
            if (avatar) avatar.textContent = userAvatar;
            if (name) name.textContent = this.app.auth.getDisplayName();
        } else {
            btn?.classList.remove('logged-in');
            if (avatar) avatar.textContent = this.defaultGuestAvatar;
            if (name) name.textContent = 'Guest';
        }
    }
    
    updatePlayerNameDisplay() {
        const nameDisplay = document.getElementById('player-name');
        if (!nameDisplay) return;
        
        const isLoggedIn = this.app.auth?.isLoggedIn();
        
        if (isLoggedIn) {
            // Logged in: show display name
            const displayName = this.app.auth.getDisplayName();
            nameDisplay.textContent = displayName;
            this.app.playerName = displayName;
        } else {
            // Guest: generate name if not set
            let guestName = localStorage.getItem('dualedge_guest_name');
            if (!guestName) {
                guestName = this.generateGuestName();
                localStorage.setItem('dualedge_guest_name', guestName);
            }
            nameDisplay.textContent = guestName;
            this.app.playerName = guestName;
        }
    }
    
    showProfileView() {
        const title = document.getElementById('auth-modal-title');
        if (title) title.textContent = 'MY ACCOUNT';
        
        // Hide login/register forms and tabs
        const loginForm = document.getElementById('login-form');
        const registerForm = document.getElementById('register-form');
        const profileForm = document.getElementById('profile-form');
        const authTabs = document.getElementById('auth-tabs');
        const authFooter = document.getElementById('auth-footer');
        
        loginForm?.classList.add('hidden');
        registerForm?.classList.add('hidden');
        authTabs?.classList.add('hidden');
        authFooter?.classList.add('hidden');
        profileForm?.classList.remove('hidden');
        
        // Populate profile data
        const user = this.app.auth?.user;
        if (user) {
            const usernameEl = document.getElementById('profile-username');
            const emailEl = document.getElementById('profile-email');
            const displayNameInput = document.getElementById('profile-displayname');
            const avatarDisplay = document.getElementById('profile-avatar-display');
            
            if (usernameEl) usernameEl.textContent = user.username || 'Unknown';
            if (emailEl) emailEl.textContent = user.email || '';
            if (displayNameInput) displayNameInput.value = user.displayName || user.username || '';
            if (avatarDisplay) avatarDisplay.textContent = user.avatar || '👤';
            
            // Highlight current avatar in picker
            const avatarPicker = document.getElementById('avatar-picker');
            if (avatarPicker) {
                avatarPicker.querySelectorAll('.avatar-option').forEach(option => {
                    option.classList.toggle('selected', option.dataset.avatar === (user.avatar || '👤'));
                });
            }
        }
        
        // Clear password fields
        document.getElementById('profile-current-password').value = '';
        document.getElementById('profile-new-password').value = '';
    }
    
    // ==================== LEADERBOARD MODAL ====================
    
    setupLeaderboardTabs() {
        const tabs = document.querySelectorAll('.lb-tab');
        tabs.forEach(tab => {
            tab.addEventListener('click', () => {
                tabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                this.loadLeaderboard(tab.dataset.tab);
            });
        });
        
        // Close modal on overlay click
        const lbModal = document.getElementById('leaderboard-modal');
        if (lbModal) {
            lbModal.addEventListener('click', (e) => {
                if (e.target === lbModal) this.hideLeaderboardModal();
            });
        }
    }
    
    showLeaderboardModal() {
        const modal = document.getElementById('leaderboard-modal');
        if (modal) {
            modal.classList.remove('hidden');
            this.loadLeaderboard('global');
        }
    }
    
    hideLeaderboardModal() {
        const modal = document.getElementById('leaderboard-modal');
        if (modal) {
            modal.classList.add('hidden');
        }
    }
    
    async loadLeaderboard(type = 'global') {
        const listEl = document.getElementById('leaderboard-list');
        if (!listEl) return;
        
        listEl.innerHTML = '<div class="leaderboard-loading">Loading...</div>';
        
        try {
            const data = await this.app.auth?.getLeaderboard(type, 50);
            
            if (!data?.entries || data.entries.length === 0) {
                listEl.innerHTML = '<div class="leaderboard-loading">No players yet. Be the first!</div>';
                return;
            }
            
            listEl.innerHTML = data.entries.map((entry, index) => {
                const rank = entry.rank || index + 1;
                const isYou = this.app.auth?.getUserId() === entry.id;
                const isTop3 = rank <= 3;
                
                return `
                    <div class="lb-entry ${isTop3 ? 'top-3' : ''} ${isYou ? 'you' : ''}">
                        <span class="lb-rank ${rank <= 3 ? `lb-rank-${rank}` : ''}">#${rank}</span>
                        <span class="lb-avatar">${this.getRankTier(entry.rank_points || 1000).icon}</span>
                        <div class="lb-info">
                            <span class="lb-name">${this.escapeHtml(entry.display_name || entry.username)}</span>
                            <span class="lb-tier">${entry.rank_tier?.toUpperCase() || 'BRONZE'}</span>
                        </div>
                        <div class="lb-stats">
                            <span class="lb-points">${entry.rank_points || 1000}</span>
                            <span class="lb-kd">K/D: ${entry.kd_ratio || '0.00'}</span>
                        </div>
                    </div>
                `;
            }).join('');
            
            // Update your rank
            this.updateYourRank();
            
        } catch (error) {
            console.error('Failed to load leaderboard:', error);
            listEl.innerHTML = '<div class="leaderboard-loading">Failed to load leaderboard</div>';
        }
    }
    
    async updateYourRank() {
        const yourRankEl = document.getElementById('your-rank');
        if (!yourRankEl || !this.app.auth?.isLoggedIn()) {
            if (yourRankEl) {
                yourRankEl.querySelector('.your-rank-value').textContent = 'Login to track';
            }
            return;
        }
        
        try {
            const data = await this.app.auth?.getUserRank(this.app.auth.getUserId());
            if (data?.globalRank) {
                yourRankEl.querySelector('.your-rank-value').textContent = `#${data.globalRank}`;
            }
        } catch (error) {
            console.error('Failed to get your rank:', error);
        }
    }
    
    // ==================== MATCH FOUND ====================
    
    showMatchFound(data) {
        // Non-blocking: Just show notification and go directly to game
        this.hideQueueScreen();
        
        const mode = this.gameModes[data.gameMode] || this.gameModes.ffa;
        const mapName = data.mapName || data.mapId || 'Unknown';
        const playerCount = data.players?.length || data.playerCount || '?';
        const isJoiningInProgress = data.inProgress;
        
        // Show a brief notification
        if (isJoiningInProgress) {
            this.showNotification(`Joining match in progress (${playerCount} players)`, 'success');
        } else {
            this.showNotification(`Match found! ${mode.name} on ${mapName}`, 'success');
        }
        
        // Go directly to game - no lobby, no countdown modal
        console.log('🎮 Match found, joining game directly:', data);
        
        // Start the game immediately
        this.app.onMatchFoundJoinGame(data);
    }
    
    getRankTier(elo) {
        const tiers = [
            { name: 'Bronze', minElo: 0, icon: '🥉' },
            { name: 'Silver', minElo: 1000, icon: '🥈' },
            { name: 'Gold', minElo: 1500, icon: '🥇' },
            { name: 'Platinum', minElo: 2000, icon: '💎' },
            { name: 'Diamond', minElo: 2500, icon: '💠' },
            { name: 'Master', minElo: 3000, icon: '👑' },
            { name: 'Champion', minElo: 3500, icon: '🏆' }
        ];
        
        for (let i = tiers.length - 1; i >= 0; i--) {
            if (elo >= tiers[i].minElo) {
                return tiers[i];
            }
        }
        return tiers[0];
    }
    
    updatePlayerRank(data) {
        this.playerRank = data;
        
        // Update rank display in menu
        const rankDisplays = document.querySelectorAll('.player-rank-display');
        rankDisplays.forEach(el => {
            el.innerHTML = `
                <span class="rank-icon">${data.icon}</span>
                <span class="rank-tier">${data.tier}</span>
                <span class="rank-elo">${data.elo} ELO</span>
            `;
        });
    }
    
    // ==================== MODE-SPECIFIC UI ====================
    
    updateScores(scores) {
        // Update team scores for team-based modes
        const spyScoreEl = document.getElementById('spy-score');
        const mercScoreEl = document.getElementById('merc-score');
        
        if (spyScoreEl && scores.spies !== undefined) {
            spyScoreEl.textContent = scores.spies;
        }
        if (mercScoreEl && scores.mercs !== undefined) {
            mercScoreEl.textContent = scores.mercs;
        }
    }
    
    updateHillControl(data) {
        // Update KOTH hill control display
        const hillIndicator = document.getElementById('hill-indicator');
        if (!hillIndicator) return;
        
        if (data.controllingTeam) {
            hillIndicator.className = `hill-indicator ${data.controllingTeam}`;
            hillIndicator.textContent = `${data.controllingTeam.toUpperCase()} CONTROLS`;
        } else {
            hillIndicator.className = 'hill-indicator contested';
            hillIndicator.textContent = 'CONTESTED';
        }
        
        // Update control time bars
        const spyTimeEl = document.getElementById('spy-hill-time');
        const mercTimeEl = document.getElementById('merc-hill-time');
        
        if (spyTimeEl && data.controlTime) {
            const percent = (data.controlTime.spies / 120) * 100;
            spyTimeEl.style.width = `${percent}%`;
        }
        if (mercTimeEl && data.controlTime) {
            const percent = (data.controlTime.mercs / 120) * 100;
            mercTimeEl.style.width = `${percent}%`;
        }
    }
    
    // ==================== ABILITY SELECTION ====================
    
    populateAbilityGrid() {
        const grid = document.getElementById('ability-grid');
        if (!grid) return;
        
        const abilities = this.getAbilityDefinitions();
        const ownedAbilities = this.getOwnedItems().abilities || [];
        
        // Initialize keybinding system if needed
        if (!this.keybindingSystem && typeof KeybindingSystem !== 'undefined') {
            this.keybindingSystem = new KeybindingSystem();
        }
        
        grid.innerHTML = abilities.map(ability => {
            // Abilities are unlocked by ownership (from loot crates) or are starters
            const isUnlocked = ability.starter || ownedAbilities.includes(ability.id);
            const isSelected = this.selectedAbilities.includes(ability.id);
            const rarityInfo = this.getRarityInfo(ability.rarity);
            
            // Get the action type tag
            const actionTag = ability.actionType === 'jump' ? 
                '<span class="ability-action-tag jump-tag">JUMP</span>' : 
                '<span class="ability-action-tag action-tag">ACTION</span>';
            
            // Show rarity badge and lock info for locked abilities
            const rarityBadge = `<span class="ability-rarity-badge rarity-${ability.rarity}">${rarityInfo.name}</span>`;
            const lockInfo = !isUnlocked ? 
                `<span class="unlock-req">🔒 From Crates</span>` : '';
            
            return `
                <div class="ability-card ${isSelected ? 'selected' : ''} ${!isUnlocked ? 'locked' : ''} rarity-${ability.rarity}" 
                     data-ability="${ability.id}" data-unlocked="${isUnlocked}">
                    ${actionTag}
                    ${!ability.starter ? rarityBadge : ''}
                    <span class="icon">${ability.icon}</span>
                    <span class="name">${ability.name}</span>
                    ${lockInfo}
                </div>
            `;
        }).join('');
        
        // Add click handlers
        grid.querySelectorAll('.ability-card').forEach(card => {
            card.addEventListener('click', () => {
                if (card.dataset.unlocked === 'false') {
                    this.showNotification('Unlock this ability from Loot Crates!', 'warning');
                    return;
                }
                this.selectAbility(card.dataset.ability);
            });
        });
        
        this.updateAbilitySlots();
    }
    
    selectAbility(abilityId) {
        // If already selected, deselect
        const existingIndex = this.selectedAbilities.indexOf(abilityId);
        if (existingIndex !== -1) {
            this.selectedAbilities[existingIndex] = null;
        } else {
            // Find empty slot or replace current slot
            const emptyIndex = this.selectedAbilities.indexOf(null);
            if (emptyIndex !== -1) {
                this.selectedAbilities[emptyIndex] = abilityId;
            } else {
                this.selectedAbilities[this.currentSlot] = abilityId;
            }
        }
        
        this.updateAbilitySlots();
        this.populateAbilityGrid();
    }
    
    updateAbilitySlots() {
        const abilities = this.getAbilityDefinitions();
        
        // Initialize keybinding system if needed
        if (!this.keybindingSystem && typeof KeybindingSystem !== 'undefined') {
            this.keybindingSystem = new KeybindingSystem();
        }
        
        this.selectedAbilities.forEach((abilityId, index) => {
            const slot = document.getElementById(`slot-${index + 1}`);
            const abilityEl = document.getElementById(`slot-${index + 1}-ability`);
            const keyEl = slot?.querySelector('.slot-key');
            
            if (slot && abilityEl) {
                if (abilityId) {
                    const ability = abilities.find(a => a.id === abilityId);
                    abilityEl.textContent = ability?.icon || '?';
                    slot.classList.add('filled');
                    
                    // Update keybinding display based on ability type
                    // Jump-type abilities show the jump key, action-type show action1/action2
                    if (keyEl && this.keybindingSystem) {
                        const keyDisplay = this.keybindingSystem.getAbilitySlotKeyDisplay(index, abilityId);
                        keyEl.textContent = keyDisplay;
                        
                        // Also update the slot label to show the action type
                        const labelEl = slot.querySelector('.slot-label');
                        if (labelEl && ability) {
                            labelEl.textContent = ability.actionType === 'jump' ? 'JUMP KEY' : `SLOT ${index + 1}`;
                        }
                    }
                } else {
                    abilityEl.textContent = '';
                    slot.classList.remove('filled');
                    
                    // Show default key when no ability selected (slot-based defaults)
                    if (keyEl && this.keybindingSystem) {
                        const defaultKey = index === 0 ? 
                            this.keybindingSystem.getKeyDisplayName(this.keybindingSystem.getBinding('action1')) :
                            this.keybindingSystem.getKeyDisplayName(this.keybindingSystem.getBinding('action2'));
                        keyEl.textContent = defaultKey;
                    }
                    
                    // Reset label
                    const labelEl = slot?.querySelector('.slot-label');
                    if (labelEl) {
                        labelEl.textContent = `SLOT ${index + 1}`;
                    }
                }
            }
        });
        
        // Enable/disable confirm button
        const confirmBtn = document.getElementById('btn-confirm-abilities');
        if (confirmBtn) {
            const hasTwo = this.selectedAbilities.filter(a => a !== null).length === 2;
            confirmBtn.disabled = !hasTwo;
        }
    }
    
    // ==================== WEAPON SELECTION (LOADOUT SCREEN) ====================
    
    populateLoadoutWeaponGrid() {
        const grid = document.getElementById('loadout-weapon-grid');
        if (!grid) return;
        
        const weapons = this.getWeaponDefinitions();
        const ownedWeapons = this.getOwnedItems().weapons || [];
        
        // Filter out knife (always secondary) and show only primary weapons
        const primaryWeapons = weapons.filter(w => w.id !== 'knife');
        
        grid.innerHTML = primaryWeapons.map(weapon => {
            const isOwned = weapon.starter || ownedWeapons.includes(weapon.id);
            const isSelected = weapon.id === this.selectedWeapon;
            
            return `
                <div class="loadout-weapon-item ${isSelected ? 'selected' : ''} ${!isOwned ? 'locked' : ''}" 
                     data-weapon="${weapon.id}" data-owned="${isOwned}">
                    <span class="loadout-weapon-icon">${weapon.icon}</span>
                    <span class="loadout-weapon-name">${weapon.name}</span>
                    ${!isOwned ? '<span class="lock-icon">🔒</span>' : ''}
                </div>
            `;
        }).join('');
        
        // Add click handlers for weapon selection
        grid.querySelectorAll('.loadout-weapon-item').forEach(item => {
            item.addEventListener('click', () => {
                if (item.dataset.owned === 'false') {
                    this.showNotification('Unlock this weapon from the Shop!', 'warning');
                    return;
                }
                
                // Deselect all
                grid.querySelectorAll('.loadout-weapon-item').forEach(i => i.classList.remove('selected'));
                
                // Select this one
                item.classList.add('selected');
                
                // Update selected weapon
                this.selectedWeapon = item.dataset.weapon;
                this.updateSelectedWeaponDisplay();
            });
        });
        
        this.updateSelectedWeaponDisplay();
    }
    
    updateSelectedWeaponDisplay() {
        const weapons = this.getWeaponDefinitions();
        const weapon = weapons.find(w => w.id === this.selectedWeapon);
        
        const iconEl = document.getElementById('selected-weapon-icon');
        const nameEl = document.getElementById('selected-weapon-name');
        
        if (iconEl && weapon) iconEl.textContent = weapon.icon;
        if (nameEl && weapon) nameEl.textContent = weapon.name;
    }
    
    // ==================== SKIN SELECTION ====================
    
    populateCharacterSkinsGrid() {
        const grid = document.getElementById('character-skins-grid');
        if (!grid) return;
        
        const skins = this.getSkinDefinitions().filter(s => s.type === 'character');
        const owned = this.getOwnedItems().skins || [];
        
        grid.innerHTML = skins.map(skin => {
            const isOwned = skin.starter || owned.includes(skin.id);
            const isSelected = skin.id === this.selectedCharacterSkin;
            
            return `
                <div class="skin-item rarity-${skin.rarity} ${isSelected ? 'selected' : ''} ${!isOwned ? 'locked' : ''}" 
                     data-skin="${skin.id}" data-owned="${isOwned}">
                    <span class="skin-icon">${skin.icon}</span>
                    <span class="skin-name">${skin.name}</span>
                    <span class="skin-rarity"></span>
                    ${!isOwned ? '<span class="lock-icon">🔒</span>' : ''}
                </div>
            `;
        }).join('');
        
        // Add click handlers
        grid.querySelectorAll('.skin-item').forEach(item => {
            item.addEventListener('click', () => {
                if (item.dataset.owned === 'false') {
                    this.showNotification('Unlock this skin from the Shop or Crates!', 'warning');
                    return;
                }
                grid.querySelectorAll('.skin-item').forEach(i => i.classList.remove('selected'));
                item.classList.add('selected');
                this.selectedCharacterSkin = item.dataset.skin;
                this.updateSelectedSkinDisplay('character');
            });
        });
        
        this.updateSelectedSkinDisplay('character');
    }
    
    populateGunSkinsGrid() {
        const grid = document.getElementById('gun-skins-grid');
        if (!grid) return;
        
        const skins = this.getGunSkinDefinitions();
        const owned = this.getOwnedItems().gunSkins || [];
        
        grid.innerHTML = skins.map(skin => {
            const isOwned = skin.starter || owned.includes(skin.id);
            const isSelected = skin.id === this.selectedGunSkin;
            
            return `
                <div class="skin-item rarity-${skin.rarity} ${isSelected ? 'selected' : ''} ${!isOwned ? 'locked' : ''}" 
                     data-skin="${skin.id}" data-owned="${isOwned}">
                    <span class="skin-icon">${skin.icon}</span>
                    <span class="skin-name">${skin.name}</span>
                    <span class="skin-rarity"></span>
                    ${!isOwned ? '<span class="lock-icon">🔒</span>' : ''}
                </div>
            `;
        }).join('');
        
        // Add click handlers
        grid.querySelectorAll('.skin-item').forEach(item => {
            item.addEventListener('click', () => {
                if (item.dataset.owned === 'false') {
                    this.showNotification('Unlock this gun skin from the Shop or Crates!', 'warning');
                    return;
                }
                grid.querySelectorAll('.skin-item').forEach(i => i.classList.remove('selected'));
                item.classList.add('selected');
                this.selectedGunSkin = item.dataset.skin;
                this.updateSelectedSkinDisplay('gun');
            });
        });
        
        this.updateSelectedSkinDisplay('gun');
    }
    
    updateSelectedSkinDisplay(type) {
        if (type === 'character') {
            const skins = this.getSkinDefinitions();
            const skin = skins.find(s => s.id === this.selectedCharacterSkin) || skins.find(s => s.id === 'default');
            
            const iconEl = document.getElementById('selected-skin-icon');
            const nameEl = document.getElementById('selected-skin-name');
            
            if (iconEl && skin) iconEl.textContent = skin.icon;
            if (nameEl && skin) nameEl.textContent = skin.name;
        } else if (type === 'gun') {
            const skins = this.getGunSkinDefinitions();
            const skin = skins.find(s => s.id === this.selectedGunSkin) || skins.find(s => s.id === 'gun_default');
            
            const iconEl = document.getElementById('selected-gun-skin-icon');
            const nameEl = document.getElementById('selected-gun-skin-name');
            
            if (iconEl && skin) iconEl.textContent = skin.icon;
            if (nameEl && skin) nameEl.textContent = skin.name;
        }
    }
    
    onConfirmAbilities() {
        // Allow saving even with less than 2 abilities selected
        // (players can still play, just with fewer abilities)
        
        // Store selected abilities
        this.app.selectedAbilities = [...this.selectedAbilities];
        
        // Store selected weapon
        this.app.selectedWeapon = this.selectedWeapon;
        
        // Store selected skins
        this.app.selectedCharacterSkin = this.selectedCharacterSkin;
        this.app.selectedGunSkin = this.selectedGunSkin;
        
        // Save loadout to localStorage
        this.saveLoadout();
        
        // Show notification and go back to menu
        this.showNotification('Loadout saved!', 'success');
        this.showScreen('menu');
    }
    
    saveLoadout() {
        const loadout = {
            weapon: this.selectedWeapon,
            abilities: this.selectedAbilities,
            characterSkin: this.selectedCharacterSkin,
            gunSkin: this.selectedGunSkin
        };
        localStorage.setItem('dualedge_loadout', JSON.stringify(loadout));
    }
    
    loadSavedLoadout() {
        const saved = localStorage.getItem('dualedge_loadout');
        if (saved) {
            try {
                const loadout = JSON.parse(saved);
                this.selectedWeapon = loadout.weapon || 'pistol';
                this.selectedAbilities = loadout.abilities || [null, null];
                this.selectedCharacterSkin = loadout.characterSkin || 'default';
                this.selectedGunSkin = loadout.gunSkin || 'gun_default';
                
                // Apply to app
                this.app.selectedAbilities = [...this.selectedAbilities];
                this.app.selectedWeapon = this.selectedWeapon;
                this.app.selectedCharacterSkin = this.selectedCharacterSkin;
                this.app.selectedGunSkin = this.selectedGunSkin;
            } catch (e) {
                console.warn('Failed to load saved loadout:', e);
            }
        }
    }
    
    // ==================== SHOP ====================
    
    setupShopTabs() {
        document.querySelectorAll('.shop-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.shop-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                this.currentShopTab = tab.dataset.tab;
                this.populateShop();
            });
        });
    }
    
    populateShop() {
        const shopContent = document.querySelector('.shop-content');
        if (!shopContent) return;
        
        // Update currency displays
        this.updateCurrencyDisplays();
        
        // Build the full-page shop HTML
        shopContent.innerHTML = this.buildShopHTML();
        
        // Bind all shop event handlers
        this.bindShopEvents();
    }
    
    buildShopHTML() {
        const coins = this.getCoins();
        const diamonds = this.getDiamonds();
        const inventory = this.getInventory();
        const crates = this.getCrateDefinitions();
        const weapons = this.getWeaponDefinitions().filter(w => !w.starter);
        const characterSkins = this.getSkinDefinitions().filter(s => !s.starter);
        const gunSkins = this.getGunSkinDefinitions().filter(s => !s.starter);
        
        return `
            <div class="shop-header-bar">
                <button class="btn btn-ghost shop-close" id="btn-back-shop">
                    <span>←</span> BACK
                </button>
                <h1 class="shop-title">ITEM SHOP</h1>
                <div class="shop-currencies">
                    <div class="currency-display coins">
                        <span class="currency-icon">🪙</span>
                        <span class="currency-amount coins-amount">${coins.toLocaleString()}</span>
                    </div>
                    <div class="currency-display diamonds">
                        <span class="currency-icon">💎</span>
                        <span class="currency-amount diamonds-amount">${diamonds.toLocaleString()}</span>
                    </div>
                </div>
            </div>
            
            <div class="shop-main">
                <!-- Top Left: Loot Crates Section -->
                <div class="shop-section crates-section">
                    <h2 class="section-title">
                        <span class="title-icon">🎁</span>
                        LOOT CRATES
                    </h2>
                    <div class="crates-grid">
                        ${crates.map(crate => this.buildCrateCard(crate, coins, diamonds)).join('')}
                    </div>
                    
                    <div class="owned-crates-section">
                        <h3 class="subsection-title">YOUR CRATES</h3>
                        <div class="owned-crates-grid">
                            ${crates.map(crate => {
                                const count = this.getCrateCount(crate.id);
                                if (count === 0) return '';
                                return `
                                    <div class="owned-crate-item rarity-${crate.rarity}" data-crate="${crate.id}">
                                        <span class="crate-icon">${crate.icon}</span>
                                        <div class="owned-crate-info">
                                            <span class="crate-name">${crate.name}</span>
                                            <span class="crate-count">x${count}</span>
                                        </div>
                                        <button class="btn btn-open-crate-modal" data-crate="${crate.id}">OPEN</button>
                                    </div>
                                `;
                            }).join('') || '<p class="no-crates">No crates yet! Buy some above.</p>'}
                        </div>
                    </div>
                </div>
                
                <!-- Top Right: Buy Diamonds & Exchange -->
                <div class="shop-section featured-section">
                    <h2 class="section-title">
                        <span class="title-icon">💎</span>
                        GET DIAMONDS
                    </h2>
                    
                    <button class="btn btn-buy-diamonds" id="btn-buy-diamonds">
                        <span class="diamond-icon-big">💎</span>
                        <div class="buy-diamonds-info">
                            <span class="buy-diamonds-title">BUY DIAMONDS</span>
                            <span class="buy-diamonds-desc">Use real money to get premium currency</span>
                        </div>
                        <span class="buy-arrow">→</span>
                    </button>
                    
                    <div class="exchange-section">
                        <h3 class="subsection-title">💎 SPEND DIAMONDS</h3>
                        <div class="exchange-options">
                            <div class="exchange-item" data-exchange="coins_1000">
                                <span class="exchange-icon">🪙</span>
                                <span class="exchange-amount">1,000 Coins</span>
                                <button class="btn btn-exchange" data-cost="20" data-currency="diamonds">
                                    <span class="currency-icon">💎</span> 20
                                </button>
                            </div>
                            <div class="exchange-item" data-exchange="coins_5000">
                                <span class="exchange-icon">🪙</span>
                                <span class="exchange-amount">5,000 Coins</span>
                                <button class="btn btn-exchange" data-cost="80" data-currency="diamonds">
                                    <span class="currency-icon">💎</span> 80
                                </button>
                            </div>
                            <div class="exchange-item" data-exchange="coins_15000">
                                <span class="exchange-icon">🪙</span>
                                <span class="exchange-amount">15,000 Coins</span>
                                <button class="btn btn-exchange" data-cost="200" data-currency="diamonds">
                                    <span class="currency-icon">💎</span> 200
                                </button>
                            </div>
                        </div>
                            </div>
                        </div>
                        
                <!-- Bottom Left: Collection Items -->
                <div class="shop-section items-section">
                    <h2 class="section-title">
                        <span class="title-icon">⚔️</span>
                        WEAPONS
                    </h2>
                    <div class="items-grid">
                        ${weapons.map(w => this.buildItemCard(w, 'weapon', inventory.weapons.includes(w.id), coins, diamonds)).join('')}
                            </div>

                    <h2 class="section-title">
                        <span class="title-icon">👕</span>
                        CHARACTER SKINS
                    </h2>
                    <div class="items-grid">
                        ${characterSkins.map(s => this.buildItemCard(s, 'skin', inventory.skins.includes(s.id), coins, diamonds)).join('')}
                        </div>

                    <h2 class="section-title">
                        <span class="title-icon">🔫</span>
                        GUN SKINS
                    </h2>
                    <div class="items-grid">
                        ${gunSkins.map(s => this.buildItemCard(s, 'gunSkin', inventory.gunSkins.includes(s.id), coins, diamonds)).join('')}
                    </div>
                </div>
                
                <!-- Bottom Right: Sidebar -->
                <div class="shop-section sidebar-section">
                    <h2 class="section-title">
                        <span class="title-icon">⚡</span>
                        ABILITIES
                    </h2>
                    <div class="shop-notice-card">
                        <p>Abilities are <strong>rewarded in Loot Crates</strong> and cannot be purchased directly.</p>
                        <div class="ability-preview-grid">
                            ${this.getAbilityDefinitions().slice(0, 6).map(a => `
                                <div class="ability-preview-icon rarity-${a.rarity}" title="${a.name}">
                                    ${a.icon}
                                </div>
                            `).join('')}
                            <div class="ability-preview-more">...</div>
                        </div>
                    </div>

                    <h2 class="section-title" style="margin-top: 20px;">
                        <span class="title-icon">📦</span>
                        DROP RATES
                    </h2>
                    <div class="drop-rates-info">
                        ${crates.map(crate => `
                            <div class="drop-rate-card rarity-${crate.rarity}">
                                <div class="drop-rate-header">
                                    <span class="crate-icon">${crate.icon}</span>
                                    <span class="crate-name">${crate.name}</span>
                                </div>
                                <div class="drop-rate-bars">
                                    <div class="rate-bar">
                                        <span class="rate-label rarity-standard">Std</span>
                                        <div class="rate-fill" style="width: ${crate.dropRates.standard * 100}%"></div>
                                    </div>
                                    <div class="rate-bar">
                                        <span class="rate-label rarity-rare">Rare</span>
                                        <div class="rate-fill" style="width: ${crate.dropRates.rare * 100}%"></div>
                                    </div>
                                    <div class="rate-bar">
                                        <span class="rate-label rarity-epic">Epic</span>
                                        <div class="rate-fill" style="width: ${crate.dropRates.epic * 100}%"></div>
                                    </div>
                                    <div class="rate-bar ability-rate">
                                        <span class="rate-label">⚡</span>
                                        <div class="rate-fill" style="width: ${crate.dropRates.abilityChance * 100}%"></div>
                                    </div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </div>
        `;
    }

    buildItemCard(item, type, isOwned, coins, diamonds) {
        const rarityInfo = this.getRarityInfo(item.rarity);
        const canAffordCoins = item.coinPrice && coins >= item.coinPrice;
        const canAffordDiamonds = item.diamondPrice && diamonds >= item.diamondPrice;

        return `
            <div class="item-card rarity-${item.rarity} ${isOwned ? 'owned' : ''}" data-item="${item.id}" data-type="${type}">
                <div class="item-icon-wrapper">
                    <span class="item-icon">${item.icon}</span>
                    <span class="item-rarity-badge">${rarityInfo.name}</span>
                </div>
                <div class="item-info">
                    <span class="item-name">${item.name}</span>
                    <p class="item-desc">${item.desc}</p>
                </div>
                <div class="item-buy-actions">
                    ${isOwned ? `
                        <button class="btn btn-secondary btn-owned" disabled>OWNED</button>
                    ` : `
                        ${item.coinPrice ? `
                            <button class="btn btn-buy-item ${!canAffordCoins ? 'disabled' : ''}" 
                                    data-item="${item.id}" data-type="${type}" data-currency="coins" data-price="${item.coinPrice}"
                                    ${!canAffordCoins ? 'disabled' : ''}>
                                <span class="currency-icon">🪙</span> ${item.coinPrice.toLocaleString()}
                            </button>
                        ` : ''}
                        ${item.diamondPrice ? `
                            <button class="btn btn-buy-item ${!canAffordDiamonds ? 'disabled' : ''}" 
                                    data-item="${item.id}" data-type="${type}" data-currency="diamonds" data-price="${item.diamondPrice}"
                                    ${!canAffordDiamonds ? 'disabled' : ''}>
                                <span class="currency-icon">💎</span> ${item.diamondPrice.toLocaleString()}
                            </button>
                        ` : ''}
                    `}
                </div>
            </div>
        `;
    }
    
    buildCrateCard(crate, coins, diamonds) {
        const price = crate.coinPrice || crate.diamondPrice;
        const currency = crate.coinPrice ? 'coins' : 'diamonds';
        const currencyIcon = crate.coinPrice ? '🪙' : '💎';
        const balance = crate.coinPrice ? coins : diamonds;
        const canAfford1 = balance >= price;
        const canAfford5 = balance >= price * 5;
        const canAfford10 = balance >= price * 10;
        const rarityInfo = this.getRarityInfo(crate.rarity);
        
        return `
            <div class="crate-card rarity-${crate.rarity}" data-crate="${crate.id}">
                <div class="crate-glow"></div>
                <div class="crate-icon-wrapper">
                    <span class="crate-icon">${crate.icon}</span>
                </div>
                <div class="crate-info">
                    <span class="crate-name">${crate.name}</span>
                    <span class="crate-rarity">${rarityInfo.name}</span>
                    <p class="crate-desc">${crate.desc}</p>
                </div>
                <div class="crate-price-display">
                    <span class="price-label">Price:</span>
                    <span class="price-value">
                        <span class="currency-icon">${currencyIcon}</span>
                        <span>${price.toLocaleString()}</span>
                    </span>
                </div>
                <div class="crate-buy-options">
                    <button class="btn btn-buy-crate-qty ${!canAfford1 ? 'disabled' : ''}" 
                            data-crate="${crate.id}" data-currency="${currency}" data-price="${price}" data-qty="1"
                            ${!canAfford1 ? 'disabled' : ''}>
                        <span class="qty-text">x1</span>
                        <span class="qty-price">${currencyIcon} ${price.toLocaleString()}</span>
                    </button>
                    <button class="btn btn-buy-crate-qty ${!canAfford5 ? 'disabled' : ''}" 
                            data-crate="${crate.id}" data-currency="${currency}" data-price="${price}" data-qty="5"
                            ${!canAfford5 ? 'disabled' : ''}>
                        <span class="qty-text">x5</span>
                        <span class="qty-price">${currencyIcon} ${(price * 5).toLocaleString()}</span>
                    </button>
                    <button class="btn btn-buy-crate-qty ${!canAfford10 ? 'disabled' : ''}" 
                            data-crate="${crate.id}" data-currency="${currency}" data-price="${price}" data-qty="10"
                            ${!canAfford10 ? 'disabled' : ''}>
                        <span class="qty-text">x10</span>
                        <span class="qty-price">${currencyIcon} ${(price * 10).toLocaleString()}</span>
                    </button>
                </div>
            </div>
        `;
    }
    
    bindShopEvents() {
        // Back button (dynamically created)
        const backBtn = document.getElementById('btn-back-shop');
        if (backBtn) {
            backBtn.addEventListener('click', () => this.showScreen('menu'));
        }
        
        // Buy diamonds button
        const buyDiamondsBtn = document.getElementById('btn-buy-diamonds');
        if (buyDiamondsBtn) {
            buyDiamondsBtn.addEventListener('click', () => {
                this.showPurchaseModal('diamonds', {});
            });
        }
        
        // Buy crate buttons - direct purchase with quantity
        document.querySelectorAll('.btn-buy-crate-qty').forEach(btn => {
            btn.addEventListener('click', () => {
                const crateId = btn.dataset.crate;
                const currency = btn.dataset.currency;
                const price = parseInt(btn.dataset.price);
                const qty = parseInt(btn.dataset.qty);
                this.buyCratesDirect(crateId, currency, price, qty);
            });
        });
        
        // Open crate buttons - open crate opening modal
        document.querySelectorAll('.btn-open-crate-modal').forEach(btn => {
            btn.addEventListener('click', () => {
                const crateId = btn.dataset.crate;
                this.showPurchaseModal('crate-open', { crateId });
            });
        });

        // Buy individual items (weapons, skins)
        document.querySelectorAll('.btn-buy-item').forEach(btn => {
            btn.addEventListener('click', () => {
                const itemId = btn.dataset.item;
                const type = btn.dataset.type;
                const currency = btn.dataset.currency;
                const price = parseInt(btn.dataset.price);
                this.buyItemDirect(itemId, type, currency, price);
            });
        });
        
        // Exchange buttons
        document.querySelectorAll('.btn-exchange').forEach(btn => {
            btn.addEventListener('click', () => {
                const exchangeItem = btn.closest('.exchange-item');
                const exchangeType = exchangeItem.dataset.exchange;
                const cost = parseInt(btn.dataset.cost);
                const currency = btn.dataset.currency;
                this.processExchange(exchangeType, cost, currency);
            });
        });
    }
    
    buyCratesDirect(crateId, currency, price, quantity) {
        const totalCost = price * quantity;
        const crate = this.getCrateDefinitions().find(c => c.id === crateId);
        if (!crate) return;
        
        // Check if player has enough currency
        let success = false;
        if (currency === 'coins') {
            success = this.spendCoins(totalCost);
        } else {
            success = this.spendDiamonds(totalCost);
        }
        
        if (!success) {
            this.showNotification(`Not enough ${currency}!`, 'error');
            return;
        }
        
        // Add crates to inventory
        this.addCrateToInventory(crateId, quantity);
        
        // Show success and refresh shop
        this.showNotification(`Purchased ${quantity}x ${crate.name}!`, 'success');
        this.populateShop();
        
        // Ask if they want to open now
        setTimeout(() => {
            this.showPurchaseModal('crate-open', { crateId });
        }, 500);
    }
    
    buyCrate(crateId, currency, price) {
        let success = false;
        if (currency === 'coins') {
            success = this.spendCoins(price);
        } else if (currency === 'diamonds') {
            success = this.spendDiamonds(price);
        }
        
        if (success) {
            this.addCrateToInventory(crateId);
            const crate = this.getCrateDefinitions().find(c => c.id === crateId);
            this.showNotification(`Purchased ${crate.name}!`, 'success');
            this.populateShop();
        } else {
            this.showNotification(`Not enough ${currency}!`, 'error');
        }
    }
    
    processExchange(exchangeType, cost, currency) {
        let success = false;
        if (currency === 'coins') {
            success = this.spendCoins(cost);
        } else if (currency === 'diamonds') {
            success = this.spendDiamonds(cost);
        }
        
        if (!success) {
            this.showNotification(`Not enough ${currency}!`, 'error');
            return;
        }
        
        switch (exchangeType) {
            case 'coins_1000':
                this.addCoins(1000);
                this.showNotification('Purchased 1,000 coins!', 'success');
                break;
            case 'coins_5000':
                this.addCoins(5000);
                this.showNotification('Purchased 5,000 coins!', 'success');
                break;
            case 'coins_15000':
                this.addCoins(15000);
                this.showNotification('Purchased 15,000 coins!', 'success');
                break;
            case 'reload_daily':
                if (this.app.progression) {
                    this.app.progression.resetDailyChallenges();
                    this.showNotification('Daily challenges reloaded!', 'success');
                }
                break;
        }
        
        this.populateShop();
    }
    
    // Legacy populateShop switch for backwards compatibility
    buyItemDirect(itemId, type, currency, price) {
        const inventory = this.getInventory();
        const items = {
            ability: this.getAbilityDefinitions(),
            weapon: this.getWeaponDefinitions(),
            skin: this.getSkinDefinitions(),
            gunSkin: this.getGunSkinDefinitions(),
            crate: this.getCrateDefinitions()
        };
        
        const item = items[type]?.find(i => i.id === itemId);
        if (!item) return;
        
        // Check if already owned
        const key = type === 'ability' ? 'abilities' : 
                    type === 'weapon' ? 'weapons' : 
                    type === 'skin' ? 'skins' : 
                    type === 'gunSkin' ? 'gunSkins' : 'crates';
        
        if (inventory[key]?.includes(itemId) && type !== 'crate') {
            this.showNotification('You already own this item!', 'info');
            return;
        }
        
        // Check if player has enough currency
        let success = false;
        if (currency === 'coins') {
            success = this.spendCoins(price);
        } else {
            success = this.spendDiamonds(price);
        }
        
        if (!success) {
            this.showNotification(`Not enough ${currency}!`, 'error');
            return;
        }
        
        // Add to owned
        if (type === 'crate') {
            this.addCrateToInventory(itemId, 1);
        } else {
            if (!inventory[key]) inventory[key] = [];
            inventory[key].push(itemId);
            this.saveInventory(inventory);
        }
        
        this.showNotification(`Purchased ${item.name}!`, 'success');
        this.populateShop();
    }
    
    openCrate(crateId) {
        // Check if player has this crate
        if (!this.removeCrateFromInventory(crateId)) {
            this.showNotification("You don't have this crate!", 'error');
            return;
        }
        
        const crateDef = this.getCrateDefinitions().find(c => c.id === crateId);
        if (!crateDef) return;
        
        const dropRates = crateDef.dropRates;
        
        // Determine rarity of drop
        const rarityRoll = Math.random();
        let rarity;
        if (rarityRoll < dropRates.standard) {
            rarity = 'standard';
        } else if (rarityRoll < dropRates.standard + dropRates.rare) {
            rarity = 'rare';
        } else if (rarityRoll < dropRates.standard + dropRates.rare + dropRates.epic) {
            rarity = 'epic';
        } else {
            rarity = 'legendary';
        }
        
        // Determine if it's an ability or item
        const isAbility = Math.random() < dropRates.abilityChance;
        
        let reward = null;
        let rewardType = '';
        let duplicateCoins = 0;
        
        if (isAbility) {
            // Get abilities of this rarity
            const abilities = this.getAbilityDefinitions().filter(a => a.rarity === rarity && !a.starter);
            if (abilities.length > 0) {
                const randomAbility = abilities[Math.floor(Math.random() * abilities.length)];
                const owned = this.getOwnedItems().abilities;
                
                if (!owned.includes(randomAbility.id)) {
                    this.addItemToInventory('abilities', randomAbility.id);
                    reward = randomAbility;
                    rewardType = 'ability';
            } else {
                    // Duplicate ability - give coins based on rarity
                    duplicateCoins = this.getDuplicateValue(rarity);
                }
            } else {
                // No abilities of this rarity, give coins instead
                duplicateCoins = this.getDuplicateValue(rarity);
            }
        }
        
        if (!reward && !duplicateCoins) {
            // Roll for item type: skin, gun skin, coins, or XP
            const itemRoll = Math.random();
            
            if (itemRoll < 0.35) {
                // Character skin
                const skins = this.getSkinDefinitions().filter(s => s.rarity === rarity);
                if (skins.length > 0) {
                    const randomSkin = skins[Math.floor(Math.random() * skins.length)];
                    const owned = this.getOwnedItems().skins;
                    
                    if (!owned.includes(randomSkin.id)) {
                        this.addItemToInventory('skins', randomSkin.id);
                        reward = randomSkin;
                        rewardType = 'skin';
                    } else {
                        duplicateCoins = this.getDuplicateValue(rarity);
                    }
                }
            } else if (itemRoll < 0.65) {
                // Gun skin
                const gunSkins = this.getGunSkinDefinitions().filter(s => s.rarity === rarity);
                if (gunSkins.length > 0) {
                    const randomSkin = gunSkins[Math.floor(Math.random() * gunSkins.length)];
                    const owned = this.getOwnedItems().gunSkins;
                    
                    if (!owned.includes(randomSkin.id)) {
                        this.addItemToInventory('gunSkins', randomSkin.id);
                        reward = randomSkin;
                        rewardType = 'gun_skin';
                    } else {
                        duplicateCoins = this.getDuplicateValue(rarity);
                    }
                }
            } else if (itemRoll < 0.85) {
                // Coins
                duplicateCoins = this.getCoinDrop(rarity);
            } else {
                // Bonus XP
                const xpAmount = this.getXPDrop(rarity);
                if (this.app.progression) {
                    this.app.progression.addXP(xpAmount, 'Loot Crate');
                }
                reward = { name: `${xpAmount} XP`, icon: '✨', rarity };
                rewardType = 'xp';
            }
        }
        
        // If still no reward, give coins
        if (!reward && duplicateCoins === 0) {
            duplicateCoins = this.getCoinDrop(rarity);
        }
        
        // Show reward modal
        this.showCrateReward(crateDef, reward, rewardType, rarity, duplicateCoins);
    }
    
    getDuplicateValue(rarity) {
        const values = { standard: 25, rare: 75, epic: 200, legendary: 500 };
        return values[rarity] || 25;
    }
    
    getCoinDrop(rarity) {
        const ranges = {
            standard: [25, 75],
            rare: [75, 200],
            epic: [200, 400],
            legendary: [400, 1000]
        };
        const range = ranges[rarity] || ranges.standard;
        return Math.floor(Math.random() * (range[1] - range[0])) + range[0];
    }
    
    getXPDrop(rarity) {
        const amounts = { standard: 25, rare: 75, epic: 175, legendary: 375 };
        return amounts[rarity] || 25;
    }
    
    showCrateReward(crateDef, reward, rewardType, rarity, duplicateCoins = 0) {
        const rarityInfo = this.getRarityInfo(rarity);
        
        // Create reward modal
        let existingModal = document.querySelector('.crate-reward-modal');
        if (existingModal) existingModal.remove();
        
        const modal = document.createElement('div');
        modal.className = 'crate-reward-modal';
        
        let rewardHTML = '';
        if (duplicateCoins > 0) {
            this.addCoins(duplicateCoins);
            rewardHTML = `
                <div class="reward-item coins-reward">
                    <span class="reward-icon">🪙</span>
                    <span class="reward-name">${duplicateCoins} Coins</span>
                    <span class="reward-type">Duplicate Bonus</span>
                </div>
            `;
        } else if (reward) {
            const typeLabels = {
                ability: 'NEW ABILITY',
                skin: 'CHARACTER SKIN',
                gun_skin: 'GUN SKIN',
                xp: 'BONUS XP'
            };
            rewardHTML = `
                <div class="reward-item rarity-${rarity}">
                    <span class="reward-icon">${reward.icon}</span>
                    <span class="reward-name">${reward.name}</span>
                    <span class="reward-rarity">${rarityInfo.name}</span>
                    <span class="reward-type">${typeLabels[rewardType] || rewardType.toUpperCase()}</span>
                </div>
            `;
        }
        
        modal.innerHTML = `
            <div class="crate-reward-overlay">
                <div class="crate-reward-content rarity-${rarity}">
                    <div class="crate-reward-header">
                        <span class="crate-icon">${crateDef.icon}</span>
                        <h2>${crateDef.name}</h2>
                    </div>
                    <div class="crate-reward-display">
                        <div class="reward-glow rarity-${rarity}"></div>
                        ${rewardHTML}
                    </div>
                    <button class="btn btn-primary btn-claim">CLAIM</button>
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        
        // Animate in
        setTimeout(() => modal.classList.add('active'), 10);
        
        // Close button
        modal.querySelector('.btn-claim').addEventListener('click', () => {
            modal.classList.remove('active');
            setTimeout(() => {
                modal.remove();
                this.populateShop();
            }, 300);
        });
    }
    
    // ==================== OPTIONS ====================
    
    setupOptionsTabs() {
        document.querySelectorAll('.options-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.options-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                this.currentOptionsTab = tab.dataset.tab;
                this.showOptionsPanel(this.currentOptionsTab);
            });
        });
        
        // Setup sliders
        this.setupOptionSlider('volume-master');
        this.setupOptionSlider('volume-sfx');
        this.setupOptionSlider('volume-music');
        this.setupOptionSlider('mouse-sensitivity');
    }
    
    setupOptionSlider(id) {
        const slider = document.getElementById(id);
        const valueEl = document.getElementById(`${id}-value`);
        if (slider && valueEl) {
            slider.addEventListener('input', () => {
                const suffix = id.startsWith('volume') ? '%' : '';
                valueEl.textContent = slider.value + suffix;
            });
        }
    }
    
    showOptionsPanel(panelName) {
        document.querySelectorAll('.options-panel').forEach(panel => {
            panel.classList.remove('active');
        });
        
        const panel = document.getElementById(`${panelName}-panel`);
        if (panel) {
            panel.classList.add('active');
        }
    }
    
    initializeOptionsScreen() {
        // Initialize keybinding system if not already done
        if (!this.keybindingSystem && typeof KeybindingSystem !== 'undefined') {
            this.keybindingSystem = new KeybindingSystem();
        }
        
        this.populateKeybindings();
        this.setupKeybindingModal();
    }
    
    populateKeybindings() {
        if (!this.keybindingSystem) return;
        
        const bindings = this.keybindingSystem.getConfigurableBindings();
        
        const categories = {
            actions: document.getElementById('keybindings-actions'),
            movement: document.getElementById('keybindings-movement'),
            combat: document.getElementById('keybindings-combat'),
            ui: document.getElementById('keybindings-ui')
        };
        
        // Clear existing content
        Object.values(categories).forEach(el => {
            if (el) el.innerHTML = '';
        });
        
        // Populate each category
        bindings.forEach(binding => {
            const container = categories[binding.category];
            if (!container) return;
            
            const row = document.createElement('div');
            row.className = 'keybind-row';
            row.innerHTML = `
                <span class="keybind-name">${binding.name}</span>
                <button class="keybind-key" data-action="${binding.action}">
                    ${this.keybindingSystem.getKeyDisplayName(binding.key)}
                </button>
            `;
            
            container.appendChild(row);
        });
        
        // Add click handlers for rebinding
        document.querySelectorAll('.keybind-key').forEach(btn => {
            btn.addEventListener('click', () => {
                this.startKeybindCapture(btn.dataset.action);
            });
        });
    }
    
    setupKeybindingModal() {
        // Listen for key presses when modal is active
        document.addEventListener('keydown', (e) => {
            if (!this.pendingKeybindAction) return;
            
            e.preventDefault();
            e.stopPropagation();
            
            // Cancel on Escape
            if (e.code === 'Escape') {
                this.cancelKeybindCapture();
                return;
            }
            
            // Apply the new binding
            this.applyKeybinding(e.code);
        });
    }
    
    startKeybindCapture(action) {
        this.pendingKeybindAction = action;
        
        // Find the binding name
        const bindings = this.keybindingSystem.getConfigurableBindings();
        const binding = bindings.find(b => b.action === action);
        
        // Show modal
        const modal = document.getElementById('keybind-modal');
        const actionEl = document.getElementById('keybind-modal-action');
        
        if (modal && actionEl) {
            actionEl.textContent = binding?.name || action;
            modal.classList.add('active');
        }
    }
    
    cancelKeybindCapture() {
        this.pendingKeybindAction = null;
        const modal = document.getElementById('keybind-modal');
        if (modal) {
            modal.classList.remove('active');
        }
    }
    
    applyKeybinding(keyCode) {
        if (!this.pendingKeybindAction || !this.keybindingSystem) return;
        
        const action = this.pendingKeybindAction;
        
        // Check for conflicts
        const conflict = this.keybindingSystem.getConflictingAction(keyCode, action);
        if (conflict) {
            // Show warning about conflict
            const conflictBinding = this.keybindingSystem.getConfigurableBindings().find(b => b.action === conflict);
            this.showNotification(`Key already bound to: ${conflictBinding?.name || conflict}`, 'warning');
        }
        
        // Apply the binding
        this.keybindingSystem.setBinding(action, keyCode);
        
        // Update UI
        this.populateKeybindings();
        this.cancelKeybindCapture();
        
        // Also update the game's keybinding system if it exists
        if (this.app.game && this.app.game.keybindingSystem) {
            this.app.game.keybindingSystem.loadBindings();
        }
        
        this.showNotification('Keybinding updated', 'success');
    }
    
    resetKeybindings() {
        if (!this.keybindingSystem) return;
        
        this.keybindingSystem.resetToDefaults();
        this.populateKeybindings();
        
        // Also reset the game's keybinding system if it exists
        if (this.app.game && this.app.game.keybindingSystem) {
            this.app.game.keybindingSystem.resetToDefaults();
        }
        
        this.showNotification('Keybindings reset to defaults', 'info');
    }
    
    // ==================== LOBBY ====================
    
    updateLobby(roomState) {
        const list = document.getElementById('player-list');
        if (!list) return;
        
        // Update player list
        list.innerHTML = roomState.players.map(p => `
            <div class="player-item ${p.isAdmin ? 'is-admin' : ''}">
                <span class="name">${p.isAdmin ? '👑 ' : ''}${this.escapeHtml(p.name)}</span>
                <span class="status ${p.ready ? 'ready' : ''}">${p.ready ? 'READY' : 'NOT READY'}</span>
            </div>
        `).join('');
        
        // Update map selection (admin only)
        this.updateMapSelection(roomState);
    }
    
    // ==================== MAP SELECTION (LOBBY) ====================
    
    updateMapSelection(roomState) {
        const mapSelector = document.getElementById('map-selector');
        if (!mapSelector) return;
        
        const isAdmin = this.app.player?.id === roomState.adminId;
        const currentMapName = roomState.currentMapName || 'Unknown';
        
        // Show/hide map selection based on admin status
        if (isAdmin) {
            mapSelector.classList.add('is-admin');
            mapSelector.innerHTML = `
                <div class="map-selector-header">
                    <span class="map-label">SELECTED MAP</span>
                    <span class="map-current">${this.escapeHtml(currentMapName)}</span>
                </div>
                <div class="map-options" id="map-options">
                    ${(roomState.mapList || []).map(map => `
                        <div class="map-option ${map.id === roomState.currentMapId ? 'selected' : ''}" 
                             data-map-id="${map.id}">
                            <span class="map-thumb">${map.thumbnail}</span>
                            <span class="map-name">${this.escapeHtml(map.name)}</span>
                        </div>
                    `).join('')}
                </div>
            `;
            
            // Add click handlers for map selection
            mapSelector.querySelectorAll('.map-option').forEach(option => {
                option.addEventListener('click', () => {
                    const mapId = option.dataset.mapId;
                    this.app.selectMap(mapId);
                });
            });
        } else {
            mapSelector.classList.remove('is-admin');
            mapSelector.innerHTML = `
                <div class="map-selector-header">
                    <span class="map-label">MAP</span>
                    <span class="map-current">${this.escapeHtml(currentMapName)}</span>
                </div>
                <p class="map-note">Host selects the map</p>
            `;
        }
    }
    
    onMapChanged(data) {
        // Show notification when map changes
        this.showNotification(`Map changed to ${data.mapName}`, 'info');
        
        // Update UI
        const mapCurrentEl = document.querySelector('.map-current');
        if (mapCurrentEl) {
            mapCurrentEl.textContent = data.mapName;
        }
        
        // Update selection highlight
        const mapOptions = document.querySelectorAll('.map-option');
        mapOptions.forEach(option => {
            option.classList.toggle('selected', option.dataset.mapId === data.mapId);
        });
    }
    
    // ==================== MAP VOTING ====================
    
    showMapVoting(data) {
        const voteScreen = document.getElementById('map-vote-screen');
        if (!voteScreen) return;
        
        this.votingMaps = data.maps;
        this.votingDuration = data.duration;
        
        voteScreen.innerHTML = `
            <div class="map-vote-content">
                <h2 class="map-vote-title">VOTE FOR NEXT MAP</h2>
                <div class="map-vote-timer">
                    <span class="vote-timer-label">TIME REMAINING</span>
                    <span class="vote-timer-value" id="vote-timer">${data.duration}</span>
                </div>
                <div class="map-vote-grid" id="map-vote-grid">
                    ${data.maps.map(map => `
                        <div class="map-vote-card" data-map-id="${map.id}">
                            <div class="map-vote-thumb">${map.thumbnail}</div>
                            <div class="map-vote-info">
                                <h3 class="map-vote-name">${this.escapeHtml(map.name)}</h3>
                                <p class="map-vote-desc">${this.escapeHtml(map.description)}</p>
                            </div>
                            <div class="map-vote-count" id="vote-count-${map.id}">0 votes</div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
        
        // Add click handlers
        voteScreen.querySelectorAll('.map-vote-card').forEach(card => {
            card.addEventListener('click', () => {
                const mapId = card.dataset.mapId;
                this.app.voteForMap(mapId);
                
                // Visual feedback
                voteScreen.querySelectorAll('.map-vote-card').forEach(c => c.classList.remove('voted'));
                card.classList.add('voted');
            });
        });
        
        voteScreen.classList.add('active');
    }
    
    updateMapVoting(data) {
        // Update timer
        const timerEl = document.getElementById('vote-timer');
        if (timerEl) {
            timerEl.textContent = data.countdown;
        }
        
        // Update vote counts
        if (data.votes) {
            for (const [mapId, count] of Object.entries(data.votes)) {
                const countEl = document.getElementById(`vote-count-${mapId}`);
                if (countEl) {
                    countEl.textContent = `${count} vote${count !== 1 ? 's' : ''}`;
                }
            }
        }
        
        // Show who voted (optional flash notification)
        if (data.playerVoted) {
            this.showNotification(`${data.playerVoted.playerName} voted`, 'info');
        }
    }
    
    hideMapVoting(data) {
        const voteScreen = document.getElementById('map-vote-screen');
        if (voteScreen) {
            // Show winning map briefly
            if (data?.winningMapName) {
                const autoStartText = data?.autoStart ? 
                    '<div class="auto-start-countdown"><span class="countdown-text">GAME STARTING IN <span id="vote-countdown">4</span></span></div>' : 
                    '';
                
                voteScreen.innerHTML = `
                    <div class="map-vote-content">
                        <h2 class="map-vote-title">NEXT MAP</h2>
                        <div class="map-vote-winner">
                            <span class="winner-name">${this.escapeHtml(data.winningMapName)}</span>
                        </div>
                        ${autoStartText}
                    </div>
                `;
                
                // Countdown animation if auto-starting
                if (data?.autoStart) {
                    let countdown = 4;
                    const countdownEl = document.getElementById('vote-countdown');
                    const countdownInterval = setInterval(() => {
                        countdown--;
                        if (countdownEl) {
                            countdownEl.textContent = countdown;
                        }
                        if (countdown <= 0) {
                            clearInterval(countdownInterval);
                            voteScreen.classList.remove('active');
                        }
                    }, 1000);
                } else {
                    // Hide after delay if not auto-starting
                    setTimeout(() => {
                        voteScreen.classList.remove('active');
                    }, 2500);
                }
            } else {
                voteScreen.classList.remove('active');
            }
        }
    }
    
    updateLobbyCountdown(data) {
        // Get or create countdown display
        let countdownEl = document.getElementById('lobby-countdown');
        if (!countdownEl) {
            const lobbyHeader = document.querySelector('.lobby-header');
            if (lobbyHeader) {
                countdownEl = document.createElement('div');
                countdownEl.id = 'lobby-countdown';
                countdownEl.className = 'lobby-countdown';
                lobbyHeader.appendChild(countdownEl);
            }
        }
        
        if (countdownEl) {
            if (data.countdown > 0) {
                countdownEl.innerHTML = `
                    <div class="countdown-text">GAME STARTS IN</div>
                    <div class="countdown-number">${data.countdown}</div>
                    <div class="countdown-players">${data.readyPlayers}/${data.totalPlayers} Ready</div>
                `;
                countdownEl.style.display = 'block';
            } else {
                countdownEl.style.display = 'none';
            }
        }
    }
    
    // ==================== GAME HUD ====================
    
    updateHealth(health) {
        const fill = document.getElementById('health-fill');
        const text = document.getElementById('health-text');
        const bar = document.querySelector('.health-bar');
        
        const healthValue = Math.max(0, health);
        
        if (fill) fill.style.width = `${healthValue}%`;
        if (text) text.textContent = Math.floor(healthValue);
        
        // Update health bar color class based on health level
        if (bar) {
            bar.classList.remove('health-high', 'health-medium', 'health-low', 'health-critical');
            
            if (healthValue > 70) {
                bar.classList.add('health-high');
            } else if (healthValue > 40) {
                bar.classList.add('health-medium');
            } else if (healthValue > 20) {
                bar.classList.add('health-low');
            } else {
                bar.classList.add('health-critical');
            }
        }
        
        // Damage effect
        if (health < 100) {
            this.showDamageVignette();
        }
    }
    
    updateAmmo(mag, reserve) {
        const magEl = document.getElementById('ammo-mag');
        const reserveEl = document.getElementById('ammo-reserve');
        const ammoDisplay = document.querySelector('.ammo-display');
        
        // Check if this is a melee weapon (infinity symbol)
        if (mag === '∞' || mag === Infinity) {
            if (magEl) magEl.textContent = '∞';
            if (reserveEl) reserveEl.textContent = '';
            if (ammoDisplay) ammoDisplay.classList.add('melee');
        } else {
            if (magEl) magEl.textContent = mag;
            if (reserveEl) reserveEl.textContent = reserve;
            if (ammoDisplay) ammoDisplay.classList.remove('melee');
        }
    }
    
    updateWeaponSlots(slots) {
        const slotsContainer = document.getElementById('weapon-slots');
        if (!slotsContainer) return;
        
        slotsContainer.innerHTML = slots.map((slot, index) => {
            if (!slot) return '';
            return `
                <div class="weapon-slot ${slot.isSelected ? 'selected' : ''}" data-slot="${index}">
                    <span class="weapon-slot-icon">${slot.isMelee ? '🔪' : '🔫'}</span>
                    <span class="weapon-slot-name">${slot.name}</span>
                    <span class="weapon-slot-key">${index === 0 ? '1' : '2'}</span>
                </div>
            `;
        }).join('');
    }
    
    updateWeaponName(name) {
        const el = document.getElementById('weapon-name');
        if (el) el.textContent = name.toUpperCase();
    }
    
    /**
     * Update crosshair style based on current weapon
     * Each weapon has a unique crosshair design
     * @param {string} weaponId - The weapon identifier (pistol, smg, assault, shotgun, sniper, rocket, knife)
     */
    updateCrosshair(weaponId) {
        const crosshair = document.getElementById('crosshair');
        if (!crosshair) return;
        
        // Set the data-weapon attribute which triggers CSS styles
        crosshair.dataset.weapon = weaponId || 'pistol';
        
        // Log for debugging
        console.log(`🎯 Crosshair updated: ${weaponId}`);
    }
    
    updateAbilityCooldown(slot, percent) {
        const slotNum = typeof slot === 'string' && slot.includes('slot') ? 
            (slot === 'slot1' ? '1' : '2') : slot;
        const el = document.getElementById(`ability-${slotNum}-cooldown`);
        const slotEl = document.getElementById(`hud-ability-${slotNum}`);
        
        if (el) {
            el.style.setProperty('--cooldown-height', `${percent}%`);
            el.style.setProperty('--cooldown-active', percent < 100 ? '1' : '0');
        }
        
        if (slotEl) {
            if (percent < 100) {
                slotEl.classList.add('on-cooldown');
                slotEl.classList.remove('ready');
            } else {
                slotEl.classList.remove('on-cooldown');
                slotEl.classList.add('ready');
            }
        }
    }
    
    /**
     * Update the HUD ability keybindings based on selected abilities
     * @param {string} slot1Ability - The ability in slot 1
     * @param {string} slot2Ability - The ability in slot 2
     */
    updateHudAbilityKeys(slot1Ability, slot2Ability) {
        // Initialize keybinding system if needed
        if (!this.keybindingSystem && typeof KeybindingSystem !== 'undefined') {
            this.keybindingSystem = new KeybindingSystem();
        }
        
        if (!this.keybindingSystem) return;
        
        const abilities = this.getAbilityDefinitions();
        
        // Update slot 1 key display - based on ability type
        const key1El = document.querySelector('#hud-ability-1 .ability-key');
        if (key1El && slot1Ability) {
            const keyDisplay = this.keybindingSystem.getAbilitySlotKeyDisplay(0, slot1Ability);
            key1El.textContent = keyDisplay;
        }
        
        // Update slot 2 key display - based on ability type
        const key2El = document.querySelector('#hud-ability-2 .ability-key');
        if (key2El && slot2Ability) {
            const keyDisplay = this.keybindingSystem.getAbilitySlotKeyDisplay(1, slot2Ability);
            key2El.textContent = keyDisplay;
        }
        
        // Update the ability icons
        const icon1El = document.getElementById('ability-1-icon');
        if (icon1El && slot1Ability) {
            const ability = abilities.find(a => a.id === slot1Ability);
            if (ability) icon1El.textContent = ability.icon;
        }
        
        const icon2El = document.getElementById('ability-2-icon');
        if (icon2El && slot2Ability) {
            const ability = abilities.find(a => a.id === slot2Ability);
            if (ability) icon2El.textContent = ability.icon;
        }
        
        console.log(`🎮 HUD Abilities updated:`);
        console.log(`  Slot 1: ${slot1Ability} (${key1El?.textContent})`);
        console.log(`  Slot 2: ${slot2Ability} (${key2El?.textContent})`);
    }
    
    showAbilityCooldown(slot, seconds) {
        const slotNum = slot === 'slot1' ? '1' : '2';
        const el = document.getElementById(`ability-${slotNum}-cooldown`);
        const slotEl = document.getElementById(`hud-ability-${slotNum}`);
        if (!el) return;
        
        // Set initial state - cooldown starts at 0% (fully covered)
        el.style.setProperty('--cooldown-height', '0%');
        el.style.setProperty('--cooldown-active', '1');
        
        if (slotEl) {
            slotEl.classList.add('on-cooldown');
            slotEl.classList.remove('ready');
        }
        
        const startTime = Date.now();
        const duration = seconds * 1000;
        
        const updateCooldown = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / duration, 1);
            
            // Progress fills from bottom to top (0% = fully covered, 100% = fully revealed)
            el.style.setProperty('--cooldown-height', `${progress * 100}%`);
            
            if (progress < 1) {
                requestAnimationFrame(updateCooldown);
            } else {
                // Cooldown complete - ability ready
                el.style.setProperty('--cooldown-active', '0');
                if (slotEl) {
                    slotEl.classList.remove('on-cooldown');
                    slotEl.classList.add('ready');
                }
            }
        };
        
        requestAnimationFrame(updateCooldown);
    }
    
    updateKills(kills) {
        const el = document.getElementById('kill-count');
        if (el) el.textContent = kills;
    }
    
    updateKD(kills, deaths) {
        this.updateKills(kills);
        // Could add a deaths display if needed in the future
    }
    
    updateTimer(seconds) {
        const el = document.getElementById('game-timer');
        if (el) {
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            el.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
        }
    }
    
    showHitMarker(bodyPart = 'torso') {
        const el = document.getElementById('hit-marker');
        if (el) {
            // Remove any previous body part classes
            el.classList.remove('hit-head', 'hit-torso', 'hit-legs');
            
            // Add body part specific class
            el.classList.add(`hit-${bodyPart}`);
            el.classList.add('active');
            
            // Longer display for headshots
            const duration = bodyPart === 'head' ? 300 : 150;
            setTimeout(() => {
                el.classList.remove('active');
                el.classList.remove(`hit-${bodyPart}`);
            }, duration);
        }
        
        // Show tick on crosshair
        this.showCrosshairTick(bodyPart);
        
        // Show floating text for headshots
        if (bodyPart === 'head') {
            this.showFloatingText('HEADSHOT!', 'headshot');
        }
    }
    
    showCrosshairTick(bodyPart = 'torso') {
        const crosshair = document.getElementById('crosshair');
        if (!crosshair) return;
        
        // Create tick element if it doesn't exist
        let tick = document.getElementById('crosshair-tick');
        if (!tick) {
            tick = document.createElement('div');
            tick.id = 'crosshair-tick';
            tick.className = 'crosshair-tick';
            tick.innerHTML = '✕';
            crosshair.appendChild(tick);
        }
        
        // Set color based on body part
        const colors = {
            head: '#ffcc00',
            torso: '#ffffff',
            legs: '#ff9966'
        };
        tick.style.color = colors[bodyPart] || colors.torso;
        
        // Show tick
        tick.classList.add('active');
        
        // Hide after animation
        setTimeout(() => {
            tick.classList.remove('active');
        }, bodyPart === 'head' ? 400 : 200);
    }
    
    showFloatingText(text, type = 'default') {
        const container = document.getElementById('game-container') || document.body;
        
        const floatText = document.createElement('div');
        floatText.className = `floating-text floating-${type}`;
        floatText.textContent = text;
        floatText.style.cssText = `
            position: fixed;
            top: 35%;
            left: 50%;
            transform: translateX(-50%);
            font-size: ${type === 'headshot' ? '2rem' : '1.5rem'};
            font-weight: bold;
            color: ${type === 'headshot' ? '#ffcc00' : '#fff'};
            text-shadow: 0 0 10px ${type === 'headshot' ? '#ff6600' : '#000'};
            pointer-events: none;
            z-index: 1000;
            animation: floatUp 1s ease-out forwards;
        `;
        
        container.appendChild(floatText);
        setTimeout(() => floatText.remove(), 1000);
    }
    
    showDamageVignette() {
        const el = document.getElementById('damage-vignette');
        if (el) {
            el.classList.add('active');
            setTimeout(() => el.classList.remove('active'), 300);
        }
    }
    
    showDamageIndicator() {
        // Show red screen flash when taking damage
        this.showDamageVignette();
    }
    
    showKillNotification() {
        // Show kill confirmation notification
        this.showNotification('ENEMY ELIMINATED', 'success');
        
        // Also show a quick visual feedback
        const el = document.getElementById('hit-marker');
        if (el) {
            el.classList.add('kill');
            setTimeout(() => el.classList.remove('kill'), 500);
        }
    }
    
    addKillFeedEntry(killer, victim, weapon = '') {
        const feed = document.getElementById('kill-feed');
        if (!feed) return;
        
        const entry = document.createElement('div');
        entry.className = 'kill-entry';
        entry.innerHTML = `
            <span>${this.escapeHtml(killer)}</span>
            ${weapon ? `<span style="color: var(--text-muted)">[${weapon}]</span>` : ''}
            <span>${this.escapeHtml(victim)}</span>
        `;
        
        feed.appendChild(entry);
        
        setTimeout(() => entry.remove(), 5000);
        
        while (feed.children.length > 5) {
            feed.firstChild.remove();
        }
    }
    
    showPauseMenu(show) {
        const menu = document.getElementById('pause-menu');
        if (menu) {
            menu.classList.toggle('active', show);
        }
    }
    
    togglePauseMenu(isPaused) {
        this.showPauseMenu(isPaused);
    }
    
    // ==================== DEATH SCREEN ====================
    
    showDeathScreen(killerName, countdown = 5) {
        const deathScreen = document.getElementById('death-screen');
        const killerNameEl = document.getElementById('death-killer-name');
        const countdownEl = document.getElementById('death-countdown-timer');
        
        if (!deathScreen) return;
        
        // Set killer name
        if (killerNameEl) {
            killerNameEl.textContent = killerName || 'Unknown';
        }
        
        // Set initial countdown
        if (countdownEl) {
            countdownEl.textContent = countdown;
        }
        
        // Initialize death screen abilities from current game state
        if (this.app.game && this.app.game.abilities) {
            this.deathSelectedAbilities = [
                this.app.game.abilities.slot1 || null,
                this.app.game.abilities.slot2 || null
            ];
        } else {
            this.deathSelectedAbilities = [...this.selectedAbilities];
        }
        this.deathCurrentSlot = 0;
        
        // Populate weapon loadout grid
        this.populateDeathWeaponGrid();
        
        // Populate ability grid
        this.populateDeathAbilityGrid();
        
        // Setup respawn button
        this.setupRespawnButton();
        
        // Show death screen
        deathScreen.classList.add('active');
        
        // Exit pointer lock so player can interact with UI
        if (document.pointerLockElement) {
            document.exitPointerLock();
        }
    }
    
    populateDeathWeaponGrid() {
        const grid = document.getElementById('death-weapon-grid');
        if (!grid) return;
        
        const weapons = this.getWeaponDefinitions();
        const ownedWeapons = this.getOwnedItems().weapons || ['pistol'];
        
        // Get currently selected weapon from game
        let currentWeapon = 'pistol';
        if (this.app.game && this.app.game.weaponSystem) {
            currentWeapon = this.app.game.weaponSystem.weaponSlots?.[0] || 
                           this.app.game.weaponSystem.currentWeapon || 'pistol';
        }
        
        // Filter out knife (always secondary) and show only primary weapons
        const primaryWeapons = weapons.filter(w => w.id !== 'knife');
        
        grid.innerHTML = primaryWeapons.map(weapon => {
            const isOwned = ownedWeapons.includes(weapon.id);
            const isSelected = weapon.id === currentWeapon;
            
            return `
                <div class="death-weapon-item ${isSelected ? 'selected' : ''} ${!isOwned ? 'locked' : ''}" 
                     data-weapon="${weapon.id}" data-owned="${isOwned}">
                    <span class="death-weapon-icon">${weapon.icon}</span>
                    <span class="death-weapon-name">${weapon.name}</span>
                    ${!isOwned ? '<span class="lock-icon">🔒</span>' : ''}
                </div>
            `;
        }).join('');
        
        // Add click handlers for weapon selection
        grid.querySelectorAll('.death-weapon-item').forEach(item => {
            item.addEventListener('click', () => {
                if (item.dataset.owned === 'false') return;
                
                // Deselect all
                grid.querySelectorAll('.death-weapon-item').forEach(i => i.classList.remove('selected'));
                
                // Select this one
                item.classList.add('selected');
                
                // Update the game's weapon selection for respawn
                const weaponId = item.dataset.weapon;
                if (this.app.game) {
                    this.app.game.pendingWeaponChange = weaponId;
                }
            });
        });
    }
    
    populateDeathAbilityGrid() {
        const grid = document.getElementById('death-ability-grid');
        if (!grid) return;
        
        const abilities = this.getAbilityDefinitions();
        const owned = this.getOwnedAbilities();
        
        grid.innerHTML = abilities.map(ability => {
            const isOwned = owned.includes(ability.id);
            const isSelected = this.deathSelectedAbilities.includes(ability.id);
            
            return `
                <div class="death-ability-item ${isSelected ? 'selected' : ''} ${!isOwned ? 'locked' : ''}" 
                     data-ability="${ability.id}" data-owned="${isOwned}">
                    <span class="death-ability-icon">${ability.icon}</span>
                    <span class="death-ability-name">${ability.name}</span>
                    ${!isOwned ? '<span class="lock-icon">🔒</span>' : ''}
                </div>
            `;
        }).join('');
        
        // Add click handlers for ability selection
        grid.querySelectorAll('.death-ability-item').forEach(item => {
            item.addEventListener('click', () => {
                if (item.dataset.owned === 'false') return;
                this.selectDeathAbility(item.dataset.ability);
            });
        });
        
        this.updateDeathAbilitySlots();
    }
    
    selectDeathAbility(abilityId) {
        // If already selected, deselect
        const existingIndex = this.deathSelectedAbilities.indexOf(abilityId);
        if (existingIndex !== -1) {
            this.deathSelectedAbilities[existingIndex] = null;
        } else {
            // Find empty slot or replace current slot
            const emptyIndex = this.deathSelectedAbilities.indexOf(null);
            if (emptyIndex !== -1) {
                this.deathSelectedAbilities[emptyIndex] = abilityId;
            } else {
                this.deathSelectedAbilities[this.deathCurrentSlot] = abilityId;
                this.deathCurrentSlot = (this.deathCurrentSlot + 1) % 2;
            }
        }
        
        // Update the game's abilities for respawn
        if (this.app.game) {
            this.app.game.pendingAbilityChange = [...this.deathSelectedAbilities];
        }
        
        this.updateDeathAbilitySlots();
        this.populateDeathAbilityGrid();
    }
    
    updateDeathAbilitySlots() {
        const abilities = this.getAbilityDefinitions();
        
        // Update slot 1
        const slot1Icon = document.getElementById('death-ability-1-icon');
        const slot1 = document.getElementById('death-slot-1');
        if (slot1Icon && this.deathSelectedAbilities[0]) {
            const ability = abilities.find(a => a.id === this.deathSelectedAbilities[0]);
            slot1Icon.textContent = ability?.icon || '?';
            slot1?.classList.add('filled');
        } else if (slot1Icon) {
            slot1Icon.textContent = '?';
            slot1?.classList.remove('filled');
        }
        
        // Update slot 2
        const slot2Icon = document.getElementById('death-ability-2-icon');
        const slot2 = document.getElementById('death-slot-2');
        if (slot2Icon && this.deathSelectedAbilities[1]) {
            const ability = abilities.find(a => a.id === this.deathSelectedAbilities[1]);
            slot2Icon.textContent = ability?.icon || '?';
            slot2?.classList.add('filled');
        } else if (slot2Icon) {
            slot2Icon.textContent = '?';
            slot2?.classList.remove('filled');
        }
    }
    
    setupRespawnButton() {
        const respawnBtn = document.getElementById('btn-respawn');
        if (!respawnBtn) return;
        
        // Remove old listener if exists
        const newBtn = respawnBtn.cloneNode(true);
        respawnBtn.parentNode.replaceChild(newBtn, respawnBtn);
        
        // Add new click handler
        newBtn.addEventListener('click', () => {
            if (this.app.game) {
                this.app.game.onRespawnClicked();
            }
        });
    }
    
    updateDeathCountdown(seconds) {
        // No longer used - keeping for backward compatibility
        const countdownEl = document.getElementById('death-countdown-timer');
        if (countdownEl) {
            countdownEl.textContent = Math.ceil(seconds);
        }
    }
    
    hideDeathScreen() {
        const deathScreen = document.getElementById('death-screen');
        if (deathScreen) {
            deathScreen.classList.remove('active');
        }
    }
    
    // ==================== GAME OVER ====================
    
    showGameOver(stats) {
        const title = document.getElementById('gameover-title');
        const kills = document.getElementById('stat-kills');
        const deaths = document.getElementById('stat-deaths');
        const credits = document.getElementById('stat-credits');
        
        // Set title based on win/lose
        if (title) {
            if (stats.winner) {
                title.textContent = stats.winner === 'none' ? 'MATCH CANCELLED' : 
                    (stats.isWinner ? 'VICTORY!' : 'DEFEAT');
            } else {
                title.textContent = 'MATCH COMPLETE';
            }
        }
        
        if (kills) kills.textContent = stats.kills || 0;
        if (deaths) deaths.textContent = stats.deaths || 0;
        
        // Award credits based on performance
        let earnedCredits = (stats.kills || 0) * 50 + 100;
        if (stats.isWinner) earnedCredits += 200; // Bonus for winning
        if (credits) credits.textContent = `+${earnedCredits}`;
        
        // Add to player credits
        this.setCredits(this.getCredits() + earnedCredits);
        
        this.showScreen('gameover');
    }
    
    // Show notification toast
    showNotification(message, type = 'info') {
        // Get or create notification container
        let container = document.getElementById('notification-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'notification-container';
            container.className = 'notification-container';
            document.body.appendChild(container);
        }
        
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification notification-${type}`;
        notification.innerHTML = `
            <span class="notification-icon">${this.getNotificationIcon(type)}</span>
            <span class="notification-text">${this.escapeHtml(message)}</span>
        `;
        
        container.appendChild(notification);
        
        // Animate in
        setTimeout(() => notification.classList.add('show'), 10);
        
        // Auto remove after 3 seconds
        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }
    
    getNotificationIcon(type) {
        switch (type) {
            case 'success': return '✓';
            case 'warning': return '⚠';
            case 'error': return '✕';
            case 'info':
            default: return 'ℹ';
        }
    }
    
    // Show XP popup animation
    showXPPopup(amount, reason = '') {
        const popup = document.createElement('div');
        popup.className = 'xp-popup';
        popup.innerHTML = `+${amount} XP${reason ? ` <span style="font-size: 0.7em; opacity: 0.7">(${reason})</span>` : ''}`;
        document.body.appendChild(popup);
        
        // Remove after animation
        setTimeout(() => popup.remove(), 1500);
    }
    
    // Animate level up
    animateLevelUp() {
        const levelEl = document.getElementById('player-level');
        if (levelEl) {
            levelEl.classList.add('level-up');
            setTimeout(() => levelEl.classList.remove('level-up'), 600);
        }
    }
    
    // Setup progression event listeners
    setupProgressionListeners() {
        document.addEventListener('xpGained', (e) => {
            this.showXPPopup(e.detail.amount, e.detail.reason);
        });
        
        document.addEventListener('levelUp', (e) => {
            this.animateLevelUp();
        });
        
        document.addEventListener('challengeCompleted', (e) => {
            // Challenge completion notification is handled in ProgressionSystem
        });
        
        document.addEventListener('abilityUnlocked', (e) => {
            // Ability unlock notification is handled in ProgressionSystem
        });
    }
    
    // ==================== DATA DEFINITIONS ====================
    
    // ==================== RARITY DEFINITIONS ====================
    
    getRarityInfo(rarity) {
        const rarities = {
            standard: { name: 'Standard', color: '#b0b0b0', bgColor: 'rgba(176, 176, 176, 0.15)', borderColor: '#b0b0b0' },
            rare: { name: 'Rare', color: '#4da6ff', bgColor: 'rgba(77, 166, 255, 0.15)', borderColor: '#4da6ff' },
            epic: { name: 'Epic', color: '#b44dff', bgColor: 'rgba(180, 77, 255, 0.15)', borderColor: '#b44dff' },
            legendary: { name: 'Legendary', color: '#ff9500', bgColor: 'rgba(255, 149, 0, 0.15)', borderColor: '#ff9500' }
        };
        return rarities[rarity] || rarities.standard;
    }
    
    getAbilityDefinitions() {
        // Abilities are ONLY obtainable through loot crates, not purchasable
        return [
            // Standard (Starter)
            { id: 'doubleJump', name: 'Double Jump', icon: '⬆️', desc: 'Jump again mid-air', actionType: 'jump', rarity: 'standard', starter: true },
            { id: 'dash', name: 'Dash', icon: '💨', desc: 'Quick burst of speed', actionType: 'action', rarity: 'standard', starter: true },
            // Rare
            { id: 'highJump', name: 'High Jump', icon: '🚀', desc: 'Jump extra high', actionType: 'jump', rarity: 'rare' },
            { id: 'slideBoost', name: 'Slide Boost', icon: '🛷', desc: 'Fast sliding maneuver', actionType: 'action', rarity: 'rare' },
            { id: 'wallClimb', name: 'Wall Climb', icon: '🧗', desc: 'Climb vertical surfaces', actionType: 'action', rarity: 'rare' },
            { id: 'wallRide', name: 'Wall Ride', icon: '🛹', desc: 'Slide along walls horizontally', actionType: 'action', rarity: 'rare' },
            { id: 'speedSurge', name: 'Speed Surge', icon: '⏩', desc: '2x speed for 4 seconds', actionType: 'action', rarity: 'rare' },
            // Epic
            { id: 'grapple', name: 'Grapple', icon: '🪝', desc: 'Pull yourself to surfaces', actionType: 'action', rarity: 'epic' },
            { id: 'grab', name: 'Grab', icon: '🤜', desc: 'Stun and grab nearby enemies', actionType: 'action', rarity: 'epic' },
            { id: 'shield', name: 'Shield', icon: '🛡️', desc: 'Temporary protection', actionType: 'action', rarity: 'epic' },
            { id: 'groundPound', name: 'Ground Pound', icon: '💥', desc: 'Slam down with force', actionType: 'action', rarity: 'epic' },
            { id: 'blink', name: 'Blink', icon: '⚡', desc: 'Short-range teleport', actionType: 'action', rarity: 'epic' },
            { id: 'decoy', name: 'Decoy', icon: '👥', desc: 'Spawn a hologram clone', actionType: 'action', rarity: 'epic' },
            // Legendary
            { id: 'invisibility', name: 'Invisibility', icon: '👻', desc: 'Become invisible briefly', actionType: 'action', rarity: 'legendary' },
            { id: 'trap', name: 'Trap', icon: '⚡', desc: 'Place damaging traps', actionType: 'action', rarity: 'legendary' },
            { id: 'timeRewind', name: 'Time Rewind', icon: '⏪', desc: 'Return to past position', actionType: 'action', rarity: 'legendary' },
            { id: 'empBlast', name: 'EMP Blast', icon: '📡', desc: 'Disable enemy abilities', actionType: 'action', rarity: 'legendary' },
            { id: 'gravityWell', name: 'Gravity Well', icon: '🕳️', desc: 'Pull enemies toward center', actionType: 'action', rarity: 'legendary' }
        ];
    }
    
    getWeaponDefinitions() {
        // Weapons can be purchased or unlocked. Knife and Pistol are starters.
        return [
            { id: 'knife', name: 'Combat Knife', icon: '🔪', desc: 'Silent and deadly melee', rarity: 'standard', starter: true },
            { id: 'pistol', name: 'Pistol', icon: '🔫', desc: 'Reliable sidearm', rarity: 'standard', starter: true },
            { id: 'smg', name: 'Vector SMG', icon: '🔫', desc: 'High fire rate', rarity: 'rare', coinPrice: 2500, diamondPrice: 125 },
            { id: 'assault', name: 'AR-15', icon: '🔫', desc: 'Balanced assault rifle', rarity: 'rare', coinPrice: 3500, diamondPrice: 175 },
            { id: 'shotgun', name: 'Striker', icon: '🔫', desc: 'Devastating close range', rarity: 'rare', coinPrice: 3000, diamondPrice: 150 },
            { id: 'sniper', name: 'Longshot', icon: '🎯', desc: 'One shot potential', rarity: 'epic', coinPrice: 7500, diamondPrice: 375 },
            { id: 'rocket', name: 'Havoc RPG', icon: '🚀', desc: 'Explosive damage', rarity: 'epic', coinPrice: 10000, diamondPrice: 500 }
        ];
    }
    
    getSkinDefinitions() {
        // Character skins with rarity tiers and prices
        return [
            // Standard (White)
            { id: 'default', name: 'Default', icon: '👤', desc: 'Standard operative', rarity: 'standard', type: 'character', starter: true },
            { id: 'tactical_grey', name: 'Tactical Grey', icon: '🔘', desc: 'Urban camo pattern', rarity: 'standard', type: 'character', coinPrice: 1000, diamondPrice: 50 },
            { id: 'desert_sand', name: 'Desert Sand', icon: '🏜️', desc: 'Arid environment gear', rarity: 'standard', type: 'character', coinPrice: 1000, diamondPrice: 50 },
            // Rare (Blue)
            { id: 'neon_cyan', name: 'Neon Cyan', icon: '🔷', desc: 'Cyan glow effect', rarity: 'rare', type: 'character', coinPrice: 2500, diamondPrice: 125 },
            { id: 'neon_magenta', name: 'Neon Magenta', icon: '💜', desc: 'Magenta glow effect', rarity: 'rare', type: 'character', coinPrice: 2500, diamondPrice: 125 },
            { id: 'arctic_ops', name: 'Arctic Ops', icon: '❄️', desc: 'Winter specialist gear', rarity: 'rare', type: 'character', coinPrice: 2500, diamondPrice: 125 },
            // Epic (Purple)
            { id: 'chrome', name: 'Chrome', icon: '💿', desc: 'Reflective chrome finish', rarity: 'epic', type: 'character', coinPrice: 7500, diamondPrice: 375 },
            { id: 'inferno', name: 'Inferno', icon: '🔥', desc: 'Flame pattern skin', rarity: 'epic', type: 'character', coinPrice: 7500, diamondPrice: 375 },
            { id: 'phantom', name: 'Phantom', icon: '👻', desc: 'Ghostly appearance', rarity: 'epic', type: 'character', coinPrice: 7500, diamondPrice: 375 },
            // Legendary (Orange/Gold)
            { id: 'gold', name: 'Golden Elite', icon: '⭐', desc: 'Premium gold finish', rarity: 'legendary', type: 'character', coinPrice: 20000, diamondPrice: 1000 },
            { id: 'void', name: 'Void Walker', icon: '🌑', desc: 'Dark matter skin', rarity: 'legendary', type: 'character', coinPrice: 20000, diamondPrice: 1000 },
            { id: 'celestial', name: 'Celestial', icon: '✨', desc: 'Cosmic energy aura', rarity: 'legendary', type: 'character', coinPrice: 20000, diamondPrice: 1000 }
        ];
    }
    
    getGunSkinDefinitions() {
        // Gun skins with rarity tiers and prices
        return [
            // Standard (White)
            { id: 'gun_default', name: 'Factory New', icon: '🔫', desc: 'Standard issue', rarity: 'standard', type: 'gun', starter: true },
            { id: 'gun_matte_black', name: 'Matte Black', icon: '⬛', desc: 'Sleek black finish', rarity: 'standard', type: 'gun', coinPrice: 800, diamondPrice: 40 },
            // Rare (Blue)
            { id: 'gun_blue_steel', name: 'Blue Steel', icon: '🔹', desc: 'Polished blue metal', rarity: 'rare', type: 'gun', coinPrice: 2000, diamondPrice: 100 },
            { id: 'gun_forest', name: 'Forest Camo', icon: '🌲', desc: 'Woodland pattern', rarity: 'rare', type: 'gun', coinPrice: 2000, diamondPrice: 100 },
            // Epic (Purple)
            { id: 'gun_plasma', name: 'Plasma Core', icon: '💫', desc: 'Energy weapon look', rarity: 'epic', type: 'gun', coinPrice: 6000, diamondPrice: 300 },
            { id: 'gun_dragon', name: 'Dragon Scale', icon: '🐉', desc: 'Mythical pattern', rarity: 'epic', type: 'gun', coinPrice: 6000, diamondPrice: 300 },
            // Legendary (Orange/Gold)
            { id: 'gun_gold', name: 'Pure Gold', icon: '🏆', desc: 'Solid gold plating', rarity: 'legendary', type: 'gun', coinPrice: 15000, diamondPrice: 750 },
            { id: 'gun_aurora', name: 'Aurora', icon: '🌌', desc: 'Northern lights effect', rarity: 'legendary', type: 'gun', coinPrice: 15000, diamondPrice: 750 }
        ];
    }
    
    getCrateDefinitions() {
        // Loot crates - Basic uses COINS only, others use DIAMONDS only
        return [
            { 
                id: 'basic_crate', 
                name: 'Basic Crate', 
                icon: '📦', 
                desc: 'Common rewards, chance for rare items', 
                coinPrice: 500,
                diamondPrice: null, // Coins only
                rarity: 'standard',
                dropRates: {
                    standard: 0.60,
                    rare: 0.30,
                    epic: 0.08,
                    legendary: 0.02,
                    abilityChance: 0.10
                }
            },
            { 
                id: 'rare_crate', 
                name: 'Rare Crate', 
                icon: '🎁', 
                desc: 'Better odds for rare and epic items', 
                coinPrice: null, // Diamonds only
                diamondPrice: 50,
                rarity: 'rare',
                dropRates: {
                    standard: 0.30,
                    rare: 0.45,
                    epic: 0.20,
                    legendary: 0.05,
                    abilityChance: 0.20
                }
            },
            { 
                id: 'epic_crate', 
                name: 'Epic Crate', 
                icon: '💎', 
                desc: 'High chance for epic items', 
                coinPrice: null, // Diamonds only
                diamondPrice: 150,
                rarity: 'epic',
                dropRates: {
                    standard: 0.10,
                    rare: 0.30,
                    epic: 0.45,
                    legendary: 0.15,
                    abilityChance: 0.35
                }
            },
            { 
                id: 'legendary_crate', 
                name: 'Legendary Crate', 
                icon: '👑', 
                desc: 'Guaranteed rare or better, high legendary chance', 
                coinPrice: null, // Diamonds only
                diamondPrice: 400,
                rarity: 'legendary',
                dropRates: {
                    standard: 0.00,
                    rare: 0.20,
                    epic: 0.50,
                    legendary: 0.30,
                    abilityChance: 0.50
                }
            }
        ];
    }
    
    // Diamond purchase packages (real money)
    getDiamondPackages() {
        return [
            { id: 'diamonds_100', amount: 100, price: 0.99, bonus: 0, label: '100 💎' },
            { id: 'diamonds_500', amount: 500, price: 4.99, bonus: 50, label: '550 💎', popular: false },
            { id: 'diamonds_1200', amount: 1200, price: 9.99, bonus: 200, label: '1,400 💎', popular: true },
            { id: 'diamonds_2500', amount: 2500, price: 19.99, bonus: 500, label: '3,000 💎', popular: false },
            { id: 'diamonds_6500', amount: 6500, price: 49.99, bonus: 1500, label: '8,000 💎', best: true },
            { id: 'diamonds_14000', amount: 14000, price: 99.99, bonus: 4000, label: '18,000 💎', best: false }
        ];
    }
    
    // ==================== PURCHASE MODAL SYSTEM ====================
    
    showPurchaseModal(type, data) {
        this.closePurchaseModal();
        
        const modal = document.createElement('div');
        modal.className = 'purchase-modal';
        modal.id = 'purchase-modal';
        
        let content = '';
        
        if (type === 'diamonds') {
            content = this.buildDiamondPurchaseModal();
        } else if (type === 'crate') {
            content = this.buildCratePurchaseModal(data);
        } else if (type === 'crate-open') {
            content = this.buildCrateOpenModal(data);
        }
        
        modal.innerHTML = `
            <div class="purchase-modal-overlay">
                <div class="purchase-modal-content">
                    <button class="modal-close-btn" id="close-purchase-modal">✕</button>
                    ${content}
                </div>
            </div>
        `;
        
        document.body.appendChild(modal);
        setTimeout(() => modal.classList.add('active'), 10);
        
        // Close button
        modal.querySelector('#close-purchase-modal').addEventListener('click', () => this.closePurchaseModal());
        modal.querySelector('.purchase-modal-overlay').addEventListener('click', (e) => {
            if (e.target.classList.contains('purchase-modal-overlay')) this.closePurchaseModal();
        });
        
        // Bind specific events
        if (type === 'diamonds') {
            this.bindDiamondPurchaseEvents();
        } else if (type === 'crate') {
            this.bindCratePurchaseEvents(data);
        } else if (type === 'crate-open') {
            this.bindCrateOpenEvents(data);
        }
    }
    
    closePurchaseModal() {
        const modal = document.getElementById('purchase-modal');
        if (modal) {
            modal.classList.remove('active');
            setTimeout(() => modal.remove(), 300);
        }
    }
    
    buildDiamondPurchaseModal() {
        const packages = this.getDiamondPackages();
        
        return `
            <div class="purchase-header">
                <span class="purchase-icon">💎</span>
                <h2>BUY DIAMONDS</h2>
            </div>
            <div class="diamond-packages">
                ${packages.map(pkg => `
                    <div class="diamond-package ${pkg.popular ? 'popular' : ''} ${pkg.best ? 'best-value' : ''}" data-package="${pkg.id}">
                        ${pkg.popular ? '<span class="package-badge">POPULAR</span>' : ''}
                        ${pkg.best ? '<span class="package-badge best">BEST VALUE</span>' : ''}
                        <div class="package-diamonds">
                            <span class="diamond-icon">💎</span>
                            <span class="diamond-amount">${(pkg.amount + pkg.bonus).toLocaleString()}</span>
                            ${pkg.bonus > 0 ? `<span class="bonus-tag">+${pkg.bonus} BONUS</span>` : ''}
                        </div>
                        <button class="btn btn-purchase" data-package="${pkg.id}" data-price="${pkg.price}">
                            $${pkg.price.toFixed(2)}
                        </button>
                    </div>
                `).join('')}
            </div>
            <div class="purchase-status" id="purchase-status"></div>
        `;
    }
    
    buildCratePurchaseModal(data) {
        const crate = this.getCrateDefinitions().find(c => c.id === data.crateId);
        if (!crate) return '';
        
        const coins = this.getCoins();
        const diamonds = this.getDiamonds();
        const canAffordCoins = crate.coinPrice && coins >= crate.coinPrice;
        const canAffordDiamonds = crate.diamondPrice && diamonds >= crate.diamondPrice;
        
        return `
            <div class="purchase-header rarity-${crate.rarity}">
                <span class="purchase-icon">${crate.icon}</span>
                <h2>PURCHASE ${crate.name.toUpperCase()}</h2>
            </div>
            <div class="crate-purchase-preview rarity-${crate.rarity}">
                <div class="crate-3d-preview">
                    <span class="big-crate-icon">${crate.icon}</span>
                </div>
                <p class="crate-desc">${crate.desc}</p>
            </div>
            <div class="quantity-selector">
                <span class="qty-label">Quantity:</span>
                <div class="qty-buttons">
                    <button class="qty-btn ${data.quantity === 1 ? 'active' : ''}" data-qty="1">x1</button>
                    <button class="qty-btn ${data.quantity === 5 ? 'active' : ''}" data-qty="5">x5</button>
                    <button class="qty-btn ${data.quantity === 10 ? 'active' : ''}" data-qty="10">x10</button>
                </div>
            </div>
            <div class="purchase-total">
                <span class="total-label">Total:</span>
                <span class="total-amount" id="purchase-total">
                    ${crate.coinPrice ? `<span class="currency-icon">🪙</span> ${(crate.coinPrice * data.quantity).toLocaleString()}` : ''}
                    ${crate.diamondPrice ? `<span class="currency-icon">💎</span> ${(crate.diamondPrice * data.quantity).toLocaleString()}` : ''}
                </span>
            </div>
            <div class="purchase-actions">
                ${crate.coinPrice ? `
                    <button class="btn btn-purchase-confirm coins ${!canAffordCoins ? 'disabled' : ''}" 
                            data-currency="coins" ${!canAffordCoins ? 'disabled' : ''}>
                        <span class="currency-icon">🪙</span> BUY WITH COINS
                    </button>
                ` : ''}
                ${crate.diamondPrice ? `
                    <button class="btn btn-purchase-confirm diamonds ${!canAffordDiamonds ? 'disabled' : ''}" 
                            data-currency="diamonds" ${!canAffordDiamonds ? 'disabled' : ''}>
                        <span class="currency-icon">💎</span> BUY WITH DIAMONDS
                    </button>
                ` : ''}
            </div>
            <div class="purchase-status" id="purchase-status"></div>
        `;
    }
    
    buildCrateOpenModal(data) {
        const crate = this.getCrateDefinitions().find(c => c.id === data.crateId);
        if (!crate) return '';
        
        const count = this.getCrateCount(data.crateId);
        
        return `
            <div class="crate-open-container rarity-${crate.rarity}">
                <div class="crate-open-header">
                    <span class="crate-icon">${crate.icon}</span>
                    <h2>${crate.name}</h2>
                    <span class="crate-owned">You own: ${count}</span>
                </div>
                <div class="crate-open-preview" id="crate-preview">
                    <div class="crate-3d">
                        <div class="crate-box" id="crate-box">
                            <div class="crate-lid"></div>
                            <div class="crate-body">
                                <span class="crate-emblem">${crate.icon}</span>
                            </div>
                        </div>
                        <div class="crate-glow-effect"></div>
                    </div>
                </div>
                <div class="crate-open-quantity">
                    <span class="qty-label">Open:</span>
                    <div class="qty-buttons">
                        <button class="qty-btn active" data-open-qty="1" ${count < 1 ? 'disabled' : ''}>x1</button>
                        <button class="qty-btn" data-open-qty="5" ${count < 5 ? 'disabled' : ''}>x5</button>
                        <button class="qty-btn" data-open-qty="10" ${count < 10 ? 'disabled' : ''}>x10</button>
                    </div>
                </div>
                <button class="btn btn-open-crate-big" id="btn-open-crate-confirm" data-crate="${crate.id}" data-qty="1">
                    <span class="open-icon">🔓</span>
                    <span class="open-text">OPEN CRATE</span>
                </button>
            </div>
            <div class="crate-rewards-container" id="crate-rewards" style="display: none;">
                <h2 class="rewards-title">YOU GOT!</h2>
                <div class="rewards-grid" id="rewards-grid"></div>
                <button class="btn btn-claim-all" id="btn-claim-rewards">CLAIM ALL</button>
            </div>
        `;
    }
    
    bindDiamondPurchaseEvents() {
        document.querySelectorAll('.btn-purchase').forEach(btn => {
            btn.addEventListener('click', () => {
                const packageId = btn.dataset.package;
                const price = parseFloat(btn.dataset.price);
                this.initiateDiamondPurchase(packageId, price);
            });
        });
    }
    
    bindCratePurchaseEvents(data) {
        const modal = document.getElementById('purchase-modal');
        if (!modal) return;
        
        // Quantity buttons
        modal.querySelectorAll('.qty-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                modal.querySelectorAll('.qty-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                data.quantity = parseInt(btn.dataset.qty);
                this.updateCratePurchaseTotal(data);
            });
        });
        
        // Purchase buttons
        modal.querySelectorAll('.btn-purchase-confirm').forEach(btn => {
            btn.addEventListener('click', () => {
                const currency = btn.dataset.currency;
                this.confirmCratePurchase(data.crateId, data.quantity, currency);
            });
        });
    }
    
    bindCrateOpenEvents(data) {
        const modal = document.getElementById('purchase-modal');
        if (!modal) return;
        
        let selectedQty = 1;
        
        // Quantity buttons
        modal.querySelectorAll('[data-open-qty]').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.disabled) return;
                modal.querySelectorAll('[data-open-qty]').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                selectedQty = parseInt(btn.dataset.openQty);
                const openBtn = modal.querySelector('#btn-open-crate-confirm');
                if (openBtn) openBtn.dataset.qty = selectedQty;
            });
        });
        
        // Open button
        const openBtn = modal.querySelector('#btn-open-crate-confirm');
        if (openBtn) {
            openBtn.addEventListener('click', () => {
                this.startCrateOpenAnimation(data.crateId, parseInt(openBtn.dataset.qty));
            });
        }
    }
    
    updateCratePurchaseTotal(data) {
        const crate = this.getCrateDefinitions().find(c => c.id === data.crateId);
        const totalEl = document.getElementById('purchase-total');
        if (!crate || !totalEl) return;
        
        let html = '';
        if (crate.coinPrice) {
            html += `<span class="currency-icon">🪙</span> ${(crate.coinPrice * data.quantity).toLocaleString()}`;
        }
        if (crate.diamondPrice) {
            html += `<span class="currency-icon">💎</span> ${(crate.diamondPrice * data.quantity).toLocaleString()}`;
        }
        totalEl.innerHTML = html;
        
        // Update button states
        const coins = this.getCoins();
        const diamonds = this.getDiamonds();
        
        const coinsBtn = document.querySelector('.btn-purchase-confirm.coins');
        const diamondsBtn = document.querySelector('.btn-purchase-confirm.diamonds');
        
        if (coinsBtn && crate.coinPrice) {
            const canAfford = coins >= crate.coinPrice * data.quantity;
            coinsBtn.classList.toggle('disabled', !canAfford);
            coinsBtn.disabled = !canAfford;
        }
        
        if (diamondsBtn && crate.diamondPrice) {
            const canAfford = diamonds >= crate.diamondPrice * data.quantity;
            diamondsBtn.classList.toggle('disabled', !canAfford);
            diamondsBtn.disabled = !canAfford;
        }
    }
    
    // ==================== PAYMENT PROCESSING ====================
    
    async initiateDiamondPurchase(packageId, price) {
        const statusEl = document.getElementById('purchase-status');
        if (statusEl) {
            statusEl.innerHTML = `
                <div class="status-step active">
                    <span class="step-icon">⏳</span>
                    <span class="step-text">Initializing payment...</span>
                </div>
            `;
        }
        
        try {
            // Step 1: Create payment intent
            this.updatePaymentStatus('Creating secure checkout...', 'loading');
            
            const pkg = this.getDiamondPackages().find(p => p.id === packageId);
            if (!pkg) throw new Error('Invalid package');
            
            // Simulate API call to create Stripe checkout session
            // In production, this would call your server
            const response = await this.createStripeCheckout(pkg);
            
            if (response.url) {
                this.updatePaymentStatus('Redirecting to payment...', 'loading');
                // Redirect to Stripe Checkout
                window.location.href = response.url;
            } else if (response.clientSecret) {
                // Handle embedded checkout
                this.updatePaymentStatus('Opening payment form...', 'loading');
                await this.handleEmbeddedCheckout(response.clientSecret, pkg);
            } else {
                // Demo mode - simulate successful purchase
                this.updatePaymentStatus('Processing payment...', 'loading');
                await this.simulatePayment(pkg);
            }
            
        } catch (error) {
            this.updatePaymentStatus(`Error: ${error.message}`, 'error');
        }
    }
    
    async createStripeCheckout(pkg) {
        // In production, this would call your server to create a Stripe Checkout Session
        // For demo, we'll simulate the flow
        try {
            const response = await fetch('/api/create-checkout-session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    packageId: pkg.id,
                    amount: pkg.price,
                    diamonds: pkg.amount + pkg.bonus
                })
            });
            
            if (response.ok) {
                return await response.json();
            }
        } catch (e) {
            console.log('Server not available, using demo mode');
        }
        
        // Demo mode fallback
        return { demo: true };
    }
    
    async simulatePayment(pkg) {
        // Demo mode: simulate payment process
        await this.delay(1000);
        this.updatePaymentStatus('Verifying payment...', 'loading');
        await this.delay(1000);
        this.updatePaymentStatus('Adding diamonds to account...', 'loading');
        await this.delay(500);
        
        // Add diamonds
        this.addDiamonds(pkg.amount + pkg.bonus);
        
        this.updatePaymentStatus(`✓ ${pkg.amount + pkg.bonus} diamonds added!`, 'success');
        
        // Refresh shop after a moment
        setTimeout(() => {
            this.closePurchaseModal();
            this.populateShop();
            this.showNotification(`Purchased ${pkg.amount + pkg.bonus} diamonds!`, 'success');
        }, 1500);
    }
    
    updatePaymentStatus(message, state) {
        const statusEl = document.getElementById('purchase-status');
        if (!statusEl) return;
        
        const icons = {
            loading: '<div class="spinner-small"></div>',
            success: '<span class="step-icon success">✓</span>',
            error: '<span class="step-icon error">✕</span>'
        };
        
        statusEl.innerHTML = `
            <div class="status-step ${state}">
                ${icons[state] || '<span class="step-icon">⏳</span>'}
                <span class="step-text">${message}</span>
            </div>
        `;
    }
    
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    
    // ==================== CRATE PURCHASE & OPENING ====================
    
    confirmCratePurchase(crateId, quantity, currency) {
        const crate = this.getCrateDefinitions().find(c => c.id === crateId);
        if (!crate) return;
        
        const price = currency === 'coins' ? crate.coinPrice : crate.diamondPrice;
        const totalCost = price * quantity;
        
        let success = false;
        if (currency === 'coins') {
            success = this.spendCoins(totalCost);
        } else {
            success = this.spendDiamonds(totalCost);
        }
        
        if (!success) {
            this.updatePaymentStatus(`Not enough ${currency}!`, 'error');
            return;
        }
        
        // Add crates to inventory
        this.addCrateToInventory(crateId, quantity);
        
        this.updatePaymentStatus(`✓ Purchased ${quantity}x ${crate.name}!`, 'success');
        
        setTimeout(() => {
            this.closePurchaseModal();
            // Open the crate opening modal
            this.showPurchaseModal('crate-open', { crateId, quantity });
        }, 1000);
    }
    
    async startCrateOpenAnimation(crateId, quantity) {
        const cratePreview = document.getElementById('crate-preview');
        const crateBox = document.getElementById('crate-box');
        const rewardsContainer = document.getElementById('crate-rewards');
        const rewardsGrid = document.getElementById('rewards-grid');
        const openBtn = document.getElementById('btn-open-crate-confirm');
        
        if (!crateBox || !rewardsContainer || !rewardsGrid) return;
        
        // Disable button during animation
        if (openBtn) openBtn.disabled = true;
        
        // Collect all rewards
        const allRewards = [];
        
        for (let i = 0; i < quantity; i++) {
            const reward = this.openSingleCrate(crateId);
            if (reward) allRewards.push(reward);
        }
        
        // Start animation
        crateBox.classList.add('shaking');
        await this.delay(800);
        
        crateBox.classList.remove('shaking');
        crateBox.classList.add('opening');
        await this.delay(600);
        
        // Hide crate, show rewards
        if (cratePreview) cratePreview.style.display = 'none';
        document.querySelector('.crate-open-quantity')?.style.setProperty('display', 'none');
        if (openBtn) openBtn.style.display = 'none';
        
        rewardsContainer.style.display = 'block';
        
        // Animate rewards appearing
        rewardsGrid.innerHTML = allRewards.map((reward, index) => `
            <div class="reward-card rarity-${reward.rarity}" style="animation-delay: ${index * 0.1}s">
                <div class="reward-glow"></div>
                <span class="reward-icon">${reward.icon}</span>
                <span class="reward-name">${reward.name}</span>
                <span class="reward-rarity">${this.getRarityInfo(reward.rarity).name}</span>
                <span class="reward-type">${reward.type}</span>
                ${reward.duplicate ? '<span class="duplicate-tag">DUPLICATE</span>' : '<span class="new-tag">NEW!</span>'}
            </div>
        `).join('');
        
        // Skip animation on click
        const skipHandler = () => {
            rewardsGrid.querySelectorAll('.reward-card').forEach(card => {
                card.style.animationDelay = '0s';
                card.classList.add('shown');
            });
        };
        rewardsContainer.addEventListener('click', skipHandler, { once: true });
        
        // Claim button
        document.getElementById('btn-claim-rewards')?.addEventListener('click', () => {
            this.closePurchaseModal();
            this.populateShop();
        });
    }
    
    openSingleCrate(crateId) {
        // Check if player has this crate
        if (!this.removeCrateFromInventory(crateId)) {
            return null;
        }
        
        const crateDef = this.getCrateDefinitions().find(c => c.id === crateId);
        if (!crateDef) return null;
        
        const dropRates = crateDef.dropRates;
        
        // Determine rarity
        const rarityRoll = Math.random();
        let rarity;
        if (rarityRoll < dropRates.standard) {
            rarity = 'standard';
        } else if (rarityRoll < dropRates.standard + dropRates.rare) {
            rarity = 'rare';
        } else if (rarityRoll < dropRates.standard + dropRates.rare + dropRates.epic) {
            rarity = 'epic';
        } else {
            rarity = 'legendary';
        }
        
        // Determine if ability or item
        const isAbility = Math.random() < dropRates.abilityChance;
        
        let reward = null;
        
        if (isAbility) {
            const abilities = this.getAbilityDefinitions().filter(a => a.rarity === rarity && !a.starter);
            if (abilities.length > 0) {
                const ability = abilities[Math.floor(Math.random() * abilities.length)];
                const owned = this.getOwnedItems().abilities;
                const duplicate = owned.includes(ability.id);
                
                if (!duplicate) {
                    this.addItemToInventory('abilities', ability.id);
                }
                
                reward = {
                    ...ability,
                    type: 'ABILITY',
                    duplicate,
                    coins: duplicate ? this.getDuplicateValue(rarity) : 0
                };
                
                if (duplicate) {
                    this.addCoins(this.getDuplicateValue(rarity));
                }
            }
        }
        
        if (!reward) {
            // Roll for item type
            const itemRoll = Math.random();
            
            if (itemRoll < 0.35) {
                // Character skin
                const skins = this.getSkinDefinitions().filter(s => s.rarity === rarity);
                if (skins.length > 0) {
                    const skin = skins[Math.floor(Math.random() * skins.length)];
                    const owned = this.getOwnedItems().skins;
                    const duplicate = owned.includes(skin.id);
                    
                    if (!duplicate) {
                        this.addItemToInventory('skins', skin.id);
                    } else {
                        this.addCoins(this.getDuplicateValue(rarity));
                    }
                    
                    reward = { ...skin, type: 'CHARACTER SKIN', duplicate };
                }
            } else if (itemRoll < 0.65) {
                // Gun skin
                const gunSkins = this.getGunSkinDefinitions().filter(s => s.rarity === rarity);
                if (gunSkins.length > 0) {
                    const skin = gunSkins[Math.floor(Math.random() * gunSkins.length)];
                    const owned = this.getOwnedItems().gunSkins;
                    const duplicate = owned.includes(skin.id);
                    
                    if (!duplicate) {
                        this.addItemToInventory('gunSkins', skin.id);
                    } else {
                        this.addCoins(this.getDuplicateValue(rarity));
                    }
                    
                    reward = { ...skin, type: 'GUN SKIN', duplicate };
                }
            } else if (itemRoll < 0.85) {
                // Coins
                const coins = this.getCoinDrop(rarity);
                this.addCoins(coins);
                reward = { name: `${coins} Coins`, icon: '🪙', rarity, type: 'CURRENCY', duplicate: false };
            } else {
                // XP
                const xp = this.getXPDrop(rarity);
                if (this.app.progression) {
                    this.app.progression.addXP(xp, 'Loot Crate');
                }
                reward = { name: `${xp} XP`, icon: '✨', rarity, type: 'BONUS XP', duplicate: false };
            }
        }
        
        // Fallback to coins
        if (!reward) {
            const coins = this.getCoinDrop(rarity);
            this.addCoins(coins);
            reward = { name: `${coins} Coins`, icon: '🪙', rarity, type: 'CURRENCY', duplicate: false };
        }
        
        return reward;
    }
    
    // ==================== INVENTORY MANAGEMENT ====================
    
    getInventory() {
        const saved = localStorage.getItem('dualedge_inventory');
        if (saved) {
            try {
                const inv = JSON.parse(saved);
                // Ensure all fields exist with defaults
                return {
                    abilities: inv.abilities || ['doubleJump', 'dash'],
                    weapons: inv.weapons || this.getWeaponDefinitions().filter(w => w.starter).map(w => w.id),
                    skins: inv.skins || ['default'],
                    gunSkins: inv.gunSkins || ['gun_default'],
                    crates: inv.crates || [],
                    coins: inv.coins ?? 1000,
                    diamonds: inv.diamonds ?? 50
                };
            } catch (e) {
                console.error('Failed to parse inventory:', e);
            }
        }
        return {
            abilities: ['doubleJump', 'dash'], // Starter abilities
            weapons: this.getWeaponDefinitions().filter(w => w.starter).map(w => w.id),
            skins: ['default'],
            gunSkins: ['gun_default'],
            crates: [],
            coins: 1000,
            diamonds: 50
        };
    }
    
    saveInventory(inventory) {
        localStorage.setItem('dualedge_inventory', JSON.stringify(inventory));
    }
    
    // ==================== CURRENCY MANAGEMENT ====================
    
    getCoins() {
        return this.getInventory().coins ?? 1000;
    }
    
    setCoins(amount) {
        const inventory = this.getInventory();
        inventory.coins = Math.max(0, amount);
        this.saveInventory(inventory);
        this.updateCurrencyDisplays();
    }
    
    addCoins(amount) {
        this.setCoins(this.getCoins() + amount);
    }
    
    spendCoins(amount) {
        if (this.getCoins() < amount) return false;
        this.setCoins(this.getCoins() - amount);
        return true;
    }
    
    getDiamonds() {
        return this.getInventory().diamonds ?? 50;
    }
    
    setDiamonds(amount) {
        const inventory = this.getInventory();
        inventory.diamonds = Math.max(0, amount);
        this.saveInventory(inventory);
        this.updateCurrencyDisplays();
    }
    
    addDiamonds(amount) {
        this.setDiamonds(this.getDiamonds() + amount);
    }
    
    spendDiamonds(amount) {
        if (this.getDiamonds() < amount) return false;
        this.setDiamonds(this.getDiamonds() - amount);
        return true;
    }
    
    // Legacy credits methods for backwards compatibility
    getCredits() {
        return this.getCoins();
    }
    
    setCredits(amount) {
        this.setCoins(amount);
    }
    
    updateCurrencyDisplays() {
        // Update all currency displays on the page
        const coins = this.getCoins();
        const diamonds = this.getDiamonds();
        
        document.querySelectorAll('.coins-amount').forEach(el => el.textContent = coins.toLocaleString());
        document.querySelectorAll('.diamonds-amount').forEach(el => el.textContent = diamonds.toLocaleString());
        
        // Legacy credits display
        const menuCredits = document.getElementById('menu-credits');
        if (menuCredits) menuCredits.textContent = coins.toLocaleString();
        const shopCredits = document.getElementById('shop-credits');
        if (shopCredits) shopCredits.textContent = coins.toLocaleString();
    }
    
    getOwnedAbilities() {
        return this.getInventory().abilities || ['doubleJump', 'dash'];
    }
    
    getOwnedItems() {
        const inv = this.getInventory();
        return {
            abilities: inv.abilities || ['doubleJump', 'dash'],
            weapons: inv.weapons || this.getWeaponDefinitions().map(w => w.id),
            skins: inv.skins || ['default'],
            gunSkins: inv.gunSkins || ['gun_default'],
            crates: inv.crates || []
        };
    }
    
    addItemToInventory(type, itemId) {
        const inventory = this.getInventory();
        if (!inventory[type]) inventory[type] = [];
        if (!inventory[type].includes(itemId)) {
            inventory[type].push(itemId);
            this.saveInventory(inventory);
            return true;
        }
        return false; // Already owned
    }
    
    addCrateToInventory(crateId, count = 1) {
        const inventory = this.getInventory();
        if (!inventory.crates) inventory.crates = [];
        for (let i = 0; i < count; i++) {
            inventory.crates.push(crateId);
        }
        this.saveInventory(inventory);
    }
    
    getCrateCount(crateId) {
        const inventory = this.getInventory();
        return (inventory.crates || []).filter(c => c === crateId).length;
    }
    
    removeCrateFromInventory(crateId) {
        const inventory = this.getInventory();
        const idx = (inventory.crates || []).indexOf(crateId);
        if (idx >= 0) {
            inventory.crates.splice(idx, 1);
            this.saveInventory(inventory);
            return true;
        }
        return false;
    }
    
    // ==================== UTILITIES ====================
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

