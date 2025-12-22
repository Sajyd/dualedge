// DUALEDGE - Lobby Scene
// Beautiful 3D character display with atmospheric effects

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SkeletonIdleAnimation } from './SkeletonIdleAnimation.js';
import { CustomAnimationLoader } from './CustomAnimationLoader.js';

export class LobbyScene {
    constructor(canvas) {
        this.THREE = window.THREE;
        this.canvas = canvas;
        
        // Three.js core
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.clock = null;
        
        // Character
        this.character = null;
        this.mixer = null;
        this.idleAction = null;
        this.gltfLoader = null;
        this.modelLoaded = false;
        this.skeletonIdleAnimation = null;
        this.customAnimationLoader = null;
        
        // Environment
        this.platform = null;
        this.glowRing = null;
        this.particles = [];
        this.floatingOrbs = [];
        
        // Animation
        this.animationId = null;
        this.isRunning = false;
        this.characterRotation = 0;
        this.targetRotation = 0;
        this.isDragging = false;
        this.lastMouseX = 0;
        
        this.init();
    }
    
    init() {
        if (!this.THREE || !this.canvas) {
            console.error('THREE.js not loaded or canvas not provided!');
            return;
        }
        
        this.gltfLoader = new GLTFLoader();
        this.clock = new this.THREE.Clock();
        this.skeletonIdleAnimation = new SkeletonIdleAnimation(this.THREE);
        
        // Initialize custom animation loader
        this.customAnimationLoader = new CustomAnimationLoader(this.THREE);
        this.customAnimationLoader.loadAllAnimations();
        this.customAnimationLoader.loadBindings();
        
        this.setupRenderer();
        this.setupScene();
        this.setupCamera();
        this.setupLighting();
        this.createEnvironment();
        this.loadCharacterModel();
        this.setupInteraction();
        
        // Auto-start the render loop
        this.start();
        
        console.log('🏠 Lobby scene initialized');
    }
    
