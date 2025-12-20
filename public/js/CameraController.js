// CameraController.js - Camera positioning and ADS management

class CameraController {
    constructor(game) {
        this.game = game;
        this.THREE = game.THREE;
        
        // TPS Camera settings - offset from shoulder pivot
        this.offset = { x: 0.15, y: 0.5, z: 2.0 };        // Normal: behind right shoulder
        this.offsetADS = { x: 0.1, y: 0.4, z: 1.0 };      // ADS: closer to shoulder
        this.offsetDash = { x: -0.3, y: 0.6, z: 2.4 };    // Dash: more centered
        this.currentOffset = { x: 0.15, y: 0.5, z: 2.0 };
        
        // FOV settings
        this.normalFOV = 60;
        this.adsFOV = 45;
        this.targetFOV = 60;
        
        // Camera state
        this.isAiming = false;
        this.isDashing = false;
        this.aimTransitionSpeed = 10;
        this.dashTransitionSpeed = 15; // Fast transition for dash
        
        // Cover/peek state
        this.peekOffset = { x: 0, y: 0, z: 0 };
        this.targetPeekOffset = { x: 0, y: 0, z: 0 };
        this.peekTransitionSpeed = 12;
        
        // Store pivot point for projectile aiming
        this.aimPivot = new this.THREE.Vector3();
        this.aimDirection = new this.THREE.Vector3();
    }
    
    /**
     * Set the peek offset for cover system
     */
    setPeekOffset(offset) {
        this.targetPeekOffset.x = offset.x || 0;
        this.targetPeekOffset.y = offset.y || 0;
        this.targetPeekOffset.z = offset.z || 0;
    }
    
    /**
     * Reset peek offset when exiting cover
     */
    resetPeekOffset() {
        this.targetPeekOffset = { x: 0, y: 0, z: 0 };
    }
    
    startADS() {
        this.isAiming = true;
        this.targetFOV = this.adsFOV;
    }
    
    stopADS() {
        this.isAiming = false;
        this.targetFOV = this.normalFOV;
    }
    
    startDash() {
        this.isDashing = true;
    }
    
    stopDash() {
        this.isDashing = false;
    }
    
