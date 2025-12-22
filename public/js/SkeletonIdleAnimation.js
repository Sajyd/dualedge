// DUALEDGE - Skeleton Idle Animation
// Creates a custom keyframe-based idle pose animation for the character skeleton

/**
 * SkeletonIdleAnimation - Creates programmatic idle animations by keyframing bones directly
 * 
 * This allows fine control over the idle pose without needing external animation files.
 * The animation includes subtle breathing, weight shifting, and natural micro-movements.
 */
export class SkeletonIdleAnimation {
    constructor(THREE) {
        this.THREE = THREE;
    }
    
    /**
     * Find the skeleton and its bones from a model
     * @param {Object3D} model - The GLTF model scene
     * @returns {Object} - { skeleton, bones: Map<name, bone> }
     */
    findSkeleton(model) {
        let skeleton = null;
        const bones = new Map();
        
        model.traverse((child) => {
            if (child.isSkinnedMesh && child.skeleton) {
                skeleton = child.skeleton;
                skeleton.bones.forEach((bone) => {
                    bones.set(bone.name, bone);
                    // Also store lowercase version for easier matching
                    bones.set(bone.name.toLowerCase(), bone);
                });
            }
            // Also collect bones directly
            if (child.isBone) {
                bones.set(child.name, child);
                bones.set(child.name.toLowerCase(), child);
            }
        });
        
        return { skeleton, bones };
    }
    
    /**
     * Log all bone names for debugging
     * @param {Object3D} model - The GLTF model scene
     */
    debugBoneNames(model) {
        console.log('🦴 Skeleton Bone Names:');
        const { bones } = this.findSkeleton(model);
        const uniqueNames = new Set();
        bones.forEach((bone, name) => {
            if (!name.includes(name.toLowerCase()) || name === name.toLowerCase()) {
                uniqueNames.add(bone.name);
            }
        });
        uniqueNames.forEach(name => console.log(`  - ${name}`));
        return Array.from(uniqueNames);
    }
    
    /**
     * Create a static idle pose clip (no animation, just holds the pose)
     * Character pose: Hands together in front of chest, looking down at hands
     * @param {Object3D} model - The GLTF model scene
     * @param {Object} options - Animation options
     * @returns {AnimationClip} - The generated idle pose clip
     */
    createIdleClip(model, options = {}) {
        const {
            duration = 1.0,  // Duration doesn't matter much for static pose
        } = options;
        
        const { skeleton, bones } = this.findSkeleton(model);
        
        if (!skeleton) {
            console.warn('⚠️ No skeleton found in model, cannot create idle pose');
            return null;
        }
        
        const tracks = [];
        const THREE = this.THREE;
        
        // Helper to create a static rotation track (single pose, no animation)
        const createStaticRotationTrack = (boneName, rotation) => {
            const bone = this.findBone(bones, boneName);
            if (!bone) return null;
            
            const [x, y, z] = rotation;
            const q = new THREE.Quaternion();
            q.setFromEuler(new THREE.Euler(x, y, z, 'XYZ'));
            
            // Single keyframe at time 0 - holds the pose
            return new THREE.QuaternionKeyframeTrack(
                `${bone.name}.quaternion`,
                [0],
                [q.x, q.y, q.z, q.w]
            );
        };
        
        // === STATIC IDLE POSE: Hands together in front of chest ===
        // Based on skeleton reference - arms down and forward, elbows bent, hands meeting
       
        
        
        // === SHOULDERS - Rolled forward for hands-together pose ===
        const leftShoulderTrack = createStaticRotationTrack('LeftShoulder', [0, 0, -0.12]);
        if (leftShoulderTrack) tracks.push(leftShoulderTrack);
        
        const rightShoulderTrack = createStaticRotationTrack('RightShoulder', [0, 0, 0.12]);
        if (rightShoulderTrack) tracks.push(rightShoulderTrack);
        
        // === UPPER ARMS - Down and forward from shoulders ===
        // Mixamo: X=pitch forward, Y=twist, Z=lift/lower relative to body
        // Arms go down ~45° and forward, angling toward center
        // const leftArmTrack = createStaticRotationTrack('LeftArm', [0.6, 0, 0.9]);
        // if (leftArmTrack) tracks.push(leftArmTrack);
        
        // const rightArmTrack = createStaticRotationTrack('RightArm', [0.6, 0, -0.9]);
        // if (rightArmTrack) tracks.push(rightArmTrack);
        
        // === FOREARMS - Bent ~90° at elbow, hands coming together ===
        const leftForeArmTrack = createStaticRotationTrack('LeftForeArm', [0, 0.8, 1.5]);
        if (leftForeArmTrack) tracks.push(leftForeArmTrack);
        
        const rightForeArmTrack = createStaticRotationTrack('RightForeArm', [0, -0.8, -1.5]);
        if (rightForeArmTrack) tracks.push(rightForeArmTrack);
        
        // === HANDS - Rotated to meet together ===
        const leftHandTrack = createStaticRotationTrack('LeftHand', [0, 0.3, 0]);
        if (leftHandTrack) tracks.push(leftHandTrack);
        
        const rightHandTrack = createStaticRotationTrack('RightHand', [0, -0.3, 0]);
        if (rightHandTrack) tracks.push(rightHandTrack);
      
        
        if (tracks.length === 0) {
            console.warn('⚠️ No bone tracks created - bone names may not match');
            this.debugBoneNames(model);
            return null;
        }
        
        console.log(`🧍 Created static idle pose with ${tracks.length} bone tracks`);
        
        // Create the animation clip
        const clip = new THREE.AnimationClip('CustomIdle', duration, tracks);
        return clip;
    }
    
