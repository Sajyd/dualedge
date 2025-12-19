// DUALEDGE - UI Manager
// Handles all UI screens, shop, ability selection

import { LobbyScene } from './LobbyScene.js';
import { PartySystem } from './PartySystem.js';

export class UIManager {
    constructor(app) {
        this.app = app;
        this.currentScreen = 'loading';
        this.screens = ['loading', 'menu', 'ability', 'shop', 'options', 'browser', 'lobby', 'game', 'gameover', 'queue'];
        
        // Loadout selection state
        this.selectedAbilities = [null, null];
        this.selectedWeapon = 'pistol'; // Default weapon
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
        this.bindClick('btn-browse-rooms', () => this.showScreen('browser'));
        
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
        
        // Browser
        this.bindClick('btn-back-to-menu', () => this.showScreen('menu'));
        this.bindClick('btn-create-room', () => this.app.createRoom());
        this.bindClick('btn-refresh', () => this.app.refreshRooms());
        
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
        
        // Player name input change
        const nameInput = document.getElementById('player-name');
        if (nameInput) {
            // Load saved name
            const savedName = localStorage.getItem('dualedge_name');
            if (savedName) {
                nameInput.value = savedName;
            }
            
            nameInput.addEventListener('change', () => {
                localStorage.setItem('dualedge_name', nameInput.value);
            });
            
            nameInput.addEventListener('blur', () => {
                localStorage.setItem('dualedge_name', nameInput.value);
            });
        }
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
        const nameInput = document.getElementById('player-name');
        const name = nameInput?.value.trim() || 'Player';
        
        // Validate name
        if (!name || name.length < 1) {
            this.showNotification('Please enter your name', 'warning');
            nameInput?.focus();
            return;
        }
        
        // Store player name
        this.app.playerName = name;
        localStorage.setItem('dualedge_name', name);
        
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
        const credits = this.getCredits();
        const el = document.getElementById('menu-credits');
        if (el) el.textContent = credits;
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
        
        // Update party slots
        for (let i = 0; i < 4; i++) {
            const slot = document.getElementById(`party-slot-${i + 1}`);
            if (!slot) continue;
            
            const member = partyInfo.members.find(m => m.slot === i);
            const slotContent = slot.querySelector('.slot-content');
            const slotLabel = slot.querySelector('.slot-label');
            
            if (member) {
                // Slot is filled
                const isMe = member.id === mySocketId;
                const isLeader = member.isLeader;
                slot.classList.add('filled');
                slot.classList.toggle('is-me', isMe);
                slot.classList.toggle('is-leader', isLeader && !isSolo);
                
                if (slotContent) {
                    const statusText = (isLeader && !isSolo) ? '👑 LEADER' : (member.ready ? '✓ READY' : 'NOT READY');
                    const statusClass = (member.ready || (isLeader && !isSolo)) ? 'ready' : '';
                    
                    slotContent.innerHTML = `
                        <div class="slot-member-info">
                            <span class="slot-member-name">${this.escapeHtml(member.name)}${isMe ? ' (You)' : ''}</span>
                            <span class="slot-member-status ${statusClass}">${statusText}</span>
                        </div>
                        ${partyInfo.isLeader && !isLeader && !isMe ? `<button class="kick-btn" onclick="app.party.kickPlayer('${member.id}')">✕</button>` : ''}
                    `;
                }
                if (slotLabel) {
                    slotLabel.textContent = (isLeader && !isSolo) ? '👑 HOST' : (isMe ? 'YOU' : 'MEMBER');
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
        
        // Update player status display (for non-leaders, show ready button)
        const localMember = partyInfo.members.find(m => m.id === mySocketId);
        const statusEl = document.getElementById('player-status');
        if (statusEl && localMember) {
            if (localMember.isLeader && !isSolo) {
                statusEl.textContent = '👑 HOST';
                statusEl.classList.add('ready');
            } else {
                statusEl.textContent = localMember.ready ? '✓ READY' : 'NOT READY';
            statusEl.classList.toggle('ready', localMember.ready);
            }
        }
        
        // Update play button based on leader status
        const playBtn = document.getElementById('btn-play');
        const playContent = playBtn?.querySelector('.matchmaking-content');
        
        if (partyInfo.members.length > 1) {
            // In a party with others
            if (partyInfo.isLeader) {
                // Leader - show PLAY! but only enable if all ready
                if (playContent) playContent.innerHTML = '🎮 PLAY!';
                playBtn?.classList.remove('is-member');
                if (!partyInfo.allReady && partyInfo.members.length > 1) {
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
                playBtn?.setAttribute('title', 'Toggle ready status');
            }
        } else {
            // Solo - normal play button
            if (playContent) playContent.innerHTML = '🎮 PLAY!';
            playBtn?.classList.remove('is-member');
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
    }
    
    showAuthTab(tab) {
        const loginForm = document.getElementById('login-form');
        const registerForm = document.getElementById('register-form');
        const loginTab = document.getElementById('tab-login');
        const registerTab = document.getElementById('tab-register');
        const title = document.getElementById('auth-modal-title');
        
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
            this.showNotification(`Welcome back, ${result.user.displayName || result.user.username}!`, 'success');
            // Update player name
            const nameInput = document.getElementById('player-name');
            if (nameInput) nameInput.value = result.user.displayName || result.user.username;
            this.app.playerName = result.user.displayName || result.user.username;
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
            this.showNotification(`Account created! Welcome, ${result.user.username}!`, 'success');
            // Update player name
            const nameInput = document.getElementById('player-name');
            if (nameInput) nameInput.value = result.user.username;
            this.app.playerName = result.user.username;
        } else {
            this.showAuthError('register', result?.error || 'Registration failed');
        }
    }
    
    playAsGuest() {
        this.hideAuthModal();
        this.showNotification('Playing as guest - stats won\'t be saved', 'info');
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
    
    updateAccountUI() {
        const btn = document.getElementById('btn-account');
        const avatar = document.getElementById('account-avatar');
        const name = document.getElementById('account-name');
        
        if (this.app.auth?.isLoggedIn()) {
            btn?.classList.add('logged-in');
            if (avatar) avatar.textContent = '✓';
            if (name) name.textContent = this.app.auth.getDisplayName();
        } else {
            btn?.classList.remove('logged-in');
            if (avatar) avatar.textContent = '👤';
            if (name) name.textContent = 'Guest';
        }
    }
    
    showProfileView() {
        // For now, just show logout option
        const title = document.getElementById('auth-modal-title');
        if (title) title.textContent = 'PROFILE';
        
        const loginForm = document.getElementById('login-form');
        const registerForm = document.getElementById('register-form');
        loginForm?.classList.add('hidden');
        registerForm?.classList.add('hidden');
        
        // TODO: Add profile view with logout button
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
        const owned = this.getOwnedAbilities();
        
        // Initialize keybinding system if needed
        if (!this.keybindingSystem && typeof KeybindingSystem !== 'undefined') {
            this.keybindingSystem = new KeybindingSystem();
        }
        
        grid.innerHTML = abilities.map(ability => {
            const isOwned = owned.includes(ability.id);
            const isSelected = this.selectedAbilities.includes(ability.id);
            
            // Get the action type tag
            const actionTag = ability.actionType === 'jump' ? 
                '<span class="ability-action-tag jump-tag">JUMP</span>' : 
                '<span class="ability-action-tag action-tag">ACTION</span>';
            
            return `
                <div class="ability-card ${isSelected ? 'selected' : ''} ${!isOwned ? 'locked' : ''}" 
                     data-ability="${ability.id}" data-owned="${isOwned}">
                    ${actionTag}
                    <span class="icon">${ability.icon}</span>
                    <span class="name">${ability.name}</span>
                    ${!isOwned ? '<span class="lock">🔒</span>' : ''}
                </div>
            `;
        }).join('');
        
        // Add click handlers
        grid.querySelectorAll('.ability-card').forEach(card => {
            card.addEventListener('click', () => {
                if (card.dataset.owned === 'false') return;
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
        const ownedWeapons = this.getOwnedItems().weapons || ['pistol'];
        
        // Filter out knife (always secondary) and show only primary weapons
        const primaryWeapons = weapons.filter(w => w.id !== 'knife');
        
        grid.innerHTML = primaryWeapons.map(weapon => {
            const isOwned = ownedWeapons.includes(weapon.id);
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
                if (item.dataset.owned === 'false') return;
                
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
    
    onConfirmAbilities() {
        if (this.selectedAbilities.filter(a => a).length !== 2) return;
        
        // Store selected abilities
        this.app.selectedAbilities = [...this.selectedAbilities];
        
        // Store selected weapon
        this.app.selectedWeapon = this.selectedWeapon;
        
        // Show notification and go back to menu
        this.showNotification('Loadout saved!', 'success');
        this.showScreen('menu');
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
        const grid = document.getElementById('shop-grid');
        const creditsEl = document.getElementById('shop-credits');
        if (!grid) return;
        
        const credits = this.getCredits();
        if (creditsEl) creditsEl.textContent = credits;
        
        let items = [];
        
        switch (this.currentShopTab) {
            case 'abilities':
                items = this.getAbilityDefinitions().map(a => ({
                    id: a.id,
                    name: a.name,
                    icon: a.icon,
                    desc: a.desc,
                    price: a.price,
                    type: 'ability'
                }));
                break;
            case 'weapons':
                items = this.getWeaponDefinitions().map(w => ({
                    id: w.id,
                    name: w.name,
                    icon: w.icon,
                    desc: w.desc,
                    price: w.price,
                    type: 'weapon'
                }));
                break;
            case 'skins':
                items = this.getSkinDefinitions().map(s => ({
                    id: s.id,
                    name: s.name,
                    icon: s.icon,
                    desc: s.desc,
                    price: s.price,
                    type: 'skin'
                }));
                break;
            case 'crates':
                items = this.getCrateDefinitions().map(c => ({
                    id: c.id,
                    name: c.name,
                    icon: c.icon,
                    desc: c.desc,
                    price: c.price,
                    type: 'crate'
                }));
                break;
        }
        
        const owned = this.getOwnedItems();
        
        grid.innerHTML = items.map(item => {
            const isOwned = owned[this.currentShopTab]?.includes(item.id);
            const canAfford = credits >= item.price;
            
            return `
                <div class="shop-item ${isOwned ? 'owned' : ''}" data-item="${item.id}" data-type="${item.type}">
                    <span class="icon">${item.icon}</span>
                    <span class="name">${item.name}</span>
                    <span class="desc">${item.desc}</span>
                    ${isOwned ? 
                        '<button class="btn btn-secondary" disabled>OWNED</button>' :
                        `<div class="price"><span>💎</span>${item.price}</div>
                         <button class="btn btn-primary ${!canAfford ? 'disabled' : ''}" 
                                 ${!canAfford ? 'disabled' : ''}>BUY</button>`
                    }
                </div>
            `;
        }).join('');
        
        // Add buy handlers
        grid.querySelectorAll('.shop-item:not(.owned) .btn-primary').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const item = e.target.closest('.shop-item');
                this.buyItem(item.dataset.item, item.dataset.type);
            });
        });
    }
    
    buyItem(itemId, type) {
        const items = {
            ability: this.getAbilityDefinitions(),
            weapon: this.getWeaponDefinitions(),
            skin: this.getSkinDefinitions(),
            crate: this.getCrateDefinitions()
        };
        
        const item = items[type]?.find(i => i.id === itemId);
        if (!item) return;
        
        const credits = this.getCredits();
        if (credits < item.price) return;
        
        // Deduct credits
        this.setCredits(credits - item.price);
        
        // Add to owned
        const inventory = this.getInventory();
        const key = type === 'ability' ? 'abilities' : 
                    type === 'weapon' ? 'weapons' : 
                    type === 'skin' ? 'skins' : 'crates';
        
        if (!inventory[key]) inventory[key] = [];
        
        if (type === 'crate') {
            // Open crate - give random item
            this.openCrate(item);
        } else {
            inventory[key].push(itemId);
        }
        
        this.saveInventory(inventory);
        this.populateShop();
    }
    
    openCrate(crate) {
        // Random reward from crate
        const rewards = ['credits', 'ability', 'weapon', 'skin'];
        const reward = rewards[Math.floor(Math.random() * rewards.length)];
        
        if (reward === 'credits') {
            const bonus = Math.floor(Math.random() * 500) + 100;
            this.setCredits(this.getCredits() + bonus);
            alert(`🎉 You got ${bonus} credits!`);
        } else {
            // Give random item
            const items = reward === 'ability' ? this.getAbilityDefinitions() :
                         reward === 'weapon' ? this.getWeaponDefinitions() :
                         this.getSkinDefinitions();
            const randomItem = items[Math.floor(Math.random() * items.length)];
            
            const inventory = this.getInventory();
            const key = reward === 'ability' ? 'abilities' : 
                        reward === 'weapon' ? 'weapons' : 'skins';
            if (!inventory[key].includes(randomItem.id)) {
                inventory[key].push(randomItem.id);
                this.saveInventory(inventory);
                alert(`🎉 You got ${randomItem.name}!`);
            } else {
                // Already owned - give credits instead
                const refund = Math.floor(randomItem.price * 0.5);
                this.setCredits(this.getCredits() + refund);
                alert(`🎉 Duplicate! Got ${refund} credits instead.`);
            }
        }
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
    
    // ==================== BROWSER/LOBBY ====================
    
    updateRoomList(rooms) {
        const list = document.getElementById('room-list');
        if (!list) return;
        
        if (rooms.length === 0) {
            list.innerHTML = '<div class="room-empty">No active arenas. Create one!</div>';
            return;
        }
        
        list.innerHTML = rooms.map(room => `
            <div class="room-card" data-room-id="${room.id}">
                <div class="room-info">
                    <h3>${this.escapeHtml(room.name)}</h3>
                    <p>${room.status}</p>
                </div>
                <div class="room-players">${room.players}/${room.maxPlayers}</div>
            </div>
        `).join('');
        
        list.querySelectorAll('.room-card').forEach(card => {
            card.addEventListener('click', () => {
                this.app.joinRoom(card.dataset.roomId);
            });
        });
    }
    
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
    
    // ==================== DATA DEFINITIONS ====================
    
    getAbilityDefinitions() {
        return [
            { id: 'doubleJump', name: 'Double Jump', icon: '⬆️', desc: 'Jump again mid-air', price: 0, actionType: 'jump' },
            { id: 'dash', name: 'Dash', icon: '💨', desc: 'Quick burst of speed', price: 0, actionType: 'action' },
            { id: 'wallClimb', name: 'Wall Climb', icon: '🧗', desc: 'Climb vertical surfaces', price: 500, actionType: 'action' },
            { id: 'wallRide', name: 'Wall Ride', icon: '🏃', desc: 'Run along walls', price: 800, actionType: 'action' },
            { id: 'grapple', name: 'Grapple', icon: '🪝', desc: 'Pull yourself to surfaces', price: 1200, actionType: 'action' },
            { id: 'slideBoost', name: 'Slide Boost', icon: '🛷', desc: 'Fast sliding maneuver', price: 600, actionType: 'action' },
            { id: 'highJump', name: 'High Jump', icon: '🚀', desc: 'Jump extra high', price: 400, actionType: 'jump' },
            { id: 'groundPound', name: 'Ground Pound', icon: '💥', desc: 'Slam down with force', price: 800, actionType: 'action' },
            { id: 'shield', name: 'Shield', icon: '🛡️', desc: 'Temporary protection', price: 1000, actionType: 'action' },
            { id: 'invisibility', name: 'Invisibility', icon: '👻', desc: 'Become invisible briefly', price: 2000, actionType: 'action' },
            { id: 'trap', name: 'Trap', icon: '⚡', desc: 'Place damaging traps', price: 1000, actionType: 'action' },
            { id: 'grab', name: 'Grab', icon: '🤜', desc: 'Grab enemies from behind', price: 1500, actionType: 'action' }
        ];
    }
    
    getWeaponDefinitions() {
        return [
            { id: 'knife', name: 'Combat Knife', icon: '🔪', desc: 'Silent and deadly melee', price: 0 },
            { id: 'pistol', name: 'Pistol', icon: '🔫', desc: 'Reliable sidearm', price: 0 },
            { id: 'smg', name: 'Vector SMG', icon: '🔫', desc: 'High fire rate', price: 1500 },
            { id: 'assault', name: 'AR-15', icon: '🔫', desc: 'Balanced assault rifle', price: 2500 },
            { id: 'shotgun', name: 'Striker', icon: '🔫', desc: 'Devastating close range', price: 2000 },
            { id: 'sniper', name: 'Longshot', icon: '🎯', desc: 'One shot potential', price: 4000 },
            { id: 'rocket', name: 'Havoc RPG', icon: '🚀', desc: 'Explosive damage', price: 5000 }
        ];
    }
    
    getSkinDefinitions() {
        return [
            { id: 'neon_cyan', name: 'Neon Cyan', icon: '🔷', desc: 'Cyan glow effect', price: 500 },
            { id: 'neon_magenta', name: 'Neon Magenta', icon: '🔶', desc: 'Magenta glow effect', price: 500 },
            { id: 'gold', name: 'Gold', icon: '⭐', desc: 'Premium gold finish', price: 2000 },
            { id: 'chrome', name: 'Chrome', icon: '💿', desc: 'Reflective chrome', price: 1500 },
            { id: 'void', name: 'Void', icon: '🌑', desc: 'Dark matter skin', price: 3000 }
        ];
    }
    
    getCrateDefinitions() {
        return [
            { id: 'basic_crate', name: 'Basic Crate', icon: '📦', desc: 'Random common reward', price: 200 },
            { id: 'premium_crate', name: 'Premium Crate', icon: '🎁', desc: 'Random rare reward', price: 500 },
            { id: 'legendary_crate', name: 'Legendary Crate', icon: '👑', desc: 'Guaranteed legendary', price: 1500 }
        ];
    }
    
    // ==================== INVENTORY MANAGEMENT ====================
    
    getInventory() {
        const saved = localStorage.getItem('dualedge_inventory');
        if (saved) {
            return JSON.parse(saved);
        }
        return {
            abilities: ['doubleJump', 'dash'],
            weapons: ['pistol'],
            skins: [],
            credits: 1000
        };
    }
    
    saveInventory(inventory) {
        localStorage.setItem('dualedge_inventory', JSON.stringify(inventory));
    }
    
    getCredits() {
        return this.getInventory().credits || 1000;
    }
    
    setCredits(amount) {
        const inventory = this.getInventory();
        inventory.credits = amount;
        this.saveInventory(inventory);
    }
    
    getOwnedAbilities() {
        return this.getInventory().abilities || ['doubleJump', 'dash'];
    }
    
    getOwnedItems() {
        const inv = this.getInventory();
        return {
            abilities: inv.abilities || [],
            weapons: inv.weapons || [],
            skins: inv.skins || [],
            crates: []
        };
    }
    
    // ==================== UTILITIES ====================
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}
