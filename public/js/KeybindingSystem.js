// KeybindingSystem.js - Configurable keybinding system for abilities and actions

class KeybindingSystem {
    constructor() {
        // Action types that abilities can be mapped to
        this.actionTypes = {
            jump: 'jump',       // Space by default - for jump-based abilities
            action1: 'action1', // 'a' by default - primary action
            action2: 'action2'  // 'f' by default - secondary action
        };
        
        // Default key bindings for each action
        this.defaultBindings = {
            // Movement
            moveForward: 'KeyW',
            moveBack: 'KeyS',
            moveLeft: 'KeyA',
            moveRight: 'KeyD',
            sprint: 'ShiftLeft',
            crouch: 'KeyC',
            
            // Actions
            jump: 'Space',
            action1: 'KeyA',     // Renamed from 'a' for clarity - but conflicts with moveLeft
            action2: 'KeyF',
            
            // Combat
            reload: 'KeyR',
            aim: 'KeyE',
            switchWeapon: 'KeyX',
            
            // UI
            pause: 'Escape',
            debug: 'KeyH'
        };
        
        // Remap action1 to a non-conflicting key by default
        // Since 'a' is used for movement, we'll use 'q' for action1
        this.defaultBindings.action1 = 'KeyQ';
        
        // Current bindings (loaded from storage or defaults)
        this.bindings = {};
        
        // Ability action type definitions
        // Each ability is mapped to an action type
        this.abilityActions = {
            // Jump-based abilities - triggered by jump action when in air
            doubleJump: 'jump',  // Double jump is jump-type (uses spacebar)
            highJump: 'jump',    // High jump is jump-type (uses spacebar)
            
            // Action-based abilities - triggered by action1 or action2
            dash: 'action',
            wallClimb: 'action',
            wallRide: 'action',
            grapple: 'action',
            slideBoost: 'action',
            groundPound: 'action',
            shield: 'action',
            invisibility: 'action',
            trap: 'action',
            grab: 'action',
            speedSurge: 'action',
            blink: 'action',
            decoy: 'action',
            timeRewind: 'action',
            empBlast: 'action',
            gravityWell: 'action'
        };
        
        // Load bindings from storage
        this.loadBindings();
    }
    