    /**
     * Find a bone by trying multiple naming patterns
     * @param {Map} bones - Map of bone names to bones
     * @param {string} type - The type of bone (spine, chest, etc.)
     * @returns {Bone|null} - The found bone or null
     */
    findBone(bones, type) {
        const patterns = {
            spine: ['Spine', 'spine', 'spine_01', 'torso', 'mixamorig:Spine', 'mixamorigSpine'],
            chest: ['Spine01', 'spine1', 'spine_02', 'chest', 'mixamorig:Spine1', 'mixamorigSpine1'],
            spine2: ['Spine02', 'spine2', 'spine_03', 'upper_chest', 'mixamorig:Spine2', 'mixamorigSpine2'],
            head: ['Head', 'head', 'head_01', 'mixamorig:Head', 'mixamorigHead'],
            neck: ['neck', 'neck_01', 'mixamorig:Neck', 'mixamorigNeck'],
            leftShoulder: ['LeftShoulder', 'leftshoulder', 'shoulder_l', 'l_shoulder', 'clavicle_l', 'mixamorig:LeftShoulder', 'mixamorigLeftShoulder'],
            rightShoulder: ['RightShoulder', 'rightshoulder', 'shoulder_r', 'r_shoulder', 'clavicle_r', 'mixamorig:RightShoulder', 'mixamorigRightShoulder'],
            leftArm: ['LeftArm', 'leftarm', 'upperarm_l', 'arm_l', 'mixamorig:LeftArm', 'mixamorigLeftArm'],
            rightArm: ['RightArm', 'rightarm', 'upperarm_r', 'arm_r', 'mixamorig:RightArm', 'mixamorigRightArm'],
            leftForeArm: ['LeftForeArm', 'leftforearm', 'lowerarm_l', 'forearm_l', 'mixamorig:LeftForeArm', 'mixamorigLeftForeArm'],
            rightForeArm: ['RightForeArm', 'rightforearm', 'lowerarm_r', 'forearm_r', 'mixamorig:RightForeArm', 'mixamorigRightForeArm'],
            leftHand: ['LeftHand', 'lefthand', 'hand_l', 'mixamorig:LeftHand', 'mixamorigLeftHand'],
            rightHand: ['RightHand', 'righthand', 'hand_r', 'mixamorig:RightHand', 'mixamorigRightHand'],
            hips: ['Hips', 'hips', 'pelvis', 'root', 'hip', 'mixamorig:Hips', 'mixamorigHips'],
            leftLeg: ['LeftUpLeg', 'leftupleg', 'thigh_l', 'upperleg_l', 'mixamorig:LeftUpLeg', 'mixamorigLeftUpLeg'],
            rightLeg: ['RightUpLeg', 'rightupleg', 'thigh_r', 'upperleg_r', 'mixamorig:RightUpLeg', 'mixamorigRightUpLeg'],
        };
        
        const namesToTry = patterns[type] || [type];
        
        for (const name of namesToTry) {
            // Try exact match
            if (bones.has(name)) return bones.get(name);
            // Try lowercase
            if (bones.has(name.toLowerCase())) return bones.get(name.toLowerCase());
        }
        
        // Try partial matching as last resort
        for (const [boneName, bone] of bones) {
            for (const pattern of namesToTry) {
                if (boneName.toLowerCase().includes(pattern.toLowerCase())) {
                    return bone;
                }
            }
        }
        
        return null;
    }
    
    /**
     * Apply the idle animation to a model using an AnimationMixer
     * @param {Object3D} model - The model to animate
     * @param {AnimationMixer} mixer - The animation mixer
     * @param {Object} options - Animation options
     * @returns {AnimationAction} - The playing animation action
     */
    applyIdleAnimation(model, mixer, options = {}) {
        const clip = this.createIdleClip(model, options);
        
        if (!clip) {
            console.warn('⚠️ Could not create idle animation clip');
            return null;
        }
        
        const action = mixer.clipAction(clip);
        action.setLoop(this.THREE.LoopRepeat);
        action.play();
        
        console.log('✅ Custom idle animation applied');
        return action;
    }
}

// Export for use in other modules
if (typeof window !== 'undefined') {
    window.SkeletonIdleAnimation = SkeletonIdleAnimation;
}

