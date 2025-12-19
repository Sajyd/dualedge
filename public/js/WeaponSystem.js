// WeaponSystem.js - Weapon management, shooting, and recoil

// Weapon type constants
const WEAPON_TYPE = {
    MELEE: 'melee',
    CLOSE_RANGE: 'closeRange',    // Shotguns, SMGs
    MID_RANGE: 'midRange',        // Pistols, Assault rifles
    LONG_RANGE: 'longRange'       // Snipers, Rockets
};

class WeaponSystem {
    constructor(game) {
        this.game = game;
        this.THREE = game.THREE;
        
        // Weapon definitions with full properties
        this.weapons = this.createWeaponDefinitions();
        
        // 2-slot weapon system: slot 0 = primary (gun), slot 1 = secondary (knife)
        this.weaponSlots = ['pistol', 'knife']; // Player starts with pistol (primary) and knife (secondary)
        this.currentSlot = 0; // Start with primary weapon (gun) selected
        this.currentWeapon = 'pistol';
        this.ammo = {};
        this.isReloading = false;
        this.lastShootTime = 0;
        this.lastMeleeTime = 0;
        
        // Melee attack state
        this.meleeState = {
            active: false,
            startTime: 0,
            duration: 0.3, // Faster melee attack
            hitDetected: false,
            damageApplied: false
        };
        
        // Recoil state
        this.recoilState = {
            active: false,
            startTime: 0,
            duration: 0.2,
            originalPosition: { x: 0.35, y: 1.3, z: 0.2 },
            kickAmount: 0,
            recovering: false
        };
        
        // Weapon model
        this.weaponModel = null;
        
        this.initAmmo();
    }
    
    // Expose weapon types for external use
    static get WEAPON_TYPE() {
        return WEAPON_TYPE;
    }
    
    createWeaponDefinitions() {
        return {
            knife: {
                name: 'Combat Knife',
                damage: 55,
                fireRate: 500,      // ms between attacks
                reloadTime: 0,      // No reload
                magSize: Infinity,
                maxAmmo: Infinity,
                spread: 0,
                auto: false,
                price: 0,
                range: 3.0,         // Melee range
                recoil: 0,
                projectileSpeed: 0, // Melee, no projectile
                description: 'Silent and deadly',
                melee: true,        // Flag for melee weapon
                weaponType: WEAPON_TYPE.MELEE,
                backstabMultiplier: 3.0 // Bonus damage from behind
            },
            pistol: {
                name: 'Pistol',
                damage: 25,
                fireRate: 400,      // ms between shots
                reloadTime: 1500,
                magSize: 12,
                maxAmmo: 48,
                spread: 0.02,
                auto: false,
                price: 0,
                range: 50,          // Effective range in units
                recoil: 0.015,      // Camera kick amount
                projectileSpeed: 280,
                description: 'Reliable sidearm',
                weaponType: WEAPON_TYPE.MID_RANGE
            },
            smg: {
                name: 'Vector SMG',
                damage: 18,
                fireRate: 80,
                reloadTime: 2000,
                magSize: 30,
                maxAmmo: 120,
                spread: 0.05,
                auto: true,
                price: 1500,
                range: 35,
                recoil: 0.008,
                projectileSpeed: 300,
                description: 'High fire rate, low damage',
                weaponType: WEAPON_TYPE.CLOSE_RANGE
            },
            assault: {
                name: 'AR-15',
                damage: 28,
                fireRate: 120,
                reloadTime: 2500,
                magSize: 25,
                maxAmmo: 100,
                spread: 0.03,
                auto: true,
                price: 2500,
                range: 60,
                recoil: 0.02,
                projectileSpeed: 320,
                description: 'Balanced assault rifle',
                weaponType: WEAPON_TYPE.MID_RANGE
            },
            shotgun: {
                name: 'Striker',
                damage: 15,         // per pellet
                fireRate: 800,
                reloadTime: 2500,
                magSize: 6,
                maxAmmo: 24,
                spread: 0.15,
                pellets: 8,
                auto: false,
                price: 2000,
                range: 15,          // Short range
                recoil: 0.05,       // High recoil
                projectileSpeed: 200,
                description: 'Devastating at close range',
                weaponType: WEAPON_TYPE.CLOSE_RANGE
            },
            sniper: {
                name: 'Longshot',
                damage: 100,
                fireRate: 1500,
                reloadTime: 3000,
                magSize: 5,
                maxAmmo: 20,
                spread: 0.005,
                auto: false,
                price: 4000,
                range: 150,         // Very long range
                recoil: 0.08,       // Very high recoil
                projectileSpeed: 500,
                description: 'One shot potential',
                weaponType: WEAPON_TYPE.LONG_RANGE
            },
            rocket: {
                name: 'Havoc RPG',
                damage: 120,
                fireRate: 2000,
                reloadTime: 3500,
                magSize: 1,
                maxAmmo: 6,
                spread: 0,
                explosive: true,
                explosionRadius: 5,
                auto: false,
                price: 5000,
                range: 80,
                recoil: 0.1,        // Massive recoil
                projectileSpeed: 80, // Slow projectile
                description: 'Explosive damage',
                weaponType: WEAPON_TYPE.LONG_RANGE
            }
        };
    }
    
