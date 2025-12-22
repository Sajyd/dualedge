// SPYVMERC - Map System
// Handles map definitions, spawn points, and arena generation
// Supports built-in maps and custom maps from the Map Editor

class MapSystem {
    constructor(game) {
        this.game = game;
        this.THREE = window.THREE;
        this.currentMap = null;
        this.mapObjects = []; // Store map-specific objects for cleanup
        this.customMaps = new Map(); // Cache for custom maps
        this.allMapsCache = null; // Cache all maps list
        this.allMapsData = new Map(); // Cache full map data
        this.textureLoader = new this.THREE.TextureLoader();
        this.prototypeTexture = null;
        
        // Load prototype texture
        this.textureLoader.load('img/basetexture.png', (texture) => {
            texture.wrapS = this.THREE.RepeatWrapping;
            texture.wrapT = this.THREE.RepeatWrapping;
            this.prototypeTexture = texture;
        });
    }

    // ==================== BUILT-IN MAP DEFINITIONS ====================
    // These are fallback maps if the server is unavailable
    
    static getBuiltInMaps() {
        return {
            warehouse: {
                id: 'warehouse',
                name: 'Industrial Warehouse',
                description: 'Multi-floor industrial complex with catwalks and obstacles',
                thumbnail: '🏭',
                size: 'medium',
                isBuiltIn: true,
                spawnPoints: {
                    spies: [
                        { x: -8, y: 1, z: 26 },
                        { x: 0, y: 1, z: 26 },
                        { x: 8, y: 1, z: 26 },
                        { x: -4, y: 1, z: 28 }
                    ],
                    mercs: [
                        { x: -8, y: 1, z: -26 },
                        { x: 0, y: 1, z: -26 },
                        { x: 8, y: 1, z: -26 },
                        { x: 4, y: 1, z: -28 }
                    ]
                },
                randomSpawns: [
                    { x: 15, y: 1, z: 15 },
                    { x: -15, y: 1, z: -15 },
                    { x: 15, y: 1, z: -15 },
                    { x: -15, y: 1, z: 15 },
                    { x: 25, y: 1, z: 0 },
                    { x: -25, y: 1, z: 0 },
                    { x: 0, y: 1, z: 25 },
                    { x: 0, y: 1, z: -25 },
                    { x: 35, y: 5, z: 35 },
                    { x: -35, y: 5, z: -35 },
                    { x: 0, y: 4, z: 5 },
                    { x: -35, y: 7, z: 35 },
                    { x: 35, y: 7, z: -35 }
                ],
                flagPoints: {
                    spies: { x: 0, y: 1, z: 35 },
                    mercs: { x: 0, y: 1, z: -35 }
                },
                bombs: [
                    { id: 'bomb_A', name: 'BOMB A', position: { x: -30, y: 1, z: -20 } },
                    { id: 'bomb_B', name: 'BOMB B', position: { x: 0, y: 6.5, z: 5 } },
                    { id: 'bomb_C', name: 'BOMB C', position: { x: -25, y: 10.5, z: -15 } }
                ],
                skyColor: 0x87CEEB,
                groundColor: 0x8b9467,
                fogColor: 0x666666,
                fogDensity: 0.01
            },
            
            desert_outpost: {
                id: 'desert_outpost',
                name: 'Desert Outpost',
                description: 'Abandoned military outpost in a scorching desert',
                thumbnail: '🏜️',
                size: 'large',
                isBuiltIn: true,
                spawnPoints: {
                    spies: [
                        { x: -35, y: 1, z: 35 },
                        { x: -30, y: 1, z: 38 },
                        { x: -40, y: 1, z: 32 },
                        { x: -32, y: 1, z: 40 }
                    ],
                    mercs: [
                        { x: 35, y: 1, z: -35 },
                        { x: 30, y: 1, z: -38 },
                        { x: 40, y: 1, z: -32 },
                        { x: 32, y: 1, z: -40 }
                    ]
                },
                randomSpawns: [
                    { x: 0, y: 1, z: 0 },
                    { x: 20, y: 1, z: 20 },
                    { x: -20, y: 1, z: -20 },
                    { x: 20, y: 1, z: -20 },
                    { x: -20, y: 1, z: 20 },
                    { x: 0, y: 4, z: 15 },
                    { x: 0, y: 4, z: -15 },
                    { x: 25, y: 1, z: 0 },
                    { x: -25, y: 1, z: 0 },
                    { x: 10, y: 6, z: 0 },
                    { x: -10, y: 6, z: 0 }
                ],
                flagPoints: {
                    spies: { x: -38, y: 1, z: 38 },
                    mercs: { x: 38, y: 1, z: -38 }
                },
                bombs: [
                    { id: 'bomb_A', name: 'BOMB A', position: { x: 0, y: 1, z: 0 } },
                    { id: 'bomb_B', name: 'BOMB B', position: { x: -20, y: 4, z: 15 } },
                    { id: 'bomb_C', name: 'BOMB C', position: { x: 20, y: 1, z: -15 } }
                ],
                skyColor: 0xE8C39E,
                groundColor: 0xD4A574,
                fogColor: 0xD4A574,
                fogDensity: 0.008
            },
            
            cyber_city: {
                id: 'cyber_city',
                name: 'Neon District',
                description: 'Futuristic urban cityscape with neon lights',
                thumbnail: '🌃',
                size: 'medium',
                isBuiltIn: true,
                spawnPoints: {
                    spies: [
                        { x: -40, y: 1, z: 0 },
                        { x: -38, y: 1, z: 5 },
                        { x: -38, y: 1, z: -5 },
                        { x: -42, y: 1, z: 0 }
                    ],
                    mercs: [
                        { x: 40, y: 1, z: 0 },
                        { x: 38, y: 1, z: 5 },
                        { x: 38, y: 1, z: -5 },
                        { x: 42, y: 1, z: 0 }
                    ]
                },
                randomSpawns: [
                    { x: 0, y: 1, z: 0 },
                    { x: 15, y: 1, z: 15 },
                    { x: -15, y: 1, z: -15 },
                    { x: 15, y: 1, z: -15 },
                    { x: -15, y: 1, z: 15 },
                    { x: 0, y: 8, z: 20 },
                    { x: 0, y: 8, z: -20 },
                    { x: 20, y: 5, z: 0 },
                    { x: -20, y: 5, z: 0 },
                    { x: 0, y: 12, z: 0 }
                ],
                flagPoints: {
                    spies: { x: -42, y: 1, z: 0 },
                    mercs: { x: 42, y: 1, z: 0 }
                },
                bombs: [
                    { id: 'bomb_A', name: 'BOMB A', position: { x: -15, y: 1, z: 0 } },
                    { id: 'bomb_B', name: 'BOMB B', position: { x: 0, y: 8, z: 0 } },
                    { id: 'bomb_C', name: 'BOMB C', position: { x: 15, y: 1, z: 0 } }
                ],
                skyColor: 0x0a0a1a,
                groundColor: 0x1a1a2e,
                fogColor: 0x0a0a1a,
                fogDensity: 0.015
            }
        };
    }
    
