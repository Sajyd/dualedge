// DUALEDGE Map Editor
// Full-featured 3D level editor with object manipulation

import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Editor Password (change this to your desired password)
const EDITOR_PASSWORD = 'dualedge2024';

class MapEditor {
    constructor() {
        // Wait for THREE.js to be available
        if (!window.THREE) {
            console.error('THREE.js not loaded!');
            return;
        }
        
        this.THREE = window.THREE;
        
        // Core Three.js
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.orbitControls = null;
        this.transformControls = null;
        
        // Loaders
        this.gltfLoader = null;
        this.textureLoader = null;
        this.prototypeTexture = null;
        
        // Editor state
        this.currentTool = 'select';
        this.selectedObject = null;
        this.mapObjects = [];
        this.clipboard = null;
        this.undoStack = [];
        this.redoStack = [];
        this.maxUndoSteps = 50;
        this.editingCollider = false;
        
        // Grid
        this.gridHelper = null;
        this.smallGrid = null;
        this.gridVisible = true;
        this.snapToGrid = false;
        this.gridSize = 1;
        
        // Map data
        this.mapData = {
            id: '',
            name: 'Untitled Map',
            description: '',
            size: 'medium',
            skyColor: 0x87CEEB,
            groundColor: 0x8b9467,
            fogEnabled: false,
            fogColor: 0x666666,
            fogDensity: 0.01,
            objects: [],
            spawnPoints: {
                spies: [],
                mercs: [],
                random: []
            },
            flagPoints: {
                spies: null,
                mercs: null
            },
            kothZone: null,
            bombs: [],
            thumbnail: null
        };
        
        // Raycaster for selection (initialize later)
        this.raycaster = null;
        this.mouse = null;
        
        // FPS counter
        this.frameCount = 0;
        this.lastFpsUpdate = 0;
        
        // Object ID counter
        this.objectIdCounter = 0;
        
        // Helper objects for spawn points and objectives
        this.helpers = [];
        
        // Ground reference
        this.ground = null;
        
        this.init();
    }
    
    init() {
        console.log('MapEditor init - setting up login screen');
        this.setupLoginScreen();
    }
    
    // ==================== LOGIN SCREEN ====================
    
