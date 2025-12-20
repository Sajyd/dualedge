// SPYVMERC - Third Person Tactical Shooter
// Core Game Engine - Modular Architecture

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { SkeletonIdleAnimation } from './SkeletonIdleAnimation.js';

export class Game {
    constructor(app, canvas) {
        this.THREE = window.THREE;
        this.app = app;
        this.canvas = canvas;
        this.isRunning = false;
        this.isPaused = false;
        
        // Three.js core
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.clock = null;
        
        // Player
        this.player = null;
        this.playerMesh = null;
        this.otherPlayers = new Map();
        
        // Initialize modular systems (will be created after THREE is confirmed)
        this.weaponSystem = null;
        this.playerController = null;
        this.projectileSystem = null;
        this.abilitySystem = null;
        this.cameraController = null;
        this.debugTools = null;
        this.mapSystem = null;
        this.keybindingSystem = null;
        
        // Current map
        this.currentMapId = 'warehouse';
        
        // Legacy properties for backward compatibility
        this.keys = {};
        this.mouse = { x: 0, y: 0, dx: 0, dy: 0, leftButton: false, rightButton: false };
        this.isPointerLocked = false;
        this.cameraRotation = { x: 0, y: 0 };
        this.cameraSensitivity = 0.002;
        this.isAiming = false;
        
        // Movement physics
        this.moveSpeed = 12;
        this.sprintMultiplier = 1.4;
        this.velocity = { x: 0, y: 0, z: 0 };
        this.gravity = -30;
        this.jumpForce = 12;
        this.isGrounded = true;
        this.groundY = 0;
        this.isCrouching = false;
        this.standingHeight = 1.8;
        this.crouchHeight = 1.0;
        this.currentHeight = this.standingHeight;
        
        // Abilities
        this.abilities = { slot1: 'dash', slot2: 'shield' };
        this.abilityCooldowns = {};
        this.abilityStates = {
            dash: null,
            grapple: null,
            shield: null,
            invisibility: null
        };
        
        // Cover system state
        this.isInCover = false;
        this.coverInfo = null; // { collider, side, normal, isEdge, edgeSide }
        this.isPeeking = false;
        this.peekDirection = null; // 'left', 'right', or 'above'
        
        // FOV effect state (for dash speed effect)
        this.fovState = {
            baseFOV: 60,
            targetFOV: 60,
            dashFOV: 85, // FOV during dash for speed effect
            recoverySpeed: 8 // How fast FOV returns to normal
        };
        
        // Shop & Inventory
        this.inventory = {
            abilities: ['dash', 'shield'],
            weapons: ['pistol', 'knife'], // Pistol is primary, knife is secondary (always available)
            skins: { player: 'default', weapons: {} },
            credits: 1000
        };
        
        // Collision
        this.colliders = [];
        this.playerRadius = 0.4;
        this.stepHeight = 0.5; // Max height player can step up automatically
        
        // Network sync
        this.lastSyncTime = 0;
        this.syncInterval = 50;
        
        // Debug
        this.showHitboxes = false;
        this.playerHitboxGroup = null;
        
        // Death/Respawn state
        this.isDead = false;
        this.respawnTimer = null;
        this.respawnCountdown = 5;
        this.lastAttacker = null;
        
        // Model loading and animation
        this.gltfLoader = null;
        this.playerModel = null;  // Cached player model
        this.playerAnimations = {}; // Cached animations { idle, walk, run, etc }
        this.animationMixer = null; // Animation mixer for local player
        this.currentAnimation = null; // Current playing animation
        this.modelLoaded = false;
        this.runAnimationLoaded = false; // Track if run animation is loaded
        this.skeletonIdleAnimation = null; // Custom skeleton-based idle animation creator
        
        this.init();
    }
    
    init() {
        if (!window.THREE) {
            console.error('THREE.js not loaded!');
            return;
        }
        
        // Initialize GLTF loader
        this.gltfLoader = new GLTFLoader();
        
        // Initialize skeleton idle animation creator
        this.skeletonIdleAnimation = new SkeletonIdleAnimation(this.THREE);
        
        // Initialize modular systems
        this.initSystems();
        
        this.setupRenderer();
        this.setupScene();
        this.setupLighting();
        this.setupInput();
        
        // Preload player model
        this.loadPlayerModel();
        
        console.log('🎮 Game initialized');
    }
    
    /**
     * Load the player model (base.glb) and animations from separate files
     */
    async loadPlayerModel() {
        try {
            console.log('🔄 Starting to load player model from /assets/models/base.glb');
            
            // Load base model (contains walk/crouch animation)
            const baseGltf = await new Promise((resolve, reject) => {
                this.gltfLoader.load(
                    '/assets/models/base.glb',
                    (gltf) => resolve(gltf),
                    (progress) => {
                        if (progress.total > 0) {
                            console.log(`Loading base model: ${Math.round(progress.loaded / progress.total * 100)}%`);
                        }
                    },
                    (error) => {
                        console.error('GLTFLoader error (base):', error);
                        reject(error);
                    }
                );
            });
            
            console.log('📦 Base GLTF loaded, processing scene...');
            
            // Cache the model scene
            this.playerModel = baseGltf.scene;
            
            // Debug: Log model structure
            console.log('Model children:', this.playerModel.children.length);
            this.playerModel.traverse((child) => {
                if (child.isMesh) {
                    console.log('  - Mesh:', child.name, 'Material:', child.material?.name || 'unnamed');
                }
                if (child.isSkinnedMesh) {
                    console.log('  - SkinnedMesh:', child.name);
                }
            });
            
            // Cache animations from base model (walk/crouch)
            if (baseGltf.animations && baseGltf.animations.length > 0) {
                console.log(`🎬 Found ${baseGltf.animations.length} animations in base.glb:`, baseGltf.animations.map(a => a.name));
                
                baseGltf.animations.forEach((clip) => {
                    const name = clip.name.toLowerCase();
                    this.playerAnimations[name] = clip;
                    
                    // Map as walk animation (used for normal movement and crouching)
                    if (name.includes('walk') || name.includes('crouch')) {
                        this.playerAnimations.walk = clip;
                        console.log(`  → "${clip.name}" mapped as WALK animation`);
                    }
                });
                
                // If no walk animation found, use the first one
                if (!this.playerAnimations.walk && baseGltf.animations.length > 0) {
                    this.playerAnimations.walk = baseGltf.animations[0];
                    console.log(`  → Using first animation "${baseGltf.animations[0].name}" as WALK animation`);
                }
            }
            
            // Debug: Log bone names for the skeleton
            console.log('🦴 Debugging skeleton bones...');
            this.skeletonIdleAnimation.debugBoneNames(this.playerModel);
            
            // Create custom skeleton-based idle animation (hands-together pose)
            const customIdleClip = this.skeletonIdleAnimation.createIdleClip(
                this.playerModel,
                {
                    duration: 4.0,             // Full breathing cycle
                    breathingIntensity: 0.015, // Subtle breathing
                }
            );
            
            if (customIdleClip) {
                this.playerAnimations.idle = customIdleClip;
                console.log('✅ Custom skeleton idle animation created');
            } else {
                console.warn('⚠️ Could not create custom idle animation, will use fallback');
            }
            
            this.modelLoaded = true;
            console.log('✅ Base player model loaded successfully');
            
            // Now load the run animation from base_run.glb
            await this.loadRunAnimation();
            
        } catch (error) {
            console.error('❌ Failed to load player model:', error);
            console.error('Error details:', error.message || error);
            this.modelLoaded = false;
        }
    }
    
    /**
     * Load the running animation from base_run.glb
     */
    async loadRunAnimation() {
        try {
            console.log('🔄 Loading run animation from /assets/models/base_run.glb');
            
            const runGltf = await new Promise((resolve, reject) => {
                this.gltfLoader.load(
                    '/assets/models/base_run.glb',
                    (gltf) => resolve(gltf),
                    (progress) => {
                        if (progress.total > 0) {
                            console.log(`Loading run animation: ${Math.round(progress.loaded / progress.total * 100)}%`);
                        }
                    },
                    (error) => {
                        console.error('GLTFLoader error (run):', error);
                        reject(error);
                    }
                );
            });
            
            // Extract run animation
            if (runGltf.animations && runGltf.animations.length > 0) {
                console.log(`🎬 Found ${runGltf.animations.length} animations in base_run.glb:`, runGltf.animations.map(a => a.name));
                
                // Use the first animation as the run animation
                this.playerAnimations.run = runGltf.animations[0];
                console.log(`  → "${runGltf.animations[0].name}" mapped as RUN animation`);
                
                this.runAnimationLoaded = true;
                console.log('✅ Run animation loaded successfully');
            } else {
                console.warn('⚠️ No animations found in base_run.glb');
            }
            
        } catch (error) {
            console.error('❌ Failed to load run animation:', error);
            // Fall back to using walk animation for running if run animation fails
            if (this.playerAnimations.walk) {
                this.playerAnimations.run = this.playerAnimations.walk;
                console.log('⚠️ Using walk animation as fallback for run');
            }
        }
    }
    
    /**
     * Create a clone of the player model for a new player instance
     */
    createPlayerModelInstance(teamColor) {
        if (!this.playerModel) {
            console.warn('No player model to clone');
            return null;
        }
        
        // Use SkeletonUtils.clone for proper skinned mesh cloning (preserves skeleton/bones)
        const model = SkeletonUtils.clone(this.playerModel);
        
        // Apply team color to materials and ensure visibility
        model.traverse((child) => {
            if (child.isMesh || child.isSkinnedMesh) {
                // Clone material to avoid affecting other instances
                if (child.material) {
                    if (Array.isArray(child.material)) {
                        child.material = child.material.map(m => m.clone());
                    } else {
                        child.material = child.material.clone();
                    }
                }
                child.castShadow = true;
                child.receiveShadow = true;
                child.frustumCulled = false; // Ensure model is always rendered
            }
        });
        
        console.log('✅ Created player model instance');
        return model;
    }
    
    initSystems() {
        // Create instances of each system
        if (typeof KeybindingSystem !== 'undefined') {
            this.keybindingSystem = new KeybindingSystem();
        }
        if (typeof WeaponSystem !== 'undefined') {
            this.weaponSystem = new WeaponSystem(this);
        }
        if (typeof ProjectileSystem !== 'undefined') {
            this.projectileSystem = new ProjectileSystem(this);
        }
        if (typeof AbilitySystem !== 'undefined') {
            this.abilitySystem = new AbilitySystem(this);
        }
        if (typeof CameraController !== 'undefined') {
            this.cameraController = new CameraController(this);
        }
        if (typeof DebugTools !== 'undefined') {
            this.debugTools = new DebugTools(this);
        }
        if (typeof MapSystem !== 'undefined') {
            this.mapSystem = new MapSystem(this);
        }
    }
    