    update(delta, player, playerMesh, cameraRotation, currentHeight) {
        if (!player) return;
        
        const camera = this.game.camera;
        
        // Check dash state from game
        const isDashActive = this.game.abilityStates?.dash?.active || false;
        if (isDashActive && !this.isDashing) {
            this.startDash();
        } else if (!isDashActive && this.isDashing) {
            this.stopDash();
        }
        
        // Update peek offset from game's cover system
        if (this.game.isInCover && this.game.isPeeking) {
            const peekOffset = this.game.getCoverPeekOffset ? this.game.getCoverPeekOffset() : { x: 0, y: 0, z: 0 };
            this.setPeekOffset(peekOffset);
        } else {
            this.resetPeekOffset();
        }
        
        // Determine target offset based on state priority: Dash > ADS > Normal
        let targetOffset;
        let transitionSpeed;
        
        if (this.isDashing) {
            targetOffset = this.offsetDash;
            transitionSpeed = this.dashTransitionSpeed;
        } else if (this.isAiming) {
            targetOffset = this.offsetADS;
            transitionSpeed = this.aimTransitionSpeed;
        } else {
            targetOffset = this.offset;
            transitionSpeed = this.aimTransitionSpeed;
        }
        
        // Smooth transition for camera offset
        const lerpSpeed = transitionSpeed * (delta || 0.016);
        this.currentOffset.x += (targetOffset.x - this.currentOffset.x) * lerpSpeed;
        this.currentOffset.y += (targetOffset.y - this.currentOffset.y) * lerpSpeed;
        this.currentOffset.z += (targetOffset.z - this.currentOffset.z) * lerpSpeed;
        
        // Smooth transition for peek offset
        const peekLerpSpeed = this.peekTransitionSpeed * (delta || 0.016);
        this.peekOffset.x += (this.targetPeekOffset.x - this.peekOffset.x) * peekLerpSpeed;
        this.peekOffset.y += (this.targetPeekOffset.y - this.peekOffset.y) * peekLerpSpeed;
        this.peekOffset.z += (this.targetPeekOffset.z - this.peekOffset.z) * peekLerpSpeed;
        
        // FOV transition (skip if game is handling dash FOV)
        if (!this.isDashing) {
            const currentFOV = camera.fov;
            const newFOV = currentFOV + (this.targetFOV - currentFOV) * lerpSpeed;
            if (Math.abs(newFOV - currentFOV) > 0.01) {
                camera.fov = newFOV;
                camera.updateProjectionMatrix();
            }
        }
        
        // === PIVOT POINT: Fixed at player's right shoulder ===
        // The pivot stays at the shoulder regardless of where camera is looking
        const shoulderHeight = currentHeight * 0.75;
        const shoulderOffsetRight = 0.45;
        
        // Shoulder position rotates with player body (which follows yaw)
        const bodyYaw = cameraRotation.y;
        const shoulderRightX = Math.cos(bodyYaw);
        const shoulderRightZ = -Math.sin(bodyYaw);
        
        // Apply peek offset for cover system
        let pivotX = player.x + shoulderRightX * shoulderOffsetRight + this.peekOffset.x;
        let pivotY = player.y + shoulderHeight + this.peekOffset.y;
        let pivotZ = player.z + shoulderRightZ * shoulderOffsetRight + this.peekOffset.z;
        
        // Store the aim pivot for projectile system to use
        this.aimPivot.set(pivotX, pivotY, pivotZ);
        
        // === CAMERA ORBIT: Camera orbits around the pivot on Y-axis ===
        const pitch = -cameraRotation.x; // Up/down look angle (X-axis rotation) - inverted for natural feel
        const yaw = cameraRotation.y;    // Left/right orbit angle (Y-axis rotation) - same as player rotation
        
        const cameraDistance = this.currentOffset.z;
        const heightOffset = this.currentOffset.y;
        
        // Camera orbits around pivot - Y-axis orbit (horizontal circle)
        // When yaw changes, camera moves in a circle around the pivot
        const cosP = Math.cos(pitch);
        const sinP = Math.sin(pitch);
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        
        // Calculate camera position on orbit around pivot
        // Camera is BEHIND the pivot point, orbiting on Y-axis
        // Pitch affects both height and depth of camera
        let cameraX = pivotX + sinY * cameraDistance * cosP;
        let cameraY = pivotY + heightOffset + sinP * cameraDistance;
        let cameraZ = pivotZ + cosY * cameraDistance * cosP;
        
        // Camera collision detection - raycast from pivot to camera
        const pivotVec = new this.THREE.Vector3(pivotX, pivotY, pivotZ);
        const cameraVec = new this.THREE.Vector3(cameraX, cameraY, cameraZ);
        const direction = cameraVec.clone().sub(pivotVec).normalize();
        const maxDistance = pivotVec.distanceTo(cameraVec);
        
        const raycaster = new this.THREE.Raycaster(pivotVec, direction, 0.1, maxDistance);
        const colliders = this.game.scene.children.filter(obj => 
            obj.isMesh && obj !== this.game.playerMesh && !obj.userData?.isProjectile
        );
        const intersects = raycaster.intersectObjects(colliders, true);
        
        if (intersects.length > 0) {
            // Pull camera closer to avoid obstruction
            const hitDistance = Math.max(0.3, intersects[0].distance - 0.2);
            cameraX = pivotX + direction.x * hitDistance;
            cameraY = pivotY + direction.y * hitDistance;
            cameraZ = pivotZ + direction.z * hitDistance;
        }
        
        camera.position.set(cameraX, cameraY, cameraZ);
        
        // Ensure camera's up vector is world Y-axis to prevent roll
        camera.up.set(0, 1, 0);
        
        // Camera looks at the pivot point (orbiting camera always faces the pivot)
        // With up vector set to Y-axis, lookAt will rotate around Y for left/right
        camera.lookAt(pivotX, pivotY, pivotZ);
        
        // Calculate aim direction (from pivot forward, in the direction player faces)
        // This is the direction the crosshair is pointing (through the pivot)
        this.aimDirection.set(-sinY, 0, -cosY).normalize();
        
        // Update player mesh - Y-axis rotation follows camera yaw exactly
        if (playerMesh) {
            playerMesh.position.set(player.x, player.y, player.z);
            // Player body rotates horizontally with camera yaw
            playerMesh.rotation.y = cameraRotation.y;
        }
        
        // Update weapon aim - weapon rotates to match camera rotation (both pitch and yaw)
        this.updateWeaponAim(pitch, cameraRotation.y);
    }
    
    /**
     * Update weapon model rotation to match camera pitch
     * The weapon tilts up/down based on where the camera is looking
     * Note: Yaw rotation is handled by the player mesh which the weapon is attached to
     */
    updateWeaponAim(pitch, yaw) {
        const weaponSystem = this.game.weaponSystem;
        if (!weaponSystem || !weaponSystem.weaponModel) return;
        
        const weapon = weaponSystem.weaponModel;
        
        // Store the aim pitch for recoil system to use
        weapon.userData.aimPitch = pitch;
        weapon.userData.aimYaw = yaw;
        
        // Apply pitch rotation to weapon for vertical aiming
        // The weapon's base rotation is -0.1, we add the camera pitch on top
        const baseRotationX = -0.1;
        
        // Get recoil offset if active
        const recoilOffset = weaponSystem.getRecoilOffset ? weaponSystem.getRecoilOffset() : 0;
        
        // Weapon pitch matches camera pitch - yaw is inherited from player mesh
        weapon.rotation.x = baseRotationX - pitch - recoilOffset;
    }
    
    /**
     * Get the aim pivot point (where the crosshair is centered)
     */
    getAimPivot() {
        return this.aimPivot.clone();
    }
    
    /**
     * Get the aim direction (where the crosshair is pointing)
     */
    getAimDirection() {
        return this.aimDirection.clone();
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = CameraController;
}