    /**
     * Load keybindings from localStorage or use defaults
     */
    loadBindings() {
        const saved = localStorage.getItem('dualedge_keybindings');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                this.bindings = { ...this.defaultBindings, ...parsed };
            } catch (e) {
                console.warn('Failed to parse saved keybindings, using defaults');
                this.bindings = { ...this.defaultBindings };
            }
        } else {
            this.bindings = { ...this.defaultBindings };
        }
    }
    
    /**
     * Save current keybindings to localStorage
     */
    saveBindings() {
        localStorage.setItem('dualedge_keybindings', JSON.stringify(this.bindings));
    }
    
    /**
     * Reset all keybindings to defaults
     */
    resetToDefaults() {
        this.bindings = { ...this.defaultBindings };
        this.saveBindings();
    }
    
    /**
     * Set a specific keybinding
     * @param {string} action - The action name (e.g., 'jump', 'action1')
     * @param {string} keyCode - The key code (e.g., 'Space', 'KeyF')
     */
    setBinding(action, keyCode) {
        if (this.bindings.hasOwnProperty(action)) {
            this.bindings[action] = keyCode;
            this.saveBindings();
            return true;
        }
        return false;
    }
    
    /**
     * Get the key code for an action
     * @param {string} action - The action name
     * @returns {string} The key code
     */
    getBinding(action) {
        return this.bindings[action] || this.defaultBindings[action];
    }
    
    /**
     * Get the action type for an ability
     * @param {string} abilityId - The ability ID
     * @returns {string} The action type ('jump' or 'action')
     */
    getAbilityActionType(abilityId) {
        return this.abilityActions[abilityId] || 'action';
    }
    
    /**
     * Determine which keybinding an ability slot should use
     * @param {number} slotIndex - 0 for slot1, 1 for slot2
     * @param {string} abilityId - The ability in this slot
     * @returns {string} The key code for this slot
     */
    getAbilitySlotKey(slotIndex, abilityId) {
        const actionType = this.getAbilityActionType(abilityId);
        
        // Jump-type abilities ALWAYS use the jump key, regardless of slot
        if (actionType === 'jump') {
            return this.bindings.jump;
        }
        
        // Action-type abilities use action1 for slot 1, action2 for slot 2
        if (slotIndex === 0) {
            return this.bindings.action1;
        } else {
            return this.bindings.action2;
        }
    }
    
    /**
     * Get a human-readable key name from a key code
     * @param {string} keyCode - The key code (e.g., 'Space', 'KeyF')
     * @returns {string} Human readable name (e.g., 'SPACE', 'F')
     */
    getKeyDisplayName(keyCode) {
        const keyMap = {
            'Space': 'SPACE',
            'ShiftLeft': 'SHIFT',
            'ShiftRight': 'SHIFT',
            'ControlLeft': 'CTRL',
            'ControlRight': 'CTRL',
            'AltLeft': 'ALT',
            'AltRight': 'ALT',
            'Escape': 'ESC',
            'Enter': 'ENTER',
            'Tab': 'TAB',
            'Backspace': 'BACK',
            'Delete': 'DEL',
            'ArrowUp': '↑',
            'ArrowDown': '↓',
            'ArrowLeft': '←',
            'ArrowRight': '→'
        };
        
        if (keyMap[keyCode]) {
            return keyMap[keyCode];
        }
        
        // Handle Key* format (e.g., KeyF -> F)
        if (keyCode.startsWith('Key')) {
            return keyCode.substring(3);
        }
        
        // Handle Digit* format (e.g., Digit1 -> 1)
        if (keyCode.startsWith('Digit')) {
            return keyCode.substring(5);
        }
        
        // Handle Numpad* format
        if (keyCode.startsWith('Numpad')) {
            return 'NUM' + keyCode.substring(6);
        }
        
        return keyCode;
    }
    
    /**
     * Get display name for an ability slot's keybinding
     * @param {number} slotIndex - 0 for slot1, 1 for slot2
     * @param {string} abilityId - The ability in this slot
     * @returns {string} Human readable key name
     */
    getAbilitySlotKeyDisplay(slotIndex, abilityId) {
        const keyCode = this.getAbilitySlotKey(slotIndex, abilityId);
        return this.getKeyDisplayName(keyCode);
    }
    
    /**
     * Check if a key press should trigger an ability in a specific slot
     * @param {string} keyCode - The pressed key code
     * @param {number} slotIndex - 0 for slot1, 1 for slot2
     * @param {string} abilityId - The ability in this slot
     * @returns {boolean} Whether this key should trigger the ability
     */
    shouldTriggerAbility(keyCode, slotIndex, abilityId) {
        const expectedKey = this.getAbilitySlotKey(slotIndex, abilityId);
        return keyCode === expectedKey;
    }
    
    /**
     * Check if a key press matches an action
     * @param {string} keyCode - The pressed key code
     * @param {string} action - The action name
     * @returns {boolean} Whether the key matches
     */
    isAction(keyCode, action) {
        return this.bindings[action] === keyCode;
    }
    
    /**
     * Get all configurable bindings for the options menu
     * @returns {Array} Array of binding objects with name, action, and current key
     */
    getConfigurableBindings() {
        return [
            { name: 'Jump / Ability 1 (Jump-type)', action: 'jump', key: this.bindings.jump, category: 'actions' },
            { name: 'Ability 1 (Action-type)', action: 'action1', key: this.bindings.action1, category: 'actions' },
            { name: 'Ability 2', action: 'action2', key: this.bindings.action2, category: 'actions' },
            { name: 'Move Forward', action: 'moveForward', key: this.bindings.moveForward, category: 'movement' },
            { name: 'Move Back', action: 'moveBack', key: this.bindings.moveBack, category: 'movement' },
            { name: 'Move Left', action: 'moveLeft', key: this.bindings.moveLeft, category: 'movement' },
            { name: 'Move Right', action: 'moveRight', key: this.bindings.moveRight, category: 'movement' },
            { name: 'Sprint', action: 'sprint', key: this.bindings.sprint, category: 'movement' },
            { name: 'Crouch', action: 'crouch', key: this.bindings.crouch, category: 'movement' },
            { name: 'Reload', action: 'reload', key: this.bindings.reload, category: 'combat' },
            { name: 'Aim', action: 'aim', key: this.bindings.aim, category: 'combat' },
            { name: 'Switch Weapon', action: 'switchWeapon', key: this.bindings.switchWeapon, category: 'combat' },
            { name: 'Pause', action: 'pause', key: this.bindings.pause, category: 'ui' },
            { name: 'Debug Hitboxes', action: 'debug', key: this.bindings.debug, category: 'ui' }
        ];
    }
    
    /**
     * Check for key conflicts
     * @param {string} keyCode - The key to check
     * @param {string} excludeAction - Action to exclude from conflict check
     * @returns {string|null} The conflicting action name, or null if no conflict
     */
    getConflictingAction(keyCode, excludeAction = null) {
        for (const [action, key] of Object.entries(this.bindings)) {
            if (action !== excludeAction && key === keyCode) {
                return action;
            }
        }
        return null;
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = KeybindingSystem;
}

