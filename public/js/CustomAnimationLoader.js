// DUALEDGE - Custom Animation Loader
// Loads and applies animations created in the Animation Editor

/**
 * CustomAnimationLoader - Loads animations from localStorage/JSON and converts them to THREE.js clips
 * 
 * Usage:
 *   const loader = new CustomAnimationLoader(THREE);
 *   const clip = loader.createClipFromData(animationData, model);
 *   const action = mixer.clipAction(clip);
 *   action.play();
 */
export class CustomAnimationLoader {
    constructor(THREE) {
        this.THREE = THREE;
        this.loadedAnimations = new Map();
        this.animationBindings = {};
    }
    
    /**
     * Load all saved animations from localStorage
     */
    loadAllAnimations() {
        try {
            const saved = localStorage.getItem('dualedge_animations');
            if (saved) {
                const animations = JSON.parse(saved);
                animations.forEach(anim => {
                    this.loadedAnimations.set(anim.id, anim);
                });
                console.log(`📽️ Loaded ${animations.length} custom animations`);
            }
        } catch (e) {
            console.warn('Failed to load custom animations:', e);
        }
    }
    
    /**
     * Load animation bindings (which animation plays for which action)
     */
    loadBindings() {
        try {
            const saved = localStorage.getItem('dualedge_animation_bindings');
            if (saved) {
                this.animationBindings = JSON.parse(saved);
                // Count non-empty bindings
                const boundCount = Object.entries(this.animationBindings)
                    .filter(([_, animId]) => animId && animId !== '')
                    .length;
                console.log(`📽️ Loaded ${boundCount} animation bindings:`, this.animationBindings);
                
                // Log each binding
                Object.entries(this.animationBindings).forEach(([action, animId]) => {
                    if (animId && animId !== '') {
                        console.log(`  → ${action}: ${animId}`);
                    }
                });
            } else {
                console.log('📽️ No animation bindings found in localStorage');
            }
        } catch (e) {
            console.warn('Failed to load animation bindings:', e);
        }
    }
    
    /**
     * Get the animation ID bound to a specific action
     * @param {string} action - The action name (e.g., 'idle', 'walk', 'dash')
     * @returns {string|null} - The animation ID or null if not bound
     */
    getAnimationForAction(action) {
        return this.animationBindings[action] || null;
    }
    
    /**
     * Get animation data by ID
     * @param {string} id - Animation ID
     * @returns {Object|null} - Animation data or null
     */
    getAnimation(id) {
        return this.loadedAnimations.get(id) || null;
    }
    
