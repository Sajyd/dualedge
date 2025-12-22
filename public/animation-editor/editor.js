// DUALEDGE Animation Editor
// Skeletal animation creation tool with keyframe support

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Editor Password (same as map editor for consistency)
const EDITOR_PASSWORD = 'dualedge2024';

class AnimationEditor {
    constructor() {
        this.authenticated = false;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.transformControls = null;
        this.clock = new THREE.Clock();
        
        // Model and skeleton
        this.model = null;
        this.skeleton = null;
        this.bones = new Map();
        this.boneHelpers = [];
        this.selectedBone = null;
        
        // Original bone transforms (for reset)
        this.originalBoneTransforms = new Map();
        
        // Animation data
        this.animationName = 'Untitled Animation';
        this.currentFrame = 0;
        this.totalFrames = 30;
        this.fps = 24;
        this.isPlaying = false;
        this.loop = true;
        this.keyframes = new Map(); // Map<frame, Map<boneName, {rotation, position, scale}>>
        
        // Clipboard for copy/paste
        this.clipboard = null;
        
        // History for undo/redo
        this.history = [];
        this.historyIndex = -1;
        this.maxHistory = 50;
        
        // Saved animations
        this.savedAnimations = [];
        this.selectedAnimationToLoad = null;
        
        // Animation bindings
        this.animationBindings = {};
        
        // Current transform tool
        this.currentTool = 'rotate';
        
        // Grid visibility
        this.showGrid = true;
        this.gridHelper = null;
        
        // Bone view mode
        this.showBoneView = false;
        this.skeletonHelper = null;
        this.boneAxesHelpers = [];
        this.boneVisualizerGroup = null;
        this.boneLinesGroup = null;
        
        // Gun prop system
        this.gunProp = null;
        this.gunAttachBone = null;
        this.gunOffset = { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } };
        this.showGunProp = true;
        this.gunKeyframes = new Map(); // Map<frame, {position, rotation, scale}>
        