    initAmmo() {
        for (const [key, weapon] of Object.entries(this.weapons)) {
            // Melee weapons don't need ammo tracking
            if (weapon.melee) {
                this.ammo[key] = {
                    mag: Infinity,
                    reserve: Infinity
                };
            } else {
                this.ammo[key] = {
                    mag: weapon.magSize,
                    reserve: weapon.maxAmmo
                };
            }
        }
    }
    
    getWeapon(name) {
        return this.weapons[name] || this.weapons.pistol;
    }
    
    getCurrentWeapon() {
        return this.weapons[this.currentWeapon];
    }
    
    canShoot() {
        const now = Date.now();
        const weapon = this.getCurrentWeapon();
        
        // Melee weapon check
        if (weapon.melee) {
            return !this.meleeState.active && 
                   now - this.lastMeleeTime >= weapon.fireRate;
        }
        
        return !this.isReloading && 
               this.ammo[this.currentWeapon].mag > 0 &&
               now - this.lastShootTime >= weapon.fireRate;
    }
    
    // Switch between weapon slots using X key
    cycleWeaponSlot() {
        if (this.isReloading || this.meleeState.active) return;
        
        // Find next valid slot
        let nextSlot = (this.currentSlot + 1) % 2;
        
        // Check if next slot has a weapon
        if (this.weaponSlots[nextSlot]) {
            this.currentSlot = nextSlot;
            this.currentWeapon = this.weaponSlots[nextSlot];
            this.updateWeaponModel();
            this.game.updateAmmoUI();
            this.game.updateWeaponSlotsUI();
        }
    }
    
    // Equip a weapon to a slot
    equipWeapon(weaponName) {
        if (!this.weapons[weaponName]) return false;
        
        const weapon = this.weapons[weaponName];
        
        // Knife is always in slot 1 (secondary) - can't re-equip knife
        if (weaponName === 'knife') return false;
        
        // Primary weapons (non-melee) go in slot 0
        if (weapon.weaponType !== WEAPON_TYPE.MELEE) {
            this.weaponSlots[0] = weaponName;
        }
        
        // Initialize ammo for new weapon if needed
        if (!this.ammo[weaponName]) {
            this.ammo[weaponName] = {
                mag: weapon.magSize,
                reserve: weapon.maxAmmo
            };
        }
        
        return true;
    }
    
    // Get weapons in slots for UI display
    getWeaponSlots() {
        return this.weaponSlots.map((weaponId, index) => {
            if (!weaponId) return null;
            const weapon = this.weapons[weaponId];
            return {
                id: weaponId,
                name: weapon.name,
                isSelected: index === this.currentSlot,
                isMelee: weapon.melee || false
            };
        });
    }
    