    /**
     * Create a THREE.js AnimationClip from animation data
     * @param {Object} animData - Animation data from the editor
     * @param {Object3D} model - The model to get bone references from
     * @returns {AnimationClip|null} - The generated animation clip
     */
    createClipFromData(animData, model) {
        if (!animData || !animData.keyframes) {
            console.warn('Invalid animation data');
            return null;
        }
        
        const THREE = this.THREE;
        const tracks = [];
        const duration = animData.totalFrames / animData.fps;
        
        // Get bones from model
        const bones = this.findBones(model);
        if (bones.size === 0) {
            console.warn('No bones found in model');
            return null;
        }
        
        // Group keyframes by bone and property type
        const boneRotationKeyframes = new Map();
        const bonePositionKeyframes = new Map();
        const boneScaleKeyframes = new Map();
        
        Object.entries(animData.keyframes).forEach(([frameStr, bonesData]) => {
            const frame = parseInt(frameStr);
            const time = frame / animData.fps;
            
            Object.entries(bonesData).forEach(([boneName, data]) => {
                // Rotation keyframes
                if (data.rotation) {
                    if (!boneRotationKeyframes.has(boneName)) {
                        boneRotationKeyframes.set(boneName, []);
                    }
                    boneRotationKeyframes.get(boneName).push({
                        time,
                        rotation: data.rotation
                    });
                }
                
                // Position keyframes
                if (data.position) {
                    if (!bonePositionKeyframes.has(boneName)) {
                        bonePositionKeyframes.set(boneName, []);
                    }
                    bonePositionKeyframes.get(boneName).push({
                        time,
                        position: data.position
                    });
                }
                
                // Scale keyframes
                if (data.scale) {
                    if (!boneScaleKeyframes.has(boneName)) {
                        boneScaleKeyframes.set(boneName, []);
                    }
                    boneScaleKeyframes.get(boneName).push({
                        time,
                        scale: data.scale
                    });
                }
            });
        });
        
        // Create rotation tracks
        boneRotationKeyframes.forEach((keyframes, boneName) => {
            const actualBone = bones.get(boneName) || this.findBoneByPattern(bones, boneName);
            if (!actualBone) return;
            
            keyframes.sort((a, b) => a.time - b.time);
            
            const times = [];
            const values = [];
            
            keyframes.forEach(kf => {
                times.push(kf.time);
                
                const q = new THREE.Quaternion();
                q.setFromEuler(new THREE.Euler(
                    kf.rotation.x,
                    kf.rotation.y,
                    kf.rotation.z,
                    'XYZ'
                ));
                
                values.push(q.x, q.y, q.z, q.w);
            });
            
            if (times.length > 0) {
                const track = new THREE.QuaternionKeyframeTrack(
                    `${actualBone.name}.quaternion`,
                    times,
                    values
                );
                tracks.push(track);
            }
        });
        
        // Create position tracks
        bonePositionKeyframes.forEach((keyframes, boneName) => {
            const actualBone = bones.get(boneName) || this.findBoneByPattern(bones, boneName);
            if (!actualBone) return;
            
            keyframes.sort((a, b) => a.time - b.time);
            
            const times = [];
            const values = [];
            
            keyframes.forEach(kf => {
                times.push(kf.time);
                values.push(kf.position.x, kf.position.y, kf.position.z);
            });
            
            if (times.length > 0) {
                const track = new THREE.VectorKeyframeTrack(
                    `${actualBone.name}.position`,
                    times,
                    values
                );
                tracks.push(track);
            }
        });
        
        // Create scale tracks
        boneScaleKeyframes.forEach((keyframes, boneName) => {
            const actualBone = bones.get(boneName) || this.findBoneByPattern(bones, boneName);
            if (!actualBone) return;
            
            keyframes.sort((a, b) => a.time - b.time);
            
            const times = [];
            const values = [];
            
            keyframes.forEach(kf => {
                times.push(kf.time);
                values.push(kf.scale.x, kf.scale.y, kf.scale.z);
            });
            
            if (times.length > 0) {
                const track = new THREE.VectorKeyframeTrack(
                    `${actualBone.name}.scale`,
                    times,
                    values
                );
                tracks.push(track);
            }
        });
        
        if (tracks.length === 0) {
            console.warn('No animation tracks created');
            return null;
        }
        
        const clip = new THREE.AnimationClip(
            animData.name || animData.id || 'CustomAnimation',
            duration,
            tracks
        );
        
        // Count tracks by type
        const rotationTracks = tracks.filter(t => t.name.includes('.quaternion')).length;
        const positionTracks = tracks.filter(t => t.name.includes('.position')).length;
        const scaleTracks = tracks.filter(t => t.name.includes('.scale')).length;
        
        console.log(`📽️ Created clip "${clip.name}" with ${tracks.length} tracks (${rotationTracks} rot, ${positionTracks} pos, ${scaleTracks} scale), duration ${duration.toFixed(2)}s`);
        
        return clip;
    }
    
    /**
     * Create an animation clip for a specific action
     * @param {string} action - The action name
     * @param {Object3D} model - The model
     * @returns {AnimationClip|null} - The animation clip or null
     */
    createClipForAction(action, model) {
        const animId = this.getAnimationForAction(action);
        if (!animId || animId === '') {
            console.log(`📽️ No animation bound for action "${action}"`);
            return null;
        }
        
        const animData = this.getAnimation(animId);
        if (!animData) {
            console.warn(`📽️ Animation "${animId}" not found for action "${action}"`);
            return null;
        }
        
        console.log(`📽️ Creating clip for action "${action}" using animation "${animId}"`);
        return this.createClipFromData(animData, model);
    }
    
