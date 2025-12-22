// AbilitySystem.js - Ability definitions, cooldowns, and activation

class AbilitySystem {
    constructor(game) {
        this.game = game;
        this.THREE = game.THREE;
        
        // Active abilities
        this.abilities = {
            slot1: 'dash',
            slot2: 'shield'
        };
        
        // Cooldowns (in ms)
        this.cooldowns = {
            dash: 0,
            wallClimb: 0,
            wallRide: 0,
            grapple: 0,
            slideBoost: 0,
            highJump: 0,
            groundPound: 0,
            shield: 0,
            invisibility: 0,
            trap: 0,
            grab: 0
        };
        
        // Cooldown durations
        this.cooldownDurations = {
            dash: 3000,
            wallClimb: 0,
            wallRide: 0,
            grapple: 8000,
            slideBoost: 4000,
            highJump: 2000,
            groundPound: 5000,
            shield: 15000,
            invisibility: 20000,
            trap: 12000,
            grab: 10000
        };
        
        // Ability states
        this.states = {
            dash: null,
            grapple: null,
            wallRide: null,
            shield: null,
            invisibility: null,
            trap: null,
            grab: null,
            groundPound: null
        };
        
        // Placed objects (traps, etc)
        this.placedObjects = [];
        
        // Current ability animation action
        this.currentAbilityAnimation = null;
    }
    
    setAbilities(slot1, slot2) {
        this.abilities.slot1 = slot1;
        this.abilities.slot2 = slot2;
    }
    
    /**
     * Play a custom ability animation if available
     * @param {string} abilityName - The ability name (e.g., 'dash', 'shield')
     */
    playAbilityAnimation(abilityName) {
        if (!this.game.customAnimationLoader || !this.game.playerMesh || !this.game.animationMixer) {
            return;
        }
        
        // Stop any current ability animation
        if (this.currentAbilityAnimation) {
            this.currentAbilityAnimation.fadeOut(0.1);
            this.currentAbilityAnimation = null;
        }
        
        // Try to play the ability animation
        this.currentAbilityAnimation = this.game.customAnimationLoader.playActionAnimation(
            abilityName,
            this.game.playerMesh,
            this.game.animationMixer,
            {
                speed: 1,
                fadeIn: 0.1,
                fadeOut: 0.2,
                loop: false
            }
        );
        
        if (this.currentAbilityAnimation) {
            console.log(`🎬 Playing ${abilityName} animation`);
        }
    }
    
    useAbility(slot) {
        const ability = this.abilities[slot];
        if (!ability) return false;
        
        const now = Date.now();
        if (this.cooldowns[ability] > now) {
            return false; // Still on cooldown
        }
        
        let activated = false;
        
        switch (ability) {
            case 'dash':
                activated = this.activateDash();
                break;
            case 'grapple':
                activated = this.activateGrapple();
                break;
            case 'highJump':
                activated = this.activateHighJump();
                break;
            case 'groundPound':
                activated = this.activateGroundPound();
                break;
            case 'shield':
                activated = this.activateShield();
                break;
            case 'invisibility':
                activated = this.activateInvisibility();
                break;
            case 'trap':
                activated = this.activateTrap();
                break;
            case 'grab':
                activated = this.activateGrab();
                break;
        }
        
        if (activated) {
            this.cooldowns[ability] = now + this.cooldownDurations[ability];
            this.updateCooldownUI(slot, ability);
        }
        
        return activated;
    }
    