    // Legacy compatibility
    static getMaps() {
        return MapSystem.getBuiltInMaps();
    }
    
    /**
     * Fetch all available maps (built-in + custom) from server
     * @returns {Promise<Array>} Array of map info objects
     */
    static async fetchAllMaps() {
        const builtInMaps = Object.values(MapSystem.getBuiltInMaps()).map(m => ({
            id: m.id,
            name: m.name,
            description: m.description,
            thumbnail: m.thumbnail,
            size: m.size,
            isBuiltIn: true
        }));
        
        try {
            const response = await fetch('/api/maps');
            if (response.ok) {
                const customMaps = await response.json();
                // Mark custom maps and merge
                const allMaps = [
                    ...builtInMaps,
                    ...customMaps.map(m => ({ ...m, isBuiltIn: false }))
                ];
                console.log(`🗺️ Loaded ${builtInMaps.length} built-in + ${customMaps.length} custom maps`);
                return allMaps;
            }
        } catch (err) {
            console.warn('Could not fetch custom maps from server:', err);
        }
        
        return builtInMaps;
    }
    
    /**
     * Get list of all maps for UI display
     */
    static async getMapList() {
        return await MapSystem.fetchAllMaps();
    }
    
    /**
     * Get a specific map by ID (sync - for built-in only)
     */
    static getMap(mapId) {
        return MapSystem.getBuiltInMaps()[mapId] || MapSystem.getBuiltInMaps().warehouse;
    }
    
    // ==================== MAP LOADING ====================
    
    async loadMap(mapId) {
        this.clearMap();
        
        // Check if it's a built-in map
        const builtInMaps = MapSystem.getBuiltInMaps();
        if (builtInMaps[mapId]) {
            return this.loadBuiltInMap(mapId);
        }
        
        // Try to load as custom map from server
        try {
            const customMap = await this.loadCustomMap(mapId);
            if (customMap) {
                return customMap;
            }
        } catch (err) {
            console.warn(`Custom map ${mapId} not found, falling back to warehouse`);
        }
        
        // Fallback to warehouse
        return this.loadBuiltInMap('warehouse');
    }
    
    /**
     * Load a map directly from map data (for editor testing)
     */
    async loadMapFromData(mapData) {
        this.clearMap();
        
        // Set as current
        this.currentMap = mapData;
        
        // Build the custom map
        this.buildCustomMap(mapData);
        
        console.log(`🗺️ Loaded map from data: ${mapData.name}`);
        return mapData;
    }
    