    /**
     * Find all bones in a model
     * @param {Object3D} model - The model
     * @returns {Map} - Map of bone names to bone objects
     */
    findBones(model) {
        const bones = new Map();
        
        model.traverse((child) => {
            if (child.isSkinnedMesh && child.skeleton) {
                child.skeleton.bones.forEach((bone) => {
                    bones.set(bone.name, bone);
                });
            }
            if (child.isBone) {
                bones.set(child.name, child);
            }
        });
        
        return bones;
    }
    
    /**
     * Find a bone by pattern (handles different naming conventions)
     * @param {Map} bones - Map of bones
     * @param {string} pattern - The pattern to match
     * @returns {Bone|null} - The found bone or null
     */
    findBoneByPattern(bones, pattern) {
        // Normalize the pattern first
        const cleanPattern = pattern.replace(/^(mixamorig[:_]?)/gi, '').toLowerCase();
        
        // Direct matches
        const patterns = [
            pattern,
            `mixamorig:${pattern}`,
            `mixamorig${pattern}`,
            `mixamorig:${cleanPattern}`,
            cleanPattern,
            pattern.toLowerCase()
        ];
        
        for (const p of patterns) {
            if (bones.has(p)) return bones.get(p);
        }
        
        // Try matching by normalized names
        for (const [name, bone] of bones) {
            const cleanName = name.replace(/^(mixamorig[:_]?)/gi, '').toLowerCase();
            if (cleanName === cleanPattern) {
                return bone;
            }
        }
        
        // Try partial match as last resort
        for (const [name, bone] of bones) {
            const cleanName = name.replace(/^(mixamorig[:_]?)/gi, '').toLowerCase();
            if (cleanName.includes(cleanPattern) || cleanPattern.includes(cleanName)) {
                return bone;
            }
        }
        
        return null;
    }
    
    /**
     * Apply a one-shot animation (like an ability animation)
     * @param {string} action - The action name
     * @param {Object3D} model - The model
     * @param {AnimationMixer} mixer - The animation mixer
     * @param {Object} options - Options like speed, fadeIn, fadeOut
     * @returns {AnimationAction|null} - The playing action or null
     */
    playActionAnimation(action, model, mixer, options = {}) {
        const {
            speed = 1,
            fadeIn = 0.1,
            fadeOut = 0.1,
            loop = false,
            clampWhenFinished = true
        } = options;
        
        const clip = this.createClipForAction(action, model);
        if (!clip) return null;
        
        const actionObj = mixer.clipAction(clip);
        actionObj.setLoop(loop ? this.THREE.LoopRepeat : this.THREE.LoopOnce);
        actionObj.clampWhenFinished = clampWhenFinished;
        actionObj.timeScale = speed;
        
        // Fade in
        actionObj.reset();
        actionObj.fadeIn(fadeIn);
        actionObj.play();
        
        // Auto fade out on completion
        if (!loop) {
            const duration = clip.duration / speed;
            setTimeout(() => {
                actionObj.fadeOut(fadeOut);
            }, (duration - fadeOut) * 1000);
        }
        
        return actionObj;
    }
    
    /**
     * Get all available animations categorized
     * @returns {Object} - Animations grouped by category
     */
    getAnimationsByCategory() {
        const categories = {
            movement: [],
            ability: [],
            combat: [],
            emote: [],
            other: []
        };
        
        this.loadedAnimations.forEach((anim, id) => {
            const category = anim.category || 'other';
            if (categories[category]) {
                categories[category].push({ id, ...anim });
            }
        });
        
        return categories;
    }
    