    // Individual ability implementations
    activateDash() {
        // Play custom dash animation if available
        this.playAbilityAnimation('dash');
        
        const controller = this.game.playerController;
        const dashDistance = 10;
        const dashDuration = 0.2;
        
        let inputForward = 1;
        let inputRight = 0;
        
        const kb = this.game.keybindingSystem;
        const fwdKey = kb ? kb.getBinding('moveForward') : 'KeyW';
        const backKey = kb ? kb.getBinding('moveBack') : 'KeyS';
        const leftKey = kb ? kb.getBinding('moveLeft') : 'KeyA';
        const rightKey = kb ? kb.getBinding('moveRight') : 'KeyD';
        
        if (controller.keys[fwdKey]) inputForward = 1;
        if (controller.keys[backKey]) inputForward = -1;
        if (controller.keys[leftKey]) inputRight = -1;
        if (controller.keys[rightKey]) inputRight = 1;
        
        const len = Math.sqrt(inputForward * inputForward + inputRight * inputRight);
        if (len > 0) {
            inputForward /= len;
            inputRight /= len;
        }
        
        // Get camera pitch and yaw for 3D direction
        const pitch = controller.cameraRotation.x;
        const yaw = controller.cameraRotation.y;
        
        // 3D forward direction including vertical component
        const forwardX = -Math.sin(yaw) * Math.cos(pitch);
        const forwardY = Math.sin(pitch); // Looking up = dash up, looking down = dash down
        const forwardZ = -Math.cos(yaw) * Math.cos(pitch);
        
        // Right direction stays horizontal
        const rightX = Math.cos(yaw);
        const rightZ = -Math.sin(yaw);
        
        // Calculate dash direction (forward/back includes vertical, strafe is horizontal only)
        const dashDirX = inputForward * forwardX + inputRight * rightX;
        const dashDirY = inputForward * forwardY; // Only forward/back affects vertical
        const dashDirZ = inputForward * forwardZ + inputRight * rightZ;
        
        // Normalize the 3D direction
        const dirLen = Math.sqrt(dashDirX * dashDirX + dashDirY * dashDirY + dashDirZ * dashDirZ);
        
        this.states.dash = {
            active: true,
            direction: {
                x: dirLen > 0 ? dashDirX / dirLen : 0,
                y: dirLen > 0 ? dashDirY / dirLen : 0,
                z: dirLen > 0 ? dashDirZ / dirLen : 0
            },
            speed: dashDistance / dashDuration,
            duration: dashDuration,
            elapsed: 0,
            hitPlayers: new Set()
        };
        
        this.createDashEffect();
        
        // Broadcast dash
        if (this.game.app.network) {
            this.game.app.network.socket.emit('playerDash', {
                playerId: this.game.player.id,
                direction: this.states.dash.direction
            });
        }
        
        return true;
    }
    
    activateGrapple() {
        // Play custom grapple animation if available
        this.playAbilityAnimation('grapple');
        
        const controller = this.game.playerController;
        const camera = this.game.camera;
        
        const raycaster = new this.THREE.Raycaster();
        raycaster.setFromCamera(new this.THREE.Vector2(0, 0), camera);
        
        const intersects = raycaster.intersectObjects(this.game.scene.children, true);
        const validHit = intersects.find(hit => hit.distance < 30 && hit.distance > 2);
        
        if (validHit) {
            this.states.grapple = {
                active: true,
                targetPoint: validHit.point.clone(),
                speed: 35,
                arrived: false
            };
            
            this.createGrappleLine(validHit.point);
            return true;
        }
        
        return false;
    }
    
    activateHighJump() {
        // Play custom highJump animation if available
        this.playAbilityAnimation('highJump');
        
        const controller = this.game.playerController;
        if (controller.isGrounded) {
            controller.velocity.y = controller.jumpForce * 2;
            controller.isGrounded = false;
            return true;
        }
        return false;
    }
    
    activateGroundPound() {
        // Play custom groundPound animation if available
        this.playAbilityAnimation('groundPound');
        
        const controller = this.game.playerController;
        if (!controller.isGrounded) {
            this.states.groundPound = {
                active: true,
                speed: 50
            };
            return true;
        }
        return false;
    }
    
    activateShield() {
        // Play custom shield animation if available
        this.playAbilityAnimation('shield');
        
        this.states.shield = {
            active: true,
            duration: 3,
            elapsed: 0,
            damageBlocked: 0
        };
        
        this.createShieldEffect();
        return true;
    }
    
    activateInvisibility() {
        // Play custom invisibility animation if available
        this.playAbilityAnimation('invisibility');
        
        this.states.invisibility = {
            active: true,
            duration: 5,
            elapsed: 0
        };
        
        // Make player mesh semi-transparent
        if (this.game.playerMesh) {
            this.game.playerMesh.traverse(child => {
                if (child.material) {
                    child.material.transparent = true;
                    child.material.opacity = 0.2;
                }
            });
        }
        
        return true;
    }
    
    activateTrap() {
        // Play custom trap animation if available
        this.playAbilityAnimation('trap');
        
        const player = this.game.player;
        const trap = {
            position: new this.THREE.Vector3(player.x, player.y, player.z),
            ownerId: player.id,
            damage: 30,
            radius: 2,
            triggered: false
        };
        
        // Create trap visual
        const geo = new this.THREE.RingGeometry(0.3, 0.5, 16);
        const mat = new this.THREE.MeshBasicMaterial({ 
            color: 0xff0000, 
            side: this.THREE.DoubleSide,
            transparent: true,
            opacity: 0.5
        });
        const mesh = new this.THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.copy(trap.position);
        mesh.position.y += 0.05;
        
        this.game.scene.add(mesh);
        trap.mesh = mesh;
        
        this.placedObjects.push(trap);
        
        return true;
    }
    