    setupRenderer() {
        this.renderer = new this.THREE.WebGLRenderer({ 
            canvas: this.canvas,
            antialias: true,
            powerPreference: 'high-performance'
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        // Shadows disabled for performance
        this.renderer.shadowMap.enabled = false;
        
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }
    
    setupScene() {
        this.scene = new this.THREE.Scene();
        this.scene.background = new this.THREE.Color(0x87CEEB);
        
        // Camera
        this.camera = new this.THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.set(0, 5, 10);
        
        this.clock = new this.THREE.Clock();
    }
    
    setupLighting() {
        // Hemisphere light for ambient
        const hemiLight = new this.THREE.HemisphereLight(0x87CEEB, 0x8b9467, 0.8);
        this.scene.add(hemiLight);
        
        // Sun - no shadows for performance
        const sunLight = new this.THREE.DirectionalLight(0xffffff, 1);
        sunLight.position.set(50, 100, 50);
        this.scene.add(sunLight);
        
        // Fill light
        const fillLight = new this.THREE.PointLight(0xffd4a6, 0.3, 100);
        fillLight.position.set(-20, 20, -20);
        this.scene.add(fillLight);
    }
    
    setupInput() {
        document.addEventListener('keydown', (e) => this.onKeyDown(e));
        document.addEventListener('keyup', (e) => this.onKeyUp(e));
        document.addEventListener('mousemove', (e) => this.onMouseMove(e));
        document.addEventListener('mousedown', (e) => this.onMouseDown(e));
        document.addEventListener('mouseup', (e) => this.onMouseUp(e));
        
        this.canvas.addEventListener('click', () => {
            if (!this.isPointerLocked && this.isRunning) {
                this.canvas.requestPointerLock();
            }
        });
        
        document.addEventListener('pointerlockchange', () => {
            this.isPointerLocked = document.pointerLockElement === this.canvas;
        });
    }
    
    onKeyDown(e) {
        this.keys[e.code] = true;
        
        const kb = this.keybindingSystem;
        
        // Crouch toggle - also exits cover if standing up while in cover
        if (kb && kb.isAction(e.code, 'crouch')) {
            if (this.isInCover && this.isCrouching) {
                // Standing up while in cover = exit cover
                this.exitCover();
            }
            this.isCrouching = !this.isCrouching;
        } else if (e.code === 'KeyC' || e.code === 'ControlLeft') {
            if (this.isInCover && this.isCrouching) {
                this.exitCover();
            }
            this.isCrouching = !this.isCrouching;
        }
        
        // Cover toggle
        if (kb && kb.isAction(e.code, 'cover')) {
            this.toggleCover();
        } else if (!kb && e.code === 'KeyV') {
            this.toggleCover();
        }
        
        // Jump - also exits cover
        // NOT through useAbility to avoid triggering on first jump
        if (kb && kb.isAction(e.code, 'jump')) {
            this.jump();
        } else if (!kb && e.code === 'Space') {
            this.jump();
        }
        
        // Ability slot 1 - for action-type abilities only
        if (kb && kb.isAction(e.code, 'action1')) {
            const slot1Ability = this.abilities.slot1;
            if (slot1Ability && kb.getAbilityActionType(slot1Ability) === 'action') {
                this.useAbility('slot1');
            }
        } else if (!kb && e.code === 'KeyQ') {
            this.useAbility('slot1');
        }
        
        // Ability slot 2 - for action-type abilities only (action2 key)
        if (kb && kb.isAction(e.code, 'action2')) {
            const slot2Ability = this.abilities.slot2;
            // Only trigger if it's an action-type ability (jump-type already handled above)
            if (slot2Ability && kb.getAbilityActionType(slot2Ability) === 'action') {
                this.useAbility('slot2');
            }
        } else if (!kb && e.code === 'KeyF') {
            this.useAbility('slot2');
        }
        
        // Aim
        if (kb && kb.isAction(e.code, 'aim')) {
            this.startADS();
        } else if (!kb && e.code === 'KeyE') {
            this.startADS();
        }
        
        // Reload
        if (kb && kb.isAction(e.code, 'reload')) {
            this.reload();
        } else if (!kb && e.code === 'KeyR') {
            this.reload();
        }
        
        // Pause
        if (kb && kb.isAction(e.code, 'pause')) {
            this.togglePause();
        } else if (!kb && e.code === 'Escape') {
            this.togglePause();
        }
        
        // Debug hitboxes
        if (kb && kb.isAction(e.code, 'debug')) {
            this.toggleHitboxDebug();
        } else if (!kb && e.code === 'KeyH') {
            this.toggleHitboxDebug();
        }
        
        // Switch weapon
        if (kb && kb.isAction(e.code, 'switchWeapon')) {
            this.cycleWeaponSlot();
        } else if (!kb && e.code === 'KeyX') {
            this.cycleWeaponSlot();
        }
        
        // Weapon switching (number keys for quick equip)
        const weaponKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];
        const weaponNames = ['pistol', 'smg', 'assault', 'shotgun', 'sniper', 'rocket'];
        const keyIndex = weaponKeys.indexOf(e.code);
        if (keyIndex !== -1 && this.inventory.weapons.includes(weaponNames[keyIndex])) {
            this.switchWeapon(weaponNames[keyIndex]);
        }
        
        // Scoreboard (Tab key - show while held)
        if (e.code === 'Tab') {
            e.preventDefault();
            this.showScoreboard();
        }
    }
    
    cycleWeaponSlot() {
        if (this.weaponSystem) {
            this.weaponSystem.cycleWeaponSlot();
        }
    }
    
    onKeyUp(e) {
        this.keys[e.code] = false;
        
        const kb = this.keybindingSystem;
        if (kb && kb.isAction(e.code, 'aim')) {
            this.stopADS();
        } else if (!kb && e.code === 'KeyE') {
            this.stopADS();
        }
        
        // Hide scoreboard when Tab is released
        if (e.code === 'Tab') {
            this.hideScoreboard();
        }
    }
    
    onMouseMove(e) {
        if (!this.isPointerLocked) return;
        
        this.mouse.dx = e.movementX;
        this.mouse.dy = e.movementY;
        
        // Horizontal rotation
        this.cameraRotation.y -= e.movementX * this.cameraSensitivity;
        // Vertical rotation - mouse up = look up, mouse down = look down
        this.cameraRotation.x -= e.movementY * this.cameraSensitivity;
        this.cameraRotation.x = Math.max(-Math.PI / 2 + 0.1, Math.min(Math.PI / 2 - 0.1, this.cameraRotation.x));
    }
    
    onMouseDown(e) {
        if (e.button === 0) {
            this.mouse.leftButton = true;
            this.shoot();
        }
        if (e.button === 2) {
            this.mouse.rightButton = true;
        }
    }
    
    onMouseUp(e) {
        if (e.button === 0) this.mouse.leftButton = false;
        if (e.button === 2) this.mouse.rightButton = false;
    }
    
    // ==================== GAME START ====================
    
    async start(playerData, mapId = 'warehouse') {
        this.player = {
            id: playerData.id,
            name: playerData.name,
            team: playerData.team,
            x: playerData.position?.x || playerData.x || 0,
            y: playerData.position?.y || playerData.y || 1,
            z: playerData.position?.z || playerData.z || 0,
            rotation: 0,
            health: 100,
            kills: 0,
            deaths: 0,
            assists: 0,
            captures: 0,
            hillTime: 0
        };
        
        // Store current map ID
        this.currentMapId = mapId;
        
        // Set abilities from playerData
        if (playerData.abilities && playerData.abilities.length >= 2) {
            this.abilities = {
                slot1: playerData.abilities[0] || 'dash',
                slot2: playerData.abilities[1] || 'shield'
            };
            console.log(`✨ Starting with abilities: ${this.abilities.slot1}, ${this.abilities.slot2}`);
        }
        
        // Create arena using MapSystem or fallback
        this.createArena(mapId);
        
        // Wait for model to load if not already loaded
        if (!this.modelLoaded) {
            console.log('⏳ Waiting for player model to load...');
            await this.waitForModelLoad();
        }
        
        this.createPlayerMesh();
        
        // Initialize weapon system with selected weapon
        if (this.weaponSystem) {
            // Get selected weapon from playerData or default to pistol
            const primaryWeapon = playerData.weapon || 'pistol';
            
            // Set up weapon slots: selected primary + knife (secondary)
            this.weaponSystem.weaponSlots = [primaryWeapon, 'knife'];
            this.weaponSystem.currentSlot = 0; // Start with primary weapon
            this.weaponSystem.currentWeapon = primaryWeapon;
            this.weaponSystem.createWeaponModel(this.scene, this.playerMesh);
            
            console.log(`🔫 Starting with weapon: ${primaryWeapon}`);
        }
        
        this.createCrosshair();
        
        this.isRunning = true;
        this.gameLoop();
        
        // Update weapon UI
        this.updateAmmoUI();
        this.updateWeaponSlotsUI();
        
        // Update HUD ability keybindings
        if (this.app.ui) {
            this.app.ui.updateHudAbilityKeys(this.abilities.slot1, this.abilities.slot2);
        }
        
        // Log game start with keybinding info
        console.log('🎮 Game started!');
        if (this.keybindingSystem) {
            const kb = this.keybindingSystem;
            const slot1Key = kb.getAbilitySlotKeyDisplay(0, this.abilities.slot1);
            const slot2Key = kb.getAbilitySlotKeyDisplay(1, this.abilities.slot2);
            console.log(`Abilities: ${this.abilities.slot1} (${slot1Key}) | ${this.abilities.slot2} (${slot2Key})`);
            console.log(`Press ${kb.getKeyDisplayName(kb.getBinding('switchWeapon'))} to switch weapons`);
            console.log(`Press ${kb.getKeyDisplayName(kb.getBinding('debug'))} to toggle hitbox debug`);
        } else {
            console.log(`Abilities: ${this.abilities.slot1} (Q) | ${this.abilities.slot2} (F)`);
            console.log('Press X to switch weapons');
            console.log('Press H to toggle hitbox debug');
        }
    }
    
    /**
     * Start the game with map data directly (for editor testing)
     * @param {Object} playerData - Player configuration
     * @param {Object} mapData - Full map data object from the editor
     * @param {string} gameMode - Game mode to use
     */
    async startWithMapData(playerData, mapData, gameMode = 'ffa') {
        console.log('🧪 Starting game with direct map data:', mapData.name);
        
        this.player = {
            id: playerData.id,
            name: playerData.name,
            team: playerData.team || 'ffa',
            x: playerData.x || 0,
            y: playerData.y || 2,
            z: playerData.z || 0,
            rotation: 0,
            health: 100,
            kills: 0,
            deaths: 0,
            assists: 0,
            captures: 0,
            hillTime: 0
        };
        
        // Store map info
        this.currentMapId = mapData.id || 'test_map';
        
        // Set abilities from playerData
        if (playerData.abilities && playerData.abilities.length >= 2) {
            this.abilities = {
                slot1: playerData.abilities[0] || 'dash',
                slot2: playerData.abilities[1] || 'shield'
            };
        }
        
        // Load map directly from data using MapSystem
        if (this.mapSystem) {
            await this.mapSystem.loadMapFromData(mapData);
        } else {
            console.warn('MapSystem not available, using default arena');
            this.createArena('warehouse');
        }
        
        // Wait for model to load if not already loaded
        if (!this.modelLoaded) {
            console.log('⏳ Waiting for player model to load...');
            await this.waitForModelLoad();
        }
        
        this.createPlayerMesh();
        
        // Initialize weapon system with selected weapon
        if (this.weaponSystem) {
            const primaryWeapon = playerData.weapon || 'pistol';
            this.weaponSystem.weaponSlots = [primaryWeapon, 'knife'];
            this.weaponSystem.currentSlot = 0;
            this.weaponSystem.currentWeapon = primaryWeapon;
            this.weaponSystem.createWeaponModel(this.scene, this.playerMesh);
        }
        
        this.createCrosshair();
        
        this.isRunning = true;
        this.gameLoop();
        
        // Update UI
        this.updateAmmoUI();
        this.updateWeaponSlotsUI();
        
        if (this.app.ui) {
            this.app.ui.updateHudAbilityKeys(this.abilities.slot1, this.abilities.slot2);
        }
        
        console.log('🎮 Game started with test map!');
    }
    
    /**
     * Wait for the player model and animations to finish loading (with timeout)
     */
    waitForModelLoad(timeout = 15000) {
        return new Promise((resolve) => {
            const startTime = Date.now();
            const checkLoaded = () => {
                // Wait for both base model AND run animation to load
                if (this.modelLoaded && this.runAnimationLoaded) {
                    console.log('✅ All models and animations loaded');
                    resolve(true);
                } else if (this.modelLoaded && Date.now() - startTime > 5000) {
                    // If base model loaded but run animation is taking too long, proceed anyway
                    console.warn('⚠️ Run animation load timeout - proceeding with walk animation');
                    resolve(true);
                } else if (Date.now() - startTime > timeout) {
                    console.warn('⚠️ Model load timeout - using fallback mesh');
                    resolve(false);
                } else {
                    setTimeout(checkLoaded, 100);
                }
            };
            checkLoaded();
        });
    }
    
    createArena(mapId = 'warehouse') {
        // Use MapSystem if available
        if (this.mapSystem) {
            this.mapSystem.loadMap(mapId);
            console.log(`🗺️ Loaded map: ${mapId}`);
            return;
        }
        
        // Fallback: Original arena creation
        // Ground
        const groundGeo = new this.THREE.PlaneGeometry(100, 100);
        const groundMat = new this.THREE.MeshStandardMaterial({
            color: 0x8b9467,
            roughness: 0.85,
            metalness: 0.05
        });
        const ground = new this.THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        this.scene.add(ground);
        
        // Add some obstacles
        this.createObstacles();
    }
    
    createObstacles() {
        const boxMat = new this.THREE.MeshStandardMaterial({ color: 0x666666, roughness: 0.7 });
        const wallMat = new this.THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.8 });
        const rampMat = new this.THREE.MeshStandardMaterial({ color: 0x777766, roughness: 0.6 });
        const platformMat = new this.THREE.MeshStandardMaterial({ color: 0x444455, roughness: 0.7 });
        
        // Create cover boxes (ground level)
        const positions = [
            { x: 10, z: 10, w: 3, h: 2, d: 3 },
            { x: -10, z: -10, w: 3, h: 2, d: 3 },
            { x: 15, z: -5, w: 2, h: 3, d: 2 },
            { x: -15, z: 5, w: 2, h: 3, d: 2 },
            { x: 0, z: 20, w: 8, h: 1.5, d: 2 },
            { x: 0, z: -20, w: 8, h: 1.5, d: 2 },
            { x: 25, z: 25, w: 4, h: 2.5, d: 4 },
            { x: -25, z: -25, w: 4, h: 2.5, d: 4 },
            { x: 30, z: 0, w: 3, h: 2, d: 6 },
            { x: -30, z: 0, w: 3, h: 2, d: 6 }
        ];
        
        for (const pos of positions) {
            const geo = new this.THREE.BoxGeometry(pos.w, pos.h, pos.d);
            const box = new this.THREE.Mesh(geo, boxMat);
            box.position.set(pos.x, pos.h / 2, pos.z);
            this.scene.add(box);
        
            // Add collider
            this.colliders.push({
                type: 'box',
                min: { x: pos.x - pos.w/2, y: 0, z: pos.z - pos.d/2 },
                max: { x: pos.x + pos.w/2, y: pos.h, z: pos.z + pos.d/2 }
            });
        }
        
        // Create arena walls
        this.createWalls(wallMat);
        
        // Create elevated platforms with ramps
        this.createRampsAndPlatforms(rampMat, platformMat);
        