    /**
     * Import an animation from a JSON file
     * @param {Object} data - The animation data
     */
    importAnimation(data) {
        if (!data.id || !data.keyframes) {
            console.warn('Invalid animation import data');
            return false;
        }
        
        this.loadedAnimations.set(data.id, data);
        
        // Also save to localStorage
        const animations = Array.from(this.loadedAnimations.values());
        localStorage.setItem('dualedge_animations', JSON.stringify(animations));
        
        console.log(`📽️ Imported animation "${data.name || data.id}"`);
        return true;
    }
    
    /**
     * Delete an animation
     * @param {string} id - Animation ID to delete
     */
    deleteAnimation(id) {
        this.loadedAnimations.delete(id);
        
        // Update localStorage
        const animations = Array.from(this.loadedAnimations.values());
        localStorage.setItem('dualedge_animations', JSON.stringify(animations));
        
        // Remove from bindings if used
        Object.entries(this.animationBindings).forEach(([action, animId]) => {
            if (animId === id) {
                delete this.animationBindings[action];
            }
        });
        localStorage.setItem('dualedge_animation_bindings', JSON.stringify(this.animationBindings));
    }
    
    // ==================== GUN PROP ANIMATION SYSTEM ====================
    
    /**
     * Get gun prop data for an animation
     * @param {string} animId - Animation ID
     * @returns {Object|null} - Gun prop data or null
     */
    getGunPropData(animId) {
        const anim = this.getAnimation(animId);
        if (!anim || !anim.gunProp || !anim.gunProp.enabled) return null;
        return anim.gunProp;
    }
    
    /**
     * Get gun prop data for an action
     * @param {string} action - Action name
     * @returns {Object|null} - Gun prop data or null
     */
    getGunPropForAction(action) {
        const animId = this.getAnimationForAction(action);
        if (!animId) return null;
        return this.getGunPropData(animId);
    }
    
    /**
     * Create gun animation clip from animation data
     * @param {Object} animData - Animation data
     * @param {Object3D} gunObject - The gun object to animate
     * @returns {AnimationClip|null} - Animation clip for the gun
     */
    createGunClipFromData(animData, gunObject) {
        if (!animData?.gunProp?.enabled || !animData.gunProp.keyframes) {
            return null;
        }
        
        const THREE = this.THREE;
        const gunProp = animData.gunProp;
        const duration = animData.totalFrames / animData.fps;
        const tracks = [];
        
        // Collect keyframe data
        const positionKeyframes = [];
        const rotationKeyframes = [];
        const scaleKeyframes = [];
        
        Object.entries(gunProp.keyframes).forEach(([frameStr, data]) => {
            const frame = parseInt(frameStr);
            const time = frame / animData.fps;
            
            if (data.position) {
                positionKeyframes.push({ time, value: data.position });
            }
            if (data.rotation) {
                rotationKeyframes.push({ time, value: data.rotation });
            }
            if (data.scale) {
                scaleKeyframes.push({ time, value: data.scale });
            }
        });
        
        // Create position track
        if (positionKeyframes.length > 0) {
            positionKeyframes.sort((a, b) => a.time - b.time);
            const times = positionKeyframes.map(k => k.time);
            const values = [];
            positionKeyframes.forEach(k => {
                values.push(k.value.x, k.value.y, k.value.z);
            });
            tracks.push(new THREE.VectorKeyframeTrack(
                `${gunObject.name}.position`,
                times,
                values
            ));
        }
        
        // Create rotation track (convert euler to quaternion)
        if (rotationKeyframes.length > 0) {
            rotationKeyframes.sort((a, b) => a.time - b.time);
            const times = rotationKeyframes.map(k => k.time);
            const values = [];
            rotationKeyframes.forEach(k => {
                const q = new THREE.Quaternion().setFromEuler(
                    new THREE.Euler(k.value.x, k.value.y, k.value.z, 'XYZ')
                );
                values.push(q.x, q.y, q.z, q.w);
            });
            tracks.push(new THREE.QuaternionKeyframeTrack(
                `${gunObject.name}.quaternion`,
                times,
                values
            ));
        }
        
        // Create scale track
        if (scaleKeyframes.length > 0) {
            scaleKeyframes.sort((a, b) => a.time - b.time);
            const times = scaleKeyframes.map(k => k.time);
            const values = [];
            scaleKeyframes.forEach(k => {
                values.push(k.value.x, k.value.y, k.value.z);
            });
            tracks.push(new THREE.VectorKeyframeTrack(
                `${gunObject.name}.scale`,
                times,
                values
            ));
        }
        
        if (tracks.length === 0) return null;
        
        return new THREE.AnimationClip(
            `${animData.name || animData.id}_gun`,
            duration,
            tracks
        );
    }
    
