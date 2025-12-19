// DUALEDGE - Lobby Scene (Minimal Blackscreen Version)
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
        
        // Loader (keeping for interface compatibility)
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
        
        // Auto-start the render loop
        this.start();
        
        console.log('🏠 Lobby scene initialized (Blackscreen)');
    }
    
    setupRenderer() {
        this.renderer = new this.THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            alpha: false
        });
        
        this.renderer.setPixelRatio(1);
        this.renderer.shadowMap.enabled = false;
        this.renderer.outputColorSpace = this.THREE.SRGBColorSpace;
        this.renderer.setClearColor(0x000000, 1);
        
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
        this.scene.background = new this.THREE.Color(0x000000);
    }
    
    setupCamera() {
        const aspect = window.innerWidth / window.innerHeight;
        this.camera = new this.THREE.PerspectiveCamera(40, aspect, 0.1, 100);
        this.camera.position.set(0, 0, 5);
        this.camera.lookAt(0, 0, 0);
    }
    
    // Interface Compatibility Methods (Empty)
    buildBackgroundMap() {}
    createPlatforms() {}
    loadCharacterModel() { this.modelLoaded = true; }
    createFallbackCharacter() {}
    setupLighting() {}
    setupInteraction() {}
    updatePartyDisplay(members) {}
    setSkin(skinId) {}
    
    start() {
        if (this.isRunning) return;
        this.isRunning = true;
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
        this.renderer.render(this.scene, this.camera);
    }
    
    dispose() {
        this.stop();
        this.renderer?.dispose();
    }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
    window.LobbyScene = LobbyScene;
}