        this.init();
    }
    
    init() {
        console.log('AnimationEditor init - setting up login screen');
        this.setupLoginScreen();
    }
    
    // ==================== LOGIN SYSTEM ====================
    
    setupLoginScreen() {
        const loginForm = document.getElementById('login-form');
        const passwordInput = document.getElementById('password');
        const loginError = document.getElementById('login-error');
        
        if (!loginForm || !passwordInput) {
            console.error('Login form elements not found');
            return;
        }
        
        console.log('Login form found, setting up event listeners');
        
        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();
            console.log('Form submitted, checking password...');
            
            const enteredPassword = passwordInput.value;
            
            if (enteredPassword === EDITOR_PASSWORD) {
                console.log('Password correct, entering editor');
                document.getElementById('login-screen').classList.remove('active');
                document.getElementById('editor-screen').classList.add('active');
                this.initEditor();
            } else {
                console.log('Password incorrect');
                loginError.classList.remove('hidden');
                passwordInput.value = '';
                passwordInput.focus();
                
                // Shake animation
                const container = document.querySelector('.login-container');
                container.style.animation = 'shake 0.5s ease';
                setTimeout(() => container.style.animation = '', 500);
            }
        });
        
        passwordInput.focus();
        
        // Add shake animation CSS
        const style = document.createElement('style');
        style.textContent = `
            @keyframes shake {
                0%, 100% { transform: translateX(0); }
                25% { transform: translateX(-10px); }
                75% { transform: translateX(10px); }
            }
        `;
        document.head.appendChild(style);
    }
    
    // ==================== EDITOR INITIALIZATION ====================
    
    async initEditor() {
        console.log('Initializing Animation Editor...');
        
        this.setupRenderer();
        this.setupScene();
        this.setupCamera();
        this.setupControls();
        this.setupLighting();
        this.setupGrid();
        
        await this.loadModel();
        
        this.setupEventListeners();
        this.setupToolbar();
        this.setupTimeline();
        this.setupBoneTree();
        this.setupAssignmentsPanel();
        this.loadSavedAnimations();
        
        this.animate();
        
        this.showToast('Animation Editor ready!', 'success');
    }
    
    setupRenderer() {
        const canvas = document.getElementById('editor-canvas');
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    }
    
    setupScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x1a1d24);
    }
    
    setupCamera() {
        this.camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        this.camera.position.set(3, 2, 5);
        this.camera.lookAt(0, 1, 0);
    }
    
    setupControls() {
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.target.set(0, 1, 0);
        this.controls.minDistance = 1;
        this.controls.maxDistance = 20;
        
        // Transform controls for bone manipulation
        this.transformControls = new TransformControls(this.camera, this.renderer.domElement);
        this.transformControls.setMode('rotate');
        this.transformControls.setSpace('local');
        this.scene.add(this.transformControls);
        
        // Disable orbit when using transform controls
        this.transformControls.addEventListener('dragging-changed', (event) => {
            this.controls.enabled = !event.value;
        });
        
        // Update UI when transform changes
        this.transformControls.addEventListener('change', () => {
            if (this.selectedBone) {
                this.updateTransformInputs();
            }
        });
        
        this.transformControls.addEventListener('objectChange', () => {
            this.saveToHistory();
        });
    }
    
    setupLighting() {
        // Ambient light
        const ambient = new THREE.AmbientLight(0xffffff, 0.5);
        this.scene.add(ambient);
        
        // Main directional light
        const mainLight = new THREE.DirectionalLight(0xffffff, 1);
        mainLight.position.set(5, 10, 5);
        mainLight.castShadow = true;
        mainLight.shadow.mapSize.width = 2048;
        mainLight.shadow.mapSize.height = 2048;
        this.scene.add(mainLight);
        
        // Fill light
        const fillLight = new THREE.DirectionalLight(0x8888ff, 0.3);
        fillLight.position.set(-5, 5, -5);
        this.scene.add(fillLight);
        
        // Rim light
        const rimLight = new THREE.DirectionalLight(0xff8844, 0.2);
        rimLight.position.set(0, 5, -10);
        this.scene.add(rimLight);
    }
    
    setupGrid() {
        this.gridHelper = new THREE.GridHelper(20, 20, 0x444444, 0x333333);
        this.scene.add(this.gridHelper);
        
        // Add ground plane
        const groundGeo = new THREE.PlaneGeometry(20, 20);
        const groundMat = new THREE.MeshStandardMaterial({
            color: 0x222228,
            roughness: 0.9,
            metalness: 0.1
        });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);
    }
    
    async loadModel() {
        const loader = new GLTFLoader();
        
        try {
            console.log('Loading player model...');
            const gltf = await new Promise((resolve, reject) => {
                loader.load(
                    '/assets/models/base.glb',
                    resolve,
                    (progress) => {
                        const percent = (progress.loaded / progress.total * 100).toFixed(0);
                        console.log(`Loading model: ${percent}%`);
                    },
                    reject
                );
            });
            
            this.model = gltf.scene;
            this.model.position.set(0, 0, 0);
            this.model.scale.set(1, 1, 1);
            
            // Setup shadows
            this.model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });
            
            this.scene.add(this.model);
            
            // Find skeleton and bones
            this.findSkeleton();
            this.createBoneHelpers();
            this.buildBoneTree();
            
            // Create gun prop
            this.createGunProp();
            
            console.log('Model loaded successfully!');
            console.log('Found bones:', Array.from(this.bones.keys()));
            
        } catch (error) {
            console.error('Failed to load model:', error);
            this.showToast('Failed to load model!', 'error');
        }
    }
    
    findSkeleton() {
        this.bones.clear();
        this.originalBoneTransforms.clear();
        
        this.model.traverse((child) => {
            if (child.isSkinnedMesh && child.skeleton) {
                this.skeleton = child.skeleton;
                child.skeleton.bones.forEach((bone) => {
                    this.bones.set(bone.name, bone);
                    // Store original transforms for reset
                    this.originalBoneTransforms.set(bone.name, {
                        position: bone.position.clone(),
                        rotation: bone.rotation.clone(),
                        scale: bone.scale.clone()
                    });
                });
            }
            if (child.isBone) {
                this.bones.set(child.name, child);
                if (!this.originalBoneTransforms.has(child.name)) {
                    this.originalBoneTransforms.set(child.name, {
                        position: child.position.clone(),
                        rotation: child.rotation.clone(),
                        scale: child.scale.clone()
                    });
                }
            }
        });
        
        console.log(`Found ${this.bones.size} bones in skeleton`);
    }
    
    // ==================== GUN PROP SYSTEM ====================
    
    createGunProp() {
        // Create a placeholder gun geometry - scaled up for visibility
        const gunGroup = new THREE.Group();
        gunGroup.name = 'GunProp';
        
        // Scale factor for visibility (adjust based on model scale)
        const s = 3;
        
        // Gun body (main rectangle)
        const bodyGeo = new THREE.BoxGeometry(0.04 * s, 0.12 * s, 0.25 * s);
        const gunMaterial = new THREE.MeshStandardMaterial({
            color: 0x444444,
            metalness: 0.8,
            roughness: 0.3
        });
        const body = new THREE.Mesh(bodyGeo, gunMaterial);
        body.position.set(0, 0, 0.08 * s);
        gunGroup.add(body);
        
        // Barrel
        const barrelGeo = new THREE.CylinderGeometry(0.015 * s, 0.018 * s, 0.25 * s, 12);
        const barrel = new THREE.Mesh(barrelGeo, gunMaterial);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.03 * s, 0.26 * s);
        gunGroup.add(barrel);
        
        // Handle/Grip
        const handleGeo = new THREE.BoxGeometry(0.035 * s, 0.12 * s, 0.05 * s);
        const handle = new THREE.Mesh(handleGeo, gunMaterial);
        handle.rotation.x = -0.3;
        handle.position.set(0, -0.08 * s, -0.02 * s);
        gunGroup.add(handle);
        
        // Trigger guard
        const guardGeo = new THREE.TorusGeometry(0.025 * s, 0.006 * s, 8, 12, Math.PI);
        const guard = new THREE.Mesh(guardGeo, gunMaterial);
        guard.rotation.y = Math.PI / 2;
        guard.position.set(0, -0.03 * s, 0.02 * s);
        gunGroup.add(guard);
        
        // Magazine
        const magGeo = new THREE.BoxGeometry(0.03 * s, 0.1 * s, 0.05 * s);
        const mag = new THREE.Mesh(magGeo, gunMaterial);
        mag.position.set(0, -0.07 * s, 0.06 * s);
        gunGroup.add(mag);
        
        // Sight (front)
        const sightGeo = new THREE.BoxGeometry(0.02 * s, 0.025 * s, 0.035 * s);
        const sight = new THREE.Mesh(sightGeo, gunMaterial);
        sight.position.set(0, 0.08 * s, 0.05 * s);
        gunGroup.add(sight);
        
        // Add wireframe overlay for visibility
        gunGroup.traverse(child => {
            if (child.isMesh) {
                child.castShadow = true;
                // Add bright edge highlight
                const edges = new THREE.EdgesGeometry(child.geometry);
                const edgeMat = new THREE.LineBasicMaterial({ 
                    color: 0x00ffff, 
                    opacity: 0.8, 
                    transparent: true,
                    linewidth: 2
                });
                const edgeLines = new THREE.LineSegments(edges, edgeMat);
                child.add(edgeLines);
            }
        });
        
        this.gunProp = gunGroup;
        this.gunProp.visible = this.showGunProp; // Apply initial visibility state
        
        // Try to attach to right hand bone
        const handBone = this.findBoneByPattern('RightHand');
        if (handBone) {
            this.attachGunToBone(handBone.name);
            console.log('🔫 Gun attached to bone:', handBone.name);
        } else {
            // Add to scene root if no hand bone found - position it visibly
            this.gunProp.position.set(0.5, 1.2, 0);
            this.scene.add(this.gunProp);
            console.log('🔫 Gun added to scene (no hand bone found)');
        }
        
        // Set default offset for typical hand position
        this.gunOffset = {
            position: { x: 0, y: 0.05, z: 0.1 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 }
        };
        this.applyGunOffset();
        
        // Update toggle button state
        document.getElementById('btn-toggle-gun')?.classList.toggle('active', this.showGunProp);
        
        console.log('🔫 Gun prop created, visible:', this.showGunProp);
    }
    
    attachGunToBone(boneName) {
        const bone = this.bones.get(boneName) || this.findBoneByPattern(boneName);
        if (!bone) {
            console.warn(`Bone "${boneName}" not found for gun attachment`);
            return;
        }
        
        // Remove from previous parent
        if (this.gunProp.parent) {
            this.gunProp.parent.remove(this.gunProp);
        }
        
        // Attach to new bone
        bone.add(this.gunProp);
        this.gunAttachBone = bone;
        
        console.log(`🔫 Gun attached to ${bone.name}`);
    }
    
    applyGunOffset() {
        if (!this.gunProp) return;
        
        this.gunProp.position.set(
            this.gunOffset.position.x,
            this.gunOffset.position.y,
            this.gunOffset.position.z
        );
        this.gunProp.rotation.set(
            this.gunOffset.rotation.x,
            this.gunOffset.rotation.y,
            this.gunOffset.rotation.z
        );
        this.gunProp.scale.set(
            this.gunOffset.scale.x,
            this.gunOffset.scale.y,
            this.gunOffset.scale.z
        );
    }
    
    selectGunProp() {
        if (!this.gunProp) return;
        
        this.selectedBone = null;
        
        // Deselect bone helpers
        this.boneHelpers.forEach(helper => {
            helper.traverse(child => {
                if (child.material) {
                    if (child.material.wireframe) {
                        child.material.color.setHex(0x00ffff);
                    } else {
                        child.material.color.setHex(0x00aaff);
                    }
                }
            });
            helper.scale.set(1, 1, 1);
        });
        
        // Highlight gun
        this.gunProp.traverse(child => {
            if (child.isLineSegments) {
                child.material.color.setHex(0xff6b35);
                child.material.opacity = 1;
            }
        });
        
        // Attach transform controls to gun
        this.transformControls.attach(this.gunProp);
        
        // Update properties panel for gun
        this.showGunPropertiesPanel();
    }
    
    showGunPropertiesPanel() {
        document.getElementById('properties-empty')?.classList.add('hidden');
        document.getElementById('properties-content')?.classList.remove('hidden');
        document.getElementById('bone-name').textContent = '🔫 Gun Prop';
        
        // Update inputs with gun offset
        document.getElementById('pos-x').value = this.gunOffset.position.x.toFixed(3);
        document.getElementById('pos-y').value = this.gunOffset.position.y.toFixed(3);
        document.getElementById('pos-z').value = this.gunOffset.position.z.toFixed(3);
        
        document.getElementById('rot-x').value = this.gunOffset.rotation.x.toFixed(3);
        document.getElementById('rot-y').value = this.gunOffset.rotation.y.toFixed(3);
        document.getElementById('rot-z').value = this.gunOffset.rotation.z.toFixed(3);
        
        document.getElementById('slider-x').value = this.gunOffset.rotation.x;
        document.getElementById('slider-y').value = this.gunOffset.rotation.y;
        document.getElementById('slider-z').value = this.gunOffset.rotation.z;
        
        document.getElementById('scale-x').value = this.gunOffset.scale.x.toFixed(3);
        document.getElementById('scale-y').value = this.gunOffset.scale.y.toFixed(3);
        document.getElementById('scale-z').value = this.gunOffset.scale.z.toFixed(3);
    }
    
    addGunKeyframe() {
        if (!this.gunProp) return;
        
        // Get world position and rotation of gun
        const worldPos = new THREE.Vector3();
        const worldQuat = new THREE.Quaternion();
        const worldScale = new THREE.Vector3();
        
        this.gunProp.getWorldPosition(worldPos);
        this.gunProp.getWorldQuaternion(worldQuat);
        this.gunProp.getWorldScale(worldScale);
        
        // Convert quaternion to euler
        const euler = new THREE.Euler().setFromQuaternion(worldQuat);
        
        // Store as gun local offset from attach bone
        this.gunKeyframes.set(this.currentFrame, {
            position: {
                x: this.gunProp.position.x,
                y: this.gunProp.position.y,
                z: this.gunProp.position.z
            },
            rotation: {
                x: this.gunProp.rotation.x,
                y: this.gunProp.rotation.y,
                z: this.gunProp.rotation.z
            },
            scale: {
                x: this.gunProp.scale.x,
                y: this.gunProp.scale.y,
                z: this.gunProp.scale.z
            },
            attachBone: this.gunAttachBone?.name || 'RightHand'
        });
        
        // Update gun offset for future reference
        this.gunOffset = {
            position: { ...this.gunKeyframes.get(this.currentFrame).position },
            rotation: { ...this.gunKeyframes.get(this.currentFrame).rotation },
            scale: { ...this.gunKeyframes.get(this.currentFrame).scale }
        };
        
        this.updateKeyframeMarkers();
        this.showToast(`Gun keyframe added at frame ${this.currentFrame}`, 'success');
    }
    
    applyGunPoseAtFrame(frame) {
        if (!this.gunProp || this.gunKeyframes.size === 0) return;
        
        const sortedFrames = Array.from(this.gunKeyframes.keys()).sort((a, b) => a - b);
        
        if (sortedFrames.length === 0) return;
        
        let prevFrame = null;
        let nextFrame = null;
        
        for (const f of sortedFrames) {
            if (f <= frame) prevFrame = f;
            if (f >= frame && nextFrame === null) nextFrame = f;
        }
        
        if (prevFrame === null) prevFrame = sortedFrames[0];
        if (nextFrame === null) nextFrame = sortedFrames[sortedFrames.length - 1];
        
        let t = 0;
        if (prevFrame !== nextFrame) {
            t = (frame - prevFrame) / (nextFrame - prevFrame);
        }
        
        const prevData = this.gunKeyframes.get(prevFrame);
        const nextData = this.gunKeyframes.get(nextFrame);
        
        if (prevData && nextData) {
            // Interpolate position
            this.gunProp.position.x = prevData.position.x + (nextData.position.x - prevData.position.x) * t;
            this.gunProp.position.y = prevData.position.y + (nextData.position.y - prevData.position.y) * t;
            this.gunProp.position.z = prevData.position.z + (nextData.position.z - prevData.position.z) * t;
            
            // Interpolate rotation
            this.gunProp.rotation.x = prevData.rotation.x + (nextData.rotation.x - prevData.rotation.x) * t;
            this.gunProp.rotation.y = prevData.rotation.y + (nextData.rotation.y - prevData.rotation.y) * t;
            this.gunProp.rotation.z = prevData.rotation.z + (nextData.rotation.z - prevData.rotation.z) * t;
            
            // Interpolate scale
            this.gunProp.scale.x = prevData.scale.x + (nextData.scale.x - prevData.scale.x) * t;
            this.gunProp.scale.y = prevData.scale.y + (nextData.scale.y - prevData.scale.y) * t;
            this.gunProp.scale.z = prevData.scale.z + (nextData.scale.z - prevData.scale.z) * t;
        } else if (prevData) {
            this.gunProp.position.set(prevData.position.x, prevData.position.y, prevData.position.z);
            this.gunProp.rotation.set(prevData.rotation.x, prevData.rotation.y, prevData.rotation.z);
            this.gunProp.scale.set(prevData.scale.x, prevData.scale.y, prevData.scale.z);
        }
    }
    
    toggleGunProp() {
        this.showGunProp = !this.showGunProp;
        if (this.gunProp) {
            this.gunProp.visible = this.showGunProp;
        }
        document.getElementById('btn-toggle-gun')?.classList.toggle('active', this.showGunProp);
        this.showToast(this.showGunProp ? 'Gun prop visible' : 'Gun prop hidden', 'info');
    }
    
    createBoneHelpers() {
        // Remove existing helpers
        this.boneHelpers.forEach(helper => {
            if (helper.parent) helper.parent.remove(helper);
            else this.scene.remove(helper);
        });
        this.boneHelpers = [];
        
        // Remove existing bone visualizers
        if (this.boneVisualizerGroup) {
            this.scene.remove(this.boneVisualizerGroup);
        }
        this.boneVisualizerGroup = new THREE.Group();
        this.boneVisualizerGroup.name = 'BoneVisualizers';
        this.scene.add(this.boneVisualizerGroup);
        
        // Create visual indicators for bones using octahedron shapes
        this.bones.forEach((bone, name) => {
            // Create octahedron bone shape (classic bone visualization)
            const boneLength = this.getBoneLength(bone);
            const helper = this.createBoneShape(boneLength, name);
            helper.userData.boneName = name;
            helper.userData.isBoneHelper = true;
            
            // Attach to bone
            bone.add(helper);
            this.boneHelpers.push(helper);
        });
        
        // Create skeleton helper for bone view
        this.createSkeletonHelper();
    }
    
    getBoneLength(bone) {
        // Calculate bone length based on distance to first child bone
        let length = 0.05; // default minimum length
        
        if (bone.children && bone.children.length > 0) {
            for (const child of bone.children) {
                if (child.isBone) {
                    const dist = child.position.length();
                    if (dist > 0.01) {
                        length = Math.min(dist * 0.4, 0.15);
                        break;
                    }
                }
            }
        }
        
        return Math.max(length, 0.02);
    }
    
    createBoneShape(length, boneName) {
        // Create octahedron shape for bone
        const group = new THREE.Group();
        
        // Joint sphere at bone origin
        const jointGeo = new THREE.SphereGeometry(length * 0.5, 8, 8);
        const jointMat = new THREE.MeshBasicMaterial({
            color: 0x00d4ff,
            transparent: true,
            opacity: 0.8,
            depthTest: false
        });
        const joint = new THREE.Mesh(jointGeo, jointMat);
        joint.renderOrder = 999;
        group.add(joint);
        
        // Octahedron bone shape pointing in the bone direction
        const boneGeo = new THREE.OctahedronGeometry(length * 0.3, 0);
        const boneMat = new THREE.MeshBasicMaterial({
            color: 0x00aaff,
            transparent: true,
            opacity: 0.6,
            depthTest: false,
            wireframe: false
        });
        const boneMesh = new THREE.Mesh(boneGeo, boneMat);
        boneMesh.renderOrder = 998;
        
        // Add wireframe overlay
        const wireframeMat = new THREE.MeshBasicMaterial({
            color: 0x00ffff,
            transparent: true,
            opacity: 0.9,
            wireframe: true,
            depthTest: false
        });
        const wireframe = new THREE.Mesh(boneGeo.clone(), wireframeMat);
        wireframe.renderOrder = 1000;
        group.add(wireframe);
        
        group.add(boneMesh);
        
        return group;
    }
    
    createSkeletonHelper() {
        // Remove existing skeleton helper
        if (this.skeletonHelper) {
            this.scene.remove(this.skeletonHelper);
            this.skeletonHelper = null;
        }
        
        // Remove existing bone lines
        if (this.boneLinesGroup) {
            this.scene.remove(this.boneLinesGroup);
        }
        this.boneLinesGroup = new THREE.Group();
        this.boneLinesGroup.name = 'BoneLines';
        
        // Create custom bone lines connecting parent to children
        this.bones.forEach((bone, name) => {
            if (bone.parent && bone.parent.isBone) {
                const lineMaterial = new THREE.LineBasicMaterial({
                    color: 0x00ff88,
                    linewidth: 2,
                    transparent: true,
                    opacity: 0.8,
                    depthTest: false
                });
                
                const points = [
                    new THREE.Vector3(0, 0, 0),
                    new THREE.Vector3(0, 0, 0)
                ];
                
                const geometry = new THREE.BufferGeometry().setFromPoints(points);
                const line = new THREE.Line(geometry, lineMaterial);
                line.userData.parentBone = bone.parent.name;
                line.userData.childBone = name;
                line.renderOrder = 997;
                line.frustumCulled = false;
                
                this.boneLinesGroup.add(line);
            }
        });
        
        this.scene.add(this.boneLinesGroup);
        this.boneLinesGroup.visible = this.showBoneView;
        
        // Also create THREE's skeleton helper for reference
        let skinnedMesh = null;
        this.model.traverse((child) => {
            if (child.isSkinnedMesh && !skinnedMesh) {
                skinnedMesh = child;
            }
        });
        
        if (skinnedMesh) {
            this.skeletonHelper = new THREE.SkeletonHelper(skinnedMesh);
            this.skeletonHelper.visible = this.showBoneView;
            this.skeletonHelper.material.linewidth = 3;
            this.skeletonHelper.material.depthTest = false;
            this.skeletonHelper.renderOrder = 996;
            this.scene.add(this.skeletonHelper);
        }
    }
    
    updateBoneLines() {
        if (!this.boneLinesGroup) return;
        
        this.boneLinesGroup.children.forEach(line => {
            const parentBone = this.bones.get(line.userData.parentBone);
            const childBone = this.bones.get(line.userData.childBone);
            
            if (parentBone && childBone) {
                const parentPos = new THREE.Vector3();
                const childPos = new THREE.Vector3();
                
                parentBone.getWorldPosition(parentPos);
                childBone.getWorldPosition(childPos);
                
                const positions = line.geometry.attributes.position.array;
                positions[0] = parentPos.x;
                positions[1] = parentPos.y;
                positions[2] = parentPos.z;
                positions[3] = childPos.x;
                positions[4] = childPos.y;
                positions[5] = childPos.z;
                
                line.geometry.attributes.position.needsUpdate = true;
            }
        });
    }
    
    toggleBoneView() {
        this.showBoneView = !this.showBoneView;
        
        if (this.skeletonHelper) {
            this.skeletonHelper.visible = this.showBoneView;
        }
        
        if (this.boneLinesGroup) {
            this.boneLinesGroup.visible = this.showBoneView;
        }
        
        // Toggle bone helper visibility and size
        this.boneHelpers.forEach(helper => {
            helper.visible = true; // Always visible, but scale changes
            if (this.showBoneView) {
                helper.scale.set(2, 2, 2);
                // Update opacity for all children
                helper.traverse(child => {
                    if (child.material) {
                        child.material.opacity = 1;
                    }
                });
            } else {
                helper.scale.set(1, 1, 1);
                helper.traverse(child => {
                    if (child.material) {
                        child.material.opacity = 0.6;
                    }
                });
            }
        });
        
        // Make model transparent in bone view
        if (this.model) {
            this.model.traverse((child) => {
                if (child.isMesh && !child.userData.isBoneHelper && !child.userData.boneName) {
                    if (child.material && !Array.isArray(child.material)) {
                        child.material.transparent = true;
                        child.material.opacity = this.showBoneView ? 0.15 : 1;
                        child.material.depthWrite = !this.showBoneView;
                    }
                }
            });
        }
        
        document.getElementById('btn-bone-view')?.classList.toggle('active', this.showBoneView);
        this.showToast(this.showBoneView ? 'Bone view enabled' : 'Bone view disabled', 'info');
    }
    
    // ==================== BONE TREE UI ====================
    
    buildBoneTree() {
        const treeContainer = document.getElementById('bone-tree');
        if (!treeContainer) return;
        
        treeContainer.innerHTML = '';
        
        // Find root bone (usually Hips)
        let rootBone = null;
        this.bones.forEach((bone) => {
            if (!bone.parent || !bone.parent.isBone) {
                if (!rootBone || bone.name.toLowerCase().includes('hips')) {
                    rootBone = bone;
                }
            }
        });
        
        if (rootBone) {
            this.buildBoneTreeRecursive(rootBone, treeContainer, 0);
        }
        
        // Populate gun attach bone dropdown
        this.populateGunBoneDropdown();
    }
    
    populateGunBoneDropdown() {
        const dropdown = document.getElementById('gun-attach-bone');
        if (!dropdown) return;
        
        dropdown.innerHTML = '';
        
        // Add common hand bones first
        const handBones = [];
        const otherBones = [];
        
        this.bones.forEach((bone, name) => {
            const lowerName = name.toLowerCase();
            if (lowerName.includes('hand') || lowerName.includes('wrist')) {
                handBones.push(name);
            } else {
                otherBones.push(name);
            }
        });
        
        // Sort and add hand bones first
        handBones.sort().forEach(name => {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = this.normalizeBoneName(name);
            dropdown.appendChild(option);
        });
        
        // Add separator
        if (handBones.length > 0 && otherBones.length > 0) {
            const sep = document.createElement('option');
            sep.disabled = true;
            sep.textContent = '──────────';
            dropdown.appendChild(sep);
        }
        
        // Add other bones
        otherBones.sort().forEach(name => {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = this.normalizeBoneName(name);
            dropdown.appendChild(option);
        });
        
        // Select current attach bone if any
        if (this.gunAttachBone) {
            dropdown.value = this.gunAttachBone.name;
        }
    }
    
    buildBoneTreeRecursive(bone, container, depth) {
        const item = document.createElement('div');
        item.className = 'bone-item';
        item.style.setProperty('--depth', depth);
        item.dataset.bone = bone.name;
        
        const hasChildren = bone.children.some(child => child.isBone);
        
        if (hasChildren) {
            const toggle = document.createElement('span');
            toggle.className = 'bone-toggle';
            toggle.textContent = '▶';
            toggle.addEventListener('click', (e) => {
                e.stopPropagation();
                toggle.classList.toggle('expanded');
                const children = item.querySelector('.bone-children');
                if (children) children.classList.toggle('expanded');
            });
            item.appendChild(toggle);
        }
        
        const name = document.createElement('span');
        name.className = 'bone-name';
        name.textContent = bone.name.replace(/mixamorig[:_]?/gi, '');
        item.appendChild(name);
        
        item.addEventListener('click', () => this.selectBone(bone.name));
        
        container.appendChild(item);
        
        // Add children container
        if (hasChildren) {
            const childrenContainer = document.createElement('div');
            childrenContainer.className = 'bone-children';
            
            bone.children.forEach(child => {
                if (child.isBone) {
                    this.buildBoneTreeRecursive(child, childrenContainer, depth + 1);
                }
            });
            
            container.appendChild(childrenContainer);
        }
    }
    
    setupBoneTree() {
        // Quick select buttons
        document.querySelectorAll('.quick-bone').forEach(btn => {
            btn.addEventListener('click', () => {
                const boneName = btn.dataset.bone;
                this.selectBoneByPattern(boneName);
            });
        });
    }
    
    selectBoneByPattern(pattern) {
        // Try to find bone by pattern
        const patterns = [
            pattern,
            `mixamorig:${pattern}`,
            `mixamorig${pattern}`,
            pattern.toLowerCase()
        ];
        
        for (const p of patterns) {
            if (this.bones.has(p)) {
                this.selectBone(p);
                return;
            }
        }
        
        // Try partial match
        for (const [name] of this.bones) {
            if (name.toLowerCase().includes(pattern.toLowerCase())) {
                this.selectBone(name);
                return;
            }
        }
        
        this.showToast(`Bone "${pattern}" not found`, 'warning');
    }
    
    selectBone(boneName) {
        const bone = this.bones.get(boneName);
        if (!bone) {
            console.warn(`Bone not found: ${boneName}`);
            return;
        }
        
        // Update selection
        this.selectedBone = bone;
        
        // Update bone tree UI
        document.querySelectorAll('.bone-item').forEach(item => {
            item.classList.toggle('selected', item.dataset.bone === boneName);
        });
        
        // Update quick select buttons
        document.querySelectorAll('.quick-bone').forEach(btn => {
            const pattern = btn.dataset.bone.toLowerCase();
            btn.classList.toggle('active', boneName.toLowerCase().includes(pattern));
        });
        
        // Highlight helper - now handles group with multiple children
        this.boneHelpers.forEach(helper => {
            const isSelected = helper.userData.boneName === boneName;
            
            // Update all meshes in the helper group
            helper.traverse(child => {
                if (child.material) {
                    if (isSelected) {
                        child.material.color.setHex(0xff6b35);
                        child.material.opacity = 1;
                    } else {
                        // Restore original colors
                        if (child.material.wireframe) {
                            child.material.color.setHex(0x00ffff);
                            child.material.opacity = 0.9;
                        } else {
                            child.material.color.setHex(0x00aaff);
                            child.material.opacity = 0.6;
                        }
                    }
                }
            });
            
            if (isSelected) {
                helper.scale.set(1.5, 1.5, 1.5);
            } else {
                helper.scale.set(1, 1, 1);
            }
        });
        
        // Attach transform controls
        this.transformControls.attach(bone);
        
        // Set the mode based on current tool
        if (this.currentTool === 'rotate') {
            this.transformControls.setMode('rotate');
        } else if (this.currentTool === 'translate') {
            this.transformControls.setMode('translate');
        } else if (this.currentTool === 'scale') {
            this.transformControls.setMode('scale');
        }
        
        // Update properties panel
        this.showPropertiesPanel();
        this.updateTransformInputs();
        
        console.log(`Selected bone: ${boneName}`);
    }
    
    showPropertiesPanel() {
        document.getElementById('properties-empty').classList.add('hidden');
        document.getElementById('properties-content').classList.remove('hidden');
        document.getElementById('bone-name').textContent = this.selectedBone.name.replace(/mixamorig[:_]?/gi, '');
    }
    
    hidePropertiesPanel() {
        document.getElementById('properties-empty').classList.remove('hidden');
        document.getElementById('properties-content').classList.add('hidden');
    }
    
    updateRotationInputs() {
        if (!this.selectedBone) return;
        
        const rot = this.selectedBone.rotation;
        const pos = this.selectedBone.position;
        const scale = this.selectedBone.scale;
        
        // Rotation
        document.getElementById('rot-x').value = rot.x.toFixed(3);
        document.getElementById('rot-y').value = rot.y.toFixed(3);
        document.getElementById('rot-z').value = rot.z.toFixed(3);
        
        document.getElementById('slider-x').value = rot.x;
        document.getElementById('slider-y').value = rot.y;
        document.getElementById('slider-z').value = rot.z;
        
        // Position
        const posX = document.getElementById('pos-x');
        const posY = document.getElementById('pos-y');
        const posZ = document.getElementById('pos-z');
        if (posX) posX.value = pos.x.toFixed(3);
        if (posY) posY.value = pos.y.toFixed(3);
        if (posZ) posZ.value = pos.z.toFixed(3);
        
        // Scale
        const scaleX = document.getElementById('scale-x');
        const scaleY = document.getElementById('scale-y');
        const scaleZ = document.getElementById('scale-z');
        if (scaleX) scaleX.value = scale.x.toFixed(3);
        if (scaleY) scaleY.value = scale.y.toFixed(3);
        if (scaleZ) scaleZ.value = scale.z.toFixed(3);
    }
    
    updateTransformInputs() {
        this.updateRotationInputs();
    }
    
    // ==================== EVENT LISTENERS ====================
    
    setupEventListeners() {
        // Window resize
        window.addEventListener('resize', () => this.onResize());
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.onKeyDown(e));
        
        // Canvas click for bone selection
        this.renderer.domElement.addEventListener('click', (e) => this.onCanvasClick(e));
        
        // Rotation inputs
        ['rot-x', 'rot-y', 'rot-z'].forEach((id, index) => {
            const input = document.getElementById(id);
            if (!input) return;
            input.addEventListener('change', () => {
                if (!this.selectedBone) return;
                const value = parseFloat(input.value) || 0;
                const axis = ['x', 'y', 'z'][index];
                this.selectedBone.rotation[axis] = value;
                this.updateTransformInputs();
                this.saveToHistory();
            });
        });
        
        // Rotation sliders
        ['slider-x', 'slider-y', 'slider-z'].forEach((id, index) => {
            const slider = document.getElementById(id);
            if (!slider) return;
            slider.addEventListener('input', () => {
                if (!this.selectedBone) return;
                const value = parseFloat(slider.value);
                const axis = ['x', 'y', 'z'][index];
                this.selectedBone.rotation[axis] = value;
                this.updateTransformInputs();
            });
            slider.addEventListener('change', () => this.saveToHistory());
        });
        
        // Position inputs
        ['pos-x', 'pos-y', 'pos-z'].forEach((id, index) => {
            const input = document.getElementById(id);
            if (!input) return;
            input.addEventListener('change', () => {
                if (!this.selectedBone) return;
                const value = parseFloat(input.value) || 0;
                const axis = ['x', 'y', 'z'][index];
                this.selectedBone.position[axis] = value;
                this.updateTransformInputs();
                this.saveToHistory();
            });
        });
        
        // Scale inputs
        ['scale-x', 'scale-y', 'scale-z'].forEach((id, index) => {
            const input = document.getElementById(id);
            if (!input) return;
            input.addEventListener('change', () => {
                if (!this.selectedBone) return;
                const value = parseFloat(input.value) || 1;
                const axis = ['x', 'y', 'z'][index];
                this.selectedBone.scale[axis] = value;
                this.updateTransformInputs();
                this.saveToHistory();
            });
        });
        
        // Modal close buttons
        document.querySelectorAll('[data-close]').forEach(btn => {
            btn.addEventListener('click', () => {
                const modalId = btn.dataset.close;
                document.getElementById(modalId).classList.add('hidden');
            });
        });
        
        // Close modals on overlay click
        document.querySelectorAll('.modal-overlay').forEach(overlay => {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    overlay.classList.add('hidden');
                }
            });
        });
        
        // Property buttons
        document.getElementById('btn-add-keyframe')?.addEventListener('click', () => this.addKeyframe());
        document.getElementById('btn-copy-pose')?.addEventListener('click', () => this.copyPose());
        document.getElementById('btn-paste-pose')?.addEventListener('click', () => this.pastePose());
        document.getElementById('btn-mirror-pose')?.addEventListener('click', () => this.mirrorPose());
        document.getElementById('btn-reset-bone')?.addEventListener('click', () => this.resetBone());
        document.getElementById('btn-reset-pose')?.addEventListener('click', () => this.resetAllBones());
    }
    
    setupToolbar() {
        // File operations
        document.getElementById('btn-new')?.addEventListener('click', () => this.newAnimation());
        document.getElementById('btn-load')?.addEventListener('click', () => this.showLoadModal());
        document.getElementById('btn-save')?.addEventListener('click', () => this.showSaveModal());
        document.getElementById('btn-export')?.addEventListener('click', () => this.showExportModal());
        
        // Undo/Redo
        document.getElementById('btn-undo')?.addEventListener('click', () => this.undo());
        document.getElementById('btn-redo')?.addEventListener('click', () => this.redo());
        
        // Playback
        document.getElementById('btn-play')?.addEventListener('click', () => this.togglePlayback());
        document.getElementById('btn-stop')?.addEventListener('click', () => this.stopPlayback());
        
        // Transform tools
        document.getElementById('tool-select')?.addEventListener('click', () => this.setTool('select'));
        document.getElementById('tool-rotate')?.addEventListener('click', () => this.setTool('rotate'));
        document.getElementById('tool-translate')?.addEventListener('click', () => this.setTool('translate'));
        document.getElementById('tool-scale')?.addEventListener('click', () => this.setTool('scale'));
        
        // Grid toggle
        document.getElementById('btn-grid')?.addEventListener('click', () => this.toggleGrid());
        
        // Bone view toggle
        document.getElementById('btn-bone-view')?.addEventListener('click', () => this.toggleBoneView());
        
        // Gun prop controls
        document.getElementById('btn-toggle-gun')?.addEventListener('click', () => this.toggleGunProp());
        document.getElementById('btn-select-gun')?.addEventListener('click', () => this.selectGunProp());
        document.getElementById('btn-add-gun-keyframe')?.addEventListener('click', () => this.addGunKeyframe());
        document.getElementById('gun-attach-bone')?.addEventListener('change', (e) => {
            this.attachGunToBone(e.target.value);
            this.applyGunOffset();
        });
        
        // Animation name
        const nameInput = document.getElementById('animation-name');
        nameInput?.addEventListener('change', () => {
            this.animationName = nameInput.value || 'Untitled Animation';
        });
        
        // Save modal
        document.getElementById('btn-confirm-save')?.addEventListener('click', () => this.saveAnimation());
        
        // Load modal
        document.getElementById('btn-import-animation')?.addEventListener('click', () => {
            document.getElementById('import-animation').click();
        });
        document.getElementById('import-animation')?.addEventListener('change', (e) => {
            this.importAnimationFile(e.target.files[0]);
        });
        document.getElementById('btn-load-selected')?.addEventListener('click', () => this.loadSelectedAnimation());
        
        // Export modal
        document.getElementById('btn-confirm-export')?.addEventListener('click', () => this.exportAnimation());
    }
    
    setupTimeline() {
        // Frame controls
        document.getElementById('btn-prev-frame')?.addEventListener('click', () => this.prevFrame());
        document.getElementById('btn-play-timeline')?.addEventListener('click', () => this.togglePlayback());
        document.getElementById('btn-next-frame')?.addEventListener('click', () => this.nextFrame());
        
        // Frame inputs
        const currentFrameInput = document.getElementById('current-frame');
        currentFrameInput?.addEventListener('change', () => {
            this.goToFrame(parseInt(currentFrameInput.value) || 0);
        });
        
        // Total frames inputs (both in frame display and settings)
        const totalFramesInput = document.getElementById('total-frames');
        const totalFramesSetting = document.getElementById('total-frames-setting');
        
        const updateTotalFrames = (value) => {
            this.totalFrames = Math.max(1, Math.min(600, parseInt(value) || 30));
            // Sync both inputs
            if (totalFramesInput) totalFramesInput.value = this.totalFrames;
            if (totalFramesSetting) totalFramesSetting.value = this.totalFrames;
            this.updateTimelineRuler();
        };
        
        totalFramesInput?.addEventListener('change', () => updateTotalFrames(totalFramesInput.value));
        totalFramesSetting?.addEventListener('change', () => updateTotalFrames(totalFramesSetting.value));
        
        // FPS
        document.getElementById('animation-fps')?.addEventListener('change', (e) => {
            this.fps = parseInt(e.target.value);
        });
        
        // Loop
        document.getElementById('animation-loop')?.addEventListener('change', (e) => {
            this.loop = e.target.checked;
        });
        
        // Timeline click - go to clicked frame (no offset - frame 0 starts at 0px)
        const tracks = document.getElementById('timeline-tracks');
        tracks?.addEventListener('click', (e) => {
            // Ignore if clicking on a keyframe marker
            if (e.target.classList.contains('keyframe-marker')) return;
            
            const rect = tracks.getBoundingClientRect();
            const x = e.clientX - rect.left;
            // Each frame is 20px wide, frame N starts at N*20
            const frame = Math.floor(x / 20);
            this.goToFrame(Math.max(0, Math.min(this.totalFrames, frame)));
        });
        
        // Drag and drop for keyframe markers
        tracks?.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
        });
        
        tracks?.addEventListener('drop', (e) => {
            e.preventDefault();
            
            const oldFrame = parseInt(e.dataTransfer.getData('keyframe-frame'));
            const type = e.dataTransfer.getData('keyframe-type');
            
            if (isNaN(oldFrame)) return;
            
            const rect = tracks.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const newFrame = Math.floor(x / 20);
            
            this.moveKeyframe(oldFrame, newFrame, type);
        });
        
        this.updateTimelineRuler();
    }
    
    updateTimelineRuler() {
        const ruler = document.getElementById('timeline-ruler');
        if (!ruler) return;
        
        ruler.innerHTML = '';
        ruler.style.width = `${this.totalFrames * 20}px`;
        
        for (let i = 0; i <= this.totalFrames; i++) {
            const mark = document.createElement('div');
            mark.className = 'timeline-ruler-mark' + (i % 5 === 0 ? ' major' : '');
            mark.style.left = `${i * 20}px`;
            if (i % 5 === 0) {
                mark.textContent = i;
            }
            ruler.appendChild(mark);
        }
        
        // Update tracks width
        const tracks = document.getElementById('timeline-tracks');
        if (tracks) {
            tracks.style.width = `${this.totalFrames * 20}px`;
        }
        
        this.updateKeyframeMarkers();
    }
    
    updateKeyframeMarkers() {
        const tracks = document.getElementById('timeline-tracks');
        if (!tracks) return;
        
        // Remove existing markers
        tracks.querySelectorAll('.keyframe-marker').forEach(m => m.remove());
        
        // Add markers for bone keyframes (draggable)
        this.keyframes.forEach((boneData, frame) => {
            const marker = document.createElement('div');
            marker.className = 'keyframe-marker';
            marker.style.left = `${frame * 20}px`;
            marker.style.top = '40%';
            marker.title = `Frame ${frame} (${boneData.size} bones) - Drag to move`;
            marker.draggable = true;
            marker.dataset.frame = frame;
            marker.dataset.type = 'bone';
            
            // Click to go to frame
            marker.addEventListener('click', (e) => {
                e.stopPropagation();
                this.goToFrame(frame);
            });
            
            // Drag start
            marker.addEventListener('dragstart', (e) => {
                e.dataTransfer.setData('keyframe-frame', frame.toString());
                e.dataTransfer.setData('keyframe-type', 'bone');
                marker.classList.add('dragging');
            });
            
            marker.addEventListener('dragend', () => {
                marker.classList.remove('dragging');
            });
            
            tracks.appendChild(marker);
        });
        
        // Add markers for gun keyframes (draggable)
        this.gunKeyframes.forEach((data, frame) => {
            const marker = document.createElement('div');
            marker.className = 'keyframe-marker gun-keyframe';
            marker.style.left = `${frame * 20}px`;
            marker.style.top = '70%';
            marker.style.background = 'var(--accent-warning)';
            marker.title = `Frame ${frame} (Gun) - Drag to move`;
            marker.draggable = true;
            marker.dataset.frame = frame;
            marker.dataset.type = 'gun';
            
            marker.addEventListener('click', (e) => {
                e.stopPropagation();
                this.goToFrame(frame);
            });
            
            // Drag start
            marker.addEventListener('dragstart', (e) => {
                e.dataTransfer.setData('keyframe-frame', frame.toString());
                e.dataTransfer.setData('keyframe-type', 'gun');
                marker.classList.add('dragging');
            });
            
            marker.addEventListener('dragend', () => {
                marker.classList.remove('dragging');
            });
            
            tracks.appendChild(marker);
        });
    }
    
    moveKeyframe(oldFrame, newFrame, type) {
        newFrame = Math.max(0, Math.min(this.totalFrames, newFrame));
        
        if (oldFrame === newFrame) return;
        
        if (type === 'bone') {
            if (!this.keyframes.has(oldFrame)) return;
            
            const data = this.keyframes.get(oldFrame);
            this.keyframes.delete(oldFrame);
            
            // Merge with existing keyframe at new position if any
            if (this.keyframes.has(newFrame)) {
                const existingData = this.keyframes.get(newFrame);
                data.forEach((value, key) => existingData.set(key, value));
            } else {
                this.keyframes.set(newFrame, data);
            }
            
            this.showToast(`Moved keyframe from ${oldFrame} to ${newFrame}`, 'info');
        } else if (type === 'gun') {
            if (!this.gunKeyframes.has(oldFrame)) return;
            
            const data = this.gunKeyframes.get(oldFrame);
            this.gunKeyframes.delete(oldFrame);
            this.gunKeyframes.set(newFrame, data);
            
            this.showToast(`Moved gun keyframe from ${oldFrame} to ${newFrame}`, 'info');
        }
        
        this.updateKeyframeMarkers();
        this.saveToHistory();
    }
    
    updatePlayhead() {
        const playhead = document.getElementById('timeline-playhead');
        if (playhead) {
            playhead.style.left = `${this.currentFrame * 20}px`;
        }
        
        const frameInput = document.getElementById('current-frame');
        if (frameInput) {
            frameInput.value = this.currentFrame;
        }
    }
    
    // ==================== KEYFRAME SYSTEM ====================
    
    addKeyframe() {
        if (!this.selectedBone) {
            this.showToast('Select a bone first', 'warning');
            return;
        }
        
        // Get or create keyframe data for current frame
        if (!this.keyframes.has(this.currentFrame)) {
            this.keyframes.set(this.currentFrame, new Map());
        }
        
        const frameData = this.keyframes.get(this.currentFrame);
        
        // Store bone rotation, position, and scale
        frameData.set(this.selectedBone.name, {
            rotation: {
                x: this.selectedBone.rotation.x,
                y: this.selectedBone.rotation.y,
                z: this.selectedBone.rotation.z
            },
            position: {
                x: this.selectedBone.position.x,
                y: this.selectedBone.position.y,
                z: this.selectedBone.position.z
            },
            scale: {
                x: this.selectedBone.scale.x,
                y: this.selectedBone.scale.y,
                z: this.selectedBone.scale.z
            }
        });
        
        this.updateKeyframeMarkers();
        this.updateBoneKeyframeIndicators();
        this.saveToHistory();
        
        this.showToast(`Keyframe added at frame ${this.currentFrame}`, 'success');
    }
    
    addKeyframeForAllBones() {
        if (!this.keyframes.has(this.currentFrame)) {
            this.keyframes.set(this.currentFrame, new Map());
        }
        
        const frameData = this.keyframes.get(this.currentFrame);
        
        this.bones.forEach((bone, name) => {
            frameData.set(name, {
                rotation: {
                    x: bone.rotation.x,
                    y: bone.rotation.y,
                    z: bone.rotation.z
                },
                position: {
                    x: bone.position.x,
                    y: bone.position.y,
                    z: bone.position.z
                },
                scale: {
                    x: bone.scale.x,
                    y: bone.scale.y,
                    z: bone.scale.z
                }
            });
        });
        
        this.updateKeyframeMarkers();
        this.updateBoneKeyframeIndicators();
        this.saveToHistory();
        
        this.showToast(`Keyframe for all bones added at frame ${this.currentFrame}`, 'success');
    }
    
    deleteKeyframe() {
        if (this.keyframes.has(this.currentFrame)) {
            if (this.selectedBone) {
                const frameData = this.keyframes.get(this.currentFrame);
                frameData.delete(this.selectedBone.name);
                if (frameData.size === 0) {
                    this.keyframes.delete(this.currentFrame);
                }
            } else {
                this.keyframes.delete(this.currentFrame);
            }
            this.updateKeyframeMarkers();
            this.updateBoneKeyframeIndicators();
            this.saveToHistory();
            this.showToast('Keyframe deleted', 'info');
        }
    }
    
    updateBoneKeyframeIndicators() {
        const frameData = this.keyframes.get(this.currentFrame);
        
        document.querySelectorAll('.bone-item').forEach(item => {
            const hasKeyframe = frameData?.has(item.dataset.bone);
            item.classList.toggle('has-keyframe', hasKeyframe);
        });
    }
    
    // ==================== PLAYBACK ====================
    
    togglePlayback() {
        this.isPlaying = !this.isPlaying;
        
        const btn = document.getElementById('btn-play-timeline');
        btn?.classList.toggle('playing', this.isPlaying);
        btn.textContent = this.isPlaying ? '⏸' : '▶';
        
        const toolbarBtn = document.getElementById('btn-play');
        if (toolbarBtn) {
            toolbarBtn.querySelector('.icon').textContent = this.isPlaying ? '⏸️' : '▶️';
            toolbarBtn.querySelector('.label').textContent = this.isPlaying ? 'Pause' : 'Play';
        }
    }
    
    stopPlayback() {
        this.isPlaying = false;
        this.goToFrame(0);
        
        const btn = document.getElementById('btn-play-timeline');
        btn?.classList.remove('playing');
        btn.textContent = '▶';
        
        const toolbarBtn = document.getElementById('btn-play');
        if (toolbarBtn) {
            toolbarBtn.querySelector('.icon').textContent = '▶️';
            toolbarBtn.querySelector('.label').textContent = 'Play';
        }
    }
    
    prevFrame() {
        this.goToFrame(Math.max(0, this.currentFrame - 1));
    }
    
    nextFrame() {
        this.goToFrame(Math.min(this.totalFrames, this.currentFrame + 1));
    }
    
    goToFrame(frame) {
        this.currentFrame = Math.max(0, Math.min(this.totalFrames, frame));
        this.updatePlayhead();
        this.applyPoseAtFrame(this.currentFrame);
        this.applyGunPoseAtFrame(this.currentFrame);
        this.updateBoneKeyframeIndicators();
        
        if (this.selectedBone) {
            this.updateRotationInputs();
        }
    }
    
    applyPoseAtFrame(frame) {
        // Find surrounding keyframes for interpolation
        const sortedFrames = Array.from(this.keyframes.keys()).sort((a, b) => a - b);
        
        if (sortedFrames.length === 0) return;
        
        let prevFrame = null;
        let nextFrame = null;
        
        for (const f of sortedFrames) {
            if (f <= frame) prevFrame = f;
            if (f >= frame && nextFrame === null) nextFrame = f;
        }
        
        if (prevFrame === null) prevFrame = sortedFrames[0];
        if (nextFrame === null) nextFrame = sortedFrames[sortedFrames.length - 1];
        
        // Calculate interpolation factor
        let t = 0;
        if (prevFrame !== nextFrame) {
            t = (frame - prevFrame) / (nextFrame - prevFrame);
        }
        
        const prevData = this.keyframes.get(prevFrame);
        const nextData = this.keyframes.get(nextFrame);
        
        // Apply interpolated transforms to bones
        const allBoneNames = new Set([
            ...Array.from(prevData?.keys() || []),
            ...Array.from(nextData?.keys() || [])
        ]);
        
        allBoneNames.forEach(boneName => {
            // Try to find bone with different naming conventions
            let bone = this.bones.get(boneName);
            if (!bone) {
                bone = this.findBoneByPattern(boneName);
            }
            if (!bone) return;
            
            // Get data - handle both Map and plain object formats
            let prevBoneData = prevData?.get ? prevData.get(boneName) : prevData?.[boneName];
            let nextBoneData = nextData?.get ? nextData.get(boneName) : nextData?.[boneName];
            
            // Interpolate rotation
            const prevRot = prevBoneData?.rotation;
            const nextRot = nextBoneData?.rotation;
            
            if (prevRot && nextRot) {
                bone.rotation.x = prevRot.x + (nextRot.x - prevRot.x) * t;
                bone.rotation.y = prevRot.y + (nextRot.y - prevRot.y) * t;
                bone.rotation.z = prevRot.z + (nextRot.z - prevRot.z) * t;
            } else if (prevRot) {
                bone.rotation.set(prevRot.x, prevRot.y, prevRot.z);
            } else if (nextRot) {
                bone.rotation.set(nextRot.x, nextRot.y, nextRot.z);
            }
            
            // Interpolate position
            const prevPos = prevBoneData?.position;
            const nextPos = nextBoneData?.position;
            
            if (prevPos && nextPos) {
                bone.position.x = prevPos.x + (nextPos.x - prevPos.x) * t;
                bone.position.y = prevPos.y + (nextPos.y - prevPos.y) * t;
                bone.position.z = prevPos.z + (nextPos.z - prevPos.z) * t;
            } else if (prevPos) {
                bone.position.set(prevPos.x, prevPos.y, prevPos.z);
            } else if (nextPos) {
                bone.position.set(nextPos.x, nextPos.y, nextPos.z);
            }
            
            // Interpolate scale
            const prevScale = prevBoneData?.scale;
            const nextScale = nextBoneData?.scale;
            
            if (prevScale && nextScale) {
                bone.scale.x = prevScale.x + (nextScale.x - prevScale.x) * t;
                bone.scale.y = prevScale.y + (nextScale.y - prevScale.y) * t;
                bone.scale.z = prevScale.z + (nextScale.z - prevScale.z) * t;
            } else if (prevScale) {
                bone.scale.set(prevScale.x, prevScale.y, prevScale.z);
            } else if (nextScale) {
                bone.scale.set(nextScale.x, nextScale.y, nextScale.z);
            }
        });
        
        // Update skeleton helper if visible
        if (this.skeletonHelper) {
            this.skeletonHelper.update();
        }
    }
    
    // ==================== POSE MANIPULATION ====================
    
    copyPose() {
        if (!this.selectedBone) {
            // Copy all bones
            this.clipboard = new Map();
            this.bones.forEach((bone, name) => {
                this.clipboard.set(name, {
                    rotation: { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z },
                    position: { x: bone.position.x, y: bone.position.y, z: bone.position.z },
                    scale: { x: bone.scale.x, y: bone.scale.y, z: bone.scale.z }
                });
            });
            this.showToast('Copied all bone transforms', 'info');
        } else {
            // Copy single bone
            this.clipboard = new Map();
            this.clipboard.set(this.selectedBone.name, {
                rotation: {
                    x: this.selectedBone.rotation.x,
                    y: this.selectedBone.rotation.y,
                    z: this.selectedBone.rotation.z
                },
                position: {
                    x: this.selectedBone.position.x,
                    y: this.selectedBone.position.y,
                    z: this.selectedBone.position.z
                },
                scale: {
                    x: this.selectedBone.scale.x,
                    y: this.selectedBone.scale.y,
                    z: this.selectedBone.scale.z
                }
            });
            this.showToast(`Copied ${this.selectedBone.name} transform`, 'info');
        }
    }
    
    pastePose() {
        if (!this.clipboard) {
            this.showToast('Nothing to paste', 'warning');
            return;
        }
        
        this.clipboard.forEach((data, name) => {
            const bone = this.bones.get(name);
            if (bone) {
                if (data.rotation) {
                    bone.rotation.set(data.rotation.x, data.rotation.y, data.rotation.z);
                }
                if (data.position) {
                    bone.position.set(data.position.x, data.position.y, data.position.z);
                }
                if (data.scale) {
                    bone.scale.set(data.scale.x, data.scale.y, data.scale.z);
                }
            }
        });
        
        this.updateTransformInputs();
        this.saveToHistory();
        this.showToast('Pose pasted', 'success');
    }
    
    mirrorPose() {
        // Mirror left/right bones
        const mirrorPairs = [
            ['LeftShoulder', 'RightShoulder'],
            ['LeftArm', 'RightArm'],
            ['LeftForeArm', 'RightForeArm'],
            ['LeftHand', 'RightHand'],
            ['LeftUpLeg', 'RightUpLeg'],
            ['LeftLeg', 'RightLeg'],
            ['LeftFoot', 'RightFoot'],
            ['LeftToeBase', 'RightToeBase']
        ];
        
        mirrorPairs.forEach(([left, right]) => {
            const leftBone = this.findBoneByPattern(left);
            const rightBone = this.findBoneByPattern(right);
            
            if (leftBone && rightBone) {
                // Swap and mirror rotations
                const tempX = leftBone.rotation.x;
                const tempY = leftBone.rotation.y;
                const tempZ = leftBone.rotation.z;
                
                leftBone.rotation.x = rightBone.rotation.x;
                leftBone.rotation.y = -rightBone.rotation.y;
                leftBone.rotation.z = -rightBone.rotation.z;
                
                rightBone.rotation.x = tempX;
                rightBone.rotation.y = -tempY;
                rightBone.rotation.z = -tempZ;
            }
        });
        
        this.updateRotationInputs();
        this.saveToHistory();
        this.showToast('Pose mirrored', 'success');
    }
    
    findBoneByPattern(pattern) {
        const patterns = [
            pattern,
            `mixamorig:${pattern}`,
            `mixamorig${pattern}`
        ];
        
        for (const p of patterns) {
            if (this.bones.has(p)) return this.bones.get(p);
        }
        return null;
    }
    
    resetBone() {
        if (!this.selectedBone) return;
        
        const original = this.originalBoneTransforms.get(this.selectedBone.name);
        if (original) {
            this.selectedBone.rotation.copy(original.rotation);
            this.selectedBone.position.copy(original.position);
            this.selectedBone.scale.copy(original.scale);
        } else {
            this.selectedBone.rotation.set(0, 0, 0);
            this.selectedBone.scale.set(1, 1, 1);
        }
        
        this.updateTransformInputs();
        this.saveToHistory();
        this.showToast(`Reset ${this.selectedBone.name}`, 'info');
    }
    
    resetAllBones() {
        this.bones.forEach((bone, name) => {
            const original = this.originalBoneTransforms.get(name);
            if (original) {
                bone.rotation.copy(original.rotation);
                bone.position.copy(original.position);
                bone.scale.copy(original.scale);
            } else {
                bone.rotation.set(0, 0, 0);
                bone.scale.set(1, 1, 1);
            }
        });
        
        this.updateTransformInputs();
        this.saveToHistory();
        this.showToast('Reset all bones to default', 'info');
    }
    
    // ==================== TOOLS ====================
    
    setTool(tool) {
        this.currentTool = tool;
        
        document.querySelectorAll('.transform-btn').forEach(btn => {
            btn.classList.toggle('active', btn.id === `tool-${tool}`);
        });
        
        if (tool === 'select') {
            this.transformControls.detach();
        } else if (this.selectedBone) {
            this.transformControls.attach(this.selectedBone);
            if (tool === 'rotate') {
                this.transformControls.setMode('rotate');
            } else if (tool === 'translate') {
                this.transformControls.setMode('translate');
            } else if (tool === 'scale') {
                this.transformControls.setMode('scale');
            }
        }
    }
    
    toggleGrid() {
        this.showGrid = !this.showGrid;
        this.gridHelper.visible = this.showGrid;
        
        document.getElementById('btn-grid')?.classList.toggle('active', this.showGrid);
    }
    
    // ==================== HISTORY ====================
    
    saveToHistory() {
        // Remove any redo states
        this.history = this.history.slice(0, this.historyIndex + 1);
        
        // Save current state
        const state = this.serializeState();
        this.history.push(state);
        this.historyIndex++;
        
        // Limit history size
        if (this.history.length > this.maxHistory) {
            this.history.shift();
            this.historyIndex--;
        }
    }
    
    serializeState() {
        const boneStates = {};
        this.bones.forEach((bone, name) => {
            boneStates[name] = {
                rotation: { x: bone.rotation.x, y: bone.rotation.y, z: bone.rotation.z },
                position: { x: bone.position.x, y: bone.position.y, z: bone.position.z },
                scale: { x: bone.scale.x, y: bone.scale.y, z: bone.scale.z }
            };
        });
        
        return {
            bones: boneStates,
            keyframes: JSON.parse(JSON.stringify(Array.from(this.keyframes.entries()))),
            currentFrame: this.currentFrame
        };
    }
    
    restoreState(state) {
        // Restore bone transforms
        Object.entries(state.bones).forEach(([name, data]) => {
            const bone = this.bones.get(name);
            if (bone) {
                if (data.rotation) {
                    bone.rotation.set(data.rotation.x, data.rotation.y, data.rotation.z);
                }
                if (data.position) {
                    bone.position.set(data.position.x, data.position.y, data.position.z);
                }
                if (data.scale) {
                    bone.scale.set(data.scale.x, data.scale.y, data.scale.z);
                }
            }
        });
        
        // Restore keyframes
        this.keyframes = new Map(state.keyframes.map(([frame, boneData]) => {
            return [frame, new Map(Object.entries(boneData))];
        }));
        
        this.currentFrame = state.currentFrame;
        this.updatePlayhead();
        this.updateKeyframeMarkers();
        this.updateTransformInputs();
    }
    
    undo() {
        if (this.historyIndex > 0) {
            this.historyIndex--;
            this.restoreState(this.history[this.historyIndex]);
            this.showToast('Undo', 'info');
        }
    }
    
    redo() {
        if (this.historyIndex < this.history.length - 1) {
            this.historyIndex++;
            this.restoreState(this.history[this.historyIndex]);
            this.showToast('Redo', 'info');
        }
    }
    
    // ==================== SAVE/LOAD/EXPORT ====================
    
    newAnimation() {
        if (this.keyframes.size > 0 || this.gunKeyframes.size > 0) {
            if (!confirm('Discard current animation?')) return;
        }
        
        this.animationName = 'Untitled Animation';
        document.getElementById('animation-name').value = this.animationName;
        
        this.keyframes.clear();
        this.gunKeyframes.clear();
        this.currentFrame = 0;
        this.totalFrames = 30;
        
        // Update both total frames inputs
        document.getElementById('total-frames').value = this.totalFrames;
        document.getElementById('total-frames-setting').value = this.totalFrames;
        
        this.resetAllBones();
        
        // Reset gun to default offset
        if (this.gunProp) {
            this.gunOffset = {
                position: { x: 0.02, y: 0.05, z: 0.08 },
                rotation: { x: -Math.PI / 2, y: 0, z: Math.PI / 2 },
                scale: { x: 1, y: 1, z: 1 }
            };
            this.applyGunOffset();
        }
        
        this.updateTimelineRuler();
        this.updatePlayhead();
        
        this.history = [];
        this.historyIndex = -1;
        
        this.showToast('New animation created', 'success');
    }
    
    showSaveModal() {
        document.getElementById('save-modal').classList.remove('hidden');
        document.getElementById('save-animation-name').value = this.animationName;
        document.getElementById('save-animation-id').value = this.animationName.toLowerCase().replace(/\s+/g, '_');
    }
    
    saveAnimation() {
        const name = document.getElementById('save-animation-name').value || 'Untitled';
        const id = document.getElementById('save-animation-id').value || name.toLowerCase().replace(/\s+/g, '_');
        const description = document.getElementById('save-description').value || '';
        const category = document.getElementById('save-category').value;
        
        const animationData = {
            id,
            name,
            description,
            category,
            fps: this.fps,
            totalFrames: this.totalFrames,
            loop: this.loop,
            keyframes: this.serializeKeyframes(),
            // Gun prop data
            gunProp: {
                enabled: this.showGunProp && this.gunKeyframes.size > 0,
                attachBone: this.normalizeBoneName(this.gunAttachBone?.name || 'RightHand'),
                defaultOffset: this.gunOffset,
                keyframes: this.serializeGunKeyframes()
            },
            createdAt: new Date().toISOString()
        };
        
        // Save to localStorage
        const animations = JSON.parse(localStorage.getItem('dualedge_animations') || '[]');
        const existingIndex = animations.findIndex(a => a.id === id);
        
        if (existingIndex >= 0) {
            animations[existingIndex] = animationData;
        } else {
            animations.push(animationData);
        }
        
        localStorage.setItem('dualedge_animations', JSON.stringify(animations));
        
        this.animationName = name;
        document.getElementById('animation-name').value = name;
        
        document.getElementById('save-modal').classList.add('hidden');
        this.loadSavedAnimations();
        
        this.showToast(`Animation "${name}" saved!`, 'success');
    }
    
    serializeKeyframes() {
        const result = {};
        
        this.keyframes.forEach((boneData, frame) => {
            result[frame] = {};
            boneData.forEach((data, boneName) => {
                // Normalize bone name - strip common prefixes for portability
                const normalizedName = this.normalizeBoneName(boneName);
                result[frame][normalizedName] = data;
            });
        });
        
        return result;
    }
    
    serializeGunKeyframes() {
        const result = {};
        
        this.gunKeyframes.forEach((data, frame) => {
            result[frame] = {
                position: data.position,
                rotation: data.rotation,
                scale: data.scale,
                attachBone: this.normalizeBoneName(data.attachBone || 'RightHand')
            };
        });
        
        return result;
    }
    
    normalizeBoneName(boneName) {
        // Strip common skeleton prefixes for portability
        return boneName.replace(/^(mixamorig[:_]?)/gi, '');
    }
    
    showLoadModal() {
        document.getElementById('load-modal').classList.remove('hidden');
        this.renderAnimationList();
    }
    
    loadSavedAnimations() {
        this.savedAnimations = JSON.parse(localStorage.getItem('dualedge_animations') || '[]');
        this.updateAssignmentDropdowns();
    }
    
    renderAnimationList(filter = 'all') {
        const container = document.getElementById('animation-list');
        if (!container) return;
        
        container.innerHTML = '';
        
        const filtered = filter === 'all' 
            ? this.savedAnimations 
            : this.savedAnimations.filter(a => a.category === filter);
        
        if (filtered.length === 0) {
            container.innerHTML = '<p style="grid-column: span 3; text-align: center; color: var(--text-muted);">No animations found</p>';
            return;
        }
        
        filtered.forEach(anim => {
            const card = document.createElement('div');
            card.className = 'animation-card';
            card.dataset.id = anim.id;
            
            const icons = {
                movement: '🏃',
                ability: '⚡',
                combat: '⚔️',
                emote: '👋',
                other: '🎬'
            };
            
            card.innerHTML = `
                <div class="animation-card-icon">${icons[anim.category] || '🎬'}</div>
                <div class="animation-card-name">${anim.name}</div>
                <div class="animation-card-meta">${anim.totalFrames} frames @ ${anim.fps}fps</div>
                <span class="animation-card-category">${anim.category}</span>
            `;
            
            card.addEventListener('click', () => {
                container.querySelectorAll('.animation-card').forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                this.selectedAnimationToLoad = anim.id;
                document.getElementById('btn-load-selected').disabled = false;
            });
            
            // Double-click to load immediately
            card.addEventListener('dblclick', () => {
                this.selectedAnimationToLoad = anim.id;
                this.loadSelectedAnimation();
            });
            
            container.appendChild(card);
        });
        
        // Filter buttons
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.filter === filter);
            btn.onclick = () => this.renderAnimationList(btn.dataset.filter);
        });
    }
    
    loadSelectedAnimation() {
        if (!this.selectedAnimationToLoad) return;
        
        const anim = this.savedAnimations.find(a => a.id === this.selectedAnimationToLoad);
        if (!anim) return;
        
        this.loadAnimationData(anim);
        document.getElementById('load-modal').classList.add('hidden');
    }
    
    loadAnimationData(anim) {
        this.animationName = anim.name;
        document.getElementById('animation-name').value = anim.name;
        
        this.fps = anim.fps || 24;
        this.totalFrames = anim.totalFrames || 30;
        this.loop = anim.loop !== false;
        
        document.getElementById('animation-fps').value = this.fps;
        document.getElementById('total-frames').value = this.totalFrames;
        document.getElementById('total-frames-setting').value = this.totalFrames;
        document.getElementById('animation-loop').checked = this.loop;
        
        // Load keyframes - properly convert to Map structure
        this.keyframes.clear();
        if (anim.keyframes) {
            Object.entries(anim.keyframes).forEach(([frame, boneData]) => {
                const frameMap = new Map();
                Object.entries(boneData).forEach(([boneName, transforms]) => {
                    // Ensure we have proper data structure with all transform properties
                    frameMap.set(boneName, {
                        rotation: transforms.rotation || { x: 0, y: 0, z: 0 },
                        position: transforms.position || null,
                        scale: transforms.scale || null
                    });
                });
                this.keyframes.set(parseInt(frame), frameMap);
            });
        }
        
        console.log(`📽️ Loaded ${this.keyframes.size} keyframes`);
        this.keyframes.forEach((frameData, frame) => {
            console.log(`  Frame ${frame}: ${frameData.size} bones`);
            frameData.forEach((data, boneName) => {
                console.log(`    ${boneName}: pos=${data.position ? 'yes' : 'no'}, rot=${data.rotation ? 'yes' : 'no'}, scale=${data.scale ? 'yes' : 'no'}`);
            });
        });
        
        // Load gun keyframes
        this.gunKeyframes.clear();
        if (anim.gunProp) {
            // Set gun offset
            if (anim.gunProp.defaultOffset) {
                this.gunOffset = {
                    position: anim.gunProp.defaultOffset.position || { x: 0, y: 0, z: 0 },
                    rotation: anim.gunProp.defaultOffset.rotation || { x: 0, y: 0, z: 0 },
                    scale: anim.gunProp.defaultOffset.scale || { x: 1, y: 1, z: 1 }
                };
                this.applyGunOffset();
            }
            
            // Attach to correct bone
            if (anim.gunProp.attachBone && this.gunProp) {
                this.attachGunToBone(anim.gunProp.attachBone);
            }
            
            // Load gun keyframes
            if (anim.gunProp.keyframes) {
                Object.entries(anim.gunProp.keyframes).forEach(([frame, data]) => {
                    this.gunKeyframes.set(parseInt(frame), {
                        position: data.position || { x: 0, y: 0, z: 0 },
                        rotation: data.rotation || { x: 0, y: 0, z: 0 },
                        scale: data.scale || { x: 1, y: 1, z: 1 },
                        attachBone: data.attachBone || 'RightHand'
                    });
                });
            }
            
            // Show/hide gun prop
            this.showGunProp = anim.gunProp.enabled !== false;
            if (this.gunProp) {
                this.gunProp.visible = this.showGunProp;
            }
            
            console.log(`🔫 Loaded ${this.gunKeyframes.size} gun keyframes`);
        }
        
        this.currentFrame = 0;
        this.updateTimelineRuler();
        this.updatePlayhead();
        this.applyPoseAtFrame(0);
        this.applyGunPoseAtFrame(0);
        
        this.history = [];
        this.historyIndex = -1;
        this.saveToHistory();
        
        this.showToast(`Loaded "${anim.name}"`, 'success');
    }
    
    importAnimationFile(file) {
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                this.loadAnimationData(data);
                document.getElementById('load-modal').classList.add('hidden');
            } catch (err) {
                this.showToast('Invalid animation file', 'error');
            }
        };
        reader.readAsText(file);
    }
    
    showExportModal() {
        document.getElementById('export-modal').classList.remove('hidden');
        document.getElementById('export-filename').value = this.animationName.toLowerCase().replace(/\s+/g, '_');
    }
    
    exportAnimation() {
        const filename = document.getElementById('export-filename').value || 'animation';
        const optimized = document.getElementById('export-optimized').checked;
        const addToGame = document.getElementById('export-add-to-game').checked;
        
        const animationData = {
            id: filename,
            name: this.animationName,
            fps: this.fps,
            totalFrames: this.totalFrames,
            loop: this.loop,
            keyframes: this.serializeKeyframes(),
            exportedAt: new Date().toISOString()
        };
        
        if (optimized) {
            // Remove redundant keyframe data
            // (In a full implementation, you'd optimize here)
        }
        
        // Download file
        const blob = new Blob([JSON.stringify(animationData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${filename}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        if (addToGame) {
            // Also save to localStorage for game use
            const animations = JSON.parse(localStorage.getItem('dualedge_animations') || '[]');
            const existingIndex = animations.findIndex(a => a.id === filename);
            if (existingIndex >= 0) {
                animations[existingIndex] = animationData;
            } else {
                animations.push(animationData);
            }
            localStorage.setItem('dualedge_animations', JSON.stringify(animations));
        }
        
        document.getElementById('export-modal').classList.add('hidden');
        this.showToast(`Exported "${filename}.json"`, 'success');
    }
    
    // ==================== ANIMATION BINDINGS ====================
    
    setupAssignmentsPanel() {
        // Toggle panel
        document.getElementById('assignments-toggle')?.addEventListener('click', () => {
            document.getElementById('assignments-panel').classList.toggle('collapsed');
        });
        
        // Save bindings
        document.getElementById('btn-save-bindings')?.addEventListener('click', () => {
            this.saveAnimationBindings();
        });
        
        // Export bindings
        document.getElementById('btn-export-bindings')?.addEventListener('click', () => {
            this.exportAnimationBindings();
        });
        
        // Load existing bindings
        this.loadAnimationBindings();
    }
    
    updateAssignmentDropdowns() {
        const selects = document.querySelectorAll('.assignment-select');
        
        selects.forEach(select => {
            const action = select.dataset.action;
            const currentValue = select.value;
            
            // Clear and rebuild options
            select.innerHTML = '<option value="">-- None --</option>';
            
            this.savedAnimations.forEach(anim => {
                const option = document.createElement('option');
                option.value = anim.id;
                option.textContent = anim.name;
                select.appendChild(option);
            });
            
            // Restore selection
            if (this.animationBindings[action]) {
                select.value = this.animationBindings[action];
            } else if (currentValue) {
                select.value = currentValue;
            }
            
            // Update binding on change
            select.onchange = () => {
                this.animationBindings[action] = select.value;
            };
        });
    }
    
    saveAnimationBindings() {
        // Collect all bindings from dropdowns
        document.querySelectorAll('.assignment-select').forEach(select => {
            this.animationBindings[select.dataset.action] = select.value;
        });
        
        localStorage.setItem('dualedge_animation_bindings', JSON.stringify(this.animationBindings));
        this.showToast('Animation bindings saved!', 'success');
    }
    
    loadAnimationBindings() {
        const saved = localStorage.getItem('dualedge_animation_bindings');
        if (saved) {
            this.animationBindings = JSON.parse(saved);
            this.updateAssignmentDropdowns();
        }
    }
    
    exportAnimationBindings() {
        const blob = new Blob([JSON.stringify(this.animationBindings, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'animation_bindings.json';
        a.click();
        URL.revokeObjectURL(url);
        
        this.showToast('Bindings exported!', 'success');
    }
    
    // ==================== INPUT HANDLING ====================
    
    onKeyDown(e) {
        // Don't handle if in input field
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        
        switch (e.code) {
            case 'Space':
                e.preventDefault();
                this.togglePlayback();
                break;
            case 'KeyV':
                this.setTool('select');
                break;
            case 'KeyR':
                this.setTool('rotate');
                break;
            case 'KeyT':
                this.setTool('translate');
                break;
            case 'KeyS':
                if (!e.ctrlKey && !e.metaKey) {
                    this.setTool('scale');
                }
                break;
            case 'KeyB':
                this.toggleBoneView();
                break;
            case 'KeyG':
                if (e.shiftKey) {
                    this.selectGunProp();
                } else {
                    this.toggleGunProp();
                }
                break;
            case 'KeyK':
                this.addKeyframe();
                break;
            case 'Delete':
            case 'Backspace':
                this.deleteKeyframe();
                break;
            case 'ArrowLeft':
                this.prevFrame();
                break;
            case 'ArrowRight':
                this.nextFrame();
                break;
            case 'KeyZ':
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    if (e.shiftKey) {
                        this.redo();
                    } else {
                        this.undo();
                    }
                }
                break;
            case 'KeyY':
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    this.redo();
                }
                break;
            case 'KeyS':
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    this.showSaveModal();
                }
                break;
            case 'KeyO':
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    this.showLoadModal();
                }
                break;
            case 'KeyN':
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    this.newAnimation();
                }
                break;
        }
    }
    
    onCanvasClick(e) {
        if (this.currentTool !== 'select') return;
        
        const rect = this.renderer.domElement.getBoundingClientRect();
        const mouse = new THREE.Vector2(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, this.camera);
        
        // Collect all meshes from bone helpers for intersection testing
        const meshesToTest = [];
        this.boneHelpers.forEach(helper => {
            helper.traverse(child => {
                if (child.isMesh) {
                    meshesToTest.push(child);
                }
            });
        });
        
        // Check for bone helper intersections
        const intersects = raycaster.intersectObjects(meshesToTest, false);
        
        if (intersects.length > 0) {
            // Find the bone name by traversing up to the helper group
            let obj = intersects[0].object;
            while (obj && !obj.userData.boneName) {
                obj = obj.parent;
            }
            if (obj && obj.userData.boneName) {
                this.selectBone(obj.userData.boneName);
            }
        }
    }
    
    onResize() {
        const width = window.innerWidth;
        const height = window.innerHeight;
        
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        
        this.renderer.setSize(width, height);
    }
    
    // ==================== RENDER LOOP ====================
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        const delta = this.clock.getDelta();
        
        // Animation playback
        if (this.isPlaying) {
            this.playbackTime = (this.playbackTime || 0) + delta;
            const frameDuration = 1 / this.fps;
            
            if (this.playbackTime >= frameDuration) {
                this.playbackTime = 0;
                
                if (this.currentFrame < this.totalFrames) {
                    this.goToFrame(this.currentFrame + 1);
                } else if (this.loop) {
                    this.goToFrame(0);
                } else {
                    this.stopPlayback();
                }
            }
        }
        
        // Update bone visualization lines
        if (this.showBoneView) {
            this.updateBoneLines();
        }
        
        // Update controls
        this.controls.update();
        
        // Render
        this.renderer.render(this.scene, this.camera);
    }
    
    // ==================== UTILITIES ====================
    
    showToast(message, type = 'info') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        
        const icons = {
            success: '✓',
            error: '✕',
            warning: '⚠',
            info: 'ℹ'
        };
        
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <span class="toast-icon">${icons[type]}</span>
            <span class="toast-message">${message}</span>
        `;
        
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.classList.add('removing');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
}

// Initialize editor when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM ready, creating AnimationEditor');
    window.animationEditor = new AnimationEditor();
});