    loadBuiltInMap(mapId) {
        const mapData = MapSystem.getMap(mapId);
        this.currentMap = mapData;
        
        // Set scene background and fog
        this.game.scene.background = new this.THREE.Color(mapData.skyColor);
        if (mapData.fogDensity > 0) {
            this.game.scene.fog = new this.THREE.FogExp2(mapData.fogColor, mapData.fogDensity);
        }
        
        // Build the map
        switch(mapId) {
            case 'desert_outpost':
                this.buildDesertOutpost(mapData);
                break;
            case 'cyber_city':
                this.buildCyberCity(mapData);
                break;
            case 'warehouse':
            default:
                this.buildWarehouse(mapData);
                break;
        }
        
        console.log(`🗺️ Loaded built-in map: ${mapData.name}`);
        return mapData;
    }
    
    async loadCustomMap(mapId) {
        // Check cache first
        if (this.customMaps.has(mapId)) {
            const mapData = this.customMaps.get(mapId);
            this.currentMap = mapData;
            this.buildCustomMap(mapData);
            return mapData;
        }
        
        // Fetch from server
        const response = await fetch(`/api/maps/${mapId}/data`);
        if (!response.ok) {
            throw new Error(`Map ${mapId} not found`);
        }
        
        const mapData = await response.json();
        
        // Cache it
        this.customMaps.set(mapId, mapData);
        
        // Set as current and build
        this.currentMap = mapData;
        this.buildCustomMap(mapData);
        
        console.log(`🗺️ Loaded custom map: ${mapData.name}`);
        return mapData;
    }
    
    buildCustomMap(mapData) {
        // Set scene background and fog
        this.game.scene.background = new this.THREE.Color(mapData.skyColor);
        if (mapData.fogEnabled && mapData.fogDensity > 0) {
            this.game.scene.fog = new this.THREE.FogExp2(mapData.fogColor, mapData.fogDensity);
        }
        
        // Get map size
        const sizes = { small: 50, medium: 100, large: 150 };
        const mapSize = sizes[mapData.size] || 100;
        
        // Create ground
        const groundGeo = new this.THREE.PlaneGeometry(mapSize, mapSize);
        const groundMat = new this.THREE.MeshStandardMaterial({
            color: mapData.groundColor,
            roughness: 0.85,
            metalness: 0.05
        });
        const ground = new this.THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.addMapObject(ground);
        
        // Build walls around the map
        const wallMat = new this.THREE.MeshStandardMaterial({ 
            color: this.darkenColor(mapData.groundColor, 0.3), 
            roughness: 0.8 
        });
        this.createWalls(wallMat, mapSize / 2, 5);
        
        // Build objects from map data
        if (mapData.objects && mapData.objects.length > 0) {
            for (const objData of mapData.objects) {
                this.buildCustomObject(objData);
            }
        }
    }
    