    setupRenderer() {
        this.renderer = new this.THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            alpha: true
        });
        
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = this.THREE.PCFSoftShadowMap;
        this.renderer.outputColorSpace = this.THREE.SRGBColorSpace;
        this.renderer.toneMapping = this.THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.2;
        this.renderer.setClearColor(0x000000, 0);
        
        this.updateSize();
        window.addEventListener('resize', () => this.updateSize());
    }
    
    updateSize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        
        if (width <= 0 || height <= 0) return;
        
        this.renderer.setSize(width, height);
        
        if (this.camera) {
            this.camera.aspect = width / height;
            this.camera.updateProjectionMatrix();
        }
    }
    
    setupScene() {
        this.scene = new this.THREE.Scene();
        
        // Create a gradient background using fog
        this.scene.fog = new this.THREE.FogExp2(0x0a0a12, 0.08);
    }
    
    setupCamera() {
        const aspect = window.innerWidth / window.innerHeight;
        this.camera = new this.THREE.PerspectiveCamera(35, aspect, 0.1, 100);
        this.camera.position.set(0, 1.2, 4.5);
        this.camera.lookAt(0, 0.8, 0);
    }
    
    setupLighting() {
        // Ambient light for base illumination
        const ambient = new this.THREE.AmbientLight(0x2a2a3a, 0.4);
        this.scene.add(ambient);
        
        // Main key light (warm golden)
        const keyLight = new this.THREE.DirectionalLight(0xe8a84c, 1.2);
        keyLight.position.set(3, 5, 3);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.width = 1024;
        keyLight.shadow.mapSize.height = 1024;
        keyLight.shadow.camera.near = 0.5;
        keyLight.shadow.camera.far = 15;
        keyLight.shadow.radius = 4;
        this.scene.add(keyLight);
        
        // Fill light (cool blue)
        const fillLight = new this.THREE.DirectionalLight(0x5588cc, 0.6);
        fillLight.position.set(-3, 3, 1);
        this.scene.add(fillLight);
        
        // Rim light (cyan accent)
        const rimLight = new this.THREE.DirectionalLight(0x00ffff, 0.4);
        rimLight.position.set(0, 2, -3);
        this.scene.add(rimLight);
        
        // Ground glow light (golden from below)
        const groundLight = new this.THREE.PointLight(0xe8a84c, 1.5, 5);
        groundLight.position.set(0, -0.5, 0);
        this.scene.add(groundLight);
        
        // Accent spotlights
        const spotlight1 = new this.THREE.SpotLight(0xe8a84c, 2, 8, Math.PI / 6, 0.5);
        spotlight1.position.set(2, 4, 2);
        spotlight1.target.position.set(0, 0.5, 0);
        this.scene.add(spotlight1);
        this.scene.add(spotlight1.target);
        
        const spotlight2 = new this.THREE.SpotLight(0x5588cc, 1.5, 8, Math.PI / 6, 0.5);
        spotlight2.position.set(-2, 4, 2);
        spotlight2.target.position.set(0, 0.5, 0);
        this.scene.add(spotlight2);
        this.scene.add(spotlight2.target);
    }
    
    createEnvironment() {
        // Create a circular platform
        this.createPlatform();
        
        // Create floating particles
        this.createParticles();
        
        // Create floating orbs
        this.createFloatingOrbs();
        
        // Create background pillars/structures
        this.createBackgroundElements();
    }
    
    createPlatform() {
        // Main platform disc
        const platformGeometry = new this.THREE.CylinderGeometry(1.5, 1.6, 0.15, 64);
        const platformMaterial = new this.THREE.MeshStandardMaterial({
            color: 0x1a1a24,
            metalness: 0.8,
            roughness: 0.3,
            envMapIntensity: 0.5
        });
        this.platform = new this.THREE.Mesh(platformGeometry, platformMaterial);
        this.platform.position.y = -0.08;
        this.platform.receiveShadow = true;
        this.scene.add(this.platform);
        
        // Inner glowing ring
        const innerRingGeometry = new this.THREE.TorusGeometry(0.8, 0.02, 16, 64);
        const innerRingMaterial = new this.THREE.MeshBasicMaterial({
            color: 0xe8a84c,
            transparent: true,
            opacity: 0.8
        });
        const innerRing = new this.THREE.Mesh(innerRingGeometry, innerRingMaterial);
        innerRing.rotation.x = -Math.PI / 2;
        innerRing.position.y = 0.01;
        this.scene.add(innerRing);
        
        // Outer glowing ring
        const outerRingGeometry = new this.THREE.TorusGeometry(1.4, 0.015, 16, 64);
        const outerRingMaterial = new this.THREE.MeshBasicMaterial({
            color: 0x5588cc,
            transparent: true,
            opacity: 0.6
        });
        this.glowRing = new this.THREE.Mesh(outerRingGeometry, outerRingMaterial);
        this.glowRing.rotation.x = -Math.PI / 2;
        this.glowRing.position.y = 0.01;
        this.scene.add(this.glowRing);
        
        // Hexagonal pattern overlay
        this.createHexPattern();
        
        // Ground plane for shadows (invisible)
        const groundGeometry = new this.THREE.PlaneGeometry(20, 20);
        const groundMaterial = new this.THREE.ShadowMaterial({ opacity: 0.3 });
        const ground = new this.THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.001;
        ground.receiveShadow = true;
        this.scene.add(ground);
    }
    
    createHexPattern() {
        // Create a subtle hexagonal grid pattern on the platform
        const hexGroup = new this.THREE.Group();
        const hexRadius = 0.15;
        const rows = 6;
        
        for (let row = -rows; row <= rows; row++) {
            for (let col = -rows; col <= rows; col++) {
                const x = col * hexRadius * 1.75;
                const z = row * hexRadius * 1.5 + (col % 2) * hexRadius * 0.75;
                const dist = Math.sqrt(x * x + z * z);
                
                if (dist < 1.3) {
                    const hexGeometry = new this.THREE.CircleGeometry(hexRadius * 0.4, 6);
                    const hexMaterial = new this.THREE.MeshBasicMaterial({
                        color: 0xe8a84c,
                        transparent: true,
                        opacity: 0.1 * (1 - dist / 1.5)
                    });
                    const hex = new this.THREE.Mesh(hexGeometry, hexMaterial);
                    hex.rotation.x = -Math.PI / 2;
                    hex.position.set(x, 0.02, z);
                    hexGroup.add(hex);
                }
            }
        }
        this.scene.add(hexGroup);
    }
    
    createParticles() {
        // Create floating dust particles
        const particleCount = 100;
        const geometry = new this.THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const sizes = new Float32Array(particleCount);
        
        for (let i = 0; i < particleCount; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 8;
            positions[i * 3 + 1] = Math.random() * 5;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 8 - 2;
            sizes[i] = Math.random() * 3 + 1;
            
            // Store initial positions for animation
            this.particles.push({
                x: positions[i * 3],
                y: positions[i * 3 + 1],
                z: positions[i * 3 + 2],
                speed: Math.random() * 0.3 + 0.1,
                offset: Math.random() * Math.PI * 2
            });
        }
        
        geometry.setAttribute('position', new this.THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('size', new this.THREE.BufferAttribute(sizes, 1));
        
        const material = new this.THREE.PointsMaterial({
            color: 0xe8a84c,
            size: 0.03,
            transparent: true,
            opacity: 0.4,
            blending: this.THREE.AdditiveBlending,
            sizeAttenuation: true
        });
        
        this.particleSystem = new this.THREE.Points(geometry, material);
        this.scene.add(this.particleSystem);
    }
    
    createFloatingOrbs() {
        // Create larger floating light orbs
        const orbCount = 5;
        
        for (let i = 0; i < orbCount; i++) {
            const orbGeometry = new this.THREE.SphereGeometry(0.05 + Math.random() * 0.05, 16, 16);
            const orbMaterial = new this.THREE.MeshBasicMaterial({
                color: i % 2 === 0 ? 0xe8a84c : 0x5588cc,
                transparent: true,
                opacity: 0.6
            });
            
            const orb = new this.THREE.Mesh(orbGeometry, orbMaterial);
            
            // Position orbs around the character
            const angle = (i / orbCount) * Math.PI * 2;
            const radius = 2 + Math.random();
            orb.position.set(
                Math.cos(angle) * radius,
                1 + Math.random() * 2,
                Math.sin(angle) * radius - 1
            );
            
            // Add glow effect using point light
            const light = new this.THREE.PointLight(
                i % 2 === 0 ? 0xe8a84c : 0x5588cc,
                0.3,
                3
            );
            orb.add(light);
            
            this.floatingOrbs.push({
                mesh: orb,
                angle: angle,
                radius: radius,
                speed: 0.2 + Math.random() * 0.3,
                yOffset: Math.random() * Math.PI * 2,
                baseY: orb.position.y
            });
            
            this.scene.add(orb);
        }
    }
    
    createBackgroundElements() {
        // Create subtle background pillars/structures
        const pillarCount = 6;
        
        for (let i = 0; i < pillarCount; i++) {
            const angle = (i / pillarCount) * Math.PI * 2;
            const radius = 6 + Math.random() * 2;
            
            // Vertical light beam
            const beamGeometry = new this.THREE.CylinderGeometry(0.02, 0.02, 8, 8);
            const beamMaterial = new this.THREE.MeshBasicMaterial({
                color: i % 2 === 0 ? 0xe8a84c : 0x3a5070,
                transparent: true,
                opacity: 0.15
            });
            
            const beam = new this.THREE.Mesh(beamGeometry, beamMaterial);
            beam.position.set(
                Math.cos(angle) * radius,
                4,
                Math.sin(angle) * radius - 3
            );
            this.scene.add(beam);
        }
        
        // Add subtle gradient plane in background
        const bgGeometry = new this.THREE.PlaneGeometry(30, 15);
        const bgMaterial = new this.THREE.ShaderMaterial({
            uniforms: {
                color1: { value: new this.THREE.Color(0x0a0a12) },
                color2: { value: new this.THREE.Color(0x1a1a2e) }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform vec3 color1;
                uniform vec3 color2;
                varying vec2 vUv;
                void main() {
                    gl_FragColor = vec4(mix(color1, color2, vUv.y), 1.0);
                }
            `,
            side: this.THREE.DoubleSide
        });
        
        const bgPlane = new this.THREE.Mesh(bgGeometry, bgMaterial);
        bgPlane.position.set(0, 5, -10);
        this.scene.add(bgPlane);
    }
    
    async loadCharacterModel() {
        try {
            console.log('🔄 Loading character model for lobby...');
            
            const gltf = await new Promise((resolve, reject) => {
                this.gltfLoader.load(
                    '/assets/models/base.glb',
                    (gltf) => resolve(gltf),
                    (progress) => {
                        if (progress.total > 0) {
                            console.log(`Loading: ${Math.round(progress.loaded / progress.total * 100)}%`);
                        }
                    },
                    (error) => reject(error)
                );
            });
            
            this.character = gltf.scene;
            
            // Scale and position the character
            this.character.scale.set(0.9, 0.9, 0.9);
            this.character.position.set(0, 0, 0);
            this.character.rotation.y = Math.PI * 0.1; // Slight angle
            
            // Enable shadows
            this.character.traverse((child) => {
                if (child.isMesh || child.isSkinnedMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    
                    // Enhance materials
                    if (child.material) {
                        child.material.envMapIntensity = 0.8;
                    }
                }
            });
            
            this.scene.add(this.character);
            
            // Set up animation mixer with custom skeleton-based idle animation
            this.mixer = new this.THREE.AnimationMixer(this.character);
            
            // Debug: Log bone names to help with animation targeting
            console.log('🦴 Debugging skeleton bones...');
            this.skeletonIdleAnimation.debugBoneNames(this.character);
            
            // First, try to load custom idle animation from Animation Editor bindings
            let customIdleClip = null;
            if (this.customAnimationLoader) {
                console.log('🎬 Attempting to load custom idle animation from bindings...');
                console.log('  Available animations:', Array.from(this.customAnimationLoader.loadedAnimations.keys()));
                console.log('  Animation bindings:', this.customAnimationLoader.animationBindings);
                
                customIdleClip = this.customAnimationLoader.createClipForAction('idle', this.character);
                if (!customIdleClip) {
                    // Try loading by animation ID 'idle' directly
                    console.log('  No binding found, trying animation ID "idle" directly...');
                    const idleAnim = this.customAnimationLoader.getAnimation('idle');
                    if (idleAnim) {
                        console.log('  Found animation "idle", creating clip...');
                        customIdleClip = this.customAnimationLoader.createClipFromData(idleAnim, this.character);
                    }
                }
            }
            
            if (customIdleClip) {
                console.log('🎬 Using custom idle animation from Animation Editor:', customIdleClip.name);
                console.log('  Duration:', customIdleClip.duration, 'Tracks:', customIdleClip.tracks.length);
                this.idleAction = this.mixer.clipAction(customIdleClip);
                this.idleAction.setLoop(this.THREE.LoopRepeat);
                this.idleAction.play();
            } else {
                console.log('⚠️ No custom idle animation found, using fallback...');
                // Fallback: Create and apply custom keyframe-based idle animation (hands-together pose)
                this.idleAction = this.skeletonIdleAnimation.applyIdleAnimation(
                    this.character, 
                    this.mixer, 
                    {
                        duration: 4.0,             // Full breathing cycle
                        breathingIntensity: 0.015, // Subtle breathing
                    }
                );
                
                if (!this.idleAction) {
                    // Fallback: Try to use animation from GLTF if custom fails
                    if (gltf.animations && gltf.animations.length > 0) {
                        let idleClip = gltf.animations.find(clip => 
                            clip.name.toLowerCase().includes('idle') || 
                            clip.name.toLowerCase().includes('stand')
                        ) || gltf.animations[0];
                        
                        if (idleClip) {
                            this.idleAction = this.mixer.clipAction(idleClip);
                            this.idleAction.setLoop(this.THREE.LoopRepeat);
                            this.idleAction.play();
                            console.log(`🎬 Fallback: Playing GLTF animation: ${idleClip.name}`);
                        }
                    }
                }
            }
            
            this.modelLoaded = true;
            console.log('✅ Character model loaded successfully');
            
        } catch (error) {
            console.error('❌ Failed to load character model:', error);
            this.createFallbackCharacter();
        }
    }
    
    createFallbackCharacter() {
        // Create a simple placeholder character
        const bodyGeometry = new this.THREE.CapsuleGeometry(0.25, 0.8, 8, 16);
        const bodyMaterial = new this.THREE.MeshStandardMaterial({
            color: 0x333344,
            metalness: 0.3,
            roughness: 0.7
        });
        
        this.character = new this.THREE.Group();
        
        // Body
        const body = new this.THREE.Mesh(bodyGeometry, bodyMaterial);
        body.position.y = 0.9;
        body.castShadow = true;
        this.character.add(body);
        
        // Head
        const headGeometry = new this.THREE.SphereGeometry(0.15, 16, 16);
        const head = new this.THREE.Mesh(headGeometry, bodyMaterial);
        head.position.y = 1.
        head.castShadow = true;
        this.character.add(head);
        
        // Visor glow
        const visorGeometry = new this.THREE.BoxGeometry(0.2, 0.06, 0.05);
        const visorMaterial = new this.THREE.MeshBasicMaterial({
            color: 0xe8a84c,
            transparent: true,
            opacity: 0.9
        });
        const visor = new this.THREE.Mesh(visorGeometry, visorMaterial);
        visor.position.set(0, 1.55, 0.12);
        this.character.add(visor);
        
        this.scene.add(this.character);
        this.modelLoaded = true;
        console.log('⚠️ Using fallback character model');
    }
    
    setupInteraction() {
        // Mouse drag to rotate character
        this.canvas.addEventListener('mousedown', (e) => {
            this.isDragging = true;
            this.lastMouseX = e.clientX;
        });
        
        this.canvas.addEventListener('mousemove', (e) => {
            if (this.isDragging) {
                const deltaX = e.clientX - this.lastMouseX;
                this.targetRotation += deltaX * 0.01;
                this.lastMouseX = e.clientX;
            }
        });
        
        this.canvas.addEventListener('mouseup', () => {
            this.isDragging = false;
        });
        
        this.canvas.addEventListener('mouseleave', () => {
            this.isDragging = false;
        });
        
        // Touch support
        this.canvas.addEventListener('touchstart', (e) => {
            this.isDragging = true;
            this.lastMouseX = e.touches[0].clientX;
        });
        
        this.canvas.addEventListener('touchmove', (e) => {
            if (this.isDragging) {
                const deltaX = e.touches[0].clientX - this.lastMouseX;
                this.targetRotation += deltaX * 0.01;
                this.lastMouseX = e.touches[0].clientX;
            }
        });
        
        this.canvas.addEventListener('touchend', () => {
            this.isDragging = false;
        });
    }
    
    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.clock.start();
        this.animate();
    }
    
    stop() {
        this.isRunning = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    }
    
    animate() {
        if (!this.isRunning) return;
        this.animationId = requestAnimationFrame(() => this.animate());
        
        const delta = this.clock.getDelta();
        const elapsed = this.clock.getElapsedTime();
        
        // Update animation mixer
        if (this.mixer) {
            this.mixer.update(delta);
        }
        
        // Smooth character rotation
        if (this.character) {
            if (!this.isDragging) {
                // Auto-rotate slowly when not dragging
                this.targetRotation += delta * 0.15;
            }
            
            // Smooth interpolation
            this.characterRotation += (this.targetRotation - this.characterRotation) * 0.05;
            this.character.rotation.y = this.characterRotation;
            
            // Subtle breathing effect
            this.character.position.y = Math.sin(elapsed * 1.5) * 0.02;
        }
        
        // Animate platform ring
        if (this.glowRing) {
            this.glowRing.rotation.z = elapsed * 0.3;
            this.glowRing.material.opacity = 0.4 + Math.sin(elapsed * 2) * 0.2;
        }
        
        // Animate particles
        if (this.particleSystem) {
            const positions = this.particleSystem.geometry.attributes.position.array;
            
            for (let i = 0; i < this.particles.length; i++) {
                const particle = this.particles[i];
                positions[i * 3 + 1] = particle.y + Math.sin(elapsed * particle.speed + particle.offset) * 0.5;
                positions[i * 3] = particle.x + Math.sin(elapsed * 0.2 + particle.offset) * 0.3;
            }
            
            this.particleSystem.geometry.attributes.position.needsUpdate = true;
        }
        
        // Animate floating orbs
        this.floatingOrbs.forEach((orb, i) => {
            orb.angle += delta * orb.speed * 0.3;
            orb.mesh.position.x = Math.cos(orb.angle) * orb.radius;
            orb.mesh.position.z = Math.sin(orb.angle) * orb.radius - 1;
            orb.mesh.position.y = orb.baseY + Math.sin(elapsed * orb.speed + orb.yOffset) * 0.3;
        });
        
        this.renderer.render(this.scene, this.camera);
    }
    
    // Interface methods for compatibility
    updatePartyDisplay(members) {
        // Can be extended to show party members around main character
    }
    
    setSkin(skinId) {
        // Can be extended for character customization
        console.log(`Setting skin: ${skinId}`);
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
    }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
    window.LobbyScene = LobbyScene;
}
