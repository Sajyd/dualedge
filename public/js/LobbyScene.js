// DUALEDGE - Lobby Scene
// Handles 3D character display in the home screen lobby

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export class LobbyScene {
    constructor(canvas) {
        this.THREE = window.THREE;
        this.canvas = canvas;
        
        // Three.js core
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.clock = null;
        
        // Character display
        this.characterModel = null;
        this.animationMixer = null;
        this.currentAnimation = null;
        this.animations = {};
        
        // Party member models
        this.partyModels = new Map(); // slot -> model
        
        // Platform
        this.platform = null;
        this.partyPlatforms = [];
        
        // Mouse interaction for rotation
        this.isDragging = false;
        this.targetRotation = 0;
        this.currentRotation = 0;
        this.autoRotate = true;
        this.autoRotateSpeed = 0.3;
        
        // Loader
        this.gltfLoader = null;
        this.modelLoaded = false;
        
        // Animation frame
        this.animationId = null;
        this.isRunning = false;
        
        this.init();
    }
    
    init() {
        if (!this.THREE || !this.canvas) {
            console.error('THREE.js not loaded or canvas not provided!');
            return;
        }
        
        this.gltfLoader = new GLTFLoader();
        this.clock = new this.THREE.Clock();
        
        this.setupRenderer();
        this.setupScene();
        this.setupCamera();
        this.setupLighting();
        this.createPlatforms();
        this.setupInteraction();
        
        // Create fallback character immediately (will be replaced when model loads)
        this.createFallbackCharacter();
        
        // Then try to load the real character model
        this.loadCharacterModel();
        
        // Auto-start the render loop
        this.start();
        
        console.log('🏠 Lobby scene initialized and started');
    }
    
    setupRenderer() {
        this.renderer = new this.THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            alpha: false // Changed to false to prevent transparency issues
        });
        
        this.renderer.setPixelRatio(1); // Performance
        this.renderer.shadowMap.enabled = false;
        this.renderer.outputColorSpace = this.THREE.SRGBColorSpace;
        this.renderer.setClearColor(0x05050a, 1);
        
        this.updateSize();
        
        // Handle resize
        window.addEventListener('resize', () => this.updateSize());
    }
    
    updateSize() {
        // Use window dimensions since canvas fills the screen
        const width = window.innerWidth;
        const height = window.innerHeight;
        
        if (width <= 0 || height <= 0) return;
        
        this.renderer.setSize(width, height);
        
        if (this.camera) {
            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
        }
        
        console.log(`📐 Lobby canvas resized to ${width}x${height}`);
    }
    
    setupScene() {
        this.scene = new this.THREE.Scene();
        
        // Set background color (transparent to show CSS background)
        this.scene.background = null;
        
        // Removed fog for clarity
        
        // Add a ground plane for reference
        const groundGeometry = new this.THREE.CircleGeometry(10, 32);
        const groundMaterial = new this.THREE.MeshBasicMaterial({
            color: 0x0a0a12,
            transparent: true,
            opacity: 0.2
        });
        const ground = new this.THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.01;
        this.scene.add(ground);
    }
    
    setupCamera() {
        const aspect = window.innerWidth / window.innerHeight;
        this.camera = new this.THREE.PerspectiveCamera(45, aspect, 0.1, 100);
        this.camera.position.set(0, 1.5, 4.5);
        this.camera.lookAt(0, 1.0, 0);
    }
    
    setupLighting() {
        // Simple ambient light for overall visibility
        const ambientLight = new this.THREE.AmbientLight(0xffffff, 1.0);
        this.scene.add(ambientLight);
    }
    
    createPlatforms() {
        // Main character platform (center)
        this.platform = this.createPlatform(0, 0, 0, true);
        this.scene.add(this.platform);
        
        // Party member platforms (sides)
        const partyPositions = [
            { x: -2.5, z: 0.5 },  // Left 1
            { x: 2.5, z: 0.5 },   // Right 1
            { x: -4.2, z: 1.2 },   // Left 2
            { x: 4.2, z: 1.2 }     // Right 2
        ];
        
        partyPositions.forEach((pos, index) => {
            const platform = this.createPlatform(pos.x, 0, pos.z, false, 0.7);
            platform.userData.slot = index + 1;
            this.partyPlatforms.push(platform);
            this.scene.add(platform);
        });
    }
    
    createPlatform(x, y, z, isMain = false, scale = 1.0) {
        const group = new this.THREE.Group();
        group.position.set(x, y, z);
        
        // Platform base - glowing ring
        const ringGeometry = new this.THREE.RingGeometry(0.8 * scale, 1.0 * scale, 32);
        const ringMaterial = new this.THREE.MeshBasicMaterial({
            color: isMain ? 0xe8a84c : 0x2a2a3a,
            emissive: isMain ? 0xe8a84c : 0x2a2a3a,
            emissiveIntensity: 0.5,
            side: this.THREE.DoubleSide,
            transparent: true,
            opacity: 0.8
        });
        const ring = new this.THREE.Mesh(ringGeometry, ringMaterial);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.01;
        group.add(ring);
        
        // Inner circle
        const innerGeometry = new this.THREE.CircleGeometry(0.78 * scale, 32);
        const innerMaterial = new this.THREE.MeshBasicMaterial({
            color: 0x1a1a2e,
            transparent: true,
            opacity: 0.9
        });
        const inner = new this.THREE.Mesh(innerGeometry, innerMaterial);
        inner.rotation.x = -Math.PI / 2;
        inner.position.y = 0.005;
        group.add(inner);
        
        // Glow effect underneath
        const glowGeometry = new this.THREE.CircleGeometry(1.2 * scale, 32);
        const glowMaterial = new this.THREE.MeshBasicMaterial({
            color: isMain ? 0xe8a84c : 0x2a2a3a,
            transparent: true,
            opacity: 0.15
        });
        const glow = new this.THREE.Mesh(glowGeometry, glowMaterial);
        glow.rotation.x = -Math.PI / 2;
        glow.position.y = 0.002;
        group.add(glow);
        
        // Animated pulse effect (done in update loop)
        group.userData.isMain = isMain;
        group.userData.glowMesh = glow;
        group.userData.ringMesh = ring;
        group.userData.baseOpacity = glowMaterial.opacity;
        
        return group;
    }
    
    async loadCharacterModel() {
        try {
            console.log('🔄 Loading lobby character model...');
            
            const gltf = await new Promise((resolve, reject) => {
                this.gltfLoader.load(
                    '/assets/models/base.glb',
                    resolve,
                    (progress) => {
                        if (progress.total > 0) {
                            console.log(`Loading: ${Math.round(progress.loaded / progress.total * 100)}%`);
                        }
                    },
                    reject
                );
            });
            
            // Remove fallback character if exists
            if (this.characterModel) {
                this.scene.remove(this.characterModel);
            }
            
            this.characterModel = gltf.scene.clone();
            
            // Configure model
            this.characterModel.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = false;
                    child.receiveShadow = false;
                    
                    // Simplify materials
                    if (child.material) {
                        child.material.envMapIntensity = 0; // Performance
                    }
                }
            });
            
            // Scale and position
            this.characterModel.scale.set(1, 1, 1);
            this.characterModel.position.set(0, 0, 0);
            
            this.scene.add(this.characterModel);
            
            // Setup animations
            if (gltf.animations && gltf.animations.length > 0) {
                this.animationMixer = new this.THREE.AnimationMixer(this.characterModel);
                
                gltf.animations.forEach((clip) => {
                    const name = clip.name.toLowerCase();
                    this.animations[name] = clip;
                    
                    // Play idle animation by default
                    if (name.includes('idle') || name.includes('stand')) {
                        this.playAnimation(clip);
                    }
                });
                
                // If no idle found, play first animation slowly
                if (!this.currentAnimation && gltf.animations.length > 0) {
                    this.playAnimation(gltf.animations[0], 0.5);
                }
            }
            
            this.modelLoaded = true;
            console.log('✅ Lobby character model loaded');
            
        } catch (error) {
            console.error('Failed to load lobby character model:', error);
            this.createFallbackCharacter();
        }
    }
    
    createFallbackCharacter() {
        // Create a simple capsule as fallback
        const group = new this.THREE.Group();
        
        // Body
        const bodyGeometry = new this.THREE.CapsuleGeometry(0.3, 1.2, 8, 8);
        const bodyMaterial = new this.THREE.MeshBasicMaterial({
            color: 0x2a2a3a
        });
        const body = new this.THREE.Mesh(bodyGeometry, bodyMaterial);
        body.position.y = 0.9;
        group.add(body);
        
        // Head
        const headGeometry = new this.THREE.SphereGeometry(0.25, 8, 8);
        const headMaterial = new this.THREE.MeshBasicMaterial({
            color: 0x3a3a4a
        });
        const head = new this.THREE.Mesh(headGeometry, headMaterial);
        head.position.y = 1.75;
        group.add(head);
        
        // Visor
        const visorGeometry = new this.THREE.BoxGeometry(0.35, 0.1, 0.15);
        const visorMaterial = new this.THREE.MeshBasicMaterial({
            color: 0xe8a84c
        });
        const visor = new this.THREE.Mesh(visorGeometry, visorMaterial);
        visor.position.set(0, 1.75, 0.2);
        group.add(visor);
        
        this.characterModel = group;
        this.scene.add(this.characterModel);
        this.modelLoaded = true;
    }
    
    playAnimation(clip, speed = 1.0) {
        if (!this.animationMixer || !clip) return;
        
        if (this.currentAnimation) {
            this.currentAnimation.fadeOut(0.3);
        }
        
        const action = this.animationMixer.clipAction(clip);
        action.setEffectiveTimeScale(speed);
        action.fadeIn(0.3);
        action.play();
        
        this.currentAnimation = action;
    }
    
    setupInteraction() {
        // Mouse drag to rotate character
        this.canvas.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.autoRotate = false;
            this.lastMouseX = e.clientX;
        });
        
        this.canvas.addEventListener('mousemove', (e) => {
            if (this.isDragging) {
                const deltaX = e.clientX - this.lastMouseX;
                this.targetRotation -= deltaX * 0.01;
                this.lastMouseX = e.clientX;
            }
        });
        
        this.canvas.addEventListener('mouseup', () => {
            this.isDragging = false;
            // Resume auto-rotate after 3 seconds
            setTimeout(() => {
                if (!this.isDragging) {
                    this.autoRotate = true;
                }
            }, 3000);
        });
        
        this.canvas.addEventListener('mouseleave', () => {
            this.isDragging = false;
        });
        
        // Touch support
        this.canvas.addEventListener('touchstart', (e) => {
            if (e.touches.length === 1) {
                this.isDragging = true;
                this.autoRotate = false;
                this.lastMouseX = e.touches[0].clientX;
            }
        });
        
        this.canvas.addEventListener('touchmove', (e) => {
            if (this.isDragging && e.touches.length === 1) {
                const deltaX = e.touches[0].clientX - this.lastMouseX;
                this.targetRotation -= deltaX * 0.01;
                this.lastMouseX = e.touches[0].clientX;
            }
        });
        
        this.canvas.addEventListener('touchend', () => {
            this.isDragging = false;
            setTimeout(() => {
                if (!this.isDragging) {
                    this.autoRotate = true;
                }
            }, 3000);
        });
    }
    
    /**
     * Update party member display
     */
    updatePartyDisplay(members) {
        // Clear existing party models
        this.partyModels.forEach((model) => {
            this.scene.remove(model);
        });
        this.partyModels.clear();
        
        // Update platforms visibility based on party size
        this.partyPlatforms.forEach((platform, index) => {
            const member = members.find(m => m.slot === index + 1);
            const glow = platform.userData.glowMesh;
            const ring = platform.userData.ringMesh;
            
            if (member) {
                // Platform occupied - full glow
                glow.material.opacity = 0.3;
                ring.material.opacity = 1.0;
                ring.material.emissiveIntensity = 0.5;
                
                // Add character model for party member
                this.addPartyMemberModel(member, platform.position.clone());
            } else {
                // Platform empty - dim
                glow.material.opacity = 0.08;
                ring.material.opacity = 0.4;
                ring.material.emissiveIntensity = 0.2;
            }
        });
    }
    
    async addPartyMemberModel(member, position) {
        // Clone the character model for party members
        if (!this.modelLoaded) {
            // Create simple placeholder
            const placeholder = this.createPlaceholderModel();
            placeholder.position.copy(position);
            placeholder.scale.set(0.7, 0.7, 0.7);
            this.scene.add(placeholder);
            this.partyModels.set(member.slot, placeholder);
            return;
        }
        
        try {
            const model = this.characterModel.clone();
            model.position.copy(position);
            model.scale.set(0.7, 0.7, 0.7);
            model.rotation.y = Math.PI * 0.2 * (member.slot % 2 === 0 ? 1 : -1);
            
            this.scene.add(model);
            this.partyModels.set(member.slot, model);
        } catch (error) {
            console.error('Failed to add party member model:', error);
        }
    }
    
    createPlaceholderModel() {
        const group = new this.THREE.Group();
        
        const bodyGeometry = new this.THREE.CapsuleGeometry(0.25, 0.9, 8, 16);
        const bodyMaterial = new this.THREE.MeshStandardMaterial({
            color: 0x3a3a4a,
            metalness: 0.2,
            roughness: 0.8,
            transparent: true,
            opacity: 0.6
        });
        const body = new this.THREE.Mesh(bodyGeometry, bodyMaterial);
        body.position.y = 0.7;
        group.add(body);
        
        return group;
    }
    
    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.animate();
        console.log('▶️ Lobby scene started');
    }
    
    stop() {
        this.isRunning = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
        console.log('⏹️ Lobby scene stopped');
    }
    
    animate() {
        if (!this.isRunning) return;
        
        this.animationId = requestAnimationFrame(() => this.animate());
        
        const delta = this.clock.getDelta();
        const time = this.clock.getElapsedTime();
        
        // Update animation mixer
        if (this.animationMixer) {
            this.animationMixer.update(delta);
        }
        
        // Auto rotate character
        if (this.autoRotate) {
            this.targetRotation += delta * this.autoRotateSpeed;
        }
        
        // Smooth rotation
        this.currentRotation += (this.targetRotation - this.currentRotation) * 0.1;
        
        if (this.characterModel) {
            this.characterModel.rotation.y = this.currentRotation;
        }
        
        // Animate platform glow
        this.animatePlatforms(time);
        
        // Render
        this.renderer.render(this.scene, this.camera);
    }
    
    animatePlatforms(time) {
        // Main platform pulse
        if (this.platform) {
            const glow = this.platform.userData.glowMesh;
            const ring = this.platform.userData.ringMesh;
            if (glow && ring) {
                const pulse = Math.sin(time * 2) * 0.05 + 0.15;
                glow.material.opacity = pulse;
                // Basic material doesn't have emissiveIntensity, so we just pulse opacity
                ring.material.opacity = 0.7 + Math.sin(time * 2) * 0.1;
            }
        }
        
        // Party platforms subtle animation
        this.partyPlatforms.forEach((platform) => {
            const ring = platform.userData.ringMesh;
            if (ring) {
                ring.rotation.z = time * 0.2;
            }
        });
    }
    
    /**
     * Change character skin/appearance
     */
    setSkin(skinId) {
        if (!this.characterModel) return;
        
        // Define skin colors
        const skins = {
            default: { primary: 0x4a4a5a, accent: 0xe8a84c },
            neon_cyan: { primary: 0x2a4a5a, accent: 0x00ffff },
            neon_magenta: { primary: 0x4a2a5a, accent: 0xff00ff },
            gold: { primary: 0x5a4a2a, accent: 0xffd700 },
            chrome: { primary: 0x6a6a7a, accent: 0xcccccc },
            void: { primary: 0x1a1a2a, accent: 0x6600ff }
        };
        
        const skin = skins[skinId] || skins.default;
        
        this.characterModel.traverse((child) => {
            if (child.isMesh && child.material) {
                // Update material colors based on skin
                if (child.material.name?.includes('accent') || child.name?.includes('accent')) {
                    child.material.color.setHex(skin.accent);
                    if (child.material.emissive) {
                        child.material.emissive.setHex(skin.accent);
                    }
                }
            }
        });
        
        // Update platform color
        if (this.platform) {
            const ring = this.platform.userData.ringMesh;
            const glow = this.platform.userData.glowMesh;
            if (ring) {
                ring.material.color.setHex(skin.accent);
                // Basic material doesn't have emissive
                if (ring.material.emissive) {
                    ring.material.emissive.setHex(skin.accent);
                }
            }
            if (glow) {
                glow.material.color.setHex(skin.accent);
            }
        }
    }
    
    dispose() {
        this.stop();
        
        // Dispose geometries and materials
        this.scene?.traverse((object) => {
            if (object.geometry) {
                object.geometry.dispose();
            }
            if (object.material) {
                if (Array.isArray(object.material)) {
                    object.material.forEach(m => m.dispose());
                } else {
                    object.material.dispose();
                }
            }
        });
        
        this.renderer?.dispose();
        
        console.log('🗑️ Lobby scene disposed');
    }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
    window.LobbyScene = LobbyScene;
}