    buildCustomObject(objData) {
        const userData = objData.userData || {};
        
        // Handle collider-only objects (invisible collision volumes)
        if (userData.type === 'collider' || userData.isColliderOnly) {
            const colliderData = objData.colliderData || userData.colliderData || {
                size: { x: 2, y: 2, z: 2 },
                offset: { x: 0, y: 0, z: 0 }
            };
            const colliderType = userData.colliderType || userData.colliderShape || 'box';
            
            // Calculate world-space position and size
            const pos = objData.position || { x: 0, y: 0, z: 0 };
            const rot = objData.rotation || { x: 0, y: 0, z: 0 };
            const scale = objData.scale || { x: 1, y: 1, z: 1 };
            
            // Apply scale to collider size
            const size = {
                x: colliderData.size.x * scale.x,
                y: colliderData.size.y * scale.y,
                z: colliderData.size.z * scale.z
            };
            
            // Calculate center position with offset and rotation
            const offset = new this.THREE.Vector3(
                colliderData.offset.x * scale.x,
                colliderData.offset.y * scale.y,
                colliderData.offset.z * scale.z
            );
            
            // Apply rotation to offset
            const euler = new this.THREE.Euler(rot.x, rot.y, rot.z);
            offset.applyEuler(euler);
            
            const center = {
                x: pos.x + offset.x,
                y: pos.y + offset.y,
                z: pos.z + offset.z
            };
            
            if (colliderType === 'ramp') {
                this.game.colliders.push({
                    type: 'ramp',
                    x: center.x,
                    z: center.z,
                    rotation: rot.y,
                    length: size.z,
                    width: size.x,
                    height: size.y,
                    dirX: Math.sin(rot.y),
                    dirZ: Math.cos(rot.y)
                });
            } else if (colliderType === 'sphere') {
                // For sphere colliders, use box approximation
                const radius = Math.max(size.x, size.y, size.z) / 2;
                this.game.colliders.push({
                    type: 'box',
                    min: { x: center.x - radius, y: center.y - radius, z: center.z - radius },
                    max: { x: center.x + radius, y: center.y + radius, z: center.z + radius }
                });
            } else {
                // Box collider (default)
                this.game.colliders.push({
                    type: 'box',
                    min: { x: center.x - size.x/2, y: center.y - size.y/2, z: center.z - size.z/2 },
                    max: { x: center.x + size.x/2, y: center.y + size.y/2, z: center.z + size.z/2 }
                });
            }
            
            // No mesh is created for collider-only objects
            return;
        }
        
        if (userData.type === 'primitive') {
            const material = new this.THREE.MeshStandardMaterial({
                color: objData.color || 0x666666,
                roughness: objData.roughness || 0.7,
                metalness: objData.metalness || 0
            });

            // Apply texture if present
            if (userData.hasCustomTexture && userData.textureData) {
                this.textureLoader.load(userData.textureData, (texture) => {
                    texture.wrapS = this.THREE.RepeatWrapping;
                    texture.wrapT = this.THREE.RepeatWrapping;
                    const repeatX = userData.textureRepeatX || 1;
                    const repeatY = userData.textureRepeatY || 1;
                    texture.repeat.set(repeatX, repeatY);
                    material.map = texture;
                    material.needsUpdate = true;
                });
            } else if (this.prototypeTexture) {
                // Apply prototype texture if no custom texture is present
                material.map = this.prototypeTexture.clone();
                material.map.needsUpdate = true;
            }
            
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
                case 'wall':
                    geometry = new this.THREE.BoxGeometry(6, 4, 0.5);
                    break;
                case 'pillar':
                    geometry = new this.THREE.CylinderGeometry(0.5, 0.5, 5, 16);
                    break;
                case 'ramp':
                    geometry = this.createRampGeometry(4, 2, 4);
                    break;
                default:
                    geometry = new this.THREE.BoxGeometry(2, 2, 2);
            }
            
            const mesh = new this.THREE.Mesh(geometry, material);
            mesh.position.set(objData.position.x, objData.position.y, objData.position.z);
            mesh.rotation.set(objData.rotation.x, objData.rotation.y, objData.rotation.z);
            mesh.scale.set(objData.scale.x, objData.scale.y, objData.scale.z);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            
            this.addMapObject(mesh);
            
            // Add collider if specified
            if (userData.hasCollider !== false) {
                // Use custom collider data if available
                if (objData.colliderData || userData.colliderData) {
                    const colliderData = objData.colliderData || userData.colliderData;
                    const scale = objData.scale || { x: 1, y: 1, z: 1 };
                    const rot = objData.rotation || { x: 0, y: 0, z: 0 };
                    
                    const size = {
                        x: colliderData.size.x * scale.x,
                        y: colliderData.size.y * scale.y,
                        z: colliderData.size.z * scale.z
                    };
                    
                    const offset = new this.THREE.Vector3(
                        colliderData.offset.x * scale.x,
                        colliderData.offset.y * scale.y,
                        colliderData.offset.z * scale.z
                    );
                    
                    // Apply rotation to offset
                    const euler = new this.THREE.Euler(rot.x, rot.y, rot.z);
                    offset.applyEuler(euler);
                    
                    const center = {
                        x: objData.position.x + offset.x,
                        y: objData.position.y + offset.y,
                        z: objData.position.z + offset.z
                    };
                    
                    if (userData.colliderType === 'ramp') {
                        this.game.colliders.push({
                            type: 'ramp',
                            x: center.x,
                            z: center.z,
                            rotation: objData.rotation.y,
                            length: size.z,
                            width: size.x,
                            height: size.y,
                            dirX: Math.sin(objData.rotation.y),
                            dirZ: Math.cos(objData.rotation.y)
                        });
                    } else {
                        this.game.colliders.push({
                            type: 'box',
                            min: { x: center.x - size.x/2, y: center.y - size.y/2, z: center.z - size.z/2 },
                            max: { x: center.x + size.x/2, y: center.y + size.y/2, z: center.z + size.z/2 }
                        });
                    }
                } else {
                    // Fallback to auto-fit from mesh bounds
                    const box = new this.THREE.Box3().setFromObject(mesh);
                    const size = box.getSize(new this.THREE.Vector3());
                    const center = box.getCenter(new this.THREE.Vector3());
                    
                    if (userData.colliderType === 'ramp') {
                        this.game.colliders.push({
                            type: 'ramp',
                            x: center.x,
                            z: center.z,
                            rotation: objData.rotation.y,
                            length: size.z,
                            width: size.x,
                            height: size.y,
                            dirX: Math.sin(objData.rotation.y),
                            dirZ: Math.cos(objData.rotation.y)
                        });
                    } else {
                        this.game.colliders.push({
                            type: 'box',
                            min: { x: box.min.x, y: box.min.y, z: box.min.z },
                            max: { x: box.max.x, y: box.max.y, z: box.max.z }
                        });
                    }
                }
            }
        }
    }
    
    createRampGeometry(width, height, depth) {
        const geometry = new this.THREE.BufferGeometry();
        
        const vertices = new Float32Array([
            // Bottom face
            -width/2, 0, -depth/2,
            width/2, 0, -depth/2,
            width/2, 0, depth/2,
            -width/2, 0, depth/2,
            
            // Slanted top
            -width/2, 0, -depth/2,
            width/2, 0, -depth/2,
            width/2, height, depth/2,
            -width/2, height, depth/2,
            
            // Front face
            -width/2, 0, depth/2,
            width/2, 0, depth/2,
            width/2, height, depth/2,
            -width/2, height, depth/2,
            
            // Left side
            -width/2, 0, -depth/2,
            -width/2, 0, depth/2,
            -width/2, height, depth/2,
            
            // Right side
            width/2, 0, depth/2,
            width/2, 0, -depth/2,
            width/2, height, depth/2
        ]);
        
        const indices = [
            0, 1, 2, 0, 2, 3,      // Bottom
            4, 6, 5, 4, 7, 6,      // Top (slanted)
            8, 9, 10, 8, 10, 11,   // Front
            12, 13, 14,            // Left
            15, 16, 17             // Right
        ];
        
        geometry.setAttribute('position', new this.THREE.BufferAttribute(vertices, 3));
        geometry.setIndex(indices);
        geometry.computeVertexNormals();
        
        return geometry;
    }
    
    darkenColor(color, amount) {
        const c = new this.THREE.Color(color);
        c.multiplyScalar(1 - amount);
        return c.getHex();
    }
    
    // Fetch list of all available maps (built-in + custom)
    static async getAllMaps() {
        const builtInMaps = MapSystem.getMapList();
        
        try {
            const response = await fetch('/api/maps');
            if (response.ok) {
                const customMaps = await response.json();
                
                // Add custom maps with 'custom' tag
                const formattedCustom = customMaps.map(m => ({
                    id: m.id,
                    name: m.name,
                    description: m.description || 'Custom map',
                    thumbnail: m.thumbnail || '🗺️',
                    size: m.size || 'medium',
                    isCustom: true
                }));
                
                return [...builtInMaps, ...formattedCustom];
            }
        } catch (err) {
            console.warn('Could not fetch custom maps:', err);
        }
        
        return builtInMaps;
    }
    
    clearMap() {
        // Remove all map-specific objects
        this.mapObjects.forEach(obj => {
            this.game.scene.remove(obj);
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
        
        // Clear colliders
        this.game.colliders = [];
        
        // Clear fog
        this.game.scene.fog = null;
    }
    
    // ==================== WAREHOUSE MAP ====================
    
    buildWarehouse(mapData) {
        // Ground
        const groundGeo = new this.THREE.PlaneGeometry(100, 100);
        const groundMat = new this.THREE.MeshStandardMaterial({
            color: mapData.groundColor,
            roughness: 0.85,
            metalness: 0.05
        });
        const ground = new this.THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        this.addMapObject(ground);
        
        const boxMat = new this.THREE.MeshStandardMaterial({ color: 0x666666, roughness: 0.7 });
        const wallMat = new this.THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.8 });
        const rampMat = new this.THREE.MeshStandardMaterial({ color: 0x777766, roughness: 0.6 });
        const platformMat = new this.THREE.MeshStandardMaterial({ color: 0x444455, roughness: 0.7 });
        
        // Cover boxes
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
            this.createBox(pos.x, pos.h / 2, pos.z, pos.w, pos.h, pos.d, boxMat);
        }
        
        // Arena walls
        this.createWalls(wallMat, 48, 5);
        
        // Platforms with ramps
        this.createPlatformWithRamp(35, 35, 12, 4, 12, 35, 27, 0, 8, 4, 4, rampMat, platformMat);
        this.createPlatformWithRamp(-35, -35, 12, 4, 12, -35, -27, Math.PI, 8, 4, 4, rampMat, platformMat);
        this.createPlatformWithRamp(0, 0, 6, 3, 20, 6, 0, -Math.PI/2, 6, 4, 3, rampMat, platformMat);
        this.createRamp(-6, 0, Math.PI/2, 6, 4, 3, rampMat);
        this.createPlatformWithRamp(-35, 35, 8, 6, 8, -35, 27, 0, 10, 3, 6, rampMat, platformMat);
        this.createPlatformWithRamp(35, -35, 8, 6, 8, 35, -27, Math.PI, 10, 3, 6, rampMat, platformMat);
        
        // Small jump platforms
        const smallPlatforms = [
            { x: 20, z: 15, w: 3, h: 2, d: 3 },
            { x: 23, z: 18, w: 3, h: 3, d: 3 },
            { x: -20, z: -15, w: 3, h: 2, d: 3 },
            { x: -23, z: -18, w: 3, h: 3, d: 3 }
        ];
        
        for (const plat of smallPlatforms) {
            this.createBox(plat.x, plat.h / 2, plat.z, plat.w, plat.h, plat.d, platformMat);
        }
    }
    
    // ==================== DESERT OUTPOST MAP ====================
    
    buildDesertOutpost(mapData) {
        // Sandy ground
        const groundGeo = new this.THREE.PlaneGeometry(120, 120);
        const groundMat = new this.THREE.MeshStandardMaterial({
            color: mapData.groundColor,
            roughness: 0.95,
            metalness: 0
        });
        const ground = new this.THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        this.addMapObject(ground);
        
        const concreteMat = new this.THREE.MeshStandardMaterial({ color: 0x8B7355, roughness: 0.8 });
        const metalMat = new this.THREE.MeshStandardMaterial({ color: 0x5C5C5C, roughness: 0.4, metalness: 0.6 });
        const wallMat = new this.THREE.MeshStandardMaterial({ color: 0xA0826D, roughness: 0.9 });
        
        // Central ruins/building
        this.createBox(0, 2, 0, 10, 4, 10, concreteMat);
        this.createBox(0, 5, 0, 8, 2, 8, concreteMat);
        
        // Watchtower structures
        this.createBox(-35, 3.5, 35, 6, 7, 6, wallMat);
        this.createBox(-35, 8, 35, 8, 2, 8, metalMat);
        this.createRamp(-35, 27, 0, 10, 3, 7, concreteMat);
        
        this.createBox(35, 3.5, -35, 6, 7, 6, wallMat);
        this.createBox(35, 8, -35, 8, 2, 8, metalMat);
        this.createRamp(35, -27, Math.PI, 10, 3, 7, concreteMat);
        
        // Scattered ruins/cover
        const ruins = [
            { x: 20, z: 20, w: 4, h: 3, d: 2 },
            { x: -20, z: -20, w: 4, h: 3, d: 2 },
            { x: 25, z: -10, w: 3, h: 2.5, d: 3 },
            { x: -25, z: 10, w: 3, h: 2.5, d: 3 },
            { x: 10, z: -25, w: 5, h: 2, d: 2 },
            { x: -10, z: 25, w: 5, h: 2, d: 2 },
            { x: 0, z: 30, w: 4, h: 1.5, d: 4 },
            { x: 0, z: -30, w: 4, h: 1.5, d: 4 },
            { x: 40, z: 0, w: 3, h: 2, d: 8 },
            { x: -40, z: 0, w: 3, h: 2, d: 8 }
        ];
        
        for (const ruin of ruins) {
            this.createBox(ruin.x, ruin.h / 2, ruin.z, ruin.w, ruin.h, ruin.d, concreteMat);
        }
        
        // Side platforms
        this.createBox(-20, 2, 15, 8, 4, 6, concreteMat);
        this.createRamp(-20, 9, 0, 5, 3, 4, concreteMat);
        
        this.createBox(20, 2, -15, 8, 4, 6, concreteMat);
        this.createRamp(20, -9, Math.PI, 5, 3, 4, concreteMat);
        
        // Arena boundary (low walls)
        this.createWalls(wallMat, 55, 3);
        
        // Add some rock-like obstacles
        this.createRock(30, 20, concreteMat);
        this.createRock(-30, -20, concreteMat);
        this.createRock(15, -35, concreteMat);
        this.createRock(-15, 35, concreteMat);
    }
    
    createRock(x, z, material) {
        const size = 1.5 + Math.random() * 2;
        const geo = new this.THREE.DodecahedronGeometry(size, 0);
        const rock = new this.THREE.Mesh(geo, material);
        rock.position.set(x, size * 0.6, z);
        rock.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
        this.addMapObject(rock);
        
        // Simple sphere collider for rock
        this.game.colliders.push({
            type: 'box',
            min: { x: x - size, y: 0, z: z - size },
            max: { x: x + size, y: size * 1.5, z: z + size }
        });
    }
    
    // ==================== CYBER CITY MAP ====================
    
    buildCyberCity(mapData) {
        // Dark ground
        const groundGeo = new this.THREE.PlaneGeometry(100, 100);
        const groundMat = new this.THREE.MeshStandardMaterial({
            color: mapData.groundColor,
            roughness: 0.7,
            metalness: 0.3
        });
        const ground = new this.THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        this.addMapObject(ground);
        
        // Materials with neon accent
        const buildingMat = new this.THREE.MeshStandardMaterial({ color: 0x1a1a2e, roughness: 0.5, metalness: 0.5 });
        const neonCyan = new this.THREE.MeshBasicMaterial({ color: 0x00ffff });
        const neonMagenta = new this.THREE.MeshBasicMaterial({ color: 0xff00ff });
        const neonYellow = new this.THREE.MeshBasicMaterial({ color: 0xffff00 });
        const metalMat = new this.THREE.MeshStandardMaterial({ color: 0x3a3a5e, roughness: 0.3, metalness: 0.8 });
        
        // Central tower
        this.createBox(0, 6, 0, 8, 12, 8, buildingMat);
        this.createNeonRing(0, 12.5, 0, 5, neonCyan);
        this.createBox(0, 15, 0, 6, 6, 6, metalMat);
        
        // Walkways to central tower
        this.createBox(0, 7, 16, 4, 0.5, 12, metalMat);
        this.createBox(0, 7, -16, 4, 0.5, 12, metalMat);
        this.createNeonStrip(0, 7.3, 16, 3, 12, neonMagenta);
        this.createNeonStrip(0, 7.3, -16, 3, 12, neonMagenta);
        
        // Side buildings
        this.createBox(20, 2.5, 0, 10, 5, 14, buildingMat);
        this.createNeonStrip(20, 5.2, 0, 9, 13, neonYellow);
        this.createRamp(12, 0, -Math.PI/2, 6, 4, 5, metalMat);
        
        this.createBox(-20, 2.5, 0, 10, 5, 14, buildingMat);
        this.createNeonStrip(-20, 5.2, 0, 9, 13, neonYellow);
        this.createRamp(-12, 0, Math.PI/2, 6, 4, 5, metalMat);
        
        // Corner buildings
        this.createBox(25, 4, 25, 8, 8, 8, buildingMat);
        this.createNeonRing(25, 8.5, 25, 4.5, neonCyan);
        
        this.createBox(-25, 4, -25, 8, 8, 8, buildingMat);
        this.createNeonRing(-25, 8.5, -25, 4.5, neonCyan);
        
        this.createBox(25, 3, -25, 6, 6, 6, buildingMat);
        this.createBox(-25, 3, 25, 6, 6, 6, buildingMat);
        
        // Obstacles
        const obstacles = [
            { x: 10, z: 10, w: 2, h: 1.5, d: 2 },
            { x: -10, z: -10, w: 2, h: 1.5, d: 2 },
            { x: 10, z: -10, w: 2, h: 1.5, d: 2 },
            { x: -10, z: 10, w: 2, h: 1.5, d: 2 },
            { x: 35, z: 0, w: 3, h: 2, d: 4 },
            { x: -35, z: 0, w: 3, h: 2, d: 4 },
            { x: 0, z: 30, w: 6, h: 2, d: 2 },
            { x: 0, z: -30, w: 6, h: 2, d: 2 }
        ];
        
        for (const obstacle of obstacles) {
            this.createBox(obstacle.x, obstacle.h / 2, obstacle.z, obstacle.w, obstacle.h, obstacle.d, metalMat);
        }
        
        // Arena walls
        this.createWalls(buildingMat, 48, 6);
        
        // Add neon to walls
        this.createNeonWallStrip(48, neonMagenta);
        
        // Extra elevated platforms
        this.createBox(0, 4, 25, 8, 0.5, 6, metalMat);
        this.createBox(0, 4, -25, 8, 0.5, 6, metalMat);
    }
    
    createNeonRing(x, y, z, radius, material) {
        const geo = new this.THREE.TorusGeometry(radius, 0.15, 8, 32);
        const ring = new this.THREE.Mesh(geo, material);
        ring.position.set(x, y, z);
        ring.rotation.x = Math.PI / 2;
        this.addMapObject(ring);
    }
    
    createNeonStrip(x, y, z, width, length, material) {
        const geo = new this.THREE.BoxGeometry(width, 0.1, length);
        const strip = new this.THREE.Mesh(geo, material);
        strip.position.set(x, y, z);
        this.addMapObject(strip);
    }
    
    createNeonWallStrip(size, material) {
        const height = 3;
        const positions = [
            { x: 0, z: size, rotY: 0, length: size * 2 },
            { x: 0, z: -size, rotY: 0, length: size * 2 },
            { x: size, z: 0, rotY: Math.PI / 2, length: size * 2 },
            { x: -size, z: 0, rotY: Math.PI / 2, length: size * 2 }
        ];
        
        for (const pos of positions) {
            const geo = new this.THREE.BoxGeometry(pos.length, 0.2, 0.2);
            const strip = new this.THREE.Mesh(geo, material);
            strip.position.set(pos.x, height, pos.z);
            strip.rotation.y = pos.rotY;
            this.addMapObject(strip);
        }
    }
    
    // ==================== HELPER METHODS ====================
    
    addMapObject(obj) {
        this.game.scene.add(obj);
        this.mapObjects.push(obj);
    }
    
    createBox(x, y, z, w, h, d, material) {
        const geo = new this.THREE.BoxGeometry(w, h, d);
        
        // Apply prototype texture if available and material has no map
        if (this.prototypeTexture && !material.map) {
            material.map = this.prototypeTexture;
            material.map.wrapS = material.map.wrapT = this.THREE.RepeatWrapping;
        }
        
        const mesh = new this.THREE.Mesh(geo, material);
        mesh.position.set(x, y, z);
        this.addMapObject(mesh);
        
        this.game.colliders.push({
            type: 'box',
            min: { x: x - w/2, y: y - h/2, z: z - d/2 },
            max: { x: x + w/2, y: y + h/2, z: z + d/2 }
        });
    }
    
    createWalls(material, size, height) {
        const thickness = 1;
        const walls = [
            { x: 0, z: size + thickness/2, w: size * 2 + thickness * 2, d: thickness },
            { x: 0, z: -size - thickness/2, w: size * 2 + thickness * 2, d: thickness },
            { x: size + thickness/2, z: 0, w: thickness, d: size * 2 },
            { x: -size - thickness/2, z: 0, w: thickness, d: size * 2 }
        ];
        
        for (const wall of walls) {
            this.createBox(wall.x, height / 2, wall.z, wall.w, height, wall.d, material);
        }
    }
    
    createRamp(x, z, rotation, length, width, height, material) {
        const rampAngle = Math.atan2(height, length);
        const rampLength = Math.sqrt(length * length + height * height);
        
        const geo = new this.THREE.BoxGeometry(width, 0.3, rampLength);
        
        // Apply prototype texture if available and material has no map
        if (this.prototypeTexture && !material.map) {
            material.map = this.prototypeTexture;
            material.map.wrapS = material.map.wrapT = this.THREE.RepeatWrapping;
        }

        const mesh = new this.THREE.Mesh(geo, material);
        mesh.position.set(x, height / 2, z);
        mesh.rotation.x = -rampAngle;
        mesh.rotation.y = rotation;
        this.addMapObject(mesh);
        
        this.game.colliders.push({
            type: 'ramp',
            x: x,
            z: z,
            rotation: rotation,
            length: length,
            width: width,
            height: height,
            dirX: Math.sin(rotation),
            dirZ: Math.cos(rotation)
        });
    }
    
    createPlatformWithRamp(platX, platZ, platW, platH, platD, rampX, rampZ, rampRot, rampLen, rampWidth, rampHeight, rampMat, platMat) {
        // Platform
        this.createBox(platX, platH / 2, platZ, platW, platH, platD, platMat);
        
        // Ramp
        this.createRamp(rampX, rampZ, rampRot, rampLen, rampWidth, rampHeight, rampMat);
    }
    
    // ==================== SPAWN POINT HELPERS ====================
    
    getSpawnPoint(team, gameMode = 'tdm') {
        if (!this.currentMap) return { x: 0, y: 1, z: 0 };
        
        if (gameMode === 'ffa' || !team) {
            // Random spawn for free-for-all
            const spawns = this.currentMap.randomSpawns;
            return { ...spawns[Math.floor(Math.random() * spawns.length)] };
        }
        
        // Team spawn for TDM
        const teamKey = team === 'spy' ? 'spies' : 'mercs';
        const spawns = this.currentMap.spawnPoints[teamKey];
        return { ...spawns[Math.floor(Math.random() * spawns.length)] };
    }
    
    getRandomSpawn() {
        if (!this.currentMap) return { x: 0, y: 1, z: 0 };
        const spawns = this.currentMap.randomSpawns;
        return { ...spawns[Math.floor(Math.random() * spawns.length)] };
    }
    
    getFlagPoint(team) {
        if (!this.currentMap) return { x: 0, y: 1, z: 0 };
        const teamKey = team === 'spy' ? 'spies' : 'mercs';
        return { ...this.currentMap.flagPoints[teamKey] };
    }
    
    getBombPoints() {
        if (!this.currentMap) return [];
        return this.currentMap.bombs.map(b => ({ ...b }));
    }
}

// Make available globally
window.MapSystem = MapSystem;