    activateGrab() {
        // Play custom grab animation if available
        this.playAbilityAnimation('grab');
        
        // Check for nearby enemy players
        const player = this.game.player;
        
        for (const [id, other] of this.game.otherPlayers) {
            const dist = Math.sqrt(
                (player.x - other.x) ** 2 +
                (player.z - other.z) ** 2
            );
            
            if (dist < 2) {
                // Stun enemy
                if (this.game.app.network) {
                    this.game.app.network.sendElectroStun(id, 2000);
                }
                return true;
            }
        }
        
        return false;
    }
    
    // Update abilities each frame
    update(delta) {
        this.updateDash(delta);
        this.updateGrapple(delta);
        this.updateGroundPound(delta);
        this.updateShield(delta);
        this.updateInvisibility(delta);
        this.updateTraps(delta);
        this.updateCooldownsUI();
    }
    
    updateDash(delta) {
        const dash = this.states.dash;
        if (!dash?.active) return;
        
        const player = this.game.player;
        const controller = this.game.playerController;
        dash.elapsed += delta;
        
        // Move player in 3D (including vertical)
        player.x += dash.direction.x * dash.speed * delta;
        player.y += dash.direction.y * dash.speed * delta;
        player.z += dash.direction.z * dash.speed * delta;
        
        // Disable gravity during dash by resetting vertical velocity
        controller.velocity.y = 0;
        controller.isGrounded = false;
        
        // Check for dash damage
        this.checkDashHit();
        
        if (dash.elapsed >= dash.duration) {
            dash.active = false;
            this.states.dash = null;
        }
    }
    
    checkDashHit() {
        const dash = this.states.dash;
        if (!dash?.active) return;
        
        const player = this.game.player;
        const dashDamage = 25;
        
        for (const [id, other] of this.game.otherPlayers) {
            if (dash.hitPlayers.has(id)) continue;
            
            const dist = Math.sqrt(
                (player.x - other.x) ** 2 +
                (player.z - other.z) ** 2
            );
            
            if (dist < 1.5) {
                dash.hitPlayers.add(id);
                
                if (this.game.app.network) {
                    this.game.app.network.sendDashDamage(id, dashDamage);
                }
                
                this.game.projectileSystem.createHitEffect(
                    new this.THREE.Vector3(other.x, other.y + 1, other.z)
                );
                
                if (this.game.app.ui) {
                    this.game.app.ui.showHitMarker();
                }
            }
        }
    }
    
    updateGrapple(delta) {
        const grapple = this.states.grapple;
        if (!grapple?.active) return;
        
        const player = this.game.player;
        const controller = this.game.playerController;
        const target = grapple.targetPoint;
        
        const dir = new this.THREE.Vector3(
            target.x - player.x,
            target.y - player.y,
            target.z - player.z
        );
        const dist = dir.length();
        dir.normalize();
        
        if (dist < 1) {
            grapple.active = false;
            this.states.grapple = null;
            this.removeGrappleLine();
            return;
        }
        
        const speed = grapple.speed;
        player.x += dir.x * speed * delta;
        player.y += dir.y * speed * delta;
        player.z += dir.z * speed * delta;
        controller.velocity.y = 0;
        controller.isGrounded = false;
        
        this.updateGrappleLine();
    }
    
    updateGroundPound(delta) {
        const gp = this.states.groundPound;
        if (!gp?.active) return;
        
        const controller = this.game.playerController;
        controller.velocity.y = -gp.speed;
        
        if (controller.isGrounded) {
            gp.active = false;
            this.states.groundPound = null;
            this.createGroundPoundEffect();
        }
    }
    
    updateShield(delta) {
        const shield = this.states.shield;
        if (!shield?.active) return;
        
        shield.elapsed += delta;
        
        if (shield.elapsed >= shield.duration) {
            shield.active = false;
            this.states.shield = null;
            this.removeShieldEffect();
        }
    }
    
    updateInvisibility(delta) {
        const invis = this.states.invisibility;
        if (!invis?.active) return;
        
        invis.elapsed += delta;
        
        if (invis.elapsed >= invis.duration) {
            invis.active = false;
            this.states.invisibility = null;
            
            // Restore player visibility
            if (this.game.playerMesh) {
                this.game.playerMesh.traverse(child => {
                    if (child.material) {
                        child.material.opacity = 1;
                    }
                });
            }
        }
    }
    
    updateTraps(delta) {
        const player = this.game.player;
        
        for (let i = this.placedObjects.length - 1; i >= 0; i--) {
            const trap = this.placedObjects[i];
            
            // Check if enemy triggered trap
            for (const [id, other] of this.game.otherPlayers) {
                const dist = trap.position.distanceTo(
                    new this.THREE.Vector3(other.x, other.y, other.z)
                );
                
                if (dist < trap.radius && !trap.triggered) {
                    trap.triggered = true;
                    
                    if (this.game.app.network) {
                        this.game.app.network.sendPlayerHit(id, trap.damage, 'torso');
                    }
                    
                    // Remove trap
                    this.game.scene.remove(trap.mesh);
                    this.placedObjects.splice(i, 1);
                    break;
                }
            }
        }
    }
    