    /**
     * Setup gun for animation - attach to correct bone and set initial offset
     * @param {Object3D} gunObject - The gun object
     * @param {Object3D} model - The character model
     * @param {Object} gunPropData - Gun prop data from animation
     */
    setupGunForAnimation(gunObject, model, gunPropData) {
        if (!gunPropData) return;
        
        const THREE = this.THREE;
        const bones = this.findBones(model);
        
        // Find attach bone
        const attachBoneName = gunPropData.attachBone || 'RightHand';
        const attachBone = bones.get(attachBoneName) || this.findBoneByPattern(bones, attachBoneName);
        
        if (attachBone) {
            // Detach from current parent if any
            if (gunObject.parent) {
                gunObject.parent.remove(gunObject);
            }
            
            // Attach to bone
            attachBone.add(gunObject);
            
            // Apply default offset
            if (gunPropData.defaultOffset) {
                const offset = gunPropData.defaultOffset;
                gunObject.position.set(
                    offset.position?.x || 0,
                    offset.position?.y || 0,
                    offset.position?.z || 0
                );
                gunObject.rotation.set(
                    offset.rotation?.x || 0,
                    offset.rotation?.y || 0,
                    offset.rotation?.z || 0
                );
                gunObject.scale.set(
                    offset.scale?.x || 1,
                    offset.scale?.y || 1,
                    offset.scale?.z || 1
                );
            }
            
            console.log(`🔫 Gun attached to ${attachBone.name}`);
        } else {
            console.warn(`🔫 Could not find attach bone: ${attachBoneName}`);
        }
    }
    
    /**
     * Play animation with gun prop support
     * @param {string} action - Action name
     * @param {Object3D} model - Character model
     * @param {AnimationMixer} mixer - Animation mixer
     * @param {Object3D} gunObject - Gun object (optional)
     * @param {Object} options - Animation options
     * @returns {Object} - { characterAction, gunAction }
     */
    playActionWithGun(action, model, mixer, gunObject, options = {}) {
        const result = { characterAction: null, gunAction: null };
        
        // Play character animation
        result.characterAction = this.playActionAnimation(action, model, mixer, options);
        
        // Get animation data for gun
        const animId = this.getAnimationForAction(action);
        if (!animId) return result;
        
        const animData = this.getAnimation(animId);
        if (!animData || !animData.gunProp?.enabled) return result;
        
        // Setup gun attachment and offset
        if (gunObject) {
            this.setupGunForAnimation(gunObject, model, animData.gunProp);
            
            // Create and play gun animation if there are keyframes
            if (Object.keys(animData.gunProp.keyframes || {}).length > 0) {
                const gunClip = this.createGunClipFromData(animData, gunObject);
                if (gunClip) {
                    const gunAction = mixer.clipAction(gunClip);
                    gunAction.setLoop(options.loop ? this.THREE.LoopRepeat : this.THREE.LoopOnce);
                    gunAction.clampWhenFinished = options.clampWhenFinished !== false;
                    gunAction.timeScale = options.speed || 1;
                    gunAction.reset();
                    gunAction.fadeIn(options.fadeIn || 0.1);
                    gunAction.play();
                    result.gunAction = gunAction;
                }
            }
        }
        
        return result;
    }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
    window.CustomAnimationLoader = CustomAnimationLoader;
}