    shoot() {
        if (!this.canShoot()) return false;
        
        const weapon = this.getCurrentWeapon();
        
        // Handle melee attack
        if (weapon.melee) {
            return this.meleeAttack();
        }
        
        this.lastShootTime = Date.now();
        this.ammo[this.currentWeapon].mag--;
        
        // Apply camera recoil
        this.applyCameraRecoil(weapon.recoil);
        
        // Apply weapon model recoil
        this.applyWeaponRecoil(weapon.recoil);
        
        // Create muzzle flash
        this.createMuzzleFlash();
        
        // Auto reload when empty
        if (this.ammo[this.currentWeapon].mag === 0) {
            this.reload();
        }
        
        return weapon;
    }
    
    meleeAttack() {
        const weapon = this.getCurrentWeapon();
        this.lastMeleeTime = Date.now();
        
        // Start melee animation
        this.meleeState = {
            active: true,
            startTime: Date.now(),
            duration: 0.3,
            hitDetected: false,
            damageApplied: false
        };
        
        // Animate knife swing
        this.animateKnifeSwing();
        
        return weapon;
    }
    
    // Get knife damage for dash ability - returns knife damage if knife is equipped
    getKnifeDamageForDash() {
        const knife = this.weapons.knife;
        // Check if knife is in our weapon slots
        if (this.weaponSlots.includes('knife')) {
            return knife.damage;
        }
        return 0; // No knife, no dash damage bonus
    }
    
    // Check if player has knife equipped (for dash damage)
    hasKnifeEquipped() {
        return this.currentWeapon === 'knife';
    }
    
    // Get the knife weapon data
    getKnifeWeapon() {
        return this.weapons.knife;
    }
    
    // Check if a weapon is close range type
    isCloseRangeWeapon(weaponName = null) {
        const weapon = weaponName ? this.weapons[weaponName] : this.getCurrentWeapon();
        return weapon && (weapon.weaponType === WEAPON_TYPE.CLOSE_RANGE || weapon.weaponType === WEAPON_TYPE.MELEE);
    }
    
    // Check if a weapon is long range type
    isLongRangeWeapon(weaponName = null) {
        const weapon = weaponName ? this.weapons[weaponName] : this.getCurrentWeapon();
        return weapon && weapon.weaponType === WEAPON_TYPE.LONG_RANGE;
    }
    
    // Get weapon type
    getWeaponType(weaponName = null) {
        const weapon = weaponName ? this.weapons[weaponName] : this.getCurrentWeapon();
        return weapon ? weapon.weaponType : null;
    }
    
    animateKnifeSwing() {
        if (!this.weaponModel) return;
        
        const startRotation = this.weaponModel.rotation.z;
        const startTime = Date.now();
        const swingDuration = 200; // ms
        
        const animateSwing = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(elapsed / swingDuration, 1);
            
            if (progress < 0.5) {
                // Swing forward
                const swingProgress = progress * 2;
                this.weaponModel.rotation.z = startRotation - Math.PI * 0.4 * swingProgress;
                this.weaponModel.position.z = this.recoilState.originalPosition.z - 0.3 * swingProgress;
            } else {
                // Return to original
                const returnProgress = (progress - 0.5) * 2;
                this.weaponModel.rotation.z = startRotation - Math.PI * 0.4 * (1 - returnProgress);
                this.weaponModel.position.z = this.recoilState.originalPosition.z - 0.3 * (1 - returnProgress);
            }
            
            if (progress < 1) {
                requestAnimationFrame(animateSwing);
            } else {
                this.weaponModel.rotation.z = startRotation;
                this.weaponModel.position.z = this.recoilState.originalPosition.z;
                this.meleeState.active = false;
            }
        };
        