    // Visual effects
    createDashEffect() {
        const player = this.game.player;
        
        for (let i = 0; i < 10; i++) {
            const geo = new this.THREE.SphereGeometry(0.1, 8, 8);
            const mat = new this.THREE.MeshBasicMaterial({ 
                color: 0xffffff,
                transparent: true,
                opacity: 0.5
            });
            const particle = new this.THREE.Mesh(geo, mat);
            
            particle.position.set(
                player.x + (Math.random() - 0.5) * 0.5,
                player.y + Math.random() * 1.8,
                player.z + (Math.random() - 0.5) * 0.5
            );
            
            this.game.scene.add(particle);
            
            setTimeout(() => this.game.scene.remove(particle), 200);
        }
    }
    
    createGrappleLine(targetPoint) {
        const player = this.game.player;
        
        const points = [
            new this.THREE.Vector3(player.x, player.y + 1, player.z),
            targetPoint
        ];
        
        const geo = new this.THREE.BufferGeometry().setFromPoints(points);
        const mat = new this.THREE.LineBasicMaterial({ color: 0x00ff00 });
        this.grappleLine = new this.THREE.Line(geo, mat);
        this.game.scene.add(this.grappleLine);
    }
    
    updateGrappleLine() {
        if (!this.grappleLine || !this.states.grapple) return;
        
        const player = this.game.player;
        const points = [
            new this.THREE.Vector3(player.x, player.y + 1, player.z),
            this.states.grapple.targetPoint
        ];
        
        this.grappleLine.geometry.setFromPoints(points);
    }
    
    removeGrappleLine() {
        if (this.grappleLine) {
            this.game.scene.remove(this.grappleLine);
            this.grappleLine = null;
        }
    }
    
    createShieldEffect() {
        const player = this.game.player;
        
        const geo = new this.THREE.SphereGeometry(1.2, 16, 16);
        const mat = new this.THREE.MeshBasicMaterial({
            color: 0x00aaff,
            transparent: true,
            opacity: 0.3,
            side: this.THREE.DoubleSide
        });
        this.shieldMesh = new this.THREE.Mesh(geo, mat);
        
        if (this.game.playerMesh) {
            this.game.playerMesh.add(this.shieldMesh);
            this.shieldMesh.position.y = 0.9;
        }
    }
    
    removeShieldEffect() {
        if (this.shieldMesh && this.game.playerMesh) {
            this.game.playerMesh.remove(this.shieldMesh);
            this.shieldMesh = null;
        }
    }
    
    createGroundPoundEffect() {
        const player = this.game.player;
        
        const geo = new this.THREE.RingGeometry(0.5, 3, 32);
        const mat = new this.THREE.MeshBasicMaterial({
            color: 0xff6600,
            transparent: true,
            opacity: 0.8,
            side: this.THREE.DoubleSide
        });
        const ring = new this.THREE.Mesh(geo, mat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(player.x, player.y + 0.1, player.z);
        this.game.scene.add(ring);
        
        // Animate and remove
        let scale = 0.1;
        const animate = () => {
            scale += 0.1;
            ring.scale.set(scale, scale, 1);
            ring.material.opacity -= 0.05;
            
            if (ring.material.opacity > 0) {
                requestAnimationFrame(animate);
            } else {
                this.game.scene.remove(ring);
            }
        };
        animate();
    }
    
    updateCooldownUI(slot, ability) {
        if (this.game.app.ui) {
            this.game.app.ui.showAbilityCooldown(slot, this.cooldownDurations[ability] / 1000);
        }
    }
    
    updateCooldownsUI() {
        const now = Date.now();
        
        for (const slot of ['slot1', 'slot2']) {
            const ability = this.abilities[slot];
            const cooldownEnd = this.cooldowns[ability];
            
            if (cooldownEnd > now) {
                const remaining = (cooldownEnd - now) / 1000;
                // Update UI with remaining time
            }
        }
    }
    
    getCooldownPercent(ability) {
        const now = Date.now();
        const cooldownEnd = this.cooldowns[ability];
        const duration = this.cooldownDurations[ability];
        
        if (cooldownEnd <= now) return 0;
        
        return (cooldownEnd - now) / duration;
    }
    
    isShieldActive() {
        return this.states.shield?.active || false;
    }
    
    isInvisible() {
        return this.states.invisibility?.active || false;
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = AbilitySystem;
}