        // Create rocks - jumpable and walkable with cube bounding boxes
        this.createRocks();
    }
    
    createRocks() {
        // Rock materials with varied colors for natural look
        const rockColors = [0x6b6b6b, 0x7a7a7a, 0x5c5c5c, 0x8a8a7a, 0x696960];
        
        // Rock positions: { x, z, size (width/depth), height, rotY }
        // Heights are designed for jumping over (small: 0.6-1.0) and walking on (medium: 1.0-1.5)
        const rocks = [
            // Small jumpable rocks (height <= 1.0, can step over or jump)
            { x: 5, z: 5, size: 1.2, h: 0.6, rotY: 0.3 },
            { x: -5, z: 5, size: 1.0, h: 0.7, rotY: 1.2 },
            { x: 8, z: -8, size: 1.4, h: 0.8, rotY: 0.7 },
            { x: -8, z: -5, size: 1.1, h: 0.5, rotY: 2.1 },
            { x: 12, z: 0, size: 1.3, h: 0.9, rotY: 0.5 },
            { x: -12, z: 2, size: 1.0, h: 0.6, rotY: 1.8 },
            { x: 0, z: 12, size: 1.2, h: 0.7, rotY: 0.9 },
            { x: 3, z: -12, size: 1.5, h: 1.0, rotY: 1.1 },
            
            // Medium rocks (can walk on top, need to jump to get on)
            { x: 18, z: 8, size: 2.0, h: 1.2, rotY: 0.4 },
            { x: -18, z: -8, size: 1.8, h: 1.3, rotY: 1.5 },
            { x: 22, z: -12, size: 2.2, h: 1.4, rotY: 0.8 },
            { x: -22, z: 12, size: 1.9, h: 1.1, rotY: 2.3 },
            { x: 8, z: 25, size: 2.0, h: 1.2, rotY: 0.6 },
            { x: -8, z: -25, size: 2.1, h: 1.5, rotY: 1.9 },
            
            // Rock clusters (groups of small rocks)
            { x: 28, z: 15, size: 1.0, h: 0.5, rotY: 0.2 },
            { x: 29, z: 16, size: 0.8, h: 0.4, rotY: 1.4 },
            { x: 27, z: 14, size: 1.2, h: 0.7, rotY: 0.9 },
            { x: -28, z: -15, size: 1.1, h: 0.6, rotY: 2.0 },
            { x: -29, z: -14, size: 0.9, h: 0.5, rotY: 0.5 },
            { x: -27, z: -16, size: 1.3, h: 0.8, rotY: 1.7 },
            
            // Larger climbable boulders (can walk on top)
            { x: 40, z: 10, size: 2.5, h: 1.8, rotY: 0.3 },
            { x: -40, z: -10, size: 2.3, h: 1.6, rotY: 1.2 },
            { x: 10, z: -35, size: 2.4, h: 1.7, rotY: 0.7 },
            { x: -10, z: 35, size: 2.6, h: 1.9, rotY: 2.4 },
        ];
        
        for (const rock of rocks) {
            this.createRock(rock.x, rock.z, rock.size, rock.h, rock.rotY, rockColors);
        }
    }
    
    createRock(x, z, size, height, rotY, rockColors) {
        // Use dodecahedron for rock-like appearance
        const radius = Math.min(size, height) * 0.6;
        const geo = new this.THREE.DodecahedronGeometry(radius, 0);
        
        // Scale to fit bounding box dimensions
        geo.scale(size / (radius * 2), height / (radius * 2), size / (radius * 2));
        
        // Apply some vertex noise for more natural look
        const positions = geo.attributes.position;
        for (let i = 0; i < positions.count; i++) {
            const noise = 0.1;
            positions.setX(i, positions.getX(i) + (Math.random() - 0.5) * noise);
            positions.setY(i, positions.getY(i) + (Math.random() - 0.5) * noise);
            positions.setZ(i, positions.getZ(i) + (Math.random() - 0.5) * noise);
        }
        geo.computeVertexNormals();
        
        // Random rock color
        const color = rockColors[Math.floor(Math.random() * rockColors.length)];
        const mat = new this.THREE.MeshStandardMaterial({ 
            color: color, 
            roughness: 0.9,
            metalness: 0.1,
            flatShading: true // Gives rocks a faceted look
        });
        
        const rock = new this.THREE.Mesh(geo, mat);
        rock.position.set(x, height / 2, z);
        rock.rotation.y = rotY;
        rock.rotation.x = (Math.random() - 0.5) * 0.2; // Slight tilt
        rock.rotation.z = (Math.random() - 0.5) * 0.2;
        this.scene.add(rock);
        
        // Add cube bounding box collider (slightly smaller than visual for smoother gameplay)
        const colliderMargin = 0.1;
        const halfSize = (size / 2) - colliderMargin;
        this.colliders.push({
            type: 'box',
            min: { x: x - halfSize, y: 0, z: z - halfSize },
            max: { x: x + halfSize, y: height, z: z + halfSize }
        });
    }
    
    createWalls(wallMat) {
        const wallHeight = 5;
        const wallThickness = 1;
        const arenaSize = 48;
        
        // Wall positions: [x, z, width, depth]
        const walls = [
            { x: 0, z: arenaSize + wallThickness/2, w: arenaSize * 2 + wallThickness * 2, d: wallThickness },   // North
            { x: 0, z: -arenaSize - wallThickness/2, w: arenaSize * 2 + wallThickness * 2, d: wallThickness },  // South
            { x: arenaSize + wallThickness/2, z: 0, w: wallThickness, d: arenaSize * 2 },                       // East
            { x: -arenaSize - wallThickness/2, z: 0, w: wallThickness, d: arenaSize * 2 }                       // West
        ];
        
        for (const wall of walls) {
            const geo = new this.THREE.BoxGeometry(wall.w, wallHeight, wall.d);
            const mesh = new this.THREE.Mesh(geo, wallMat);
            mesh.position.set(wall.x, wallHeight / 2, wall.z);
            this.scene.add(mesh);
            
            this.colliders.push({
                type: 'box',
                min: { x: wall.x - wall.w/2, y: 0, z: wall.z - wall.d/2 },
                max: { x: wall.x + wall.w/2, y: wallHeight, z: wall.z + wall.d/2 }
            });
        }
    }
    
    createRampsAndPlatforms(rampMat, platformMat) {
        // Ramp configuration: { x, z, rotation, length, width, height }
        // rotation: 0 = ramp going +Z, PI/2 = ramp going +X, etc.
        
        // Platform 1: Northeast corner elevated area
        this.createPlatformWithRamp({
            platform: { x: 35, z: 35, w: 12, h: 4, d: 12 },
            ramp: { x: 35, z: 27, rotation: 0, length: 8, width: 4, height: 4 }
        }, rampMat, platformMat);
        
        // Platform 2: Southwest corner elevated area
        this.createPlatformWithRamp({
            platform: { x: -35, z: -35, w: 12, h: 4, d: 12 },
            ramp: { x: -35, z: -27, rotation: Math.PI, length: 8, width: 4, height: 4 }
        }, rampMat, platformMat);
        
        // Platform 3: Center elevated bridge
        this.createPlatformWithRamp({
            platform: { x: 0, z: 0, w: 6, h: 3, d: 20 },
            ramp: { x: 6, z: 0, rotation: -Math.PI/2, length: 6, width: 4, height: 3 }
        }, rampMat, platformMat);
        
        // Second ramp for center platform (other side)
        this.createRamp({
            x: -6, z: 0, rotation: Math.PI/2, length: 6, width: 4, height: 3
        }, rampMat);
        
        // Platform 4: Northwest sniper tower
        this.createPlatformWithRamp({
            platform: { x: -35, z: 35, w: 8, h: 6, d: 8 },
            ramp: { x: -35, z: 27, rotation: 0, length: 10, width: 3, height: 6 }
        }, rampMat, platformMat);
        
        // Platform 5: Southeast sniper tower
        this.createPlatformWithRamp({
            platform: { x: 35, z: -35, w: 8, h: 6, d: 8 },
            ramp: { x: 35, z: -27, rotation: Math.PI, length: 10, width: 3, height: 6 }
        }, rampMat, platformMat);
        
        // Small jump platform for parkour
        const smallPlatforms = [
            { x: 20, z: 15, w: 3, h: 2, d: 3 },
            { x: 23, z: 18, w: 3, h: 3, d: 3 },
            { x: -20, z: -15, w: 3, h: 2, d: 3 },
            { x: -23, z: -18, w: 3, h: 3, d: 3 }
        ];
        
        for (const plat of smallPlatforms) {
            const geo = new this.THREE.BoxGeometry(plat.w, plat.h, plat.d);
            const mesh = new this.THREE.Mesh(geo, platformMat);
            mesh.position.set(plat.x, plat.h / 2, plat.z);
            this.scene.add(mesh);
            
            this.colliders.push({
                type: 'box',
                min: { x: plat.x - plat.w/2, y: 0, z: plat.z - plat.d/2 },
                max: { x: plat.x + plat.w/2, y: plat.h, z: plat.z + plat.d/2 }
            });
        }
    }
    
    createPlatformWithRamp(config, rampMat, platformMat) {
        const { platform, ramp } = config;
        
        // Create platform
        const platGeo = new this.THREE.BoxGeometry(platform.w, platform.h, platform.d);
        const platMesh = new this.THREE.Mesh(platGeo, platformMat);
        platMesh.position.set(platform.x, platform.h / 2, platform.z);
        this.scene.add(platMesh);
        
        this.colliders.push({
            type: 'box',
            min: { x: platform.x - platform.w/2, y: 0, z: platform.z - platform.d/2 },
            max: { x: platform.x + platform.w/2, y: platform.h, z: platform.z + platform.d/2 }
        });
        
        // Create ramp
        this.createRamp(ramp, rampMat);
    }
    
    createRamp(config, rampMat) {
        const { x, z, rotation, length, width, height } = config;
        
        // Create ramp geometry (rotated box to form slope)
        const rampAngle = Math.atan2(height, length);
        const rampLength = Math.sqrt(length * length + height * height);
        
        const rampGeo = new this.THREE.BoxGeometry(width, 0.3, rampLength);
        const rampMesh = new this.THREE.Mesh(rampGeo, rampMat);
        
        // Position ramp
        rampMesh.position.set(x, height / 2, z);
        rampMesh.rotation.x = -rampAngle;
        rampMesh.rotation.y = rotation;
        this.scene.add(rampMesh);
        
        // Add ramp collider (special type for slope detection)
        this.colliders.push({
            type: 'ramp',
            x: x,
            z: z,
            rotation: rotation,
            length: length,
            width: width,
            height: height,
            // Pre-compute direction vectors for collision
            dirX: Math.sin(rotation),
            dirZ: Math.cos(rotation)
        });
    }
    
    createPlayerMesh() {
        const playerGroup = new this.THREE.Group();
        playerGroup.isPlayerMesh = true;
        
        const teamColor = this.player.team === 'spy' ? 0x2244aa : 0xaa4422;
        
        console.log('🎮 Creating player mesh. Model loaded:', this.modelLoaded, 'Model exists:', !!this.playerModel);
        
        // Try to use the loaded GLB model
        if (this.modelLoaded && this.playerModel) {
            const model = this.createPlayerModelInstance(teamColor);
            if (model) {
                // Scale and position the model appropriately
                // Adjust these values based on your model's size
                model.scale.set(1, 1, 1); // Try adjusting if model is too big/small
                model.position.y = 0; // Ground level
                model.rotation.y = Math.PI; // Face forward (adjust if model faces wrong way)
                
                playerGroup.add(model);
                
                // Store reference for animations
                playerGroup.characterModel = model;
                
                // Set up animation mixer for this player
                this.animationMixer = new this.THREE.AnimationMixer(model);
                
                // Log all available animations
                console.log('Available animations:', Object.keys(this.playerAnimations));
                
                // Setup walk animation (for normal movement and crouching)
                const walkClip = this.playerAnimations.walk;
                if (walkClip) {
                    this.walkAction = this.animationMixer.clipAction(walkClip);
                    this.walkAction.setLoop(this.THREE.LoopRepeat);
                    console.log('🚶 Walk animation ready:', walkClip.name);
                    console.log('  Walk clip tracks:', walkClip.tracks.length, 'Duration:', walkClip.duration);
                    // Debug: show first few track names
                    walkClip.tracks.slice(0, 3).forEach(t => console.log('    Track:', t.name));
                }
                
                // Setup run animation (for sprinting)
                const runClip = this.playerAnimations.run;
                if (runClip) {
                    this.runAction = this.animationMixer.clipAction(runClip);
                    this.runAction.setLoop(this.THREE.LoopRepeat);
                    console.log('🏃 Run animation ready:', runClip.name);
                    console.log('  Run clip tracks:', runClip.tracks.length, 'Duration:', runClip.duration);
                    // Debug: show first few track names
                    runClip.tracks.slice(0, 3).forEach(t => console.log('    Track:', t.name));
                } else {
                    console.warn('⚠️ No run animation found, will use walk for running');
                }
                
                // Setup idle animation - create fresh for this cloned model
                // (the cached clip references original model's bones, so we need to create fresh)
                const freshIdleClip = this.skeletonIdleAnimation.createIdleClip(
                    model,
                    {
                        duration: 4.0,
                        breathingIntensity: 0.015,
                    }
                );
                
                if (freshIdleClip) {
                    this.idleAction = this.animationMixer.clipAction(freshIdleClip);
                    this.idleAction.setLoop(this.THREE.LoopRepeat);
                    this.idleAction.setEffectiveWeight(1).play();
                    this.currentAnimation = 'idle';
                    console.log('🧍 Idle animation ready (fresh clip for cloned model):', freshIdleClip.name);
                } else if (this.runAction) {
                    // No idle - use run animation at very slow speed for idle pose
                    this.runAction.setEffectiveWeight(1).setEffectiveTimeScale(0.05).play();
                    this.currentAnimation = 'idle';
                    console.log('⚠️ No idle animation, using run animation at slow speed as idle');
                } else if (this.walkAction) {
                    // Fallback to walk if no run
                    this.walkAction.setEffectiveWeight(1).setEffectiveTimeScale(0.01).play();
                    this.currentAnimation = 'idle';
                    console.log('⚠️ No idle animation, using walk as idle');
                }
                
                console.log('✅ Player using GLB model with animations');
            } else {
                console.warn('⚠️ Failed to create model instance, using fallback');
                this.createProceduralPlayerMesh(playerGroup, teamColor);
            }
        } else {
            // Fallback to procedural mesh if model not loaded
            console.log('⚠️ Using procedural mesh (modelLoaded:', this.modelLoaded, ')');
            this.createProceduralPlayerMesh(playerGroup, teamColor);
        }
        
        playerGroup.position.set(this.player.x, this.player.y, this.player.z);
        this.scene.add(playerGroup);
        this.playerMesh = playerGroup;
        
        // Add hitbox visuals for local player (debug)
        this.playerHitboxGroup = this.createHitboxVisuals(playerGroup, true);
    }
    
    /**
     * Create procedural mesh as fallback
     */
    createProceduralPlayerMesh(playerGroup, teamColor) {
        // Body
        const bodyGeo = new this.THREE.CapsuleGeometry(0.35, 0.8, 8, 16);
        const bodyMat = new this.THREE.MeshStandardMaterial({
            color: teamColor,
            roughness: 0.6,
            metalness: 0.2
        });
        const body = new this.THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 0.9;
        playerGroup.add(body);
        
        // Head
        const headGeo = new this.THREE.SphereGeometry(0.22, 16, 16);
        const headMat = new this.THREE.MeshStandardMaterial({
            color: 0xd4a574,
            roughness: 0.7
        });
        const head = new this.THREE.Mesh(headGeo, headMat);
        head.position.y = 1.65;
        playerGroup.add(head);
        
        // Shoulder pad
        const shoulderGeo = new this.THREE.BoxGeometry(0.2, 0.1, 0.15);
        const shoulder = new this.THREE.Mesh(shoulderGeo, bodyMat);
        shoulder.position.set(0.4, 1.35, 0);
        playerGroup.add(shoulder);
    }
    
    createCrosshair() {
        this.crosshairSpread = 0;
    }
    
    // ==================== GAME LOOP ====================
    
    gameLoop() {
        if (!this.isRunning) return;
        
        requestAnimationFrame(() => this.gameLoop());
        
        if (this.isPaused) return;
        
        const delta = Math.min(this.clock.getDelta(), 0.1);
        
        this.updateMovement(delta);
        this.updateAbilities(delta);
        this.updateWeapon(delta);
        this.updateProjectiles(delta);
        this.updateCamera(delta);
        this.updateOtherPlayers(delta);
        this.updateAnimations(delta);
        this.updateDebug();
        this.syncToServer();
        
        this.renderer.render(this.scene, this.camera);
    }
    
    /**
     * Update all animations (player and other players)
     */
    updateAnimations(delta) {
        // Update local player animation mixer
        if (this.animationMixer) {
            this.animationMixer.update(delta);
        }
        
        // Update other players' animation mixers
        for (const [id, player] of this.otherPlayers) {
            if (player.animationMixer) {
                player.animationMixer.update(delta);
            }
        }
    }
    
    /**
     * Set the player's animation based on movement state
     * Uses smooth crossfading for natural transitions between animations
     * @param {string} state - 'idle', 'walk', or 'run'
     */
    setPlayerAnimation(state) {
        if (!this.animationMixer) return;
        
        // Don't change if already playing the same animation
        if (this.currentAnimation === state) return;
        
        console.log(`🎬 Animation change: ${this.currentAnimation} → ${state}`);
        
        // Transition durations - longer for smoother blends
        const transitionDurations = {
            'idle_to_walk': 0.3,
            'idle_to_run': 0.35,
            'walk_to_idle': 0.4,
            'walk_to_run': 0.2,
            'run_to_idle': 0.5,  // Longer for natural deceleration feel
            'run_to_walk': 0.25,
            'default': 0.3
        };
        
        // Get appropriate transition duration
        const transitionKey = `${this.currentAnimation || 'idle'}_to_${state}`;
        const fadeTime = transitionDurations[transitionKey] || transitionDurations.default;
        
        // Get the current playing action
        let currentAction = null;
        if (this.currentAnimation === 'idle' && this.idleAction) {
            currentAction = this.idleAction;
        } else if (this.currentAnimation === 'walk' && (this.runAction || this.walkAction)) {
            currentAction = this.runAction || this.walkAction;
        } else if (this.currentAnimation === 'run' && this.runAction) {
            currentAction = this.runAction;
        }
        
        // Use run animation for movement states
        const movementAction = this.runAction || this.walkAction;
        
        // Determine target action
        let targetAction = null;
        let targetTimeScale = 1.0;
        
        switch (state) {
            case 'run':
                targetAction = movementAction;
                targetTimeScale = 1.0;
                break;
            case 'walk':
                targetAction = movementAction;
                targetTimeScale = 0.6;
                break;
            case 'idle':
            default:
                targetAction = this.idleAction || movementAction;
                targetTimeScale = this.idleAction ? 1.0 : 0.05;
                break;
        }
        
        if (!targetAction) {
            console.warn('No animation action available');
            return;
        }
        
        // Perform smooth crossfade transition
        if (currentAction && currentAction !== targetAction) {
            // Use crossFadeTo for smooth blending between different clips
            targetAction.reset();
            targetAction.setEffectiveTimeScale(targetTimeScale);
            targetAction.setEffectiveWeight(1);
            targetAction.play();
            currentAction.crossFadeTo(targetAction, fadeTime, true);
        } else if (currentAction === targetAction) {
            // Same animation clip but different speed (walk <-> run)
            // Smoothly interpolate the time scale
            this.smoothTimeScaleTransition(targetAction, targetTimeScale, fadeTime);
        } else {
            // No current action, just start the target
            targetAction.reset();
            targetAction.setEffectiveTimeScale(targetTimeScale);
            targetAction.setEffectiveWeight(1);
            targetAction.fadeIn(fadeTime);
            targetAction.play();
        }
        
        this.currentAnimation = state;
        console.log(`  → Transitioned to ${state} (fade: ${fadeTime}s, timeScale: ${targetTimeScale})`);
    }
    
    /**
     * Smoothly transition animation time scale (for walk <-> run transitions)
     * @param {AnimationAction} action - The animation action
     * @param {number} targetScale - Target time scale
     * @param {number} duration - Transition duration in seconds
     */
    smoothTimeScaleTransition(action, targetScale, duration) {
        const startScale = action.getEffectiveTimeScale();
        const startTime = performance.now();
        
        const updateScale = () => {
            const elapsed = (performance.now() - startTime) / 1000;
            const progress = Math.min(elapsed / duration, 1);
            
            // Use easeInOutCubic for smooth acceleration/deceleration
            const eased = progress < 0.5
                ? 4 * progress * progress * progress
                : 1 - Math.pow(-2 * progress + 2, 3) / 2;
            
            const currentScale = startScale + (targetScale - startScale) * eased;
            action.setEffectiveTimeScale(currentScale);
            
            if (progress < 1) {
                requestAnimationFrame(updateScale);
            }
        };
        
        updateScale();
    }
    
    // ==================== MOVEMENT ====================
    
    updateMovement(delta) {
        if (!this.player || this.isDead) return;
        
        // Update cover state
        if (this.isInCover && this.playerController) {
            // Sync cover info to controller
            this.playerController.coverInfo = this.coverInfo;
            this.playerController.isInCover = true;
            
            this.playerController.updateCover(this.player, this.isAiming);
            
            // Sync updated cover info back (edge detection may have changed)
            this.coverInfo = this.playerController.coverInfo;
            
            // Sync peek state from controller
            if (this.playerController.isPeeking) {
                this.isPeeking = true;
                this.peekDirection = this.playerController.peekDirection;
            } else {
                this.isPeeking = false;
                this.peekDirection = null;
            }
        }
        
        let inputForward = 0;
        let inputRight = 0;
        
        const kb = this.keybindingSystem;
        
        // Get movement keys from keybinding system or use defaults
        const fwdKey = kb ? kb.getBinding('moveForward') : 'KeyW';
        const backKey = kb ? kb.getBinding('moveBack') : 'KeyS';
        const leftKey = kb ? kb.getBinding('moveLeft') : 'KeyA';
        const rightKey = kb ? kb.getBinding('moveRight') : 'KeyD';
        const sprintKey = kb ? kb.getBinding('sprint') : 'ShiftLeft';
        
        if (this.keys[fwdKey] || this.keys['ArrowUp']) inputForward = 1;
        if (this.keys[backKey] || this.keys['ArrowDown']) inputForward = -1;
        if (this.keys[leftKey] || this.keys['ArrowLeft']) inputRight = -1;
        if (this.keys[rightKey] || this.keys['ArrowRight']) inputRight = 1;
        
        const length = Math.sqrt(inputForward * inputForward + inputRight * inputRight);
        if (length > 0) {
            inputForward /= length;
            inputRight /= length;
        }
        
        let worldMoveX, worldMoveZ;
        
        // Handle cover movement restrictions
        if (this.isInCover && this.coverInfo && this.playerController) {
            const coverMovement = this.playerController.getCoverMovement(inputForward, inputRight, this.cameraRotation);
            if (coverMovement.restricted) {
                worldMoveX = coverMovement.worldMoveX;
                worldMoveZ = coverMovement.worldMoveZ;
            } else {
                const forwardX = -Math.sin(this.cameraRotation.y);
                const forwardZ = -Math.cos(this.cameraRotation.y);
                const rightX = Math.cos(this.cameraRotation.y);
                const rightZ = -Math.sin(this.cameraRotation.y);
                worldMoveX = inputForward * forwardX + inputRight * rightX;
                worldMoveZ = inputForward * forwardZ + inputRight * rightZ;
            }
        } else {
            const forwardX = -Math.sin(this.cameraRotation.y);
            const forwardZ = -Math.cos(this.cameraRotation.y);
            const rightX = Math.cos(this.cameraRotation.y);
            const rightZ = -Math.sin(this.cameraRotation.y);
            worldMoveX = inputForward * forwardX + inputRight * rightX;
            worldMoveZ = inputForward * forwardZ + inputRight * rightZ;
        }
        
        // Determine movement state for animation
        const isMoving = Math.abs(worldMoveX) > 0.01 || Math.abs(worldMoveZ) > 0.01;
        const isSprinting = this.keys[sprintKey] && !this.isCrouching;
        
        // Update animation based on movement state
        // idle = not moving, walk = moving normally or crouching, run = sprinting
        if (!isMoving) {
            this.setPlayerAnimation('idle');
        } else if (isSprinting) {
            this.setPlayerAnimation('run');
        } else {
            this.setPlayerAnimation('walk'); // Normal movement or crouching
        }
        
        let speed = this.moveSpeed;
        if (isSprinting) speed *= this.sprintMultiplier;
        if (this.isCrouching) speed *= 0.5;
        
        this.velocity.x = worldMoveX * speed;
        this.velocity.z = worldMoveZ * speed;
        
        // Skip gravity during dash
        if (!this.isGrounded && !this.abilityStates.dash?.active) {
            this.velocity.y += this.gravity * delta;
        }
        
        // Store old position for collision resolution
        const oldX = this.player.x;
        const oldY = this.player.y;
        const oldZ = this.player.z;
        
        // Apply horizontal movement first
        this.player.x += this.velocity.x * delta;
        this.player.z += this.velocity.z * delta;
        
        // Apply cover movement constraints
        if (this.isInCover && this.coverInfo) {
            if (this.coverInfo.moveAxis === 'x') {
                this.player.x = Math.max(this.coverInfo.minMove, Math.min(this.coverInfo.maxMove, this.player.x));
            } else {
                this.player.z = Math.max(this.coverInfo.minMove, Math.min(this.coverInfo.maxMove, this.player.z));
            }
        }
        
        // Skip step-up and collision checks during dash to allow free vertical movement
        if (!this.abilityStates.dash?.active) {
            // Get ground height at new horizontal position (before collision check)
            const groundHeightAtNewPos = this.getGroundHeight(this.player.x, this.player.z);
            const currentFeetY = this.player.y - this.currentHeight / 2;
            
            // Check if we can step up onto a surface (only when grounded or nearly grounded)
            const canStepUp = this.isGrounded || (this.velocity.y <= 0 && currentFeetY - groundHeightAtNewPos < this.stepHeight * 2);
            const heightDifference = groundHeightAtNewPos - (oldY - this.currentHeight / 2);
            
            // If ground at new position is higher but within step height, step up
            if (canStepUp && heightDifference > 0 && heightDifference <= this.stepHeight) {
                // Step up to the new ground level
                this.player.y = groundHeightAtNewPos + this.currentHeight / 2;
                this.velocity.y = 0;
                this.isGrounded = true;
            } else {
                // Check collision with obstacles and walls (only blocks that are too tall to step onto)
                const collisionResult = this.checkPlayerCollision(oldX, oldY, oldZ, this.stepHeight);
                
                // Apply collision response
                if (collisionResult.collidedX) {
                    this.player.x = collisionResult.newX;
                    this.velocity.x = 0;
                }
                if (collisionResult.collidedZ) {
                    this.player.z = collisionResult.newZ;
                    this.velocity.z = 0;
                }
                
                // Ceiling collision check
                if (collisionResult.hitCeiling) {
                    this.velocity.y = Math.min(0, this.velocity.y);
                }
            }
        }
        
        // Apply vertical movement (skip during dash - dash handles its own movement)
        if (!this.abilityStates.dash?.active) {
            this.player.y += this.velocity.y * delta;
        }
        
        // Skip ground checks during dash to allow vertical dashing
        if (!this.abilityStates.dash?.active) {
            // Get ground height at final position (after any horizontal collision resolution)
            const finalGroundHeight = this.getGroundHeight(this.player.x, this.player.z);
            const feetY = this.player.y - this.currentHeight / 2;
            
            // Ground/platform check
            if (feetY <= finalGroundHeight) {
                this.player.y = finalGroundHeight + this.currentHeight / 2;
                this.velocity.y = 0;
                this.isGrounded = true;
            } else if (this.velocity.y <= 0 && feetY - finalGroundHeight < 0.15) {
                // Small tolerance for landing on surfaces (helps with ramps and edges)
                this.player.y = finalGroundHeight + this.currentHeight / 2;
                this.velocity.y = 0;
                this.isGrounded = true;
            } else if (feetY > finalGroundHeight + 0.2) {
                this.isGrounded = false;
            }
        }
        
        const targetHeight = this.isCrouching ? this.crouchHeight : this.standingHeight;
        this.currentHeight += (targetHeight - this.currentHeight) * 10 * delta;
        
        // Boundary check (walls handle most of this now)
        const boundary = 48;
        this.player.x = Math.max(-boundary, Math.min(boundary, this.player.x));
        this.player.z = Math.max(-boundary, Math.min(boundary, this.player.z));
    }
    
    checkPlayerCollision(oldX, oldY, oldZ, stepHeight = 0) {
        const result = {
            collidedX: false,
            collidedZ: false,
            hitCeiling: false,
            newX: this.player.x,
            newZ: this.player.z
        };
        
        const playerFeetY = this.player.y - this.currentHeight / 2;
        const playerHeadY = this.player.y + this.currentHeight / 2;
        
        for (const collider of this.colliders) {
            if (collider.type === 'box') {
                // Calculate the height of the box top relative to player feet
                const boxTopHeight = collider.max.y - playerFeetY;
                
                // If the box is short enough to step onto, skip horizontal collision
                // (we'll handle stepping up in the movement code)
                if (boxTopHeight > 0 && boxTopHeight <= stepHeight && this.isGrounded) {
                    continue;
                }
                
                // Only collide with walls/obstacles at our height level
                // Add a small buffer for step height to prevent blocking when near edges
                const effectiveFeetY = playerFeetY + (this.isGrounded ? stepHeight * 0.5 : 0);
                if (playerHeadY < collider.min.y || effectiveFeetY > collider.max.y) {
                    continue; // Player is above or below this collider
                }
                
                // Check if player is inside the collider horizontally
                const insideX = this.player.x + this.playerRadius > collider.min.x && 
                                this.player.x - this.playerRadius < collider.max.x;
                const insideZ = this.player.z + this.playerRadius > collider.min.z && 
                                this.player.z - this.playerRadius < collider.max.z;
                
                if (insideX && insideZ) {
                    // Determine which axis to push out on
                    const overlapLeft = (this.player.x + this.playerRadius) - collider.min.x;
                    const overlapRight = collider.max.x - (this.player.x - this.playerRadius);
                    const overlapBack = (this.player.z + this.playerRadius) - collider.min.z;
                    const overlapFront = collider.max.z - (this.player.z - this.playerRadius);
                    
                    const minOverlapX = Math.min(overlapLeft, overlapRight);
                    const minOverlapZ = Math.min(overlapBack, overlapFront);
                    
                    // Push out on the axis with smallest overlap (wall sliding)
                    if (minOverlapX < minOverlapZ) {
                        // Push out on X axis
                        if (overlapLeft < overlapRight) {
                            result.newX = collider.min.x - this.playerRadius;
                        } else {
                            result.newX = collider.max.x + this.playerRadius;
                        }
                        result.collidedX = true;
                    } else {
                        // Push out on Z axis
                        if (overlapBack < overlapFront) {
                            result.newZ = collider.min.z - this.playerRadius;
                        } else {
                            result.newZ = collider.max.z + this.playerRadius;
                        }
                        result.collidedZ = true;
                    }
                    
                    // Check ceiling collision (if jumping up into a platform)
                    if (this.velocity.y > 0 && oldY < this.player.y) {
                        const wasBelow = oldY + this.currentHeight / 2 < collider.min.y;
                        const nowInside = playerHeadY >= collider.min.y && playerFeetY < collider.min.y;
                        if (wasBelow && nowInside) {
                            result.hitCeiling = true;
                        }
                    }
                }
            }
            // Ramp colliders are handled in getGroundHeight
        }
        
        return result;
    }
    
    getGroundHeight(x, z) {
        let maxHeight = this.groundY; // Base ground level
        const playerFeetY = this.player.y - this.currentHeight / 2;
        
        for (const collider of this.colliders) {
            if (collider.type === 'box') {
                // Check if position is within the horizontal bounds of the box (with small margin)
                const margin = this.playerRadius * 0.3;
                if (x > collider.min.x - margin && 
                    x < collider.max.x + margin &&
                    z > collider.min.z - margin && 
                    z < collider.max.z + margin) {
                    
                    const boxTop = collider.max.y;
                    
                    // Check if player can stand on this surface:
                    // 1. Player feet are at or above the box top (standing on it)
                    // 2. Player feet are just below the top and falling/grounded (landing on it)
                    // 3. Box top is within step height from ground (can step onto it)
                    const heightAboveFeet = boxTop - playerFeetY;
                    
                    if (heightAboveFeet <= this.stepHeight + 0.1 || // Can step up to it
                        playerFeetY >= boxTop - 0.3 || // Feet at or above top
                        (this.velocity.y <= 0 && playerFeetY >= boxTop - 1.0)) { // Falling onto it
                        maxHeight = Math.max(maxHeight, boxTop);
                    }
                }
            } else if (collider.type === 'ramp') {
                // Calculate position relative to ramp center
                const dx = x - collider.x;
                const dz = z - collider.z;
                
                // Rotate to ramp local space
                const localX = dx * Math.cos(-collider.rotation) - dz * Math.sin(-collider.rotation);
                const localZ = dx * Math.sin(-collider.rotation) + dz * Math.cos(-collider.rotation);
                
                // Check if within ramp bounds (with margin for smoother transitions)
                const halfWidth = collider.width / 2;
                const halfLength = collider.length / 2;
                const rampMargin = this.playerRadius * 0.5;
                
                if (Math.abs(localX) < halfWidth + rampMargin && 
                    Math.abs(localZ) < halfLength + rampMargin) {
                    // Calculate height along the ramp
                    // localZ goes from -halfLength (bottom) to +halfLength (top)
                    // Clamp to valid range for edge handling
                    const clampedLocalZ = Math.max(-halfLength, Math.min(halfLength, localZ));
                    const rampProgress = (clampedLocalZ + halfLength) / collider.length;
                    const rampHeight = Math.max(0, rampProgress * collider.height);
                    
                    // Check if we can stand on this ramp position
                    const heightAboveFeet = rampHeight - playerFeetY;
                    
                    if (heightAboveFeet <= this.stepHeight + 0.2 || // Can step up
                        playerFeetY >= rampHeight - 0.5 || // At or above surface
                        (this.velocity.y <= 0 && playerFeetY >= rampHeight - 1.0)) { // Falling onto it
                        maxHeight = Math.max(maxHeight, rampHeight);
                    }
                }
            }
        }
        
        return maxHeight;
    }
    
    jump() {
        // Cannot jump while in cover mode
        if (this.isInCover) return;
        
        if (this.isGrounded) {
            // Normal jump from ground
            this.velocity.y = this.jumpForce;
            this.isGrounded = false;
            
            // Check for highJump ability (activates on ground jump)
            let highJumpSlot = null;
            if (this.abilities.slot1 === 'highJump') highJumpSlot = 'slot1';
            else if (this.abilities.slot2 === 'highJump') highJumpSlot = 'slot2';
            
            if (highJumpSlot) {
                // High jump gives extra height on the first jump
                this.velocity.y = this.jumpForce * 2;
                // Show cooldown on correct slot
                if (this.app.ui) {
                    const cooldownDuration = 2; // 2 seconds for high jump
                    this.app.ui.showAbilityCooldown(highJumpSlot, cooldownDuration);
                }
            }
        }
    }
    
    // ==================== COVER SYSTEM ====================
    
    /**
     * Toggle cover mode
     */
    toggleCover() {
        if (!this.playerController || !this.player || !this.isGrounded) return;
        
        if (this.isInCover) {
            this.exitCover();
        } else {
            // Set colliders for cover detection
            this.playerController.setColliders(this.colliders);
            
            // Try to enter cover
            if (this.playerController.enterCover(this.player)) {
                this.isInCover = true;
                this.coverInfo = this.playerController.coverInfo;
                this.isCrouching = true; // Cover mode is automatically crouching
                
                // Sync controller state
                this.playerController.isInCover = true;
                this.playerController.isCrouching = true;
                
                // Show cover indicator
                if (this.app.ui) {
                    this.app.ui.showFloatingText('IN COVER', 'info');
                }
            }
        }
    }
    
    /**
     * Exit cover mode
     */
    exitCover() {
        if (this.playerController) {
            this.playerController.exitCover();
            this.playerController.isInCover = false;
            this.playerController.coverInfo = null;
        }
        this.isInCover = false;
        this.coverInfo = null;
        this.isPeeking = false;
        this.peekDirection = null;
    }
    
    /**
     * Get camera offset for peeking in cover
     */
    getCoverPeekOffset() {
        if (!this.isInCover || !this.playerController) {
            return { x: 0, y: 0, z: 0 };
        }
        return this.playerController.getPeekCameraOffset();
    }
    
    // ==================== WEAPONS ====================
    
    updateWeapon(delta) {
        if (this.weaponSystem) {
            this.weaponSystem.update(delta);
            
            // Check for melee hits if melee attack is active
            if (this.weaponSystem.meleeState?.active && !this.weaponSystem.meleeState.hitDetected) {
                const meleeHit = this.weaponSystem.checkMeleeHit(
                    this.player,
                    this.otherPlayers,
                    this.camera,
                    this.cameraRotation
                );
                
                if (meleeHit) {
                    // Send melee damage to server
                    if (this.app.network) {
                        this.app.network.sendMeleeDamage(meleeHit.targetId, meleeHit.damage, meleeHit.isBackstab);
                    }
                    
                    // Show hit feedback
                    if (this.app.ui) {
                        this.app.ui.showHitMarker(meleeHit.isBackstab ? 'head' : 'torso');
                        if (meleeHit.isBackstab) {
                            this.app.ui.showFloatingText('BACKSTAB!', 'headshot');
                        }
                    }
                    
                    // Create hit effect at target position
                    if (this.projectileSystem) {
                        this.projectileSystem.createHitEffect(meleeHit.position);
                    }
                }
            }
        }
        
        // Auto fire (not for melee)
        if (this.mouse.leftButton) {
            const weapon = this.weaponSystem?.getCurrentWeapon();
            if (weapon?.auto && !weapon?.melee) {
                this.shoot();
            }
        }
    }
    
    shoot() {
        if (!this.weaponSystem || this.isDead) return;
        
        const weapon = this.weaponSystem.shoot();
        if (!weapon) return;
        
        // Create projectile
        if (this.projectileSystem) {
            const result = this.projectileSystem.createProjectile(
                weapon,
                this.player,
                this.camera,
                this.cameraRotation,
                this.isAiming
            );
            
            // Broadcast
            if (this.app.network && result) {
                this.app.network.sendProjectileFired(
                    { x: result.startPos.x, y: result.startPos.y, z: result.startPos.z },
                    { x: result.direction.x, y: result.direction.y, z: result.direction.z }
                );
            }
        }
        
        this.updateAmmoUI();
    }
    
    reload() {
        if (this.weaponSystem) {
            this.weaponSystem.reload();
        }
    }
    
    switchWeapon(weaponName) {
        if (this.weaponSystem) {
            this.weaponSystem.switchWeapon(weaponName);
        }
    }
    
    updateAmmoUI() {
        if (this.weaponSystem && this.app.ui) {
            const ammo = this.weaponSystem.getAmmo();
            const weapon = this.weaponSystem.getCurrentWeapon();
            this.app.ui.updateAmmo(ammo.mag, ammo.reserve);
            this.app.ui.updateWeaponName(weapon.name);
            // Update crosshair based on current weapon
            this.app.ui.updateCrosshair(this.weaponSystem.currentWeapon);
        }
    }
    
    updateWeaponSlotsUI() {
        if (this.weaponSystem && this.app.ui) {
            const slots = this.weaponSystem.getWeaponSlots();
            this.app.ui.updateWeaponSlots(slots);
        }
    }
    
    // ==================== PROJECTILES ====================
    
    updateProjectiles(delta) {
        if (this.projectileSystem) {
            this.projectileSystem.update(delta, this.otherPlayers, this.colliders);
        }
    }
    
    onRemoteProjectile(data) {
        if (this.projectileSystem) {
            this.projectileSystem.createRemoteProjectile(data);
        }
    }
    
    // ==================== ABILITIES ====================
    
    updateAbilities(delta) {
        // Dash
        if (this.abilityStates.dash?.active) {
            this.abilityStates.dash.elapsed += delta;
            
            // Apply 3D movement (including vertical)
            this.player.x += this.abilityStates.dash.direction.x * this.abilityStates.dash.speed * delta;
            this.player.y += (this.abilityStates.dash.direction.y || 0) * this.abilityStates.dash.speed * delta;
            this.player.z += this.abilityStates.dash.direction.z * this.abilityStates.dash.speed * delta;
            
            // Disable gravity during dash
            this.velocity.y = 0;
            this.isGrounded = false;
            
            this.checkDashHit();
            
            if (this.abilityStates.dash.elapsed >= this.abilityStates.dash.duration) {
                this.abilityStates.dash = null;
                // Start FOV recovery back to normal
                this.fovState.targetFOV = this.fovState.baseFOV;
            }
        }
        
        // Smoothly interpolate FOV toward target (for dash speed effect)
        if (this.camera && this.fovState) {
            const currentFOV = this.camera.fov;
            const targetFOV = this.fovState.targetFOV;
            
            if (Math.abs(currentFOV - targetFOV) > 0.1) {
                // Smooth interpolation toward target FOV
                const speed = this.abilityStates.dash?.active ? 15 : this.fovState.recoverySpeed;
                this.camera.fov += (targetFOV - currentFOV) * speed * delta;
                this.camera.updateProjectionMatrix();
            } else if (currentFOV !== targetFOV) {
                // Snap to target when close enough
                this.camera.fov = targetFOV;
                this.camera.updateProjectionMatrix();
            }
        }
        
        // Grapple
        if (this.abilityStates.grapple?.active) {
            const target = this.abilityStates.grapple.targetPoint;
            const dir = new this.THREE.Vector3(
                target.x - this.player.x,
                target.y - this.player.y,
                target.z - this.player.z
            );
            const dist = dir.length();
            dir.normalize();
            
            if (dist < 1) {
                this.abilityStates.grapple = null;
                this.removeGrappleLine();
            } else {
                const speed = 35;
                this.player.x += dir.x * speed * delta;
                this.player.y += dir.y * speed * delta;
                this.player.z += dir.z * speed * delta;
        this.velocity.y = 0;
        this.isGrounded = false;
                this.updateGrappleLine();
            }
        }
        
        // Shield
        if (this.abilityStates.shield?.active) {
            this.abilityStates.shield.elapsed += delta;
            if (this.abilityStates.shield.elapsed >= this.abilityStates.shield.duration) {
                this.abilityStates.shield = null;
                this.removeShieldEffect();
            }
        }
        
        // Invisibility
        if (this.abilityStates.invisibility?.active) {
            this.abilityStates.invisibility.elapsed += delta;
            if (this.abilityStates.invisibility.elapsed >= this.abilityStates.invisibility.duration) {
                this.abilityStates.invisibility = null;
                if (this.playerMesh) {
                    this.playerMesh.traverse(child => {
                        if (child.material) child.material.opacity = 1;
                    });
                }
            }
        }
    }
    
    useAbility(slot) {
        if (this.isDead) return;
        
        const ability = this.abilities[slot];
        if (!ability) return;
        
        const now = Date.now();
        if (this.abilityCooldowns[ability] > now) return;
        
        let activated = false;
        
        switch (ability) {
            case 'dash':
                activated = this.activateDash();
                break;
            case 'grapple':
                activated = this.activateGrapple();
                break;
            case 'highJump':
                if (this.isGrounded) {
                    this.velocity.y = this.jumpForce * 2;
                    this.isGrounded = false;
                    activated = true;
                }
                break;
            case 'shield':
                this.abilityStates.shield = { active: true, duration: 3, elapsed: 0 };
                this.createShieldEffect();
                activated = true;
                break;
            case 'invisibility':
                this.abilityStates.invisibility = { active: true, duration: 5, elapsed: 0 };
        if (this.playerMesh) {
                    this.playerMesh.traverse(child => {
                        if (child.material) {
                            child.material.transparent = true;
                            child.material.opacity = 0.2;
                        }
                    });
                }
                activated = true;
                break;
        }
        
        if (activated) {
            const cooldowns = {
                dash: 3000, grapple: 8000, highJump: 2000,
                shield: 15000, invisibility: 20000
            };
            this.abilityCooldowns[ability] = now + (cooldowns[ability] || 1000);
            if (this.app.ui) {
                this.app.ui.showAbilityCooldown(slot, (cooldowns[ability] || 1000) / 1000);
            }
        }
    }
    
    activateDash() {
        const dashDistance = 10;
        const dashDuration = 0.2;
        
        let inputForward = 1;
        let inputRight = 0;
        
        const kb = this.keybindingSystem;
        const fwdKey = kb ? kb.getBinding('moveForward') : 'KeyW';
        const backKey = kb ? kb.getBinding('moveBack') : 'KeyS';
        const leftKey = kb ? kb.getBinding('moveLeft') : 'KeyA';
        const rightKey = kb ? kb.getBinding('moveRight') : 'KeyD';
        
        if (this.keys[fwdKey]) inputForward = 1;
        if (this.keys[backKey]) inputForward = -1;
        if (this.keys[leftKey]) inputRight = -1;
        if (this.keys[rightKey]) inputRight = 1;
        
        const len = Math.sqrt(inputForward * inputForward + inputRight * inputRight);
        if (len > 0) {
            inputForward /= len;
            inputRight /= len;
        }
        
        // Get camera pitch and yaw for 3D direction
        const pitch = this.cameraRotation.x;
        const yaw = this.cameraRotation.y;
        
        // 3D forward direction including vertical component
        const forwardX = -Math.sin(yaw) * Math.cos(pitch);
        const forwardY = Math.sin(pitch); // Looking up = dash up, looking down = dash down
        const forwardZ = -Math.cos(yaw) * Math.cos(pitch);
        
        // Right direction stays horizontal
        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);
        
        // Calculate dash direction (forward/back includes vertical, strafe is horizontal only)
        const dashDirX = inputForward * forwardX + inputRight * rightX;
        const dashDirY = inputForward * forwardY; // Only forward/back affects vertical
        const dashDirZ = inputForward * forwardZ + inputRight * rightZ;
        
        // Normalize the 3D direction
        const dirLen = Math.sqrt(dashDirX * dashDirX + dashDirY * dashDirY + dashDirZ * dashDirZ);
        
        this.abilityStates.dash = {
            active: true,
            direction: {
                x: dirLen > 0 ? dashDirX / dirLen : 0,
                y: dirLen > 0 ? dashDirY / dirLen : 0,
                z: dirLen > 0 ? dashDirZ / dirLen : 0
            },
            speed: dashDistance / dashDuration,
            duration: dashDuration,
            elapsed: 0,
            hitPlayers: new Set()
        };
        
        // Reset velocity to prevent any interference during dash
        this.velocity.y = 0;
        this.isGrounded = false;
        
        // Trigger FOV speed effect
        this.fovState.targetFOV = this.fovState.dashFOV;
        
        this.createDashEffect();
        
        if (this.app.network) {
            this.app.network.socket.emit('playerDash', {
                playerId: this.player.id,
                direction: this.abilityStates.dash.direction
            });
        }
        
        return true;
    }
    
    activateGrapple() {
        const raycaster = new this.THREE.Raycaster();
        raycaster.setFromCamera(new this.THREE.Vector2(0, 0), this.camera);
        
        const intersects = raycaster.intersectObjects(this.scene.children, true);
        const validHit = intersects.find(hit => hit.distance < 30 && hit.distance > 2);
        
        if (validHit) {
            this.abilityStates.grapple = {
                active: true,
                targetPoint: validHit.point.clone(),
                speed: 35
            };
            this.createGrappleLine(validHit.point);
            return true;
        }
        return false;
    }
    
    checkDashHit() {
        const dash = this.abilityStates.dash;
        if (!dash?.active) return;
        
        // If knife is equipped, dash does knife damage
        // Otherwise dash does base damage
        let dashDamage = 25; // Base dash damage
        let isKnifeDash = false;
        
        if (this.weaponSystem && this.weaponSystem.hasKnifeEquipped()) {
            // Knife is equipped - dash does knife damage
            dashDamage = this.weaponSystem.getKnifeDamageForDash();
            isKnifeDash = true;
        }
        
        for (const [id, other] of this.otherPlayers) {
            if (dash.hitPlayers.has(id)) continue;
            
            const dist = Math.sqrt(
                (this.player.x - other.x) ** 2 +
                (this.player.z - other.z) ** 2
            );
            
            // Slightly larger hit radius when knife is equipped
            const hitRadius = isKnifeDash ? 2.0 : 1.5;
            
            if (dist < hitRadius) {
                dash.hitPlayers.add(id);
                
                if (this.app.network) {
                    this.app.network.sendDashDamage(id, dashDamage);
                }
                
                if (this.projectileSystem) {
                    this.projectileSystem.createHitEffect(
                        new this.THREE.Vector3(other.x, other.y + 1, other.z)
                    );
                }
                
                if (this.app.ui) {
                    this.app.ui.showHitMarker();
                    // Show special marker for knife dash
                    if (isKnifeDash) {
                        this.app.ui.showDamageNumber(dashDamage, 'knife');
                    }
                }
            }
        }
    }
    
    // Visual effects - minimal for performance
    createDashEffect() {
        // Simple single sphere for dash
        const geo = new this.THREE.SphereGeometry(0.3, 4, 4);
        const mat = new this.THREE.MeshBasicMaterial({ color: 0xffffff });
        const effect = new this.THREE.Mesh(geo, mat);
        effect.position.set(this.player.x, this.player.y + 0.9, this.player.z);
        this.scene.add(effect);
        setTimeout(() => this.scene.remove(effect), 100);
    }
    
    createGrappleLine(targetPoint) {
        const points = [
            new this.THREE.Vector3(this.player.x, this.player.y + 1, this.player.z),
            targetPoint
        ];
        const geo = new this.THREE.BufferGeometry().setFromPoints(points);
        const mat = new this.THREE.LineBasicMaterial({ color: 0x00ff00 });
        this.grappleLine = new this.THREE.Line(geo, mat);
        this.scene.add(this.grappleLine);
    }
    
    updateGrappleLine() {
        if (!this.grappleLine || !this.abilityStates.grapple) return;
        const points = [
            new this.THREE.Vector3(this.player.x, this.player.y + 1, this.player.z),
            this.abilityStates.grapple.targetPoint
        ];
        this.grappleLine.geometry.setFromPoints(points);
    }
    
    removeGrappleLine() {
        if (this.grappleLine) {
            this.scene.remove(this.grappleLine);
            this.grappleLine = null;
        }
    }
    
    createShieldEffect() {
        const geo = new this.THREE.SphereGeometry(1.2, 16, 16);
        const mat = new this.THREE.MeshBasicMaterial({
            color: 0x00aaff, transparent: true, opacity: 0.3,
            side: this.THREE.DoubleSide
        });
        this.shieldMesh = new this.THREE.Mesh(geo, mat);
        if (this.playerMesh) {
            this.playerMesh.add(this.shieldMesh);
            this.shieldMesh.position.y = 0.9;
        }
    }
    
    removeShieldEffect() {
        if (this.shieldMesh && this.playerMesh) {
            this.playerMesh.remove(this.shieldMesh);
            this.shieldMesh = null;
        }
    }
    
    // ==================== CAMERA ====================
    
    updateCamera(delta) {
        if (!this.player) return;
        
        // Use CameraController if available
        if (this.cameraController) {
            this.cameraController.update(delta, this.player, this.playerMesh, this.cameraRotation, this.currentHeight);
            return;
        }
        
        // Fallback camera logic - spherical orbit around player's eye level
        const shoulderOffset = 0.5, heightOffset = 0.8, cameraDistance = 1.9;
        
        // Pivot point at eye level, offset to the right
        const eyeHeight = this.currentHeight * 0.85;
        const pivotOffsetRight = 0.3;
        const pivotRightX = Math.cos(this.cameraRotation.y);
        const pivotRightZ = -Math.sin(this.cameraRotation.y);
        
        const pivotX = this.player.x + pivotRightX * pivotOffsetRight;
        const pivotY = this.player.y + eyeHeight;
        const pivotZ = this.player.z + pivotRightZ * pivotOffsetRight;
        
        // Spherical camera position BEHIND the player
        const pitch = this.cameraRotation.x;
        const yaw = this.cameraRotation.y;
        const cosP = Math.cos(pitch);
        const sinP = Math.sin(pitch);
        
        const camOffsetX = Math.sin(yaw) * cosP * cameraDistance;
        const camOffsetY = -sinP * cameraDistance; // Inverted for correct up/down
        const camOffsetZ = Math.cos(yaw) * cosP * cameraDistance;
        
        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);
        
        let cameraX = pivotX + camOffsetX + rightX * shoulderOffset;
        let cameraY = pivotY + camOffsetY + heightOffset;
        let cameraZ = pivotZ + camOffsetZ + rightZ * shoulderOffset;
        
        // Camera collision detection
        const pivotVec = new this.THREE.Vector3(pivotX, pivotY, pivotZ);
        const cameraVec = new this.THREE.Vector3(cameraX, cameraY, cameraZ);
        const direction = cameraVec.clone().sub(pivotVec).normalize();
        const maxDistance = pivotVec.distanceTo(cameraVec);
        
        const raycaster = new this.THREE.Raycaster(pivotVec, direction, 0.1, maxDistance);
        const colliders = this.scene.children.filter(obj => 
            obj.isMesh && obj !== this.playerMesh && !obj.userData?.isProjectile
        );
        const intersects = raycaster.intersectObjects(colliders, true);
        
        if (intersects.length > 0) {
            const hitDistance = Math.max(0.3, intersects[0].distance - 0.2);
            cameraX = pivotX + direction.x * hitDistance;
            cameraY = pivotY + direction.y * hitDistance;
            cameraZ = pivotZ + direction.z * hitDistance;
        }
        
        this.camera.position.set(cameraX, cameraY, cameraZ);
        this.camera.lookAt(pivotX, pivotY, pivotZ);
        
        if (this.playerMesh) {
            this.playerMesh.position.set(this.player.x, this.player.y, this.player.z);
            this.playerMesh.rotation.y = this.cameraRotation.y;
        }
    }
    
    startADS() {
        // Check cover restrictions for aiming
        if (this.isInCover && this.playerController) {
            const aimCheck = this.playerController.canAimInCover();
            if (!aimCheck.canAim) {
                // Cannot aim in high cover when not at edge
                if (this.app.ui) {
                    this.app.ui.showFloatingText('Move to edge or low cover to aim', 'warning');
                }
                return;
            }
        }
        
        this.isAiming = true;
        if (this.cameraController) {
            this.cameraController.startADS();
        }
    }
    
    stopADS() {
        this.isAiming = false;
        if (this.cameraController) {
            this.cameraController.stopADS();
        }
    }
    
    // ==================== SCOREBOARD ====================
    
    showScoreboard() {
        const overlay = document.getElementById('scoreboard-overlay');
        if (!overlay) return;
        
        overlay.classList.add('active');
        this.updateScoreboardData();
    }
    
    hideScoreboard() {
        const overlay = document.getElementById('scoreboard-overlay');
        if (overlay) {
            overlay.classList.remove('active');
        }
    }
    
    updateScoreboardData() {
        if (!this.app) return;
        
        const gameState = this.app.currentGameState;
        const gameMode = gameState?.gameMode || 'ffa';
        const isTeamMode = gameMode !== 'ffa';
        
        // Update header
        const titleEl = document.getElementById('scoreboard-title');
        const modeEl = document.getElementById('scoreboard-mode');
        const gameModeNames = {
            ffa: 'FREE FOR ALL',
            tdm: 'TEAM DEATHMATCH',
            ctf: 'CAPTURE THE FLAG',
            koth: 'KING OF THE HILL'
        };
        
        if (modeEl) {
            modeEl.textContent = gameModeNames[gameMode] || gameMode.toUpperCase();
        }
        
        // Show/hide appropriate scoreboard
        const ffaBoard = document.getElementById('scoreboard-ffa');
        const teamBoard = document.getElementById('scoreboard-teams');
        
        if (isTeamMode) {
            ffaBoard?.classList.add('hidden');
            teamBoard?.classList.remove('hidden');
            this.updateTeamScoreboard(gameState);
        } else {
            ffaBoard?.classList.remove('hidden');
            teamBoard?.classList.add('hidden');
            this.updateFFAScoreboard(gameState);
        }
    }
    
    updateFFAScoreboard(gameState) {
        const tbody = document.getElementById('scoreboard-ffa-body');
        if (!tbody) return;
        
        // Collect all players (local + remote)
        const allPlayers = this.collectAllPlayers(gameState);
        
        // Sort by kills (descending), then by deaths (ascending)
        allPlayers.sort((a, b) => {
            if (b.kills !== a.kills) return b.kills - a.kills;
            return a.deaths - b.deaths;
        });
        
        // Generate table rows
        tbody.innerHTML = allPlayers.map((player, index) => {
            const isMe = player.isLocal;
            const rankClass = index === 0 ? 'gold' : index === 1 ? 'silver' : index === 2 ? 'bronze' : 'default';
            const tierInfo = this.getRankTier(player.elo || 1000);
            
            return `
                <tr class="${isMe ? 'is-me' : ''}">
                    <td class="col-rank">
                        <span class="rank-badge ${rankClass}">${index + 1}</span>
                    </td>
                    <td class="col-player">
                        <div class="player-cell">
                            <span class="player-avatar">${player.avatar || '👤'}</span>
                            <span class="player-name ${!player.alive ? 'is-dead' : ''}">${this.escapeHtml(player.name)}</span>
                        </div>
                    </td>
                    <td class="col-kills"><span class="stat-cell kills">${player.kills}</span></td>
                    <td class="col-deaths"><span class="stat-cell deaths">${player.deaths}</span></td>
                    <td class="col-assists"><span class="stat-cell assists">${player.assists}</span></td>
                    <td class="col-score"><span class="stat-cell score">${player.score}</span></td>
                    <td class="col-level">${player.level || 1}</td>
                    <td class="col-tier">
                        <span class="tier-badge ${tierInfo.class}">${tierInfo.icon} ${tierInfo.name}</span>
                    </td>
                </tr>
            `;
        }).join('');
    }
    
    updateTeamScoreboard(gameState) {
        // Update team scores
        const spiesScoreEl = document.getElementById('scoreboard-spies-score');
        const mercsScoreEl = document.getElementById('scoreboard-mercs-score');
        
        if (spiesScoreEl && gameState?.scores) {
            spiesScoreEl.textContent = gameState.scores.spies || 0;
        }
        if (mercsScoreEl && gameState?.scores) {
            mercsScoreEl.textContent = gameState.scores.mercs || 0;
        }
        
        // Collect all players
        const allPlayers = this.collectAllPlayers(gameState);
        
        // Separate into teams
        const spies = allPlayers.filter(p => p.team === 'spy');
        const mercs = allPlayers.filter(p => p.team === 'merc');
        
        // Sort each team by kills
        spies.sort((a, b) => b.kills - a.kills);
        mercs.sort((a, b) => b.kills - a.kills);
        
        // Update team tables
        this.updateTeamTable('scoreboard-spies-body', spies);
        this.updateTeamTable('scoreboard-mercs-body', mercs);
    }
    
    updateTeamTable(tbodyId, players) {
        const tbody = document.getElementById(tbodyId);
        if (!tbody) return;
        
        tbody.innerHTML = players.map(player => {
            const isMe = player.isLocal;
            const tierInfo = this.getRankTier(player.elo || 1000);
            
            return `
                <tr class="${isMe ? 'is-me' : ''}">
                    <td class="col-player">
                        <div class="player-cell">
                            <span class="player-avatar">${player.avatar || '👤'}</span>
                            <span class="player-name ${!player.alive ? 'is-dead' : ''}">${this.escapeHtml(player.name)}</span>
                        </div>
                    </td>
                    <td class="col-kills"><span class="stat-cell kills">${player.kills}</span></td>
                    <td class="col-deaths"><span class="stat-cell deaths">${player.deaths}</span></td>
                    <td class="col-assists"><span class="stat-cell assists">${player.assists}</span></td>
                    <td class="col-score"><span class="stat-cell score">${player.score}</span></td>
                    <td class="col-level">${player.level || 1}</td>
                    <td class="col-tier">
                        <span class="tier-badge ${tierInfo.class}">${tierInfo.icon} ${tierInfo.name}</span>
                    </td>
                </tr>
            `;
        }).join('');
        
        // If no players, show empty state
        if (players.length === 0) {
            tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; color: var(--text-muted);">No players</td></tr>';
        }
    }
    
    collectAllPlayers(gameState) {
        const players = [];
        const mySocketId = this.app?.network?.socket?.id;
        
        // Use gameState.players as primary source if available
        if (gameState?.players && Array.isArray(gameState.players)) {
            gameState.players.forEach(p => {
                const isLocal = p.id === mySocketId;
                const remotePlayer = !isLocal ? this.otherPlayers.get(p.id) : null;
                
                players.push({
                    id: p.id,
                    name: isLocal ? (this.app?.playerName || p.name || 'You') : (p.name || remotePlayer?.name || 'Player'),
                    avatar: p.avatar || (isLocal ? this.app?.auth?.user?.avatar : null) || '👤',
                    team: p.team,
                    kills: p.kills || 0,
                    deaths: p.deaths || 0,
                    assists: p.assists || 0,
                    score: p.score || this.calculateScore(p),
                    level: p.level || 1,
                    elo: p.rank || 1000,
                    alive: p.alive !== false,
                    isLocal: isLocal
                });
            });
            
            // If local player isn't in gameState yet but we have it, add it
            if (this.player && !players.find(p => p.id === mySocketId)) {
                players.push({
                    id: mySocketId,
                    name: this.app?.playerName || 'You',
                    avatar: this.app?.auth?.user?.avatar || '👤',
                    team: this.player.team,
                    kills: this.player.kills || 0,
                    deaths: this.player.deaths || 0,
                    assists: this.player.assists || 0,
                    score: this.calculateScore(this.player),
                    level: this.app?.progression?.level || 1,
                    elo: this.app?.ui?.playerRank?.elo || 1000,
                    alive: !this.isDead,
                    isLocal: true
                });
            }
        } else {
            // Fallback to local data if gameState is missing
            if (this.player) {
                players.push({
                    id: mySocketId,
                    name: this.app?.playerName || 'You',
                    avatar: this.app?.auth?.user?.avatar || '👤',
                    team: this.player.team,
                    kills: this.player.kills || 0,
                    deaths: this.player.deaths || 0,
                    assists: this.player.assists || 0,
                    score: this.calculateScore(this.player),
                    level: this.app?.progression?.level || 1,
                    elo: this.app?.ui?.playerRank?.elo || 1000,
                    alive: !this.isDead,
                    isLocal: true
                });
            }
            
            for (const [id, player] of this.otherPlayers) {
                players.push({
                    id: id,
                    name: player.name || `Player`,
                    avatar: '👤',
                    team: player.team,
                    kills: player.kills || 0,
                    deaths: player.deaths || 0,
                    assists: player.assists || 0,
                    score: this.calculateScore(player),
                    level: 1,
                    elo: 1000,
                    alive: !player.isDead,
                    isLocal: false
                });
            }
        }
        
        return players;
    }
    
    calculateScore(player) {
        // Score formula: kills * 100 + assists * 50 - deaths * 25 + captures * 200 + hillTime
        const kills = player?.kills || 0;
        const assists = player?.assists || 0;
        const deaths = player?.deaths || 0;
        const captures = player?.captures || 0;
        const hillTime = player?.hillTime || 0;
        
        return kills * 100 + assists * 50 + captures * 200 + hillTime - deaths * 25;
    }
    
    getRankTier(elo) {
        const tiers = [
            { name: 'Champion', minElo: 3500, icon: '🏆', class: 'champion' },
            { name: 'Master', minElo: 3000, icon: '👑', class: 'master' },
            { name: 'Diamond', minElo: 2500, icon: '💠', class: 'diamond' },
            { name: 'Platinum', minElo: 2000, icon: '💎', class: 'platinum' },
            { name: 'Gold', minElo: 1500, icon: '🥇', class: 'gold' },
            { name: 'Silver', minElo: 1000, icon: '🥈', class: 'silver' },
            { name: 'Bronze', minElo: 0, icon: '🥉', class: 'bronze' }
        ];
        
        for (const tier of tiers) {
            if (elo >= tier.minElo) {
                return tier;
            }
        }
        return tiers[tiers.length - 1];
    }
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    // ==================== DEBUG ====================
    
    toggleHitboxDebug() {
        this.showHitboxes = !this.showHitboxes;
        console.log(`Hitbox debug: ${this.showHitboxes ? 'ON' : 'OFF'}`);
        
        // Toggle hitbox visibility for all players
        for (const [id, player] of this.otherPlayers) {
            if (player.hitboxGroup) {
                player.hitboxGroup.visible = this.showHitboxes;
            }
        }
        
        // Toggle local player hitbox
        if (this.playerHitboxGroup) {
            this.playerHitboxGroup.visible = this.showHitboxes;
        }
    }
    
    updateDebug() {
        if (!this.showHitboxes) return;
        
        // Update hitbox positions for all players
        for (const [id, player] of this.otherPlayers) {
            if (player.hitboxGroup && player.mesh) {
                player.hitboxGroup.position.copy(player.mesh.position);
            }
        }
    }
    
    createHitboxVisuals(playerGroup, isLocalPlayer = false) {
        const hitboxGroup = new this.THREE.Group();
        hitboxGroup.visible = this.showHitboxes || false;
        
        // Head hitbox - matches ProjectileSystem: 0.56 wide, 0.5 tall, 0.56 deep, y: 1.45 to 1.95
        const headGeo = new this.THREE.BoxGeometry(0.56, 0.5, 0.56);
        const headMat = new this.THREE.MeshBasicMaterial({ 
            color: 0xff0000, 
            wireframe: true,
            transparent: true,
            opacity: 0.8
        });
        const headBox = new this.THREE.Mesh(headGeo, headMat);
        headBox.position.y = 1.7; // Center of y: 1.45 to 1.95
        hitboxGroup.add(headBox);
        
        // Torso hitbox - matches ProjectileSystem: 0.7 wide, 0.7 tall, 0.5 deep, y: 0.8 to 1.5
        const torsoGeo = new this.THREE.BoxGeometry(0.7, 0.7, 0.5);
        const torsoMat = new this.THREE.MeshBasicMaterial({ 
            color: 0x00ff00, 
            wireframe: true,
            transparent: true,
            opacity: 0.8
        });
        const torsoBox = new this.THREE.Mesh(torsoGeo, torsoMat);
        torsoBox.position.y = 1.15; // Center of y: 0.8 to 1.5
        hitboxGroup.add(torsoBox);
        
        // Legs hitbox - matches ProjectileSystem: 0.5 wide, 0.8 tall, 0.4 deep, y: 0 to 0.8
        const legsGeo = new this.THREE.BoxGeometry(0.5, 0.8, 0.4);
        const legsMat = new this.THREE.MeshBasicMaterial({ 
            color: 0x0000ff, 
            wireframe: true,
            transparent: true,
            opacity: 0.8
        });
        const legsBox = new this.THREE.Mesh(legsGeo, legsMat);
        legsBox.position.y = 0.4; // Center of y: 0 to 0.8
        hitboxGroup.add(legsBox);
        
        // Add labels with damage multipliers
        this.addHitboxLabel(hitboxGroup, 'HEAD x2.5', 2.1, 0xff0000);
        this.addHitboxLabel(hitboxGroup, 'TORSO x1.0', 1.55, 0x00ff00);
        this.addHitboxLabel(hitboxGroup, 'LEGS x0.7', 0.9, 0x0000ff);
        
        playerGroup.add(hitboxGroup);
        
        return hitboxGroup;
    }
    
    addHitboxLabel(group, text, yPos, color) {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 32;
        const ctx = canvas.getContext('2d');
        
        ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(text, 32, 20);
        
        const texture = new this.THREE.CanvasTexture(canvas);
        const spriteMat = new this.THREE.SpriteMaterial({ 
            map: texture, 
            transparent: true,
            depthTest: false
        });
        const sprite = new this.THREE.Sprite(spriteMat);
        sprite.position.set(0.5, yPos, 0);
        sprite.scale.set(0.5, 0.25, 1);
        
        group.add(sprite);
    }
    
    // ==================== NETWORKING ====================
    
    updateOtherPlayers(delta) {
        for (const [id, player] of this.otherPlayers) {
            if (!player.mesh) continue;
            
            // Skip dead players - they should stay hidden
            if (player.isDead) continue;
            
            // Calculate movement for animation
            const dx = player.x - (player.lastPosition?.x || player.x);
            const dz = player.z - (player.lastPosition?.z || player.z);
            const movementSpeed = Math.sqrt(dx * dx + dz * dz) / delta;
            const isMoving = movementSpeed > 0.5;
            
            // Determine animation state based on movement speed and player state
            // Walk threshold ~6, Run threshold ~12 (based on moveSpeed and sprintMultiplier)
            let animState = 'idle';
            if (isMoving) {
                // Check if player is crouching or dashing (from network state)
                if (player.isCrouching) {
                    animState = 'walk'; // Crouch uses walk animation
                } else if (movementSpeed > 10 || player.isDashing) {
                    animState = 'run'; // Fast movement = running
                } else {
                    animState = 'walk'; // Normal movement = walking
                }
            }
            
            // Update animation based on state
            this.setOtherPlayerAnimation(player, animState);
            
            // Store current position for next frame
            player.lastPosition = { x: player.x, z: player.z };
            
            // Smooth position interpolation
            const targetPos = new this.THREE.Vector3(player.x, player.y, player.z);
            player.mesh.position.lerp(targetPos, 10 * delta);
            
            // Smooth rotation
            if (player.rotation !== undefined) {
                const currentRot = player.mesh.rotation.y;
                const targetRot = player.rotation;
                let diff = targetRot - currentRot;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                player.mesh.rotation.y += diff * 10 * delta;
            }
        }
    }
    
    /**
     * Set animation for other players based on movement state
     * Uses smooth crossfading for natural transitions
     * @param {object} player - The player object
     * @param {string} state - 'idle', 'walk', or 'run'
     */
    setOtherPlayerAnimation(player, state) {
        if (!player.animationMixer) return;
        
        if (player.currentAnimation === state) return;
        
        // Transition durations - longer for smoother blends
        const transitionDurations = {
            'idle_to_walk': 0.3,
            'idle_to_run': 0.35,
            'walk_to_idle': 0.4,
            'walk_to_run': 0.2,
            'run_to_idle': 0.5,
            'run_to_walk': 0.25,
            'default': 0.3
        };
        
        // Get appropriate transition duration
        const transitionKey = `${player.currentAnimation || 'idle'}_to_${state}`;
        const fadeTime = transitionDurations[transitionKey] || transitionDurations.default;
        
        // Get the current playing action
        let currentAction = null;
        if (player.currentAnimation === 'idle' && player.idleAction) {
            currentAction = player.idleAction;
        } else if (player.currentAnimation === 'walk' && (player.runAction || player.walkAction)) {
            currentAction = player.runAction || player.walkAction;
        } else if (player.currentAnimation === 'run' && player.runAction) {
            currentAction = player.runAction;
        }
        
        // Use run animation for movement states
        const movementAction = player.runAction || player.walkAction;
        
        // Determine target action
        let targetAction = null;
        let targetTimeScale = 1.0;
        
        switch (state) {
            case 'run':
                targetAction = movementAction;
                targetTimeScale = 1.0;
                break;
            case 'walk':
                targetAction = movementAction;
                targetTimeScale = 0.6;
                break;
            case 'idle':
            default:
                targetAction = player.idleAction || movementAction;
                targetTimeScale = player.idleAction ? 1.0 : 0.05;
                break;
        }
        
        if (!targetAction) return;
        
        // Perform smooth crossfade transition
        if (currentAction && currentAction !== targetAction) {
            // Use crossFadeTo for smooth blending between different clips
            targetAction.reset();
            targetAction.setEffectiveTimeScale(targetTimeScale);
            targetAction.setEffectiveWeight(1);
            targetAction.play();
            currentAction.crossFadeTo(targetAction, fadeTime, true);
        } else if (currentAction === targetAction) {
            // Same animation clip but different speed (walk <-> run)
            this.smoothTimeScaleTransition(targetAction, targetTimeScale, fadeTime);
        } else {
            // No current action, just start the target
            targetAction.reset();
            targetAction.setEffectiveTimeScale(targetTimeScale);
            targetAction.setEffectiveWeight(1);
            targetAction.fadeIn(fadeTime);
            targetAction.play();
        }
        
        player.currentAnimation = state;
    }
    
    syncToServer() {
        const now = Date.now();
        if (now - this.lastSyncTime < this.syncInterval) return;
        this.lastSyncTime = now;
        
        if (!this.player || !this.app.network) return;
        
        // Don't sync position while dead - player should not appear on map
        if (this.isDead) return;
        
        this.app.network.sendPlayerMove(
            { x: this.player.x, y: this.player.y, z: this.player.z },
            { x: this.cameraRotation.x, y: this.cameraRotation.y, z: 0 },
            {
                health: this.player.health,
                isInvisible: this.abilityStates.invisibility?.active,
                isCrouching: this.isCrouching,
                isDashing: this.abilityStates.dash?.active || false
            }
        );
    }
    
    addPlayer(data) {
        if (data.id === this.player?.id) return;
        
        const playerGroup = new this.THREE.Group();
        const isEnemy = data.team !== this.player?.team;
        const teamColor = data.team === 'spy' ? 0x2244aa : 0xaa4422;
        
        let animationMixer = null;
        let walkAction = null;
        let runAction = null;
        let idleAction = null;
        
        // Try to use the loaded GLB model
        if (this.modelLoaded && this.playerModel) {
            const model = this.createPlayerModelInstance(teamColor);
            if (model) {
                model.scale.set(1, 1, 1);
                model.position.y = 0;
                playerGroup.add(model);
                playerGroup.characterModel = model;
                
                // Set up animation mixer for this player
                animationMixer = new this.THREE.AnimationMixer(model);
                
                // Setup walk animation
                const walkClip = this.playerAnimations.walk;
                if (walkClip) {
                    walkAction = animationMixer.clipAction(walkClip);
                    walkAction.setLoop(this.THREE.LoopRepeat);
                }
                
                // Setup run animation
                const runClip = this.playerAnimations.run;
                if (runClip) {
                    runAction = animationMixer.clipAction(runClip);
                    runAction.setLoop(this.THREE.LoopRepeat);
                }
                
                // Setup idle animation - create fresh for this cloned model
                const freshIdleClip = this.skeletonIdleAnimation.createIdleClip(
                    model,
                    {
                        duration: 4.0,
                        breathingIntensity: 0.015,
                    }
                );
                
                if (freshIdleClip) {
                    idleAction = animationMixer.clipAction(freshIdleClip);
                    idleAction.setLoop(this.THREE.LoopRepeat);
                    idleAction.setEffectiveWeight(1).play();
                } else if (runAction) {
                    // No idle - use run animation at very slow speed for idle pose
                    runAction.setEffectiveWeight(1).setEffectiveTimeScale(0.05).play();
                } else if (walkAction) {
                    // Fallback to walk if no run
                    walkAction.setEffectiveWeight(1).setEffectiveTimeScale(0.01).play();
                }
                
                console.log(`✅ Other player ${data.id} using GLB model with fresh idle animation`);
            }
        } else {
            // Fallback to procedural mesh
            this.createProceduralOtherPlayerMesh(playerGroup, teamColor, isEnemy);
        }
        
        playerGroup.position.set(data.position?.x || 0, data.position?.y || 0, data.position?.z || 0);
        this.scene.add(playerGroup);
        
        // Create hitbox visuals for debugging
        const hitboxGroup = this.createHitboxVisuals(playerGroup, false);
        
        this.otherPlayers.set(data.id, {
            ...data,
            x: data.position?.x || 0,
            y: data.position?.y || 0,
            z: data.position?.z || 0,
            mesh: playerGroup,
            hitboxGroup: hitboxGroup,
            isDead: false,
            animationMixer: animationMixer,
            walkAction: walkAction,
            runAction: runAction,
            idleAction: idleAction,
            currentAnimation: 'idle',
            lastPosition: { x: data.position?.x || 0, z: data.position?.z || 0 }
        });
    }
    
    /**
     * Create procedural mesh for other players (fallback)
     */
    createProceduralOtherPlayerMesh(playerGroup, teamColor, isEnemy) {
        // Body
        const bodyGeo = new this.THREE.CapsuleGeometry(0.35, 0.8, 8, 16);
        const bodyMat = new this.THREE.MeshStandardMaterial({
            color: teamColor,
            roughness: 0.6,
            metalness: 0.2
        });
        const body = new this.THREE.Mesh(bodyGeo, bodyMat);
        body.position.y = 0.9;
        playerGroup.add(body);
        
        // Head
        const headGeo = new this.THREE.SphereGeometry(0.22, 12, 12);
        const headMat = new this.THREE.MeshStandardMaterial({ 
            color: 0xd4a574, 
            roughness: 0.7 
        });
        const head = new this.THREE.Mesh(headGeo, headMat);
        head.position.y = 1.65;
        playerGroup.add(head);
        
        // Simple red outline for enemies using edges
        if (isEnemy) {
            const bodyEdges = new this.THREE.EdgesGeometry(bodyGeo);
            const bodyLine = new this.THREE.LineSegments(
                bodyEdges,
                new this.THREE.LineBasicMaterial({ color: 0xff0000 })
            );
            bodyLine.position.y = 0.9;
            playerGroup.add(bodyLine);
            
            const headEdges = new this.THREE.EdgesGeometry(headGeo);
            const headLine = new this.THREE.LineSegments(
                headEdges,
                new this.THREE.LineBasicMaterial({ color: 0xff0000 })
            );
            headLine.position.y = 1.65;
            playerGroup.add(headLine);
        }
    }
    
    updatePlayer(data) {
        const player = this.otherPlayers.get(data.id);
        if (player) {
            // Don't update position for dead players - they should stay hidden
            if (player.isDead) return;
            
            player.x = data.position.x;
            player.y = data.position.y;
            player.z = data.position.z;
            if (data.rotation) {
                player.rotation = data.rotation.y;
            }
        }
    }
    
    removePlayer(playerId) {
        const player = this.otherPlayers.get(playerId);
        if (player?.mesh) {
            this.scene.remove(player.mesh);
        }
        this.otherPlayers.delete(playerId);
        
        if (this.debugTools) {
            this.debugTools.removePlayer(playerId);
        }
    }
    
    // ==================== DAMAGE & DEATH ====================
    
    // Called by NetworkManager when server sends playerDamaged event
    onPlayerDamaged(data) {
        this.onDamageReceived(data);
    }
    
    onDamageReceived(data) {
        if (data.targetId === this.player?.id) {
            if (this.abilityStates.shield?.active) {
                return; // Shield absorbs damage
            }
            
            // Track who attacked us
            if (data.attackerId) {
                this.lastAttacker = {
                    id: data.attackerId,
                    name: data.attackerName || 'Unknown'
                };
            }
            
            this.player.health -= data.damage;
            this.player.health = Math.max(0, this.player.health);
            
            this.createDamageFlash();
            
            if (this.app.ui) {
                this.app.ui.updateHealth(this.player.health);
                this.app.ui.showDamageIndicator();
            }
            
            if (data.killed || this.player.health <= 0) {
                this.onDeath(data.attackerName || this.lastAttacker?.name);
            }
        }
    }
    
    createDamageFlash() {
        if (this.app.ui) {
            this.app.ui.showDamageVignette();
        }
    }
    
    onDeath(killerName = 'Unknown') {
        if (this.isDead) return; // Prevent multiple death triggers
        
        this.isDead = true;
        this.player.deaths++;
        
        if (this.app.ui) {
            this.app.ui.updateKD(this.player.kills, this.player.deaths);
            // Show death screen with killer name and countdown
            this.app.ui.showDeathScreen(killerName, this.respawnCountdown);
        }
        
        // Update progression system
        if (this.app.progression) {
            this.app.progression.recordDeath();
        }
        
        // Add kill feed entry
        if (this.app.ui) {
            this.app.ui.addKillFeedEntry(killerName, this.player.name);
        }
        
        // Hide player mesh during death - completely remove from play
        if (this.playerMesh) {
            this.playerMesh.visible = false;
        }
        
        // Move player off the map (below ground) to prevent any collision/interaction
        this.player.x = 0;
        this.player.y = -100; // Way below the map
        this.player.z = 0;
        
        // Notify server that player is dead
        if (this.app.network) {
            this.app.network.sendPlayerDeath();
        }
        
        // Start auto-respawn countdown (player can respawn faster by clicking button)
        this.startRespawnCountdown();
        
        if (this.app.onPlayerDeath) {
            this.app.onPlayerDeath(this.player.id);
        }
    }
    
    // Start the auto-respawn countdown timer
    startRespawnCountdown() {
        this.currentRespawnCountdown = this.respawnCountdown; // Reset to 5 seconds
        
        // Clear any existing timer
        if (this.respawnTimer) {
            clearInterval(this.respawnTimer);
        }
        
        // Update countdown every second
        this.respawnTimer = setInterval(() => {
            this.currentRespawnCountdown--;
            
            if (this.app.ui) {
                this.app.ui.updateDeathCountdown(this.currentRespawnCountdown);
            }
            
            if (this.currentRespawnCountdown <= 0) {
                // Auto-respawn when timer reaches 0
                this.onRespawnClicked();
            }
        }, 1000);
    }
    
    // Called when player clicks the respawn button (or auto-respawn triggers)
    onRespawnClicked() {
        if (!this.isDead) return;
        
        // Clear the countdown timer
        if (this.respawnTimer) {
            clearInterval(this.respawnTimer);
            this.respawnTimer = null;
        }
        
        // Apply any pending weapon change from death screen selection
        if (this.pendingWeaponChange && this.weaponSystem) {
            // Set the new weapon as primary
            this.weaponSystem.weaponSlots[0] = this.pendingWeaponChange;
            this.weaponSystem.currentSlot = 0;
            this.weaponSystem.switchWeapon(this.pendingWeaponChange);
            this.pendingWeaponChange = null;
            console.log(`🔫 Weapon changed to: ${this.weaponSystem.currentWeapon}`);
        }
        
        // Apply any pending ability changes from death screen selection
        if (this.pendingAbilityChange && this.pendingAbilityChange.length === 2) {
            this.abilities = {
                slot1: this.pendingAbilityChange[0],
                slot2: this.pendingAbilityChange[1]
            };
            
            // Update HUD ability keybindings
            if (this.app.ui) {
                this.app.ui.updateHudAbilityKeys(this.abilities.slot1, this.abilities.slot2);
            }
            
            // Reset cooldowns for new abilities
            this.abilityCooldowns = {};
            
            console.log(`✨ Abilities changed to: ${this.abilities.slot1}, ${this.abilities.slot2}`);
            this.pendingAbilityChange = null;
        }
        
        // Perform the actual respawn
        this.performRespawn();
    }
    
    performRespawn() {
        let spawnPoint;
        
        // Use MapSystem for spawn points if available
        if (this.mapSystem && this.mapSystem.currentMap) {
            spawnPoint = this.mapSystem.getRandomSpawn();
        } else {
            // Fallback: Get a random spawn point (ground level and elevated platforms)
            const spawnPoints = [
                // Ground level spawns - spread around the map
                { x: 15, y: 1, z: 15 },
                { x: -15, y: 1, z: -15 },
                { x: 15, y: 1, z: -15 },
                { x: -15, y: 1, z: 15 },
                { x: 25, y: 1, z: 0 },
                { x: -25, y: 1, z: 0 },
                { x: 0, y: 1, z: 25 },
                { x: 0, y: 1, z: -25 },
                { x: 30, y: 1, z: 30 },
                { x: -30, y: 1, z: -30 },
                { x: 30, y: 1, z: -30 },
                { x: -30, y: 1, z: 30 },
                { x: 40, y: 1, z: 10 },
                { x: -40, y: 1, z: -10 },
                { x: 10, y: 1, z: 40 },
                { x: -10, y: 1, z: -40 },
                // Elevated platform spawns
                { x: 35, y: 5, z: 35 },     // Northeast platform
                { x: -35, y: 5, z: -35 },   // Southwest platform
                { x: 0, y: 4, z: 5 },       // Center bridge
                { x: 0, y: 4, z: -5 },      // Center bridge other side
                { x: -35, y: 7, z: 35 },    // Northwest tower
                { x: 35, y: 7, z: -35 }     // Southeast tower
            ];
            spawnPoint = spawnPoints[Math.floor(Math.random() * spawnPoints.length)];
        }
        
        this.respawn(spawnPoint);
    }
    
    onPlayerKilled(data) {
        // If we killed someone
        if (data.killerId === this.player?.id) {
            this.player.kills++;
            if (this.app.ui) {
                this.app.ui.updateKD(this.player.kills, this.player.deaths);
                this.app.ui.showKillNotification();
                this.app.ui.updateKills(this.player.kills);
            }
            // Update progression system
            if (this.app.progression) {
                this.app.progression.recordKill();
                // Check for headshot (if data includes it)
                if (data.headshot) {
                    this.app.progression.recordHeadshot();
                }
            }
        }
        
        // Add kill feed entry for all players to see
        if (this.app.ui && data.killerName && data.victimName) {
            this.app.ui.addKillFeedEntry(data.killerName, data.victimName, data.weapon);
        }
        
        // If we were killed by someone (redundant check, but server might send this)
        if (data.victimId === this.player?.id && !this.isDead) {
            this.onDeath(data.killerName);
        }
    }
    
    // Called when another player dies - hide their mesh
    onOtherPlayerDied(data) {
        const player = this.otherPlayers.get(data.playerId);
        if (player && player.mesh) {
            player.mesh.visible = false;
            player.isDead = true;
            console.log(`💀 ${data.playerName} died - hiding from view`);
        }
    }
    
    // Called when another player respawns - show their mesh at new position
    onOtherPlayerRespawned(data) {
        const player = this.otherPlayers.get(data.playerId);
        if (player) {
            // Update position
            player.x = data.position.x;
            player.y = data.position.y;
            player.z = data.position.z;
            player.isDead = false;
            player.lastPosition = { x: data.position.x, z: data.position.z };
            
            // Show mesh and move to new position
            if (player.mesh) {
                player.mesh.visible = true;
                player.mesh.position.set(data.position.x, data.position.y, data.position.z);
            }
            
            // Reset animation to idle
            if (player.animationMixer) {
                player.currentAnimation = null;
                this.setOtherPlayerAnimation(player, 'idle');
            }
            
            console.log(`🔄 Player ${data.playerId} respawned at`, data.position);
        }
    }
    
    respawn(spawnPoint) {
        // Reset death state
        this.isDead = false;
        this.lastAttacker = null;
        
        // Reset player state
        this.player.health = 100;
        this.player.x = spawnPoint.x;
        this.player.y = spawnPoint.y;
        this.player.z = spawnPoint.z;
        this.velocity = { x: 0, y: 0, z: 0 };
        this.isGrounded = true;
        this.isInCover = false;
        this.coverInfo = null;
        this.isPeeking = false;
        this.peekDirection = null;
        
        // Reset ability cooldowns on respawn
        this.abilityCooldowns = {};
        
        // Show player mesh again
        if (this.playerMesh) {
            this.playerMesh.visible = true;
            this.playerMesh.position.set(spawnPoint.x, spawnPoint.y, spawnPoint.z);
        }
        
        // Reset animation to idle
        if (this.animationMixer) {
            this.currentAnimation = null; // Force animation update
            this.setPlayerAnimation('idle'); // Set to idle
        }
        
        // Recreate weapon model with possibly changed weapon
        if (this.weaponSystem) {
            this.weaponSystem.createWeaponModel(this.scene, this.playerMesh);
        }
        
        // Update UI
        if (this.app.ui) {
            this.app.ui.updateHealth(100);
            this.app.ui.hideDeathScreen();
        }
        
        // Update weapon UI after respawn
        this.updateAmmoUI();
        this.updateWeaponSlotsUI();
        
        // Request pointer lock again for gameplay
        if (this.canvas && this.isRunning) {
            this.canvas.requestPointerLock();
        }
        
        // Notify server of respawn position
        if (this.app.network) {
            this.app.network.sendPlayerRespawn(spawnPoint);
        }
        
        console.log('🔄 Player respawned at', spawnPoint);
    }
    
    // ==================== GAME STATE ====================
    
    togglePause() {
        this.isPaused = !this.isPaused;
        if (this.app.ui) {
            this.app.ui.togglePauseMenu(this.isPaused);
        }
        if (this.isPaused) {
            document.exitPointerLock();
        }
    }
    
    stop() {
        this.isRunning = false;
        if (this.projectileSystem) {
            this.projectileSystem.clear();
        }
    }
    
    setAbilities(slot1, slot2) {
        this.abilities.slot1 = slot1;
        this.abilities.slot2 = slot2;
    }
    
    addWeapon(weaponName) {
        if (!this.inventory.weapons.includes(weaponName)) {
            this.inventory.weapons.push(weaponName);
            
            // Also equip it in the weapon system
            if (this.weaponSystem) {
                this.weaponSystem.equipWeapon(weaponName);
                this.updateWeaponSlotsUI();
            }
        }
    }
}