        requestAnimationFrame(animateSwing);
    }
    
    // Check for melee hit - returns hit data or null
    // Called continuously during melee attack window
    checkMeleeHit(player, otherPlayers, camera, cameraRotation) {
        // Only check during the damage window of the melee attack (first half of animation)
        if (!this.meleeState.active) return null;
        if (this.meleeState.damageApplied) return null;
        
        const elapsed = (Date.now() - this.meleeState.startTime) / 1000;
        const damageWindowEnd = this.meleeState.duration * 0.6; // 60% of attack is damage window
        
        if (elapsed > damageWindowEnd) return null;
        
        const weapon = this.getCurrentWeapon();
        if (!weapon.melee) return null;
        
        const playerPos = new this.THREE.Vector3(player.x, player.y + 1, player.z);
        
        // Get direction player is facing
        const direction = new this.THREE.Vector3(
            -Math.sin(cameraRotation.y),
            0,
            -Math.cos(cameraRotation.y)
        );
        
        let closestHit = null;
        let closestDist = weapon.range;
        
        for (const [id, other] of otherPlayers) {
            const otherPos = new this.THREE.Vector3(other.x, other.y + 1, other.z);
            const toOther = otherPos.clone().sub(playerPos);
            const dist = toOther.length();
            
            if (dist > weapon.range) continue;
            
            // Check if target is roughly in front (wider arc for melee - 120 degrees)
            toOther.normalize();
            const dot = direction.dot(toOther);
            
            if (dot > 0.2 && dist < closestDist) { // Wider angle for melee
                closestDist = dist;
                
                // Check for backstab (if attacking from behind)
                let isBackstab = false;
                if (other.rotation !== undefined) {
                    const otherFacing = new this.THREE.Vector3(
                        -Math.sin(other.rotation),
                        0,
                        -Math.cos(other.rotation)
                    );
                    // If we're behind them (they're facing away from us)
                    const behindDot = otherFacing.dot(toOther);
                    isBackstab = behindDot > 0.5; // Attacking from behind
                }
                
                const damage = isBackstab ? weapon.damage * weapon.backstabMultiplier : weapon.damage;
                
                closestHit = {
                    targetId: id,
                    damage: damage,
                    isBackstab: isBackstab,
                    position: otherPos,
                    weaponType: weapon.weaponType
                };
            }
        }
        
        if (closestHit) {
            this.meleeState.damageApplied = true;
            this.meleeState.hitDetected = true;
        }
        
        return closestHit;
    }
    
    // Perform an instant melee check (for dash attacks)
    // This doesn't require a melee attack to be active
    instantMeleeCheck(player, otherPlayers, cameraRotation, range = null, damage = null) {
        const knife = this.weapons.knife;
        const checkRange = range || knife.range * 1.5; // Slightly larger range for dash
        const baseDamage = damage || knife.damage;
        
        const playerPos = new this.THREE.Vector3(player.x, player.y + 1, player.z);
        
        // Get direction player is facing/dashing
        const direction = new this.THREE.Vector3(
            -Math.sin(cameraRotation.y),
            0,
            -Math.cos(cameraRotation.y)
        );
        
        let closestHit = null;
        let closestDist = checkRange;
        
        for (const [id, other] of otherPlayers) {
            const otherPos = new this.THREE.Vector3(other.x, other.y + 1, other.z);
            const toOther = otherPos.clone().sub(playerPos);
            const dist = toOther.length();
            
            if (dist > checkRange) continue;
            
            // Check if target is roughly in front (within dash direction)
            toOther.normalize();
            const dot = direction.dot(toOther);
            
            if (dot > 0.5 && dist < closestDist) { // Must be in front during dash
                closestDist = dist;
                
                closestHit = {
                    targetId: id,
                    damage: baseDamage,
                    isBackstab: false,
                    position: otherPos,
                    isDashAttack: true
                };
            }
        }
        
        return closestHit;
    }
    
    applyCameraRecoil(amount) {
        // Kick camera up
        this.game.cameraRotation.x -= amount + Math.random() * amount * 0.5;
    }
    
    applyWeaponRecoil(amount) {
        if (!this.weaponModel) return;
        
        this.recoilState.active = true;
        this.recoilState.startTime = Date.now();
        this.recoilState.kickAmount = amount * 8; // Scale for visual effect
        this.recoilState.recovering = false;
        this.recoilState.recoilAmount = amount; // Store for update function
        
        // Set duration: kick phase + recovery phase
        // Kick phase is quick (~0.05s), recovery is based on recoil amount
        this.recoilState.kickDuration = 0.05; // Quick kick up
        this.recoilState.recoveryDuration = Math.max(0.15, amount * 3); // Recovery time
        this.recoilState.duration = this.recoilState.kickDuration + this.recoilState.recoveryDuration;
    }
    
    updateRecoil(delta) {
        if (!this.recoilState.active || !this.weaponModel) return;
        
        const elapsed = (Date.now() - this.recoilState.startTime) / 1000;
        const kickDuration = this.recoilState.kickDuration;
        const recoveryDuration = this.recoilState.recoveryDuration;
        const totalDuration = this.recoilState.duration;
        const recoilAmount = this.recoilState.recoilAmount;
        
        const targetY = this.recoilState.originalPosition.y;
        const targetZ = this.recoilState.originalPosition.z;
        
        // Max kick values
        const maxKickY = recoilAmount * 3; // How high the gun kicks up
        const maxKickZ = this.recoilState.kickAmount * 0.5; // How far back
        const maxRotationKick = recoilAmount * 4; // Rotation kick (gun tilts up)
        
        // Store the current aim rotation (set by CameraController) so we can add recoil on top
        const currentAimPitch = this.weaponModel.userData.aimPitch || 0;
        const baseRotation = -0.1 - currentAimPitch;
        
        if (elapsed >= totalDuration) {
            // Recoil finished, snap back to original position
            this.weaponModel.position.x = this.recoilState.originalPosition.x;
            this.weaponModel.position.y = targetY;
            this.weaponModel.position.z = targetZ;
            // Don't override rotation.x here - let CameraController handle it
            this.recoilState.active = false;
            return;
        }
        
        if (elapsed < kickDuration) {
            // PHASE 1: Quick kick UP
            const kickProgress = elapsed / kickDuration;
            const easeOut = 1 - Math.pow(1 - kickProgress, 2); // Quick ease out for snappy kick
        
            // Animate kick upward
            this.weaponModel.position.y = targetY + (maxKickY * easeOut);
            this.weaponModel.position.z = targetZ - (maxKickZ * easeOut);
            // Add recoil rotation on top of current aim pitch
            this.weaponModel.userData.recoilOffset = maxRotationKick * easeOut;
        } else {
            // PHASE 2: Smooth recovery DOWN to original position
            const recoveryElapsed = elapsed - kickDuration;
            const recoveryProgress = recoveryElapsed / recoveryDuration;
            const easeOut = 1 - Math.pow(1 - recoveryProgress, 3); // Cubic ease out for smooth settle
            
            // Animate back down from max kick to original
            this.weaponModel.position.y = targetY + maxKickY * (1 - easeOut);
            this.weaponModel.position.z = targetZ - maxKickZ * (1 - easeOut);
            // Add recoil rotation on top of current aim pitch
            this.weaponModel.userData.recoilOffset = maxRotationKick * (1 - easeOut);
        }
    }
    
    /**
     * Get the current recoil rotation offset for the weapon
     */
    getRecoilOffset() {
        if (!this.weaponModel) return 0;
        return this.weaponModel.userData.recoilOffset || 0;
    }
    
    update(delta) {
        this.updateRecoil(delta);
        this.updateWeaponSway(delta);
        this.updateMeleeState(delta);
    }
    
    updateMeleeState(delta) {
        if (!this.meleeState.active) return;
        
        const elapsed = (Date.now() - this.meleeState.startTime) / 1000;
        if (elapsed >= this.meleeState.duration) {
            this.meleeState.active = false;
            this.meleeState.hitDetected = false;
            this.meleeState.damageApplied = false;
        }
    }
    
    updateWeaponSway(delta) {
        if (!this.weaponModel || this.recoilState.active) return;
        
        // Subtle sway when not recoiling
        const swayX = Math.sin(Date.now() * 0.003) * 0.005;
        const swayY = Math.cos(Date.now() * 0.005) * 0.003;
        
        this.weaponModel.position.x = this.recoilState.originalPosition.x + swayX;
        this.weaponModel.position.y = this.recoilState.originalPosition.y + swayY;
    }
    
    reload() {
        if (this.isReloading) return;
        
        const weapon = this.getCurrentWeapon();
        
        // Melee weapons don't reload
        if (weapon.melee) return;
        
        const ammoData = this.ammo[this.currentWeapon];
        
        if (ammoData.mag === weapon.magSize || ammoData.reserve === 0) return;
        
        this.isReloading = true;
        
        setTimeout(() => {
            const needed = weapon.magSize - ammoData.mag;
            const available = Math.min(needed, ammoData.reserve);
            
            ammoData.mag += available;
            ammoData.reserve -= available;
            
            this.isReloading = false;
            this.game.updateAmmoUI();
        }, weapon.reloadTime);
    }
    
    switchWeapon(weaponName) {
        if (!this.weapons[weaponName] || this.isReloading || this.meleeState.active) return;
        
        // Check if weapon is in one of our slots
        const slotIndex = this.weaponSlots.indexOf(weaponName);
        if (slotIndex === -1) {
            // Try to equip it if we own it
            if (this.game.inventory.weapons.includes(weaponName)) {
                if (this.equipWeapon(weaponName)) {
                    // Switch to the newly equipped weapon
                    const newSlotIndex = this.weaponSlots.indexOf(weaponName);
                    if (newSlotIndex !== -1) {
                        this.currentSlot = newSlotIndex;
                        this.currentWeapon = weaponName;
                    }
                }
            }
            return;
        }
        
        this.currentSlot = slotIndex;
        this.currentWeapon = weaponName;
        this.updateWeaponModel();
        this.game.updateAmmoUI();
        if (this.game.updateWeaponSlotsUI) {
            this.game.updateWeaponSlotsUI();
        }
    }
    
    createWeaponModel(scene, playerMesh) {
        this.scene = scene;
        this.playerMesh = playerMesh;
        
        const weapon = this.getCurrentWeapon();
        
        if (weapon.melee) {
            this.createKnifeModel();
        } else {
            this.createGunModel();
        }
        
        // Position on player's right side
        this.weaponModel.position.set(
            this.recoilState.originalPosition.x,
            this.recoilState.originalPosition.y,
            this.recoilState.originalPosition.z
        );
        this.weaponModel.rotation.x = -0.1;
        
        if (playerMesh) {
            playerMesh.add(this.weaponModel);
        } else {
            scene.add(this.weaponModel);
        }
        
        return this.weaponModel;
    }
    
    createKnifeModel() {
        const weaponGroup = new this.THREE.Group();
        
        // Knife blade
        const bladeShape = new this.THREE.Shape();
        bladeShape.moveTo(0, 0);
        bladeShape.lineTo(0.02, 0.25);
        bladeShape.lineTo(0, 0.3);
        bladeShape.lineTo(-0.02, 0.25);
        bladeShape.lineTo(0, 0);
        
        const bladeGeo = new this.THREE.ExtrudeGeometry(bladeShape, {
            depth: 0.01,
            bevelEnabled: false
        });
        const bladeMat = new this.THREE.MeshStandardMaterial({
            color: 0xc0c0c0,
            roughness: 0.2,
            metalness: 0.9
        });
        const blade = new this.THREE.Mesh(bladeGeo, bladeMat);
        blade.rotation.x = -Math.PI / 2;
        blade.position.z = -0.15;
        weaponGroup.add(blade);
        
        // Knife handle
        const handleGeo = new this.THREE.BoxGeometry(0.025, 0.12, 0.03);
        const handleMat = new this.THREE.MeshStandardMaterial({
            color: 0x2a2a2a,
            roughness: 0.8,
            metalness: 0.1
        });
        const handle = new this.THREE.Mesh(handleGeo, handleMat);
        handle.position.y = -0.06;
        weaponGroup.add(handle);
        
        // Guard
        const guardGeo = new this.THREE.BoxGeometry(0.06, 0.015, 0.025);
        const guard = new this.THREE.Mesh(guardGeo, bladeMat);
        guard.position.y = 0;
        weaponGroup.add(guard);
        
        this.weaponModel = weaponGroup;
    }
    
    createGunModel() {
        const weaponGroup = new this.THREE.Group();
        
        // Gun body
        const gunGeo = new this.THREE.BoxGeometry(0.08, 0.12, 0.35);
        const gunMat = new this.THREE.MeshStandardMaterial({
            color: 0x3d3d3d,
            roughness: 0.4,
            metalness: 0.7
        });
        const gun = new this.THREE.Mesh(gunGeo, gunMat);
        weaponGroup.add(gun);
        
        // Barrel
        const barrelGeo = new this.THREE.CylinderGeometry(0.015, 0.02, 0.2, 8);
        const barrel = new this.THREE.Mesh(barrelGeo, gunMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.z = -0.25;
        weaponGroup.add(barrel);
        
        // Handle
        const handleGeo = new this.THREE.BoxGeometry(0.06, 0.15, 0.08);
        const handle = new this.THREE.Mesh(handleGeo, gunMat);
        handle.position.y = -0.1;
        handle.position.z = 0.08;
        handle.rotation.x = 0.3;
        weaponGroup.add(handle);
        
        this.weaponModel = weaponGroup;
    }
    
    updateWeaponModel() {
        const weapon = this.getCurrentWeapon();
        
        // Remove old weapon model
        if (this.weaponModel) {
            if (this.playerMesh) {
                this.playerMesh.remove(this.weaponModel);
            } else if (this.scene) {
                this.scene.remove(this.weaponModel);
            }
        }
        
        // Create new weapon model based on type
        if (weapon.melee) {
            this.createKnifeModel();
        } else {
            this.createGunModel();
            
            // Apply color based on weapon
            const colors = {
                pistol: 0x2a2a2a,
                smg: 0x3a3a3a,
                assault: 0x4a4a4a,
                shotgun: 0x5a4a3a,
                sniper: 0x2a3a4a,
                rocket: 0x4a3a2a
            };
            
            const color = colors[this.currentWeapon] || 0x2a2a2a;
            
            if (this.weaponModel && this.weaponModel.children[0]) {
                this.weaponModel.children[0].material.color.setHex(color);
            }
        }
        
        // Position and attach to player
        this.weaponModel.position.set(
            this.recoilState.originalPosition.x,
            this.recoilState.originalPosition.y,
            this.recoilState.originalPosition.z
        );
        this.weaponModel.rotation.x = -0.1;
        this.weaponModel.rotation.z = 0;
        
        if (this.playerMesh) {
            this.playerMesh.add(this.weaponModel);
        } else if (this.scene) {
            this.scene.add(this.weaponModel);
        }
    }
    
    createMuzzleFlash() {
        if (!this.weaponModel) return;
        
        const flashGeo = new this.THREE.SphereGeometry(0.08, 8, 8);
        const flashMat = new this.THREE.MeshBasicMaterial({ 
            color: 0xffaa00,
            transparent: true,
            opacity: 0.9
        });
        const flash = new this.THREE.Mesh(flashGeo, flashMat);
        flash.position.set(0, 0, -0.4);
        
        this.weaponModel.add(flash);
        setTimeout(() => {
            if (this.weaponModel) {
                this.weaponModel.remove(flash);
            }
        }, 50);
    }
    
    getAmmo() {
        const weapon = this.getCurrentWeapon();
        if (weapon.melee) {
            return { mag: '∞', reserve: '∞', isMelee: true };
        }
        return this.ammo[this.currentWeapon];
    }
    
    isMeleeWeapon() {
        const weapon = this.getCurrentWeapon();
        return weapon && weapon.melee;
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = WeaponSystem;
}