    setupLoginScreen() {
        const loginForm = document.getElementById('login-form');
        const passwordInput = document.getElementById('password');
        const loginError = document.getElementById('login-error');
        
        if (!loginForm || !passwordInput) {
            console.error('Login form elements not found!');
            return;
        }
        
        console.log('Login form found, attaching event listener');
        
        loginForm.addEventListener('submit', (e) => {
            e.preventDefault();
            console.log('Form submitted, checking password...');
            
            const enteredPassword = passwordInput.value;
            console.log('Password entered:', enteredPassword ? '[hidden]' : '[empty]');
            
            if (enteredPassword === EDITOR_PASSWORD) {
                console.log('Password correct, launching editor...');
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
        
        // Also allow clicking the button directly
        const loginBtn = loginForm.querySelector('button[type="submit"]');
        if (loginBtn) {
            loginBtn.addEventListener('click', (e) => {
                // The form submit will handle it
            });
        }
        
        passwordInput.focus();
        console.log('Login screen setup complete');
        
        // Add shake animation CSS
        const style = document.createElement('style');
        style.textContent = `
            @keyframes shake {
                0%, 100% { transform: translateX(0); }
                20%, 60% { transform: translateX(-10px); }
                40%, 80% { transform: translateX(10px); }
            }
        `;
        document.head.appendChild(style);
    }
    
    // ==================== EDITOR INITIALIZATION ====================
    
    initEditor() {
        console.log('Initializing editor...');
        
        // Initialize raycaster now that we need it
        this.raycaster = new this.THREE.Raycaster();
        this.mouse = new this.THREE.Vector2();
        this.gltfLoader = new GLTFLoader();
        this.textureLoader = new this.THREE.TextureLoader();
        
        // Load prototype texture
        this.textureLoader.load('../img/basetexture.png', (texture) => {
            texture.wrapS = this.THREE.RepeatWrapping;
            texture.wrapT = this.THREE.RepeatWrapping;
            this.prototypeTexture = texture;
            console.log('Prototype texture loaded');
        });
        
        this.setupRenderer();
        this.setupScene();
        this.setupCamera();
        this.setupControls();
        this.setupLighting();
        this.setupGrid();
        this.setupGround();
        this.setupEventListeners();
        this.animate();
        
        console.log('Editor initialized successfully');
        this.showToast('info', 'Editor ready. Click on objects to add them to the scene.');
    }
    
    setupRenderer() {
        const canvas = document.getElementById('editor-canvas');
        this.renderer = new this.THREE.WebGLRenderer({
            canvas,
            antialias: true,
            preserveDrawingBuffer: true // For screenshot/thumbnail
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = false; // Disabled for performance
    }
    
    setupScene() {
        this.scene = new this.THREE.Scene();
        this.scene.background = new this.THREE.Color(this.mapData.skyColor);
    }
    
    setupCamera() {
        this.camera = new this.THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        this.camera.position.set(30, 25, 30);
        this.camera.lookAt(0, 0, 0);
    }
    
    setupControls() {
        // Orbit controls for camera movement
        this.orbitControls = new OrbitControls(this.camera, this.renderer.domElement);
        this.orbitControls.enableDamping = true;
        this.orbitControls.dampingFactor = 0.1;
        this.orbitControls.maxPolarAngle = Math.PI / 2 - 0.1;
        this.orbitControls.minDistance = 5;
        this.orbitControls.maxDistance = 150;
        
        // Transform controls for object manipulation
        this.transformControls = new TransformControls(this.camera, this.renderer.domElement);
        this.scene.add(this.transformControls);
        
        // Disable orbit controls when using transform controls
        this.transformControls.addEventListener('dragging-changed', (e) => {
            this.orbitControls.enabled = !e.value;
        });
        
        // Update properties panel when transforming
        this.transformControls.addEventListener('objectChange', () => {
            if (this.selectedObject) {
                this.updatePropertiesPanel();
                // Update collider position if visible and not editing collider directly
                if (this.selectedObject.userData.showCollider && !this.editingCollider) {
                    this.updateColliderPosition(this.selectedObject);
                }
                // If editing collider, update collider data from mesh position
                if (this.editingCollider && this.selectedObject.userData.colliderMesh) {
                    const obj = this.selectedObject;
                    const mesh = obj.userData.colliderMesh;
                    
                    // Transform collider world position back to object's local space
                    const localPos = obj.worldToLocal(mesh.position.clone());
                    
                    obj.userData.colliderData.offset = {
                        x: localPos.x,
                        y: localPos.y,
                        z: localPos.z
                    };
                    
                    // Also update size if scaled
                    obj.userData.colliderData.size = {
                        x: mesh.geometry.parameters.width * (mesh.scale.x / obj.scale.x),
                        y: (mesh.geometry.parameters.height || mesh.geometry.parameters.radius * 2) * (mesh.scale.y / obj.scale.y),
                        z: (mesh.geometry.parameters.depth || mesh.geometry.parameters.radius * 2) * (mesh.scale.z / obj.scale.z)
                    };
                    
                    this.updateColliderUI(obj);
                }
            }
        });
        
        this.transformControls.addEventListener('mouseUp', () => {
            if (this.selectedObject) {
                this.pushUndoState('Transform object');
            }
        });
    }
    
    setupLighting() {
        // Ambient light
        const ambient = new this.THREE.AmbientLight(0xffffff, 0.5);
        this.scene.add(ambient);
        
        // Directional light (sun)
        const directional = new this.THREE.DirectionalLight(0xffffff, 1);
        directional.position.set(50, 100, 50);
        directional.castShadow = false; // Disabled for performance
        this.scene.add(directional);
        
        // Hemisphere light for better ambient
        const hemi = new this.THREE.HemisphereLight(0xffffff, 0x444444, 0.4);
        this.scene.add(hemi);
    }
    
    setupGrid() {
        const size = this.getMapSize();
        
        // Main grid with more visible colors
        this.gridHelper = new this.THREE.GridHelper(size, size / this.gridSize, 0x6688aa, 0x445566);
        this.gridHelper.position.y = 0.01;
        this.scene.add(this.gridHelper);
        
        // Additional smaller grid for detail
        this.smallGrid = new this.THREE.GridHelper(size, size / this.gridSize * 4, 0x334455, 0x223344);
        this.smallGrid.position.y = 0.005;
        this.scene.add(this.smallGrid);
        
        // Axis helper at center (red=X, green=Y, blue=Z)
        const axesHelper = new this.THREE.AxesHelper(10);
        axesHelper.position.y = 0.02;
        this.scene.add(axesHelper);
    }
    
    setupGround() {
        const size = this.getMapSize();
        const groundGeo = new this.THREE.PlaneGeometry(size, size);
        const groundMat = new this.THREE.MeshStandardMaterial({
            color: this.mapData.groundColor,
            roughness: 0.85,
            metalness: 0.05
        });
        this.ground = new this.THREE.Mesh(groundGeo, groundMat);
        this.ground.rotation.x = -Math.PI / 2;
        this.ground.receiveShadow = false; // Disabled for performance
        this.ground.userData.isGround = true;
        this.scene.add(this.ground);
    }
    
    getMapSize() {
        const sizes = { small: 50, medium: 100, large: 150 };
        return sizes[this.mapData.size] || 100;
    }
    
    // ==================== EVENT LISTENERS ====================
    
    setupEventListeners() {
        // Window resize
        window.addEventListener('resize', () => this.onWindowResize());
        
        // Mouse events for selection
        this.renderer.domElement.addEventListener('click', (e) => this.onCanvasClick(e));
        this.renderer.domElement.addEventListener('contextmenu', (e) => this.onContextMenu(e));
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => this.onKeyDown(e));
        
        // Toolbar buttons
        this.setupToolbarListeners();
        
        // Panel tabs
        this.setupPanelTabs();
        
        // Object library clicks
        this.setupObjectLibrary();
        
        // Properties panel inputs
        this.setupPropertiesInputs();
        
        // Map settings
        this.setupMapSettings();
        
        // Modal handlers
        this.setupModals();
        
        // Drag and drop for models
        this.setupDragDrop();
    }
    
    setupToolbarListeners() {
        // File operations
        document.getElementById('btn-new')?.addEventListener('click', () => this.newMap());
        document.getElementById('btn-load')?.addEventListener('click', () => this.openLoadModal());
        document.getElementById('btn-save')?.addEventListener('click', () => this.openSaveModal());
        document.getElementById('btn-export')?.addEventListener('click', () => this.openExportModal());
        
        // Undo/Redo
        document.getElementById('btn-undo')?.addEventListener('click', () => this.undo());
        document.getElementById('btn-redo')?.addEventListener('click', () => this.redo());
        
        // View options
        document.getElementById('btn-grid')?.addEventListener('click', (e) => this.toggleGrid(e.currentTarget));
        document.getElementById('btn-snap')?.addEventListener('click', (e) => this.toggleSnap(e.currentTarget));
        
        // Transform tools
        document.getElementById('tool-select')?.addEventListener('click', () => this.setTool('select'));
        document.getElementById('tool-translate')?.addEventListener('click', () => this.setTool('translate'));
        document.getElementById('tool-rotate')?.addEventListener('click', () => this.setTool('rotate'));
        document.getElementById('tool-scale')?.addEventListener('click', () => this.setTool('scale'));
        
        // Test and hierarchy
        document.getElementById('btn-test')?.addEventListener('click', () => this.testMap());
        document.getElementById('hierarchy-toggle')?.addEventListener('click', () => {
            document.getElementById('hierarchy-panel').classList.toggle('collapsed');
        });
        
        // Map name input
        document.getElementById('map-name')?.addEventListener('change', (e) => {
            this.mapData.name = e.target.value;
        });
    }
    
    setupPanelTabs() {
        document.querySelectorAll('.panel-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                const tabName = tab.dataset.tab;
                
                // Update tabs
                document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                
                // Update content
                document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
                document.getElementById(`tab-${tabName}`)?.classList.add('active');
            });
        });
        
        // Panel collapse
        document.getElementById('collapse-left')?.addEventListener('click', () => {
            document.querySelector('.panel-left').classList.toggle('collapsed');
        });
        document.getElementById('collapse-right')?.addEventListener('click', () => {
            document.querySelector('.panel-right').classList.toggle('collapsed');
        });
    }
    
    setupObjectLibrary() {
        document.querySelectorAll('.object-item').forEach(item => {
            item.addEventListener('click', () => {
                const type = item.dataset.type;
                
                if (type === 'primitive') {
                    this.addPrimitive(item.dataset.shape);
                } else if (type === 'model') {
                    this.addModel(item.dataset.model);
                } else if (type === 'spawn') {
                    this.addSpawnPoint(item.dataset.spawn);
                } else if (type === 'objective') {
                    this.addObjective(item.dataset.objective);
                } else if (type === 'collider') {
                    this.addColliderOnly(item.dataset.collider);
                }
            });
        });
        
        // Model upload
        document.getElementById('btn-upload-model')?.addEventListener('click', () => {
            document.getElementById('model-upload').click();
        });
        
        document.getElementById('model-upload')?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) this.uploadModel(file);
        });
    }
    
    setupPropertiesInputs() {
        // Position inputs
        ['pos-x', 'pos-y', 'pos-z'].forEach(id => {
            document.getElementById(id)?.addEventListener('change', () => this.updateObjectTransform());
        });
        
        // Rotation inputs
        ['rot-x', 'rot-y', 'rot-z'].forEach(id => {
            document.getElementById(id)?.addEventListener('change', () => this.updateObjectTransform());
        });
        
        // Scale inputs
        ['scale-x', 'scale-y', 'scale-z'].forEach(id => {
            document.getElementById(id)?.addEventListener('change', () => this.updateObjectTransform());
        });
        
        // Name input
        document.getElementById('prop-name')?.addEventListener('change', (e) => {
            if (this.selectedObject) {
                this.selectedObject.userData.name = e.target.value;
                this.updateHierarchy();
            }
        });
        
        // Material inputs
        document.getElementById('prop-color')?.addEventListener('input', (e) => {
            if (this.selectedObject && this.selectedObject.material) {
                this.selectedObject.material.color.set(e.target.value);
            }
        });
        
        document.getElementById('prop-roughness')?.addEventListener('input', (e) => {
            if (this.selectedObject && this.selectedObject.material) {
                this.selectedObject.material.roughness = parseFloat(e.target.value);
            }
        });
        
        document.getElementById('prop-metalness')?.addEventListener('input', (e) => {
            if (this.selectedObject && this.selectedObject.material) {
                this.selectedObject.material.metalness = parseFloat(e.target.value);
            }
        });
        
        // Texture inputs
        document.getElementById('btn-upload-texture')?.addEventListener('click', () => {
            document.getElementById('prop-texture-upload').click();
        });
        
        document.getElementById('prop-texture-upload')?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) this.uploadTexture(file);
        });
        
        document.getElementById('btn-clear-texture')?.addEventListener('click', () => {
            this.clearTexture();
        });
        
        document.getElementById('prop-texture-repeat-x')?.addEventListener('change', (e) => {
            if (this.selectedObject && this.selectedObject.material && this.selectedObject.material.map) {
                const repeatX = parseFloat(e.target.value);
                this.selectedObject.material.map.repeat.x = repeatX;
                this.selectedObject.userData.textureRepeatX = repeatX;
            }
        });
        
        document.getElementById('prop-texture-repeat-y')?.addEventListener('change', (e) => {
            if (this.selectedObject && this.selectedObject.material && this.selectedObject.material.map) {
                const repeatY = parseFloat(e.target.value);
                this.selectedObject.material.map.repeat.y = repeatY;
                this.selectedObject.userData.textureRepeatY = repeatY;
            }
        });
        
        // Collision checkbox
        document.getElementById('prop-collision')?.addEventListener('change', (e) => {
            if (this.selectedObject) {
                this.selectedObject.userData.hasCollider = e.target.checked;
                // Show/hide collider settings
                const settings = document.getElementById('collider-settings');
                if (settings) settings.classList.toggle('hidden', !e.target.checked);
            }
        });
        
        document.getElementById('prop-show-collider')?.addEventListener('change', (e) => {
            if (this.selectedObject) {
                this.toggleColliderVisibility(this.selectedObject, e.target.checked);
            }
        });
        
        document.getElementById('prop-collider-type')?.addEventListener('change', (e) => {
            if (this.selectedObject) {
                const obj = this.selectedObject;
                obj.userData.colliderType = e.target.value;
                
                if (obj.userData.isColliderOnly) {
                    // For collider-only objects, also update the shape
                    obj.userData.colliderShape = e.target.value;
                    this.updateColliderOnlyMesh(obj);
                } else {
                    this.updateColliderMesh(obj);
                }
            }
        });
        
        // Collider size inputs
        ['collider-size-x', 'collider-size-y', 'collider-size-z'].forEach(id => {
            document.getElementById(id)?.addEventListener('change', () => this.updateColliderFromInputs());
        });
        
        // Collider offset inputs
        ['collider-offset-x', 'collider-offset-y', 'collider-offset-z'].forEach(id => {
            document.getElementById(id)?.addEventListener('change', () => this.updateColliderFromInputs());
        });
        
        // Auto-fit button
        document.getElementById('btn-fit-collider')?.addEventListener('click', () => {
            if (this.selectedObject) {
                this.autoFitCollider(this.selectedObject);
            }
        });
        
        // Edit collider button
        document.getElementById('btn-edit-collider')?.addEventListener('click', () => {
            this.toggleColliderEditMode();
        });
        
        // Action buttons
        document.getElementById('btn-duplicate')?.addEventListener('click', () => this.duplicateSelected());
        document.getElementById('btn-delete')?.addEventListener('click', () => this.deleteSelected());
    }
    
    setupMapSettings() {
        document.getElementById('map-size')?.addEventListener('change', (e) => {
            this.mapData.size = e.target.value;
            this.updateGroundAndGrid();
        });
        
        document.getElementById('sky-color')?.addEventListener('input', (e) => {
            this.mapData.skyColor = parseInt(e.target.value.slice(1), 16);
            this.scene.background.set(e.target.value);
        });
        
        document.getElementById('ground-color')?.addEventListener('input', (e) => {
            this.mapData.groundColor = parseInt(e.target.value.slice(1), 16);
            this.ground.material.color.set(e.target.value);
        });
        
        document.getElementById('fog-enabled')?.addEventListener('change', (e) => {
            this.mapData.fogEnabled = e.target.checked;
            this.updateFog();
        });
        
        document.getElementById('fog-color')?.addEventListener('input', (e) => {
            this.mapData.fogColor = parseInt(e.target.value.slice(1), 16);
            this.updateFog();
        });
        
        document.getElementById('fog-density')?.addEventListener('input', (e) => {
            this.mapData.fogDensity = parseFloat(e.target.value);
            this.updateFog();
        });
    }
    
    setupModals() {
        // Close modal buttons
        document.querySelectorAll('[data-close]').forEach(btn => {
            btn.addEventListener('click', () => {
                const modalId = btn.dataset.close;
                document.getElementById(modalId)?.classList.add('hidden');
            });
        });
        
        // Save modal
        document.getElementById('btn-confirm-save')?.addEventListener('click', () => this.saveMap());
        document.getElementById('btn-capture-thumbnail')?.addEventListener('click', () => this.captureThumbnail());
        
        // Load modal
        document.getElementById('btn-import-map')?.addEventListener('click', () => {
            document.getElementById('import-map').click();
        });
        document.getElementById('import-map')?.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) this.importMap(file);
        });
        
        // Export modal
        document.getElementById('btn-confirm-export')?.addEventListener('click', () => this.exportMap());
        
        // Context menu
        document.addEventListener('click', () => {
            document.getElementById('context-menu')?.classList.add('hidden');
        });
        
        document.querySelectorAll('.context-item').forEach(item => {
            item.addEventListener('click', () => {
                const action = item.dataset.action;
                this.handleContextAction(action);
            });
        });
    }
    
    setupDragDrop() {
        const canvas = this.renderer.domElement;
        
        canvas.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
        });
        
        canvas.addEventListener('drop', (e) => {
            e.preventDefault();
            const file = e.dataTransfer.files[0];
            if (file && (file.name.endsWith('.glb') || file.name.endsWith('.gltf'))) {
                this.uploadModel(file);
            }
        });
    }
    
    // ==================== TOOL MANAGEMENT ====================
    
    setTool(tool) {
        this.currentTool = tool;
        
        // Update UI
        document.querySelectorAll('.transform-btn').forEach(btn => btn.classList.remove('active'));
        document.getElementById(`tool-${tool}`)?.classList.add('active');
        
        // Update transform controls
        if (tool === 'select') {
            this.transformControls.detach();
        } else if (this.selectedObject) {
            this.transformControls.attach(this.selectedObject);
            this.transformControls.setMode(tool);
        }
    }
    
    toggleGrid(btn) {
        this.gridVisible = !this.gridVisible;
        if (this.gridHelper) this.gridHelper.visible = this.gridVisible;
        if (this.smallGrid) this.smallGrid.visible = this.gridVisible;
        btn?.classList.toggle('active', this.gridVisible);
    }
    
    toggleSnap(btn) {
        this.snapToGrid = !this.snapToGrid;
        btn?.classList.toggle('active', this.snapToGrid);
        
        if (this.snapToGrid) {
            this.transformControls.setTranslationSnap(this.gridSize);
            this.transformControls.setRotationSnap(Math.PI / 12);
            this.transformControls.setScaleSnap(0.25);
        } else {
            this.transformControls.setTranslationSnap(null);
            this.transformControls.setRotationSnap(null);
            this.transformControls.setScaleSnap(null);
        }
    }
    
    // ==================== OBJECT CREATION ====================
    
    addPrimitive(shape) {
        let geometry, mesh;
        const material = new this.THREE.MeshStandardMaterial({
            color: 0x666666,
            roughness: 0.7,
            metalness: 0
        });

        // Apply prototype texture if available
        if (this.prototypeTexture) {
            material.map = this.prototypeTexture.clone();
            material.map.needsUpdate = true;
        }
        
        switch (shape) {
            case 'box':
                geometry = new this.THREE.BoxGeometry(2, 2, 2);
                break;
            case 'cylinder':
                geometry = new this.THREE.CylinderGeometry(1, 1, 2, 32);
                break;
            case 'sphere':
                geometry = new this.THREE.SphereGeometry(1, 32, 32);
                break;
            case 'plane':
                geometry = new this.THREE.PlaneGeometry(4, 4);
                break;
            case 'ramp':
                geometry = this.createRampGeometry(4, 2, 4);
                break;
            case 'wedge':
                geometry = this.createWedgeGeometry(2, 2, 2);
                break;
            case 'wall':
                geometry = new this.THREE.BoxGeometry(6, 4, 0.5);
                break;
            case 'pillar':
                geometry = new this.THREE.CylinderGeometry(0.5, 0.5, 5, 16);
                break;
            default:
                geometry = new this.THREE.BoxGeometry(2, 2, 2);
        }
        
        mesh = new this.THREE.Mesh(geometry, material);
        mesh.position.y = shape === 'plane' ? 0.01 : geometry.parameters?.height / 2 || 1;
        
        if (shape === 'plane') {
            mesh.rotation.x = -Math.PI / 2;
        }
        
        mesh.castShadow = false; // Disabled for performance
        mesh.receiveShadow = false; // Disabled for performance
        
        // Setup user data
        mesh.userData = {
            id: this.generateObjectId(),
            name: `${shape.charAt(0).toUpperCase() + shape.slice(1)} ${this.mapObjects.length + 1}`,
            type: 'primitive',
            shape: shape,
            hasCollider: true,
            colliderType: shape === 'ramp' ? 'ramp' : 'box'
        };
        
        this.scene.add(mesh);
        this.mapObjects.push(mesh);
        this.selectObject(mesh);
        this.updateHierarchy();
        this.pushUndoState('Add ' + shape);
        
        this.showToast('success', `Added ${shape}`);
    }
    
    addColliderOnly(colliderType = 'box') {
        // Create a simple transparent mesh as a visual placeholder for the collider
        let geometry;
        let defaultSize = { x: 2, y: 2, z: 2 };
        
        switch (colliderType) {
            case 'sphere':
                geometry = new this.THREE.SphereGeometry(1, 16, 12);
                defaultSize = { x: 2, y: 2, z: 2 }; // Diameter
                break;
            case 'ramp':
                geometry = this.createRampGeometry(4, 2, 4);
                defaultSize = { x: 4, y: 2, z: 4 };
                break;
            case 'box':
            default:
                geometry = new this.THREE.BoxGeometry(2, 2, 2);
                defaultSize = { x: 2, y: 2, z: 2 };
                break;
        }
        
        // Create a wireframe material - visible only in editor
        const material = new this.THREE.MeshBasicMaterial({
            color: 0x00ff88,
            wireframe: true,
            transparent: true,
            opacity: 0.6
        });
        
        const mesh = new this.THREE.Mesh(geometry, material);
        mesh.position.y = defaultSize.y / 2;
        
        // Setup user data - mark as collider-only (invisible in game)
        mesh.userData = {
            id: this.generateObjectId(),
            name: `${colliderType.charAt(0).toUpperCase() + colliderType.slice(1)} Collider ${this.mapObjects.length + 1}`,
            type: 'collider', // Special type for collider-only objects
            colliderShape: colliderType,
            hasCollider: true,
            colliderType: colliderType,
            isColliderOnly: true, // Flag to indicate this is invisible in game
            colliderData: {
                size: { ...defaultSize },
                offset: { x: 0, y: 0, z: 0 }
            }
        };
        
        this.scene.add(mesh);
        this.mapObjects.push(mesh);
        this.selectObject(mesh);
        this.updateHierarchy();
        this.pushUndoState('Add ' + colliderType + ' collider');
        
        this.showToast('success', `Added invisible ${colliderType} collider`);
    }
    
    createRampGeometry(width, height, depth) {
        const shape = new this.THREE.Shape();
        // Create ramp triangle centered on XY plane (before extrusion)
        shape.moveTo(-depth / 2, 0);
        shape.lineTo(depth / 2, 0);
        shape.lineTo(depth / 2, height);
        shape.lineTo(-depth / 2, 0);
        
        const extrudeSettings = {
            steps: 1,
            depth: width,
            bevelEnabled: false
        };
        
        const geometry = new this.THREE.ExtrudeGeometry(shape, extrudeSettings);
        geometry.rotateY(Math.PI / 2);
        // Center the geometry on origin
        geometry.translate(0, 0, 0);
        geometry.computeBoundingBox();
        const center = new this.THREE.Vector3();
        geometry.boundingBox.getCenter(center);
        geometry.translate(-center.x, -center.y, -center.z);
        
        return geometry;
    }
    
    createWedgeGeometry(width, height, depth) {
        const shape = new this.THREE.Shape();
        shape.moveTo(-width/2, 0);
        shape.lineTo(width/2, 0);
        shape.lineTo(0, height);
        shape.lineTo(-width/2, 0);
        
        const extrudeSettings = {
            steps: 1,
            depth: depth,
            bevelEnabled: false
        };
        
        const geometry = new this.THREE.ExtrudeGeometry(shape, extrudeSettings);
        geometry.translate(0, 0, -depth/2);
        
        return geometry;
    }
    
    async addModel(modelName) {
        try {
            const gltf = await new Promise((resolve, reject) => {
                this.gltfLoader.load(
                    `/assets/models/${modelName}.glb`,
                    resolve,
                    undefined,
                    reject
                );
            });
            
            const model = gltf.scene;
            model.position.y = 0;
            
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = false; // Disabled for performance
                    child.receiveShadow = false; // Disabled for performance
                }
            });
            
            model.userData = {
                id: this.generateObjectId(),
                name: `${modelName} ${this.mapObjects.length + 1}`,
                type: 'model',
                modelName: modelName,
                hasCollider: true,
                colliderType: 'box'
            };
            
            this.scene.add(model);
            this.mapObjects.push(model);
            this.selectObject(model);
            this.updateHierarchy();
            this.pushUndoState('Add model');
            
            this.showToast('success', `Added model: ${modelName}`);
        } catch (error) {
            console.error('Failed to load model:', error);
            this.showToast('error', 'Failed to load model');
        }
    }
    
    addSpawnPoint(team) {
        const colors = {
            spies: 0x00d4ff,
            mercs: 0xff6644,
            random: 0x00ff88
        };
        
        const geometry = new this.THREE.CylinderGeometry(0.8, 0.8, 0.1, 32);
        const material = new this.THREE.MeshBasicMaterial({
            color: colors[team],
            transparent: true,
            opacity: 0.7
        });
        
        const marker = new this.THREE.Mesh(geometry, material);
        marker.position.y = 0.05;
        
        // Add arrow indicator
        const arrowGeo = new this.THREE.ConeGeometry(0.3, 0.6, 8);
        const arrowMat = new this.THREE.MeshBasicMaterial({ color: colors[team] });
        const arrow = new this.THREE.Mesh(arrowGeo, arrowMat);
        arrow.position.y = 1;
        marker.add(arrow);
        
        // Add vertical line
        const lineGeo = new this.THREE.CylinderGeometry(0.05, 0.05, 2, 8);
        const line = new this.THREE.Mesh(lineGeo, arrowMat);
        line.position.y = 0.5;
        marker.add(line);
        
        marker.userData = {
            id: this.generateObjectId(),
            name: `${team.charAt(0).toUpperCase() + team.slice(1)} Spawn ${this.mapData.spawnPoints[team].length + 1}`,
            type: 'spawn',
            team: team,
            hasCollider: false
        };
        
        this.scene.add(marker);
        this.mapObjects.push(marker);
        this.helpers.push(marker);
        
        // Add to map data
        this.mapData.spawnPoints[team].push({
            id: marker.userData.id,
            x: marker.position.x,
            y: 1,
            z: marker.position.z
        });
        
        this.selectObject(marker);
        this.updateHierarchy();
        this.pushUndoState(`Add ${team} spawn`);
        
        this.showToast('success', `Added ${team} spawn point`);
    }
    
    addObjective(objectiveType) {
        let marker;
        
        if (objectiveType === 'flag-spies' || objectiveType === 'flag-mercs') {
            const team = objectiveType.split('-')[1];
            const color = team === 'spies' ? 0x00d4ff : 0xff6644;
            
            // Flag pole
            const poleGeo = new this.THREE.CylinderGeometry(0.1, 0.1, 3, 8);
            const poleMat = new this.THREE.MeshStandardMaterial({ color: 0x888888 });
            marker = new this.THREE.Mesh(poleGeo, poleMat);
            marker.position.y = 1.5;
            
            // Flag
            const flagGeo = new this.THREE.PlaneGeometry(1.5, 1);
            const flagMat = new this.THREE.MeshBasicMaterial({
                color: color,
                side: this.THREE.DoubleSide
            });
            const flag = new this.THREE.Mesh(flagGeo, flagMat);
            flag.position.set(0.75, 0.8, 0);
            marker.add(flag);
            
            // Base
            const baseGeo = new this.THREE.CylinderGeometry(1, 1.2, 0.3, 32);
            const baseMat = new this.THREE.MeshStandardMaterial({
                color: color,
                transparent: true,
                opacity: 0.5
            });
            const base = new this.THREE.Mesh(baseGeo, baseMat);
            base.position.y = -1.35;
            marker.add(base);
            
            marker.userData = {
                id: this.generateObjectId(),
                name: `${team === 'spies' ? 'Spy' : 'Merc'} Flag`,
                type: 'objective',
                objectiveType: 'flag',
                team: team,
                hasCollider: false
            };
            
            this.mapData.flagPoints[team] = {
                x: marker.position.x,
                y: 1,
                z: marker.position.z
            };
            
        } else if (objectiveType === 'koth') {
            // King of the Hill zone
            const geometry = new this.THREE.CylinderGeometry(5, 5, 0.2, 32);
            const material = new this.THREE.MeshBasicMaterial({
                color: 0xffaa00,
                transparent: true,
                opacity: 0.4
            });
            marker = new this.THREE.Mesh(geometry, material);
            marker.position.y = 0.1;
            
            // Crown icon
            const crownGeo = new this.THREE.ConeGeometry(0.5, 1, 5);
            const crownMat = new this.THREE.MeshBasicMaterial({ color: 0xffaa00 });
            const crown = new this.THREE.Mesh(crownGeo, crownMat);
            crown.position.y = 2;
            marker.add(crown);
            
            marker.userData = {
                id: this.generateObjectId(),
                name: 'KOTH Zone',
                type: 'objective',
                objectiveType: 'koth',
                radius: 5,
                hasCollider: false
            };
            
            this.mapData.kothZone = {
                x: marker.position.x,
                y: 0,
                z: marker.position.z,
                radius: 5
            };
            
        } else if (objectiveType === 'bomb') {
            // Bomb site
            const geometry = new this.THREE.BoxGeometry(6, 0.2, 6);
            const material = new this.THREE.MeshBasicMaterial({
                color: 0xff4466,
                transparent: true,
                opacity: 0.4
            });
            marker = new this.THREE.Mesh(geometry, material);
            marker.position.y = 0.1;
            
            // Bomb icon
            const bombGeo = new this.THREE.SphereGeometry(0.4, 16, 16);
            const bombMat = new this.THREE.MeshStandardMaterial({ color: 0x333333 });
            const bomb = new this.THREE.Mesh(bombGeo, bombMat);
            bomb.position.y = 1;
            marker.add(bomb);
            
            const bombIndex = this.mapData.bombs.length;
            marker.userData = {
                id: this.generateObjectId(),
                name: `Bomb Site ${String.fromCharCode(65 + bombIndex)}`,
                type: 'objective',
                objectiveType: 'bomb',
                hasCollider: false
            };
            
            this.mapData.bombs.push({
                id: `bomb_${String.fromCharCode(65 + bombIndex)}`,
                name: `BOMB ${String.fromCharCode(65 + bombIndex)}`,
                position: {
                    x: marker.position.x,
                    y: 1,
                    z: marker.position.z
                }
            });
        }
        
        if (marker) {
            this.scene.add(marker);
            this.mapObjects.push(marker);
            this.helpers.push(marker);
            this.selectObject(marker);
            this.updateHierarchy();
            this.pushUndoState(`Add ${objectiveType}`);
            
            this.showToast('success', `Added ${objectiveType}`);
        }
    }
    
    // ==================== SELECTION & MANIPULATION ====================
    
    onCanvasClick(event) {
        // Calculate mouse position
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        
        // Raycast
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObjects(this.mapObjects, true);
        
        if (intersects.length > 0) {
            // Find the root object (not child meshes)
            let target = intersects[0].object;
            while (target.parent && !this.mapObjects.includes(target)) {
                target = target.parent;
            }
            
            if (this.mapObjects.includes(target)) {
                this.selectObject(target);
            }
        } else {
            this.deselectObject();
        }
    }
    
    onContextMenu(event) {
        event.preventDefault();
        
        if (this.selectedObject) {
            const menu = document.getElementById('context-menu');
            if (menu) {
                menu.style.left = event.clientX + 'px';
                menu.style.top = event.clientY + 'px';
                menu.classList.remove('hidden');
            }
        }
    }
    
    selectObject(obj) {
        this.deselectObject();
        
        this.selectedObject = obj;
        
        // Update transform controls
        if (this.currentTool !== 'select') {
            this.transformControls.attach(obj);
            this.transformControls.setMode(this.currentTool);
        }
        
        // Update properties panel
        document.getElementById('properties-empty')?.classList.add('hidden');
        document.getElementById('properties-content')?.classList.remove('hidden');
        this.updatePropertiesPanel();
        
        // Highlight in hierarchy
        this.updateHierarchy();
    }
    
    deselectObject() {
        // Exit collider edit mode if active
        if (this.editingCollider) {
            this.editingCollider = false;
            document.getElementById('btn-edit-collider')?.classList.remove('active');
        }
        
        this.selectedObject = null;
        this.transformControls.detach();
        
        // Update properties panel
        document.getElementById('properties-empty')?.classList.remove('hidden');
        document.getElementById('properties-content')?.classList.add('hidden');
        
        // Update hierarchy
        document.querySelectorAll('.hierarchy-list li').forEach(li => {
            li.classList.remove('selected');
        });
    }
    
    updatePropertiesPanel() {
        if (!this.selectedObject) return;
        
        const obj = this.selectedObject;
        const userData = obj.userData;
        
        // Name & type
        const propName = document.getElementById('prop-name');
        const propType = document.getElementById('prop-type');
        if (propName) propName.value = userData.name || '';
        if (propType) {
            if (userData.isColliderOnly) {
                propType.textContent = `${userData.colliderShape || userData.colliderType || 'Box'} Collider (Invisible)`;
            } else {
                propType.textContent = userData.shape || userData.type || 'Object';
            }
        }
        
        // Position
        const posX = document.getElementById('pos-x');
        const posY = document.getElementById('pos-y');
        const posZ = document.getElementById('pos-z');
        if (posX) posX.value = obj.position.x.toFixed(2);
        if (posY) posY.value = obj.position.y.toFixed(2);
        if (posZ) posZ.value = obj.position.z.toFixed(2);
        
        // Rotation (in degrees)
        const rotX = document.getElementById('rot-x');
        const rotY = document.getElementById('rot-y');
        const rotZ = document.getElementById('rot-z');
        if (rotX) rotX.value = (obj.rotation.x * 180 / Math.PI).toFixed(1);
        if (rotY) rotY.value = (obj.rotation.y * 180 / Math.PI).toFixed(1);
        if (rotZ) rotZ.value = (obj.rotation.z * 180 / Math.PI).toFixed(1);
        
        // Scale
        const scaleX = document.getElementById('scale-x');
        const scaleY = document.getElementById('scale-y');
        const scaleZ = document.getElementById('scale-z');
        if (scaleX) scaleX.value = obj.scale.x.toFixed(2);
        if (scaleY) scaleY.value = obj.scale.y.toFixed(2);
        if (scaleZ) scaleZ.value = obj.scale.z.toFixed(2);
        
        // Material (if applicable) - hide for collider-only objects
        const materialGroup = document.getElementById('material-group');
        if (materialGroup) {
            if (obj.material && userData.type === 'primitive' && !userData.isColliderOnly) {
                materialGroup.classList.remove('hidden');
                const propColor = document.getElementById('prop-color');
                const propRoughness = document.getElementById('prop-roughness');
                const propMetalness = document.getElementById('prop-metalness');
                if (propColor) propColor.value = '#' + obj.material.color.getHexString();
                if (propRoughness) propRoughness.value = obj.material.roughness || 0.7;
                if (propMetalness) propMetalness.value = obj.material.metalness || 0;
                
                // Texture related UI
                const texturePreviewContainer = document.getElementById('texture-preview-container');
                const repeatXInput = document.getElementById('prop-texture-repeat-x');
                const repeatYInput = document.getElementById('prop-texture-repeat-y');
                
                if (obj.material.map) {
                    texturePreviewContainer?.classList.remove('hidden');
                    if (repeatXInput) repeatXInput.value = obj.material.map.repeat.x;
                    if (repeatYInput) repeatYInput.value = obj.material.map.repeat.y;
                } else {
                    texturePreviewContainer?.classList.add('hidden');
                }
            } else {
                materialGroup.classList.add('hidden');
            }
        }
        
        // Collision
        const propCollision = document.getElementById('prop-collision');
        const propColliderType = document.getElementById('prop-collider-type');
        const propShowCollider = document.getElementById('prop-show-collider');
        const colliderSettings = document.getElementById('collider-settings');
        const colliderGroup = document.querySelector('.collider-group');
        
        const hasCollider = userData.hasCollider !== false;
        const isColliderOnly = userData.isColliderOnly === true;
        
        if (propCollision) {
            propCollision.checked = hasCollider;
            // Disable the checkbox for collider-only objects (they must have a collider)
            propCollision.disabled = isColliderOnly;
        }
        if (propColliderType) propColliderType.value = userData.colliderType || 'box';
        if (propShowCollider) {
            // For collider-only objects, they're always "visible" (wireframe)
            propShowCollider.checked = isColliderOnly || userData.showCollider || false;
            propShowCollider.disabled = isColliderOnly;
        }
        
        // Show/hide collider settings based on hasCollider
        // For collider-only objects, always show settings
        if (colliderSettings) {
            colliderSettings.classList.toggle('hidden', !hasCollider && !isColliderOnly);
        }
        
        // For collider-only objects, initialize collider data if needed
        if (isColliderOnly && !userData.colliderData) {
            userData.colliderData = {
                size: { x: 2, y: 2, z: 2 },
                offset: { x: 0, y: 0, z: 0 }
            };
        }
        
        // Update collider dimension inputs if data exists
        if (userData.colliderData) {
            this.updateColliderUI(obj);
        }
    }
    
    updateObjectTransform() {
        if (!this.selectedObject) return;
        
        const obj = this.selectedObject;
        
        // Position
        const posX = document.getElementById('pos-x');
        const posY = document.getElementById('pos-y');
        const posZ = document.getElementById('pos-z');
        obj.position.x = parseFloat(posX?.value) || 0;
        obj.position.y = parseFloat(posY?.value) || 0;
        obj.position.z = parseFloat(posZ?.value) || 0;
        
        // Rotation (convert from degrees)
        const rotX = document.getElementById('rot-x');
        const rotY = document.getElementById('rot-y');
        const rotZ = document.getElementById('rot-z');
        obj.rotation.x = (parseFloat(rotX?.value) || 0) * Math.PI / 180;
        obj.rotation.y = (parseFloat(rotY?.value) || 0) * Math.PI / 180;
        obj.rotation.z = (parseFloat(rotZ?.value) || 0) * Math.PI / 180;
        
        // Scale
        const uniformScale = document.getElementById('uniform-scale');
        const scaleX = document.getElementById('scale-x');
        const scaleY = document.getElementById('scale-y');
        const scaleZ = document.getElementById('scale-z');
        
        if (uniformScale?.checked) {
            const scale = parseFloat(scaleX?.value) || 1;
            obj.scale.set(scale, scale, scale);
            if (scaleY) scaleY.value = scale.toFixed(2);
            if (scaleZ) scaleZ.value = scale.toFixed(2);
        } else {
            obj.scale.x = parseFloat(scaleX?.value) || 1;
            obj.scale.y = parseFloat(scaleY?.value) || 1;
            obj.scale.z = parseFloat(scaleZ?.value) || 1;
        }
        
        this.pushUndoState('Update transform');
    }
    
    toggleColliderVisibility(obj, show) {
        // Remove existing collider visual
        if (obj.userData.colliderMesh) {
            this.scene.remove(obj.userData.colliderMesh);
            obj.userData.colliderMesh.geometry?.dispose();
            obj.userData.colliderMesh.material?.dispose();
            obj.userData.colliderMesh = null;
        }
        
        obj.userData.showCollider = show;
        
        if (show) {
            // Initialize collider data if not exists
            if (!obj.userData.colliderData) {
                this.initializeColliderData(obj);
            }
            
            // Create collider visualization mesh
            this.createColliderMesh(obj);
            this.updateColliderUI(obj);
        }
    }
    
    initializeColliderData(obj) {
        // Compute bounds from geometry in local space
        if (!obj.geometry) {
            // For models or groups, we need to compute the local bounding box
            // We can't just use setFromObject(obj) because it gives world bounds
            const localBox = new this.THREE.Box3();
            obj.updateMatrixWorld();
            const inverseMatrix = obj.matrixWorld.clone().invert();
            
            obj.traverse(child => {
                if (child.isMesh) {
                    if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
                    const meshBox = child.geometry.boundingBox.clone();
                    // Transform mesh bounds to parent's local space
                    child.updateMatrixWorld();
                    const meshToLocalMatrix = inverseMatrix.clone().multiply(child.matrixWorld);
                    meshBox.applyMatrix4(meshToLocalMatrix);
                    localBox.union(meshBox);
                }
            });

            if (localBox.isEmpty()) {
                obj.userData.colliderData = {
                    size: { x: 1, y: 1, z: 1 },
                    offset: { x: 0, y: 0, z: 0 }
                };
                return;
            }

            const size = new this.THREE.Vector3();
            const center = new this.THREE.Vector3();
            localBox.getSize(size);
            localBox.getCenter(center);
            
            // Store LOCAL (unscaled) collider data
            obj.userData.colliderData = {
                size: {
                    x: Math.max(0.1, size.x),
                    y: Math.max(0.1, size.y),
                    z: Math.max(0.1, size.z)
                },
                offset: {
                    x: center.x,
                    y: center.y,
                    z: center.z
                }
            };
            return;
        }
        
        // Make sure bounding box is computed
        obj.geometry.computeBoundingBox();
        const localBbox = obj.geometry.boundingBox;
        
        if (!localBbox) {
            obj.userData.colliderData = {
                size: { x: 1, y: 1, z: 1 },
                offset: { x: 0, y: 0, z: 0 }
            };
            return;
        }
        
        const localSize = new this.THREE.Vector3();
        const localCenter = new this.THREE.Vector3();
        localBbox.getSize(localSize);
        localBbox.getCenter(localCenter);
        
        // Store LOCAL (unscaled) collider data
        obj.userData.colliderData = {
            size: {
                x: Math.max(0.1, Math.abs(localSize.x)),
                y: Math.max(0.1, Math.abs(localSize.y)),
                z: Math.max(0.1, Math.abs(localSize.z))
            },
            offset: {
                x: localCenter.x,
                y: localCenter.y,
                z: localCenter.z
            }
        };
    }
    
    createColliderMesh(obj) {
        if (!obj.userData.colliderData) return;
        
        const data = obj.userData.colliderData;
        const type = obj.userData.colliderType || 'box';
        
        let geometry;
        if (type === 'sphere') {
            const radius = Math.max(data.size.x, data.size.y, data.size.z) / 2;
            geometry = new this.THREE.SphereGeometry(radius, 16, 12);
        } else {
            // Box (default)
            geometry = new this.THREE.BoxGeometry(data.size.x, data.size.y, data.size.z);
        }
        
        const material = new this.THREE.MeshBasicMaterial({
            color: 0x00ff00,
            wireframe: true,
            transparent: true,
            opacity: 0.8
        });
        
        const colliderMesh = new this.THREE.Mesh(geometry, material);
        
        // Position and scale relative to object using world transformation
        const localPos = new this.THREE.Vector3(data.offset.x, data.offset.y, data.offset.z);
        const worldPos = obj.localToWorld(localPos.clone());
        
        colliderMesh.position.copy(worldPos);
        colliderMesh.rotation.copy(obj.rotation);
        colliderMesh.scale.copy(obj.scale);
        
        // Mark as collider helper (not selectable)
        colliderMesh.userData.isColliderHelper = true;
        colliderMesh.userData.parentObject = obj;
        
        this.scene.add(colliderMesh);
        obj.userData.colliderMesh = colliderMesh;
    }
    
    updateColliderMesh(obj) {
        if (!obj.userData.showCollider) return;
        
        // Remove and recreate
        if (obj.userData.colliderMesh) {
            this.scene.remove(obj.userData.colliderMesh);
            obj.userData.colliderMesh.geometry?.dispose();
            obj.userData.colliderMesh.material?.dispose();
        }
        
        this.createColliderMesh(obj);
    }
    
    updateColliderUI(obj) {
        if (!obj.userData.colliderData) return;
        
        const data = obj.userData.colliderData;
        const scale = obj.scale;
        
        // Update size inputs (show world-space/scaled size)
        const sizeX = document.getElementById('collider-size-x');
        const sizeY = document.getElementById('collider-size-y');
        const sizeZ = document.getElementById('collider-size-z');
        if (sizeX) sizeX.value = (data.size.x * scale.x).toFixed(2);
        if (sizeY) sizeY.value = (data.size.y * scale.y).toFixed(2);
        if (sizeZ) sizeZ.value = (data.size.z * scale.z).toFixed(2);
        
        // Update offset inputs (show world-space/scaled offset relative to center)
        const offsetX = document.getElementById('collider-offset-x');
        const offsetY = document.getElementById('collider-offset-y');
        const offsetZ = document.getElementById('collider-offset-z');
        if (offsetX) offsetX.value = (data.offset.x * scale.x).toFixed(2);
        if (offsetY) offsetY.value = (data.offset.y * scale.y).toFixed(2);
        if (offsetZ) offsetZ.value = (data.offset.z * scale.z).toFixed(2);
    }
    
    updateColliderFromInputs() {
        if (!this.selectedObject || !this.selectedObject.userData.colliderData) return;
        
        const obj = this.selectedObject;
        const data = obj.userData.colliderData;
        const scale = obj.scale;
        
        // Read size inputs (convert world-space/scaled back to local)
        data.size.x = (parseFloat(document.getElementById('collider-size-x')?.value) || 1) / scale.x;
        data.size.y = (parseFloat(document.getElementById('collider-size-y')?.value) || 1) / scale.y;
        data.size.z = (parseFloat(document.getElementById('collider-size-z')?.value) || 1) / scale.z;
        
        // Read offset inputs (convert world-space/scaled back to local)
        data.offset.x = (parseFloat(document.getElementById('collider-offset-x')?.value) || 0) / scale.x;
        data.offset.y = (parseFloat(document.getElementById('collider-offset-y')?.value) || 0) / scale.y;
        data.offset.z = (parseFloat(document.getElementById('collider-offset-z')?.value) || 0) / scale.z;
        
        // For collider-only objects, update the mesh geometry itself
        if (obj.userData.isColliderOnly) {
            this.updateColliderOnlyMesh(obj);
        } else {
            // Update visual helper for regular objects
            this.updateColliderMesh(obj);
        }
    }
    
    updateColliderOnlyMesh(obj) {
        if (!obj.userData.isColliderOnly || !obj.userData.colliderData) return;
        
        const data = obj.userData.colliderData;
        const colliderType = obj.userData.colliderType || 'box';
        
        // Dispose old geometry
        if (obj.geometry) {
            obj.geometry.dispose();
        }
        
        // Create new geometry based on size
        let newGeometry;
        switch (colliderType) {
            case 'sphere':
                // For sphere, use the largest dimension as diameter
                const radius = Math.max(data.size.x, data.size.y, data.size.z) / 2;
                newGeometry = new this.THREE.SphereGeometry(radius, 16, 12);
                break;
            case 'ramp':
                newGeometry = this.createRampGeometry(data.size.x, data.size.y, data.size.z);
                break;
            case 'box':
            default:
                newGeometry = new this.THREE.BoxGeometry(data.size.x, data.size.y, data.size.z);
                break;
        }
        
        obj.geometry = newGeometry;
    }
    
    autoFitCollider(obj) {
        // Compute bounds from geometry in local space
        if (!obj.geometry) {
            // Re-use logic from initializeColliderData for models
            this.initializeColliderData(obj);
            this.updateColliderUI(obj);
            this.updateColliderMesh(obj);
            this.showToast('success', 'Collider auto-fitted to object bounds');
            return;
        }
        
        // Make sure bounding box is computed
        obj.geometry.computeBoundingBox();
        const localBbox = obj.geometry.boundingBox;
        
        if (!localBbox) {
            this.showToast('warning', 'Could not compute bounding box');
            return;
        }
        
        const localSize = new this.THREE.Vector3();
        const localCenter = new this.THREE.Vector3();
        localBbox.getSize(localSize);
        localBbox.getCenter(localCenter);
        
        if (!obj.userData.colliderData) {
            obj.userData.colliderData = { size: {}, offset: {} };
        }
        
        // Store LOCAL (unscaled) collider data
        obj.userData.colliderData.size = {
            x: Math.max(0.1, Math.abs(localSize.x)),
            y: Math.max(0.1, Math.abs(localSize.y)),
            z: Math.max(0.1, Math.abs(localSize.z))
        };
        
        obj.userData.colliderData.offset = {
            x: localCenter.x,
            y: localCenter.y,
            z: localCenter.z
        };
        
        // Update UI and mesh
        this.updateColliderUI(obj);
        this.updateColliderMesh(obj);
        
        this.showToast('success', 'Collider auto-fitted to object bounds');
    }
    
    toggleColliderEditMode() {
        if (!this.selectedObject || !this.selectedObject.userData.colliderMesh) {
            this.showToast('warning', 'Show collider first to edit it');
            return;
        }
        
        const colliderMesh = this.selectedObject.userData.colliderMesh;
        const btn = document.getElementById('btn-edit-collider');
        
        if (this.editingCollider) {
            // Exit collider edit mode
            this.editingCollider = false;
            this.transformControls.detach();
            
            // Save collider position/scale back to data
            const obj = this.selectedObject;
            if (obj.userData.colliderData) {
                // Update offset based on new position
                const localPos = obj.worldToLocal(colliderMesh.position.clone());
                obj.userData.colliderData.offset = {
                    x: localPos.x,
                    y: localPos.y,
                    z: localPos.z
                };
                
                // Update size based on new scale
                obj.userData.colliderData.size = {
                    x: colliderMesh.geometry.parameters.width * (colliderMesh.scale.x / obj.scale.x),
                    y: (colliderMesh.geometry.parameters.height || colliderMesh.geometry.parameters.radius * 2) * (colliderMesh.scale.y / obj.scale.y),
                    z: (colliderMesh.geometry.parameters.depth || colliderMesh.geometry.parameters.radius * 2) * (colliderMesh.scale.z / obj.scale.z)
                };
            }
            
            this.updateColliderUI(obj);
            btn?.classList.remove('active');
            this.showToast('info', 'Collider edit mode disabled');
        } else {
            // Enter collider edit mode
            this.editingCollider = true;
            this.transformControls.attach(colliderMesh);
            this.transformControls.setMode('translate');
            btn?.classList.add('active');
            this.showToast('info', 'Collider edit mode enabled - move or scale the green box');
        }
    }
    
    updateColliderPosition(obj) {
        // Update collider mesh position when object moves
        if (obj.userData.colliderMesh && obj.userData.colliderData) {
            const data = obj.userData.colliderData;
            
            // Transform local offset to world position
            const localPos = new this.THREE.Vector3(data.offset.x, data.offset.y, data.offset.z);
            const worldPos = obj.localToWorld(localPos.clone());
            
            obj.userData.colliderMesh.position.copy(worldPos);
            obj.userData.colliderMesh.rotation.copy(obj.rotation);
            obj.userData.colliderMesh.scale.copy(obj.scale);
        }
    }
    
    // ==================== OBJECT ACTIONS ====================
    
    duplicateSelected() {
        if (!this.selectedObject) return;
        
        const clone = this.selectedObject.clone();
        clone.position.x += 2;
        clone.userData = {
            ...this.selectedObject.userData,
            id: this.generateObjectId(),
            name: this.selectedObject.userData.name + ' (Copy)'
        };
        
        this.scene.add(clone);
        this.mapObjects.push(clone);
        this.selectObject(clone);
        this.updateHierarchy();
        this.pushUndoState('Duplicate object');
        
        this.showToast('success', 'Object duplicated');
    }
    
    deleteSelected() {
        if (!this.selectedObject) return;
        
        const obj = this.selectedObject;
        
        // Remove from scene
        this.scene.remove(obj);
        
        // Remove from arrays
        const index = this.mapObjects.indexOf(obj);
        if (index > -1) this.mapObjects.splice(index, 1);
        
        const helperIndex = this.helpers.indexOf(obj);
        if (helperIndex > -1) this.helpers.splice(helperIndex, 1);
        
        // Clean up spawn points / objectives
        if (obj.userData.type === 'spawn') {
            const team = obj.userData.team;
            this.mapData.spawnPoints[team] = this.mapData.spawnPoints[team].filter(
                s => s.id !== obj.userData.id
            );
        }
        
        if (obj.userData.objectiveType === 'flag') {
            this.mapData.flagPoints[obj.userData.team] = null;
        }
        
        if (obj.userData.objectiveType === 'koth') {
            this.mapData.kothZone = null;
        }
        
        if (obj.userData.objectiveType === 'bomb') {
            this.mapData.bombs = this.mapData.bombs.filter(
                b => b.id !== obj.userData.id
            );
        }
        
        // Dispose geometry and material
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
        
        this.deselectObject();
        this.updateHierarchy();
        this.pushUndoState('Delete object');
        
        this.showToast('info', 'Object deleted');
    }
    
    handleContextAction(action) {
        switch (action) {
            case 'duplicate':
                this.duplicateSelected();
                break;
            case 'copy':
                this.clipboard = this.selectedObject?.clone();
                this.showToast('info', 'Copied to clipboard');
                break;
            case 'paste':
                if (this.clipboard) {
                    const clone = this.clipboard.clone();
                    clone.position.x += 2;
                    clone.userData.id = this.generateObjectId();
                    this.scene.add(clone);
                    this.mapObjects.push(clone);
                    this.selectObject(clone);
                    this.updateHierarchy();
                    this.showToast('success', 'Pasted from clipboard');
                }
                break;
            case 'delete':
                this.deleteSelected();
                break;
        }
    }
    
    // ==================== KEYBOARD SHORTCUTS ====================
    
    onKeyDown(event) {
        // Don't handle shortcuts when typing in inputs
        if (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA') {
            return;
        }
        
        const key = event.key.toLowerCase();
        const ctrl = event.ctrlKey || event.metaKey;
        
        // File operations
        if (ctrl && key === 'n') {
            event.preventDefault();
            this.newMap();
        }
        if (ctrl && key === 'o') {
            event.preventDefault();
            this.openLoadModal();
        }
        if (ctrl && key === 's') {
            event.preventDefault();
            this.openSaveModal();
        }
        
        // Undo/Redo
        if (ctrl && key === 'z') {
            event.preventDefault();
            this.undo();
        }
        if (ctrl && key === 'y') {
            event.preventDefault();
            this.redo();
        }
        
        // Duplicate
        if (ctrl && key === 'd') {
            event.preventDefault();
            this.duplicateSelected();
        }
        
        // Delete
        if (key === 'delete' || key === 'backspace') {
            if (this.selectedObject) {
                event.preventDefault();
                this.deleteSelected();
            }
        }
        
        // Transform tools
        if (key === 'v') this.setTool('select');
        if (key === 'w') this.setTool('translate');
        if (key === 'e') this.setTool('rotate');
        if (key === 'r') this.setTool('scale');
        
        // Deselect
        if (key === 'escape') {
            this.deselectObject();
            document.querySelectorAll('.modal-overlay').forEach(m => m.classList.add('hidden'));
        }
        
        // Focus on selected
        if (key === 'f' && this.selectedObject) {
            this.orbitControls.target.copy(this.selectedObject.position);
        }
    }
    
    // ==================== UNDO/REDO ====================
    
    pushUndoState(description) {
        // Create a deep snapshot of current state
        const state = {
            description,
            objects: this.serializeAllObjects(),
            mapData: JSON.parse(JSON.stringify(this.mapData))
        };
        
        this.undoStack.push(state);
        if (this.undoStack.length > this.maxUndoSteps) {
            this.undoStack.shift();
        }
        
        // Clear redo stack when new action is taken
        this.redoStack = [];
        
        console.log(`Undo state pushed: ${description} (${this.undoStack.length} states)`);
    }
    
    undo() {
        if (this.undoStack.length === 0) {
            this.showToast('warning', 'Nothing to undo');
            return;
        }
        
        // Save current state to redo stack BEFORE restoring
        const currentState = {
            description: 'Current state',
            objects: this.serializeAllObjects(),
            mapData: JSON.parse(JSON.stringify(this.mapData))
        };
        this.redoStack.push(currentState);
        
        // Get the previous state
        const state = this.undoStack.pop();
        this.restoreState(state);
        
        this.showToast('info', `Undo: ${state.description}`);
    }
    
    redo() {
        if (this.redoStack.length === 0) {
            this.showToast('warning', 'Nothing to redo');
            return;
        }
        
        // Save current state to undo stack BEFORE restoring
        const currentState = {
            description: 'Redo point',
            objects: this.serializeAllObjects(),
            mapData: JSON.parse(JSON.stringify(this.mapData))
        };
        this.undoStack.push(currentState);
        
        const state = this.redoStack.pop();
        this.restoreState(state);
        
        this.showToast('info', 'Redo');
    }
    
    serializeAllObjects() {
        // Serialize both regular objects and helpers (spawns, objectives)
        const serialized = [];
        
        this.mapObjects.forEach(obj => {
            // Create a clean copy of userData without THREE.js object references
            const cleanUserData = { ...obj.userData };
            delete cleanUserData.colliderMesh;  // Remove runtime mesh reference
            delete cleanUserData.colliderHelper; // Remove legacy helper reference
            
            serialized.push({
                isHelper: this.helpers.includes(obj),
                userData: JSON.parse(JSON.stringify(cleanUserData)),
                position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
                rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
                scale: { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z },
                color: obj.material?.color?.getHex() || 0x666666,
                roughness: obj.material?.roughness || 0.7,
                metalness: obj.material?.metalness || 0
            });
        });
        
        return serialized;
    }
    
    restoreState(state) {
        // Clear current objects
        this.mapObjects.forEach(obj => {
            this.scene.remove(obj);
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) {
                if (Array.isArray(obj.material)) {
                    obj.material.forEach(m => m.dispose());
                } else {
                    obj.material.dispose();
                }
            }
        });
        this.mapObjects = [];
        this.helpers = [];
        this.transformControls.detach();
        this.selectedObject = null;
        
        // Restore map data
        this.mapData = JSON.parse(JSON.stringify(state.mapData));
        
        // Update UI elements
        const mapNameInput = document.getElementById('map-name');
        if (mapNameInput) mapNameInput.value = this.mapData.name;
        
        // Recreate all objects from serialized state
        for (const objData of state.objects) {
            this.recreateObject(objData);
        }
        
        // Update scene visuals
        this.scene.background.set(this.mapData.skyColor);
        if (this.ground) this.ground.material.color.set(this.mapData.groundColor);
        this.updateFog();
        
        this.deselectObject();
        this.updateHierarchy();
    }
    
    recreateObject(objData) {
        const userData = objData.userData;
        
        // Handle spawns
        if (userData.type === 'spawn') {
            const colors = {
                spies: 0x00d4ff,
                mercs: 0xff6644,
                random: 0x00ff88
            };
            
            const geometry = new this.THREE.CylinderGeometry(0.8, 0.8, 0.1, 32);
            const material = new this.THREE.MeshBasicMaterial({
                color: colors[userData.team],
                transparent: true,
                opacity: 0.7
            });
            
            const marker = new this.THREE.Mesh(geometry, material);
            marker.position.set(objData.position.x, objData.position.y, objData.position.z);
            
            // Add arrow indicator
            const arrowGeo = new this.THREE.ConeGeometry(0.3, 0.6, 8);
            const arrowMat = new this.THREE.MeshBasicMaterial({ color: colors[userData.team] });
            const arrow = new this.THREE.Mesh(arrowGeo, arrowMat);
            arrow.position.y = 1;
            marker.add(arrow);
            
            // Add vertical line
            const lineGeo = new this.THREE.CylinderGeometry(0.05, 0.05, 2, 8);
            const line = new this.THREE.Mesh(lineGeo, arrowMat);
            line.position.y = 0.5;
            marker.add(line);
            
            marker.userData = { ...userData };
            this.scene.add(marker);
            this.mapObjects.push(marker);
            this.helpers.push(marker);
            return;
        }
        
        // Handle objectives (flags, koth, bombs)
        if (userData.type === 'objective') {
            if (userData.objectiveType === 'flag') {
                const team = userData.team;
                const color = team === 'spies' ? 0x00d4ff : 0xff6644;
                
                const poleGeo = new this.THREE.CylinderGeometry(0.1, 0.1, 3, 8);
                const poleMat = new this.THREE.MeshStandardMaterial({ color: 0x888888 });
                const marker = new this.THREE.Mesh(poleGeo, poleMat);
                marker.position.set(objData.position.x, objData.position.y, objData.position.z);
                
                const flagGeo = new this.THREE.PlaneGeometry(1.5, 1);
                const flagMat = new this.THREE.MeshBasicMaterial({ color: color, side: this.THREE.DoubleSide });
                const flag = new this.THREE.Mesh(flagGeo, flagMat);
                flag.position.set(0.75, 0.8, 0);
                marker.add(flag);
                
                const baseGeo = new this.THREE.CylinderGeometry(1, 1.2, 0.3, 32);
                const baseMat = new this.THREE.MeshStandardMaterial({ color: color, transparent: true, opacity: 0.5 });
                const base = new this.THREE.Mesh(baseGeo, baseMat);
                base.position.y = -1.35;
                marker.add(base);
                
                marker.userData = { ...userData };
                this.scene.add(marker);
                this.mapObjects.push(marker);
                this.helpers.push(marker);
                return;
            }
            
            if (userData.objectiveType === 'koth') {
                const geometry = new this.THREE.CylinderGeometry(5, 5, 0.2, 32);
                const material = new this.THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0.4 });
                const marker = new this.THREE.Mesh(geometry, material);
                marker.position.set(objData.position.x, objData.position.y, objData.position.z);
                
                const crownGeo = new this.THREE.ConeGeometry(0.5, 1, 5);
                const crownMat = new this.THREE.MeshBasicMaterial({ color: 0xffaa00 });
                const crown = new this.THREE.Mesh(crownGeo, crownMat);
                crown.position.y = 2;
                marker.add(crown);
                
                marker.userData = { ...userData };
                this.scene.add(marker);
                this.mapObjects.push(marker);
                this.helpers.push(marker);
                return;
            }
            
            if (userData.objectiveType === 'bomb') {
                const geometry = new this.THREE.BoxGeometry(6, 0.2, 6);
                const material = new this.THREE.MeshBasicMaterial({ color: 0xff4466, transparent: true, opacity: 0.4 });
                const marker = new this.THREE.Mesh(geometry, material);
                marker.position.set(objData.position.x, objData.position.y, objData.position.z);
                
                const bombGeo = new this.THREE.SphereGeometry(0.4, 16, 16);
                const bombMat = new this.THREE.MeshStandardMaterial({ color: 0x333333 });
                const bomb = new this.THREE.Mesh(bombGeo, bombMat);
                bomb.position.y = 1;
                marker.add(bomb);
                
                marker.userData = { ...userData };
                this.scene.add(marker);
                this.mapObjects.push(marker);
                this.helpers.push(marker);
                return;
            }
        }
        
        // Handle primitives
        if (userData.type === 'primitive') {
            const material = new this.THREE.MeshStandardMaterial({
                color: objData.color || 0x666666,
                roughness: objData.roughness || 0.7,
                metalness: objData.metalness || 0
            });
            
            let geometry;
            switch (userData.shape) {
                case 'box':
                    geometry = new this.THREE.BoxGeometry(2, 2, 2);
                    break;
                case 'cylinder':
                    geometry = new this.THREE.CylinderGeometry(1, 1, 2, 32);
                    break;
                case 'sphere':
                    geometry = new this.THREE.SphereGeometry(1, 32, 32);
                    break;
                case 'plane':
                    geometry = new this.THREE.PlaneGeometry(4, 4);
                    break;
                case 'ramp':
                    geometry = this.createRampGeometry(4, 2, 4);
                    break;
                case 'wedge':
                    geometry = this.createWedgeGeometry(2, 2, 2);
                    break;
                case 'wall':
                    geometry = new this.THREE.BoxGeometry(6, 4, 0.5);
                    break;
                case 'pillar':
                    geometry = new this.THREE.CylinderGeometry(0.5, 0.5, 5, 16);
                    break;
                default:
                    geometry = new this.THREE.BoxGeometry(2, 2, 2);
            }
            
            const mesh = new this.THREE.Mesh(geometry, material);
            mesh.position.set(objData.position.x, objData.position.y, objData.position.z);
            mesh.rotation.set(objData.rotation.x, objData.rotation.y, objData.rotation.z);
            mesh.scale.set(objData.scale.x, objData.scale.y, objData.scale.z);
            mesh.castShadow = false; // Disabled for performance
            mesh.receiveShadow = false; // Disabled for performance
            mesh.userData = { ...userData };
            
            // Restore texture if it exists
            if (userData.hasCustomTexture && userData.textureData) {
                this.textureLoader.load(userData.textureData, (texture) => {
                    texture.wrapS = this.THREE.RepeatWrapping;
                    texture.wrapT = this.THREE.RepeatWrapping;
                    const repeatX = userData.textureRepeatX || 1;
                    const repeatY = userData.textureRepeatY || 1;
                    texture.repeat.set(repeatX, repeatY);
                    mesh.material.map = texture;
                    mesh.material.needsUpdate = true;
                });
            } else if (this.prototypeTexture) {
                // Apply prototype texture if no custom texture is present
                mesh.material.map = this.prototypeTexture.clone();
                mesh.material.map.needsUpdate = true;
            }
            
            this.scene.add(mesh);
            this.mapObjects.push(mesh);
        }
        
        // Handle collider-only objects
        if (userData.type === 'collider') {
            const colliderShape = userData.colliderShape || userData.colliderType || 'box';
            let geometry;
            
            switch (colliderShape) {
                case 'sphere':
                    geometry = new this.THREE.SphereGeometry(1, 16, 12);
                    break;
                case 'ramp':
                    geometry = this.createRampGeometry(4, 2, 4);
                    break;
                case 'box':
                default:
                    geometry = new this.THREE.BoxGeometry(2, 2, 2);
                    break;
            }
            
            // Wireframe material for visibility in editor
            const material = new this.THREE.MeshBasicMaterial({
                color: 0x00ff88,
                wireframe: true,
                transparent: true,
                opacity: 0.6
            });
            
            const mesh = new this.THREE.Mesh(geometry, material);
            mesh.position.set(objData.position.x, objData.position.y, objData.position.z);
            mesh.rotation.set(objData.rotation.x, objData.rotation.y, objData.rotation.z);
            mesh.scale.set(objData.scale.x, objData.scale.y, objData.scale.z);
            mesh.userData = { ...userData };
            
            // Restore collider data if present
            if (objData.colliderData) {
                mesh.userData.colliderData = { ...objData.colliderData };
            }
            
            this.scene.add(mesh);
            this.mapObjects.push(mesh);
        }
        
        // Handle models
        if (userData.type === 'model') {
            this.addModel(userData.modelName).then(() => {
                const model = this.mapObjects[this.mapObjects.length - 1];
                if (model && model.userData.type === 'model') {
                    model.position.set(objData.position.x, objData.position.y, objData.position.z);
                    model.rotation.set(objData.rotation.x, objData.rotation.y, objData.rotation.z);
                    model.scale.set(objData.scale.x, objData.scale.y, objData.scale.z);
                    model.userData = { ...userData };
                    
                    // Restore collider data if present
                    if (objData.colliderData) {
                        model.userData.colliderData = { ...objData.colliderData };
                    }
                    this.updateHierarchy();
                }
            });
        }
    }
    
    // ==================== HIERARCHY ====================
    
    updateHierarchy() {
        const list = document.getElementById('hierarchy-list');
        if (!list) return;
        
        list.innerHTML = '';
        
        this.mapObjects.forEach(obj => {
            const li = document.createElement('li');
            li.textContent = obj.userData.name || 'Unnamed';
            li.dataset.id = obj.userData.id;
            
            if (this.selectedObject === obj) {
                li.classList.add('selected');
            }
            
            li.addEventListener('click', () => {
                this.selectObject(obj);
            });
            
            list.appendChild(li);
        });
        
        // Update object count
        const objCount = document.getElementById('object-count');
        if (objCount) objCount.textContent = `Objects: ${this.mapObjects.length}`;
    }
    
    // ==================== MAP OPERATIONS ====================
    
    newMap() {
        if (!confirm('Create a new map? All unsaved changes will be lost.')) return;
        
        // Clear scene
        this.mapObjects.forEach(obj => {
            this.scene.remove(obj);
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) obj.material.dispose();
        });
        this.mapObjects = [];
        this.helpers = [];
        
        // Reset map data
        this.mapData = {
            id: '',
            name: 'Untitled Map',
            description: '',
            size: 'medium',
            skyColor: 0x87CEEB,
            groundColor: 0x8b9467,
            fogEnabled: false,
            fogColor: 0x666666,
            fogDensity: 0.01,
            objects: [],
            spawnPoints: { spies: [], mercs: [], random: [] },
            flagPoints: { spies: null, mercs: null },
            kothZone: null,
            bombs: [],
            thumbnail: null
        };
        
        // Update UI
        const mapName = document.getElementById('map-name');
        const skyColor = document.getElementById('sky-color');
        const groundColor = document.getElementById('ground-color');
        const mapSize = document.getElementById('map-size');
        
        if (mapName) mapName.value = this.mapData.name;
        if (skyColor) skyColor.value = '#87CEEB';
        if (groundColor) groundColor.value = '#8b9467';
        if (mapSize) mapSize.value = 'medium';
        
        this.scene.background.set(0x87CEEB);
        this.ground.material.color.set(0x8b9467);
        this.updateGroundAndGrid();
        
        this.deselectObject();
        this.updateHierarchy();
        this.undoStack = [];
        this.redoStack = [];
        
        this.showToast('success', 'New map created');
    }
    
    openSaveModal() {
        const modal = document.getElementById('save-modal');
        const saveMapName = document.getElementById('save-map-name');
        const saveDescription = document.getElementById('save-description');
        const saveMapId = document.getElementById('save-map-id');
        
        if (modal) modal.classList.remove('hidden');
        if (saveMapName) saveMapName.value = this.mapData.name;
        if (saveDescription) saveDescription.value = this.mapData.description || '';
        if (saveMapId) saveMapId.value = this.mapData.id || this.generateMapId(this.mapData.name);
        
        // Capture initial thumbnail
        this.captureThumbnail();
    }
    
    captureThumbnail() {
        // Position camera for good thumbnail
        const savedPos = this.camera.position.clone();
        const savedTarget = this.orbitControls.target.clone();
        
        this.camera.position.set(40, 30, 40);
        this.camera.lookAt(0, 0, 0);
        
        // Hide grid and helpers
        this.gridHelper.visible = false;
        this.transformControls.visible = false;
        
        // Render
        this.renderer.render(this.scene, this.camera);
        
        // Capture
        const dataUrl = this.renderer.domElement.toDataURL('image/jpeg', 0.8);
        this.mapData.thumbnail = dataUrl;
        
        // Show in preview
        const preview = document.getElementById('thumbnail-preview');
        if (preview) preview.src = dataUrl;
        
        // Restore
        this.camera.position.copy(savedPos);
        this.orbitControls.target.copy(savedTarget);
        this.gridHelper.visible = this.gridVisible;
        this.transformControls.visible = true;
        
        this.showToast('info', 'Thumbnail captured');
    }
    
    async saveMap() {
        // Update map data from form
        const saveMapName = document.getElementById('save-map-name');
        const saveDescription = document.getElementById('save-description');
        const saveMapId = document.getElementById('save-map-id');
        
        this.mapData.name = saveMapName?.value || 'Untitled Map';
        this.mapData.description = saveDescription?.value || '';
        
        // Ensure we have an ID
        if (!this.mapData.id || this.mapData.id === '') {
            this.mapData.id = saveMapId?.value || this.generateMapId(this.mapData.name);
        }
        
        // Prepare full map data (serializes objects and helpers)
        this.prepareMapDataForSave();
        
        try {
            // Save to server
            const response = await fetch('/api/maps', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(this.mapData)
            });
            
            if (response.ok) {
                document.getElementById('save-modal')?.classList.add('hidden');
                this.showToast('success', `Map "${this.mapData.name}" saved successfully!`);
                
                // Update UI
                const mapName = document.getElementById('map-name');
                if (mapName) mapName.value = this.mapData.name;
            } else {
                throw new Error('Failed to save to server');
            }
        } catch (error) {
            console.error('Save error:', error);
            // Save locally as fallback
            localStorage.setItem(`map_${this.mapData.id}`, JSON.stringify(this.mapData));
            document.getElementById('save-modal')?.classList.add('hidden');
            this.showToast('warning', 'Saved locally (server unavailable)');
        }
    }
    
    openLoadModal() {
        const modal = document.getElementById('load-modal');
        if (modal) modal.classList.remove('hidden');
        this.loadMapList();
    }
    
    async loadMapList() {
        const container = document.getElementById('map-list');
        if (!container) return;
        
        container.innerHTML = '<div class="loading-spinner"></div>';
        
        const maps = [];
        
        // 1. Try to load from server
        try {
            const response = await fetch('/api/maps');
            if (response.ok) {
                const serverMaps = await response.json();
                maps.push(...serverMaps);
            }
        } catch (error) {
            console.log('Server unavailable for map listing');
        }
        
        // 2. Load from local storage and merge (avoid duplicates by ID)
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key.startsWith('map_')) {
                try {
                    const mapData = JSON.parse(localStorage.getItem(key));
                    if (mapData && mapData.id) {
                        // Check if we already have this map from the server
                        const exists = maps.some(m => m.id === mapData.id);
                        if (!exists) {
                            maps.push(mapData);
                        }
                    }
                } catch (e) {
                    console.error('Error parsing local map:', e);
                }
            }
        }
        
        // 3. Mark specific maps as "System/Default" maps
        const systemMapIds = ['training_grounds'];
        maps.forEach(map => {
            if (systemMapIds.includes(map.id)) {
                map.isSystem = true;
                map.thumbnail = map.thumbnail || '🎓';
            }
        });

        // 4. Add placeholders for hardcoded procedural maps (for future support)
        const procedural = [
            { id: 'warehouse', name: 'Industrial Warehouse', thumbnail: '🏭', builtin: true, isProcedural: true },
            { id: 'desert_outpost', name: 'Desert Outpost', thumbnail: '🏜️', builtin: true, isProcedural: true },
            { id: 'cyber_city', name: 'Neon District', thumbnail: '🌃', builtin: true, isProcedural: true }
        ];
        
        procedural.forEach(p => {
            if (!maps.some(m => m.id === p.id)) {
                maps.push(p);
            }
        });
        
        // Sort: System/Built-in first, then by date if available
        maps.sort((a, b) => {
            if ((a.isSystem || a.builtin) && !(b.isSystem || b.builtin)) return -1;
            if (!(a.isSystem || a.builtin) && (b.isSystem || b.builtin)) return 1;
            return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
        });
        
        this.renderMapList(maps);
    }

    renderMapList(maps) {
        const container = document.getElementById('map-list');
        if (!container) return;
        
        container.innerHTML = '';
        
        if (maps.length === 0) {
            container.innerHTML = '<p style="color: var(--text-muted); text-align: center;">No saved maps found</p>';
            return;
        }
        
        maps.forEach(map => {
            const card = document.createElement('div');
            card.className = `map-card ${map.isSystem ? 'system-map' : ''} ${map.isProcedural ? 'procedural-map' : ''}`;
            
            const isLoadable = !map.isProcedural;
            
            card.innerHTML = `
                <div class="map-card-thumbnail">
                    ${map.thumbnail?.startsWith('data:') 
                        ? `<img src="${map.thumbnail}" alt="${map.name}">` 
                        : map.thumbnail || '🗺️'}
                </div>
                <div class="map-card-info">
                    <div class="map-card-name">${map.name}</div>
                    <div class="map-card-meta">${map.isSystem ? 'System' : (map.builtin ? 'Built-in' : 'Custom')}</div>
                </div>
            `;
            
            card.addEventListener('click', () => {
                if (!isLoadable) {
                    this.showToast('info', 'Procedural built-in maps cannot be edited in the visual editor yet');
                } else {
                    this.loadMap(map);
                    document.getElementById('load-modal')?.classList.add('hidden');
                }
            });
            
            container.appendChild(card);
        });
    }
    
    async loadMap(mapData) {
        // If mapData only contains summary (from server list), fetch full data
        if (mapData.id && !mapData.objects && !mapData.builtin) {
            try {
                const response = await fetch(`/api/maps/${mapData.id}`);
                if (response.ok) {
                    mapData = await response.json();
                } else {
                    this.showToast('error', 'Failed to fetch map data from server');
                    return;
                }
            } catch (error) {
                console.error('Fetch map error:', error);
                this.showToast('error', 'Connection error while fetching map');
                return;
            }
        }

        // Clear current
        this.mapObjects.forEach(obj => {
            this.scene.remove(obj);
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) {
                if (Array.isArray(obj.material)) {
                    obj.material.forEach(m => m.dispose());
                } else {
                    obj.material.dispose();
                }
            }
        });
        this.mapObjects = [];
        this.helpers = [];
        this.transformControls.detach();
        this.selectedObject = null;
        
        // Load map data
        this.mapData = JSON.parse(JSON.stringify(mapData));
        
        // Update UI
        const mapName = document.getElementById('map-name');
        const skyColor = document.getElementById('sky-color');
        const groundColor = document.getElementById('ground-color');
        const mapSize = document.getElementById('map-size');
        const fogEnabled = document.getElementById('fog-enabled');
        const fogColor = document.getElementById('fog-color');
        const fogDensity = document.getElementById('fog-density');
        
        if (mapName) mapName.value = this.mapData.name || 'Untitled Map';
        
        // Handle color conversion (hex numbers to CSS strings)
        const toHexStr = (c) => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c;
        
        if (skyColor) skyColor.value = toHexStr(this.mapData.skyColor || 0x87CEEB);
        if (groundColor) groundColor.value = toHexStr(this.mapData.groundColor || 0x8b9467);
        if (mapSize) mapSize.value = this.mapData.size || 'medium';
        if (fogEnabled) fogEnabled.checked = this.mapData.fogEnabled || false;
        if (fogColor) fogColor.value = toHexStr(this.mapData.fogColor || 0x666666);
        if (fogDensity) fogDensity.value = this.mapData.fogDensity || 0.01;
        
        // Update scene
        this.scene.background.set(this.mapData.skyColor || 0x87CEEB);
        if (this.ground) this.ground.material.color.set(this.mapData.groundColor || 0x8b9467);
        this.updateGroundAndGrid();
        this.updateFog();
        
        // Recreate objects using recreateObject logic
        
        // 1. Regular objects (primitives, models, colliders)
        if (this.mapData.objects) {
            for (const objData of this.mapData.objects) {
                this.recreateObject(objData);
            }
        }
        
        // 2. Spawn points
        if (this.mapData.spawnPoints) {
        for (const team of ['spies', 'mercs', 'random']) {
                if (this.mapData.spawnPoints[team]) {
                    for (const spawn of this.mapData.spawnPoints[team]) {
                        this.recreateObject({
                            userData: { type: 'spawn', team: team, id: spawn.id, name: `${team.charAt(0).toUpperCase() + team.slice(1)} Spawn` },
                            position: { x: spawn.x, y: 0.05, z: spawn.z },
                            rotation: { x: 0, y: 0, z: 0 },
                            scale: { x: 1, y: 1, z: 1 }
                        });
                    }
                }
            }
        }
        
        // 3. Objectives
        if (this.mapData.flagPoints) {
            if (this.mapData.flagPoints.spies) {
                this.recreateObject({
                    userData: { type: 'objective', objectiveType: 'flag', team: 'spies', name: 'Spy Flag' },
                    position: { x: this.mapData.flagPoints.spies.x, y: 1.5, z: this.mapData.flagPoints.spies.z },
                    rotation: { x: 0, y: 0, z: 0 },
                    scale: { x: 1, y: 1, z: 1 }
                });
            }
            if (this.mapData.flagPoints.mercs) {
                this.recreateObject({
                    userData: { type: 'objective', objectiveType: 'flag', team: 'mercs', name: 'Merc Flag' },
                    position: { x: this.mapData.flagPoints.mercs.x, y: 1.5, z: this.mapData.flagPoints.mercs.z },
                    rotation: { x: 0, y: 0, z: 0 },
                    scale: { x: 1, y: 1, z: 1 }
                });
            }
        }
        
        if (this.mapData.kothZone) {
            this.recreateObject({
                userData: { type: 'objective', objectiveType: 'koth', radius: this.mapData.kothZone.radius || 5, name: 'KOTH Zone' },
                position: { x: this.mapData.kothZone.x, y: 0.1, z: this.mapData.kothZone.z },
                rotation: { x: 0, y: 0, z: 0 },
                scale: { x: 1, y: 1, z: 1 }
            });
        }
        
        if (this.mapData.bombs) {
            for (const bomb of this.mapData.bombs) {
                this.recreateObject({
                    userData: { type: 'objective', objectiveType: 'bomb', id: bomb.id, name: bomb.name || 'Bomb Site' },
                    position: { x: bomb.position.x, y: 0.1, z: bomb.position.z },
                    rotation: { x: 0, y: 0, z: 0 },
                    scale: { x: 1, y: 1, z: 1 }
                });
            }
        }
        
        this.deselectObject();
        this.updateHierarchy();
        this.undoStack = [];
        this.redoStack = [];
        
        this.showToast('success', `Loaded map: ${this.mapData.name}`);
    }
    
    openExportModal() {
        const modal = document.getElementById('export-modal');
        if (modal) modal.classList.remove('hidden');
        
        // Pre-fill export info
        const exportMapName = document.getElementById('export-map-name');
        if (exportMapName) exportMapName.value = this.mapData.name || 'Untitled Map';
    }
    
    async exportMap() {
        // Prepare full map data
        this.prepareMapDataForSave();
        
        // Capture fresh thumbnail
        this.captureThumbnail();
        
        const exportData = JSON.parse(JSON.stringify(this.mapData));
        
        // Check if user wants to include thumbnail
        const exportThumbnail = document.getElementById('export-thumbnail');
        if (exportThumbnail && !exportThumbnail.checked) {
            delete exportData.thumbnail;
        }
        
        // Check if user wants to add to game rotation
        const addToRotation = document.getElementById('export-add-rotation');
        
        if (addToRotation?.checked) {
            // Save to server first to add to map rotation
            try {
                const response = await fetch('/api/maps', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(this.mapData)
                });
                
                if (response.ok) {
                    this.showToast('success', `Map "${this.mapData.name}" added to game rotation!`);
                } else {
                    throw new Error('Server error');
                }
            } catch (error) {
                console.error('Failed to add to rotation:', error);
                this.showToast('warning', 'Could not add to rotation (server unavailable)');
            }
        }
        
        // Download as JSON file
        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${this.mapData.id || 'map'}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        document.getElementById('export-modal')?.classList.add('hidden');
        this.showToast('success', 'Map exported!');
    }
    
    prepareMapDataForSave() {
        // Generate ID if not set
        if (!this.mapData.id) {
            this.mapData.id = this.generateMapId(this.mapData.name || 'untitled');
        }
        
        // Serialize all objects (including collider-only objects)
        this.mapData.objects = this.mapObjects
            .filter(obj => obj.userData.type === 'primitive' || obj.userData.type === 'model' || obj.userData.type === 'collider')
            .map(obj => {
                // Clean copy of userData without THREE.js references
                const cleanUserData = { ...obj.userData };
                delete cleanUserData.colliderMesh;
                delete cleanUserData.colliderHelper;
                
                const objData = {
                    userData: cleanUserData,
                    position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
                    rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
                    scale: { x: obj.scale.x, y: obj.scale.y, z: obj.scale.z },
                    // Include collider data if present
                    colliderData: obj.userData.colliderData ? { ...obj.userData.colliderData } : null
                };
                
                // Only include material properties for non-collider objects
                if (obj.userData.type !== 'collider') {
                    objData.color = obj.material?.color?.getHex() || 0x666666;
                    objData.roughness = obj.material?.roughness || 0.7;
                    objData.metalness = obj.material?.metalness || 0;
                }
                
                return objData;
            });
        
        // Reset spawn points arrays and rebuild from helpers
        this.mapData.spawnPoints = { spies: [], mercs: [], random: [] };
        this.mapData.flagPoints = { spies: null, mercs: null };
        this.mapData.kothZone = null;
        this.mapData.bombs = [];
        
        // Update spawn point and objective positions from helpers
        this.helpers.forEach(helper => {
            if (helper.userData.type === 'spawn') {
                const team = helper.userData.team;
                this.mapData.spawnPoints[team].push({
                    id: helper.userData.id,
                    x: helper.position.x,
                    y: 1,
                    z: helper.position.z
                });
            }
            if (helper.userData.objectiveType === 'flag') {
                this.mapData.flagPoints[helper.userData.team] = {
                    x: helper.position.x,
                    y: 1,
                    z: helper.position.z
                };
            }
            if (helper.userData.objectiveType === 'koth') {
                this.mapData.kothZone = {
                    x: helper.position.x,
                    y: 0,
                    z: helper.position.z,
                    radius: helper.userData.radius || 5
                };
            }
            if (helper.userData.objectiveType === 'bomb') {
                this.mapData.bombs.push({
                    id: helper.userData.id || `bomb_${this.mapData.bombs.length}`,
                    name: helper.userData.name || `BOMB ${String.fromCharCode(65 + this.mapData.bombs.length)}`,
                    position: {
                        x: helper.position.x,
                        y: 1,
                        z: helper.position.z
                    }
                });
            }
        });
    }
    
    importMap(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const mapData = JSON.parse(e.target.result);
                this.loadMap(mapData);
                document.getElementById('load-modal')?.classList.add('hidden');
            } catch (error) {
                this.showToast('error', 'Invalid map file');
            }
        };
        reader.readAsText(file);
    }
    
    async testMap() {
        // Prepare the map data for testing
        this.prepareMapDataForSave();
        this.captureThumbnail();
        
        // Validate map has required spawn points
        const hasSpies = this.mapData.spawnPoints.spies.length > 0;
        const hasMercs = this.mapData.spawnPoints.mercs.length > 0;
        const hasRandom = this.mapData.spawnPoints.random.length > 0;
        
        if (!hasSpies && !hasMercs && !hasRandom) {
            this.showToast('error', 'Please add at least one spawn point before testing!');
            return;
        }
        
        // Save to localStorage for the game to pick up
        const testMapData = JSON.parse(JSON.stringify(this.mapData));
        testMapData.isTestMap = true;
        testMapData.testTimestamp = Date.now();
        
        localStorage.setItem('editorTestMap', JSON.stringify(testMapData));
        
        // Open game with test mode parameter
        window.open('/?editorTest=true', '_blank');
        this.showToast('info', 'Testing map in new tab...');
    }
    
    // ==================== HELPERS ====================
    
    generateObjectId() {
        return `obj_${Date.now()}_${this.objectIdCounter++}`;
    }
    
    generateMapId(name) {
        return name.toLowerCase()
            .replace(/[^a-z0-9]+/g, '_')
            .replace(/^_|_$/g, '')
            .substring(0, 30);
    }
    
    updateGroundAndGrid() {
        const size = this.getMapSize();
        
        // Update ground
        if (this.ground) {
            this.ground.geometry.dispose();
            this.ground.geometry = new this.THREE.PlaneGeometry(size, size);
        }
        
        // Update grid
        if (this.gridHelper) {
            this.scene.remove(this.gridHelper);
        }
        if (this.smallGrid) {
            this.scene.remove(this.smallGrid);
        }
        
        this.gridHelper = new this.THREE.GridHelper(size, size / this.gridSize, 0x6688aa, 0x445566);
        this.gridHelper.position.y = 0.01;
        this.gridHelper.visible = this.gridVisible;
        this.scene.add(this.gridHelper);
        
        this.smallGrid = new this.THREE.GridHelper(size, size / this.gridSize * 4, 0x334455, 0x223344);
        this.smallGrid.position.y = 0.005;
        this.smallGrid.visible = this.gridVisible;
        this.scene.add(this.smallGrid);
    }
    
    updateFog() {
        if (this.mapData.fogEnabled) {
            this.scene.fog = new this.THREE.FogExp2(this.mapData.fogColor, this.mapData.fogDensity);
        } else {
            this.scene.fog = null;
        }
    }
    
    uploadModel(file) {
        const url = URL.createObjectURL(file);
        this.gltfLoader.load(url, (gltf) => {
            const model = gltf.scene;
            model.position.y = 0;
            
            model.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = false; // Disabled for performance
                    child.receiveShadow = false; // Disabled for performance
                }
            });
            
            const modelName = file.name.replace(/\.(glb|gltf)$/i, '');
            model.userData = {
                id: this.generateObjectId(),
                name: modelName,
                type: 'model',
                modelName: modelName,
                hasCollider: true,
                colliderType: 'box'
            };
            
            this.scene.add(model);
            this.mapObjects.push(model);
            this.selectObject(model);
            this.updateHierarchy();
            this.pushUndoState('Upload model');
            
            URL.revokeObjectURL(url);
            this.showToast('success', `Uploaded model: ${modelName}`);
        });
    }
    
    uploadTexture(file) {
        if (!this.selectedObject || !this.selectedObject.material) {
            this.showToast('error', 'Select a primitive to apply texture');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const base64 = e.target.result;
            this.textureLoader.load(base64, (texture) => {
                texture.wrapS = this.THREE.RepeatWrapping;
                texture.wrapT = this.THREE.RepeatWrapping;
                
                // Check if there's already a repeat value in userData
                const repeatX = this.selectedObject.userData.textureRepeatX || 1;
                const repeatY = this.selectedObject.userData.textureRepeatY || 1;
                texture.repeat.set(repeatX, repeatY);

                this.selectedObject.material.map = texture;
                this.selectedObject.material.needsUpdate = true;
                
                // Store base64 data for saving
                this.selectedObject.userData.textureData = base64;
                this.selectedObject.userData.hasCustomTexture = true;
                this.selectedObject.userData.textureRepeatX = repeatX;
                this.selectedObject.userData.textureRepeatY = repeatY;
                
                this.updatePropertiesPanel();
                this.pushUndoState('Apply texture');
                this.showToast('success', `Applied texture: ${file.name}`);
            });
        };
        reader.readAsDataURL(file);
    }

    clearTexture() {
        if (this.selectedObject && this.selectedObject.material) {
            this.selectedObject.material.map = null;
            this.selectedObject.material.needsUpdate = true;
            this.selectedObject.userData.hasCustomTexture = false;
            delete this.selectedObject.userData.textureData;
            delete this.selectedObject.userData.textureRepeatX;
            delete this.selectedObject.userData.textureRepeatY;
            
            this.updatePropertiesPanel();
            this.pushUndoState('Clear texture');
            this.showToast('info', 'Texture cleared');
        }
    }
    
    showToast(type, message) {
        const container = document.getElementById('toast-container');
        if (!container) return;
        
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        
        const icons = {
            success: '✓',
            error: '✕',
            warning: '⚠',
            info: 'ℹ'
        };
        
        toast.innerHTML = `
            <span class="toast-icon">${icons[type] || 'ℹ'}</span>
            <span class="toast-message">${message}</span>
        `;
        
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.classList.add('removing');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
    
    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    
    // ==================== ANIMATION LOOP ====================
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        // Update controls
        this.orbitControls.update();
        
        // Update FPS counter
        this.frameCount++;
        const now = performance.now();
        if (now - this.lastFpsUpdate >= 1000) {
            const fpsEl = document.getElementById('fps-counter');
            if (fpsEl) fpsEl.textContent = `FPS: ${this.frameCount}`;
            this.frameCount = 0;
            this.lastFpsUpdate = now;
        }
        
        // Update camera position display
        const pos = this.camera.position;
        const camPosEl = document.getElementById('camera-pos');
        if (camPosEl) {
            camPosEl.textContent = `Camera: ${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}, ${pos.z.toFixed(1)}`;
        }
        
        // Render
        this.renderer.render(this.scene, this.camera);
    }
}

// Wait for THREE.js to load before initializing
function initWhenReady() {
    if (window.THREE) {
        console.log('THREE.js detected, initializing MapEditor');
        window.editor = new MapEditor();
    } else {
        console.log('Waiting for THREE.js...');
        setTimeout(initWhenReady, 100);
    }
}

// Initialize editor when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initWhenReady);
} else {
    initWhenReady();
}
