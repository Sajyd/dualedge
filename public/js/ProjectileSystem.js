// ProjectileSystem.js - Projectile creation, movement, and hit detection

class ProjectileSystem {
    constructor(game) {
        this.game = game;
        this.THREE = game.THREE;
        this.projectiles = [];
        
        // Bullet hole decals
        this.bulletHoles = [];
        this.maxBulletHoles = 100; // Max number of bullet holes before removing old ones
        this.bulletHoleLifetime = 60000; // 60 seconds before fade out
    }
    
    createProjectile(weapon, player, camera, cameraRotation, isAiming) {
        // Check if this is a multi-pellet weapon (shotgun)
        const pelletCount = weapon.pellets || 1;
        
        // For shotguns, create multiple pellets
        if (pelletCount > 1) {
            return this.createShotgunPellets(weapon, player, camera, cameraRotation, isAiming, pelletCount);
        }
        
        const spread = weapon.spread * (isAiming ? 0.3 : 1);
        
        // Get the aim pivot from camera controller for accurate targeting
        let targetPoint;
        const cameraController = this.game.cameraController;
        
        // Build list of objects to raycast against, excluding player and their children
        const raycastTargets = this.getValidRaycastTargets();
        
        // Raycast from camera center through the aim pivot to find target point
        const raycaster = new this.THREE.Raycaster();
        raycaster.setFromCamera(new this.THREE.Vector2(0, 0), camera);
        
        const intersects = raycaster.intersectObjects(raycastTargets, true);
        
        // Find first valid hit (should already exclude player, but double check distance)
        const validHit = intersects.find(hit => hit.distance > 1);
        
        if (validHit) {
            targetPoint = validHit.point.clone();
        } else {
            // Use camera's aim direction to project a far point
            // The camera looks at the pivot, so forward is toward the pivot and beyond
            const aimDir = cameraController ? cameraController.getAimDirection() : null;
            if (aimDir) {
                const pivot = cameraController.getAimPivot();
                targetPoint = pivot.clone().add(aimDir.multiplyScalar(200));
            } else {
                const farPoint = new this.THREE.Vector3(0, 0, -200);
                farPoint.applyQuaternion(camera.quaternion);
                targetPoint = camera.position.clone().add(farPoint);
            }
        }
        
        // Start position from weapon - offset to the right side and forward
        // Use the camera rotation to properly position the muzzle
        const cosY = Math.cos(cameraRotation.y);
        const sinY = Math.sin(cameraRotation.y);
        const pitch = cameraRotation.x;
        
        // Weapon offset: slightly right, at shoulder height, forward based on pitch
        const rightOffset = 0.35;  // Offset to the right
        const heightBase = 1.4;    // Base height at shoulder level
        const forwardOffset = 0.5; // Forward from player center
        
        // Calculate muzzle position accounting for vertical aim
        const startPos = new this.THREE.Vector3(
            player.x + cosY * rightOffset - sinY * forwardOffset,
            player.y + heightBase + Math.sin(pitch) * 0.2, // Slight vertical adjustment based on pitch
            player.z - sinY * rightOffset - cosY * forwardOffset
        );
        
        // Direction from start to target - this ensures projectiles go where crosshair points
        const direction = targetPoint.clone().sub(startPos).normalize();
        
        // Apply spread
        direction.x += (Math.random() - 0.5) * spread;
        direction.y += (Math.random() - 0.5) * spread;
        direction.z += (Math.random() - 0.5) * spread;
        direction.normalize();
        
        const projectile = {
            position: startPos.clone(),
            direction: direction,
            speed: weapon.projectileSpeed || 250,
            damage: weapon.damage,
            range: weapon.range || 100,
            distanceTraveled: 0,
            ownerId: player.id,
            explosive: weapon.explosive,
            explosionRadius: weapon.explosionRadius,
            isLocal: true
        };
        
        // Create visual tracer (line style)
        const tracerMesh = this.createTracerMesh(direction, 0xffff66, 0xff8800);
        tracerMesh.position.copy(projectile.position);
        
        this.game.scene.add(tracerMesh);
        projectile.mesh = tracerMesh;
        
        this.projectiles.push(projectile);
        
        return { startPos, direction };
    }
    
    /**
     * Create multiple pellets for shotgun weapons
     * Each pellet has its own random spread within the weapon's spread cone
     */
    createShotgunPellets(weapon, player, camera, cameraRotation, isAiming, pelletCount) {
        const baseSpread = weapon.spread * (isAiming ? 0.5 : 1); // Less reduction for shotgun when aiming
        
        // Get the aim pivot from camera controller for accurate targeting
        let targetPoint;
        const cameraController = this.game.cameraController;
        
        // Build list of objects to raycast against, excluding player and their children
        const raycastTargets = this.getValidRaycastTargets();
        
        // Raycast from camera center through the aim pivot to find target point
        const raycaster = new this.THREE.Raycaster();
        raycaster.setFromCamera(new this.THREE.Vector2(0, 0), camera);
        
        const intersects = raycaster.intersectObjects(raycastTargets, true);
        
        // Find first valid hit
        const validHit = intersects.find(hit => hit.distance > 1);
        
        if (validHit) {
            targetPoint = validHit.point.clone();
        } else {
            const aimDir = cameraController ? cameraController.getAimDirection() : null;
            if (aimDir) {
                const pivot = cameraController.getAimPivot();
                targetPoint = pivot.clone().add(aimDir.multiplyScalar(200));
            } else {
                const farPoint = new this.THREE.Vector3(0, 0, -200);
                farPoint.applyQuaternion(camera.quaternion);
                targetPoint = camera.position.clone().add(farPoint);
            }
        }
        
        // Calculate muzzle position
        const cosY = Math.cos(cameraRotation.y);
        const sinY = Math.sin(cameraRotation.y);
        const pitch = cameraRotation.x;
        
        const rightOffset = 0.35;
        const heightBase = 1.4;
        const forwardOffset = 0.5;
        
        const startPos = new this.THREE.Vector3(
            player.x + cosY * rightOffset - sinY * forwardOffset,
            player.y + heightBase + Math.sin(pitch) * 0.2,
            player.z - sinY * rightOffset - cosY * forwardOffset
        );
        
        // Base direction from start to target
        const baseDirection = targetPoint.clone().sub(startPos).normalize();
        
        // Create pellets in a cone pattern
        for (let i = 0; i < pelletCount; i++) {
            // Random angle within spread cone
            const angle = Math.random() * Math.PI * 2;
            const radiusRatio = Math.sqrt(Math.random()); // Square root for uniform distribution in circle
            const spreadAmount = baseSpread * radiusRatio;
            
            // Create spread vector perpendicular to direction
            const up = new this.THREE.Vector3(0, 1, 0);
            const right = new this.THREE.Vector3().crossVectors(baseDirection, up).normalize();
            const actualUp = new this.THREE.Vector3().crossVectors(right, baseDirection).normalize();
            
            // Apply spread in circular pattern
            const direction = baseDirection.clone();
            direction.add(right.clone().multiplyScalar(Math.cos(angle) * spreadAmount));
            direction.add(actualUp.clone().multiplyScalar(Math.sin(angle) * spreadAmount));
            direction.normalize();
            
            const projectile = {
                position: startPos.clone(),
                direction: direction,
                speed: weapon.projectileSpeed || 200,
                damage: weapon.damage, // Each pellet does individual damage
                range: weapon.range || 15, // Shotgun has short effective range
                distanceTraveled: 0,
                ownerId: player.id,
                explosive: false,
                isLocal: true,
                isShotgunPellet: true
            };
            
            // Create tracer with orange color for shotgun
            const tracerMesh = this.createShotgunTracerMesh(direction);
            tracerMesh.position.copy(projectile.position);
            
            this.game.scene.add(tracerMesh);
            projectile.mesh = tracerMesh;
            
            this.projectiles.push(projectile);
        }
        
        // Return the first pellet's data for network sync
        return { startPos, direction: baseDirection, pelletCount };
    }
    
    /**
     * Create a smaller tracer for shotgun pellets
     */
    createShotgunTracerMesh(direction) {
        const geo = new this.THREE.SphereGeometry(0.03, 3, 3);
        const mat = new this.THREE.MeshBasicMaterial({ color: 0xff6600 });
        const tracer = new this.THREE.Mesh(geo, mat);
        
        // Smaller scale for pellets
        tracer.scale.set(1, 1, 15);
        
        // Align with direction
        tracer.quaternion.setFromUnitVectors(
            new this.THREE.Vector3(0, 0, 1),
            direction
        );
        
        return tracer;
    }
    
    createRemoteProjectile(data) {
        const startPos = new this.THREE.Vector3(data.origin.x, data.origin.y, data.origin.z);
        const direction = new this.THREE.Vector3(data.direction.x, data.direction.y, data.direction.z).normalize();
        
        const projectile = {
            position: startPos,
            direction: direction,
            speed: 250,
            ownerId: data.playerId,
            isLocal: false,
            distanceTraveled: 0,
            range: 150
        };
        
        // Create red tracer for enemy
        const tracerMesh = this.createTracerMesh(direction, 0xff4444, 0xff0000);
        tracerMesh.position.copy(projectile.position);
        
        this.game.scene.add(tracerMesh);
        projectile.mesh = tracerMesh;
        
        this.projectiles.push(projectile);
    }
    
    /**
     * Get valid objects for raycasting, excluding the local player mesh and all its children
     * This prevents projectiles from colliding with the player's own bounding box
     */
    getValidRaycastTargets() {
        const playerMesh = this.game.playerMesh;
        const validTargets = [];
        
        // Collect all objects that belong to the player (to exclude)
        const playerObjects = new Set();
        if (playerMesh) {
            playerMesh.traverse((child) => {
                playerObjects.add(child);
            });
        }
        
        // Filter scene children to exclude player-related objects and projectiles
        this.game.scene.traverse((obj) => {
            // Skip if it's part of the player
            if (playerObjects.has(obj)) return;
            
            // Skip projectiles
            if (obj.userData?.isProjectile) return;
            
            // Skip non-meshes (lights, groups without geometry, etc.)
            if (!obj.isMesh) return;
            
            // Skip the weapon model attached to player
            const weaponModel = this.game.weaponSystem?.weaponModel;
            if (weaponModel) {
                let isWeaponPart = false;
                weaponModel.traverse((child) => {
                    if (child === obj) isWeaponPart = true;
                });
                if (isWeaponPart) return;
            }
            
            validTargets.push(obj);
        });
        
        return validTargets;
    }
    
    createTracerMesh(direction, coreColor, glowColor) {
        // Simple sphere scaled as a line for performance
        const geo = new this.THREE.SphereGeometry(0.05, 4, 4);
        const mat = new this.THREE.MeshBasicMaterial({ color: coreColor });
        const tracer = new this.THREE.Mesh(geo, mat);
        
        // Scale to look like a line
        tracer.scale.set(1, 1, 30);
        
        // Align with direction
        tracer.quaternion.setFromUnitVectors(
            new this.THREE.Vector3(0, 0, 1),
            direction
        );
        
        return tracer;
    }
    
    update(delta, otherPlayers, colliders) {
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const proj = this.projectiles[i];
            
            // Store previous position for raycast collision
            const prevPosition = proj.position.clone();
            
            // Move projectile
            const moveDistance = proj.speed * delta;
            proj.position.add(proj.direction.clone().multiplyScalar(moveDistance));
            proj.mesh.position.copy(proj.position);
            proj.distanceTraveled += moveDistance;
            
            let hit = false;
            let hitPosition = null;
            
            // Check player hits using RAYCAST for fast projectiles (local projectiles only)
            if (proj.isLocal) {
                for (const [id, other] of otherPlayers) {
                    // Use raycast collision detection to prevent tunneling
                    const hitResult = this.checkBodyPartHitRaycast(prevPosition, proj.position, other);
                    
                    if (hitResult) {
                        hit = true;
                        hitPosition = hitResult.hitPoint;
                        
                        // Calculate damage with range falloff
                        let damage = proj.damage * hitResult.multiplier;
                        
                        // Range damage falloff
                        if (proj.range && proj.distanceTraveled > proj.range * 0.5) {
                            const falloff = 1 - ((proj.distanceTraveled - proj.range * 0.5) / (proj.range * 0.5));
                            damage *= Math.max(0.3, falloff);
                        }
                        
                        damage = Math.round(damage);
                        
                        // Send hit to server
                        if (this.game.app.network) {
                            this.game.app.network.sendPlayerHit(id, damage, hitResult.bodyPart);
                        }
                        
                        this.createHitEffect(hitPosition || proj.position, hitResult.bodyPart);
                        
                        if (this.game.app.ui) {
                            this.game.app.ui.showHitMarker(hitResult.bodyPart);
                        }
                        break;
                    }
                }
            }
            
            // Check world collisions using raycast
            if (!hit) {
                for (const collider of colliders) {
                    if (collider.type === 'box') {
                        const rayHit = this.rayIntersectsBoxWithNormal(prevPosition, proj.position, collider);
                        if (rayHit) {
                            hit = true;
                            hitPosition = rayHit.point;
                            
                            if (proj.explosive) {
                                this.createExplosion(hitPosition, proj.explosionRadius, proj.damage);
                            } else {
                                this.createImpactEffect(hitPosition, rayHit.normal);
                            }
                            break;
                        }
                    }
                }
                
                // Check ground collision (y = 0)
                if (!hit && prevPosition.y > 0 && proj.position.y <= 0) {
                    hit = true;
                    // Interpolate to find exact ground hit point
                    const t = prevPosition.y / (prevPosition.y - proj.position.y);
                    hitPosition = prevPosition.clone().lerp(proj.position, t);
                    hitPosition.y = 0.01; // Slightly above ground to prevent z-fighting
                    
                    if (proj.explosive) {
                        this.createExplosion(hitPosition, proj.explosionRadius, proj.damage);
                    } else {
                        this.createImpactEffect(hitPosition, new this.THREE.Vector3(0, 1, 0));
                    }
                }
            }
            
            // Remove if hit, out of range, or out of bounds
            const outOfRange = proj.range && proj.distanceTraveled > proj.range * 1.5;
            if (hit || outOfRange || proj.position.length() > 150) {
                this.game.scene.remove(proj.mesh);
                this.projectiles.splice(i, 1);
            }
        }
    }
    
    // Ray-AABB intersection for collision detection
    // Returns intersection point or null
    rayIntersectsBox(rayOrigin, rayEnd, box) {
        const result = this.rayIntersectsBoxWithNormal(rayOrigin, rayEnd, box);
        return result ? result.point : null;
    }
    
    // Ray-AABB intersection that also returns the surface normal
    rayIntersectsBoxWithNormal(rayOrigin, rayEnd, box) {
        const dir = rayEnd.clone().sub(rayOrigin);
        const rayLength = dir.length();
        
        if (rayLength === 0) return null;
        
        dir.normalize();
        
        // Calculate t values for all 6 planes
        let tMin = 0;
        let tMax = rayLength;
        let normalAxis = 0; // 0=x, 1=y, 2=z
        let normalSign = 1;
        
        // X axis
        if (Math.abs(dir.x) < 0.0001) {
            if (rayOrigin.x < box.min.x || rayOrigin.x > box.max.x) return null;
        } else {
            let t1 = (box.min.x - rayOrigin.x) / dir.x;
            let t2 = (box.max.x - rayOrigin.x) / dir.x;
            let sign = -1;
            if (t1 > t2) { const temp = t1; t1 = t2; t2 = temp; sign = 1; }
            if (t1 > tMin) {
                tMin = t1;
                normalAxis = 0;
                normalSign = sign;
            }
            tMax = Math.min(tMax, t2);
            if (tMin > tMax) return null;
        }
        
        // Y axis
        if (Math.abs(dir.y) < 0.0001) {
            if (rayOrigin.y < box.min.y || rayOrigin.y > box.max.y) return null;
        } else {
            let t1 = (box.min.y - rayOrigin.y) / dir.y;
            let t2 = (box.max.y - rayOrigin.y) / dir.y;
            let sign = -1;
            if (t1 > t2) { const temp = t1; t1 = t2; t2 = temp; sign = 1; }
            if (t1 > tMin) {
                tMin = t1;
                normalAxis = 1;
                normalSign = sign;
            }
            tMax = Math.min(tMax, t2);
            if (tMin > tMax) return null;
        }
        
        // Z axis
        if (Math.abs(dir.z) < 0.0001) {
            if (rayOrigin.z < box.min.z || rayOrigin.z > box.max.z) return null;
        } else {
            let t1 = (box.min.z - rayOrigin.z) / dir.z;
            let t2 = (box.max.z - rayOrigin.z) / dir.z;
            let sign = -1;
            if (t1 > t2) { const temp = t1; t1 = t2; t2 = temp; sign = 1; }
            if (t1 > tMin) {
                tMin = t1;
                normalAxis = 2;
                normalSign = sign;
            }
            tMax = Math.min(tMax, t2);
            if (tMin > tMax) return null;
        }
        
        // Calculate normal based on which face was hit
        const normal = new this.THREE.Vector3(0, 0, 0);
        if (normalAxis === 0) normal.x = normalSign;
        else if (normalAxis === 1) normal.y = normalSign;
        else normal.z = normalSign;
        
        // Return hit point and normal
        const hitPoint = rayOrigin.clone().add(dir.clone().multiplyScalar(tMin));
        
        return {
            point: hitPoint,
            normal: normal
        };
    }
    
    // Raycast-based body part hit detection to prevent tunneling
    checkBodyPartHitRaycast(rayOrigin, rayEnd, targetPlayer) {
        const hitboxes = this.getPlayerHitboxes(targetPlayer);
        
        // Check each hitbox with ray intersection
        // Check head first (highest damage multiplier)
        const headHit = this.rayIntersectsBox(rayOrigin, rayEnd, hitboxes.head);
        if (headHit) {
            return { bodyPart: 'head', multiplier: 2.5, hitPoint: headHit };
        }
        
        const torsoHit = this.rayIntersectsBox(rayOrigin, rayEnd, hitboxes.torso);
        if (torsoHit) {
            return { bodyPart: 'torso', multiplier: 1.0, hitPoint: torsoHit };
        }
        
        const legsHit = this.rayIntersectsBox(rayOrigin, rayEnd, hitboxes.legs);
        if (legsHit) {
            return { bodyPart: 'legs', multiplier: 0.7, hitPoint: legsHit };
        }
        
        return null;
    }
    
    // Hitbox definitions
    getPlayerHitboxes(targetPlayer) {
        const tx = targetPlayer.x;
        const ty = targetPlayer.y;
        const tz = targetPlayer.z;
        
        return {
            head: {
                min: { x: tx - 0.28, y: ty + 1.45, z: tz - 0.28 },
                max: { x: tx + 0.28, y: ty + 1.95, z: tz + 0.28 }
            },
            torso: {
                min: { x: tx - 0.35, y: ty + 0.8, z: tz - 0.25 },
                max: { x: tx + 0.35, y: ty + 1.5, z: tz + 0.25 }
            },
            legs: {
                min: { x: tx - 0.25, y: ty, z: tz - 0.2 },
                max: { x: tx + 0.25, y: ty + 0.8, z: tz + 0.2 }
            }
        };
    }
    
    isPointInBox(point, box) {
        return point.x >= box.min.x && point.x <= box.max.x &&
               point.y >= box.min.y && point.y <= box.max.y &&
               point.z >= box.min.z && point.z <= box.max.z;
    }
    
    checkBodyPartHit(projectilePos, targetPlayer) {
        const hitboxes = this.getPlayerHitboxes(targetPlayer);
        
        if (this.isPointInBox(projectilePos, hitboxes.head)) {
            return { bodyPart: 'head', multiplier: 2.5 };
        }
        
        if (this.isPointInBox(projectilePos, hitboxes.torso)) {
            return { bodyPart: 'torso', multiplier: 1.0 };
        }
        
        if (this.isPointInBox(projectilePos, hitboxes.legs)) {
            return { bodyPart: 'legs', multiplier: 0.7 };
        }
        
        return null;
    }
    
    createHitEffect(position, bodyPart = 'torso') {
        // Simple red sphere - minimal for performance
        const color = bodyPart === 'head' ? 0xffcc00 : 0xff3333;
        const size = bodyPart === 'head' ? 0.3 : 0.2;
        
        const geo = new this.THREE.SphereGeometry(size, 6, 6);
        const mat = new this.THREE.MeshBasicMaterial({ color: color });
        const effect = new this.THREE.Mesh(geo, mat);
        effect.position.copy(position);
        this.game.scene.add(effect);
        
        // Simple remove after short delay
        setTimeout(() => this.game.scene.remove(effect), 100);
        
        // Show HEADSHOT floating text for headshots
        if (bodyPart === 'head') {
            this.createHeadshotText(position);
        }
    }
    
    createHeadshotText(position) {
        // Create canvas for text
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        
        // Draw text
        ctx.fillStyle = '#ff0000';
        ctx.font = 'bold 48px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('HEADSHOT', 128, 32);
        
        // Add glow effect
        ctx.shadowColor = '#ffff00';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#ffcc00';
        ctx.fillText('HEADSHOT', 128, 32);
        
        // Create texture from canvas
        const texture = new this.THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        
        // Create sprite
        const spriteMat = new this.THREE.SpriteMaterial({ 
            map: texture, 
            transparent: true,
            depthTest: false
        });
        const sprite = new this.THREE.Sprite(spriteMat);
        sprite.position.copy(position);
        sprite.position.y += 0.5; // Float above hit position
        sprite.scale.set(2, 0.5, 1);
        
        this.game.scene.add(sprite);
        
        // Animate floating up and fading out
        const startY = sprite.position.y;
        const startTime = Date.now();
        const duration = 1000; // 1 second
        
        const animate = () => {
            const elapsed = Date.now() - startTime;
            const progress = elapsed / duration;
            
            if (progress >= 1) {
                this.game.scene.remove(sprite);
                texture.dispose();
                spriteMat.dispose();
                return;
            }
            
            // Float up
            sprite.position.y = startY + progress * 1.5;
            
            // Fade out
            spriteMat.opacity = 1 - progress;
            
            // Scale up slightly
            const scale = 2 + progress * 0.5;
            sprite.scale.set(scale, scale * 0.25, 1);
            
            requestAnimationFrame(animate);
        };
        
        animate();
    }
    
    createImpactEffect(position, normal) {
        // Create temporary flash effect
        const flashGeo = new this.THREE.SphereGeometry(0.1, 4, 4);
        const flashMat = new this.THREE.MeshBasicMaterial({ color: 0xffaa00 });
        const flash = new this.THREE.Mesh(flashGeo, flashMat);
        flash.position.copy(position);
        this.game.scene.add(flash);
        setTimeout(() => this.game.scene.remove(flash), 50);
        
        // Create bullet hole decal (small dark circle on surface)
        this.createBulletHole(position, normal || new this.THREE.Vector3(0, 1, 0));
    }
    
    createBulletHole(position, normal) {
        // Create a circular decal for the bullet hole
        const holeRadius = 0.06 + Math.random() * 0.03; // Slight size variation
        
        // Create ring geometry for bullet hole (looks better than solid circle)
        const innerRadius = holeRadius * 0.3;
        const segments = 12;
        const holeGeo = new this.THREE.RingGeometry(innerRadius, holeRadius, segments);
        
        // Dark material for bullet hole
        const holeMat = new this.THREE.MeshBasicMaterial({
            color: 0x1a1a1a,
            side: this.THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
            depthWrite: false // Prevent z-fighting
        });
        
        const hole = new this.THREE.Mesh(holeGeo, holeMat);
        
        // Position slightly offset from surface to prevent z-fighting
        const offset = normal.clone().multiplyScalar(0.005);
        hole.position.copy(position).add(offset);
        
        // Orient the decal to face along the normal
        // Default ring faces +Z, we need to rotate it to face the normal
        const up = new this.THREE.Vector3(0, 0, 1);
        const quaternion = new this.THREE.Quaternion();
        quaternion.setFromUnitVectors(up, normal);
        hole.quaternion.copy(quaternion);
        
        // Add slight random rotation around normal for variety
        hole.rotateOnAxis(normal, Math.random() * Math.PI * 2);
        
        this.game.scene.add(hole);
        
        // Add scorch mark (larger, more transparent)
        const scorchRadius = holeRadius * 2.5;
        const scorchGeo = new this.THREE.CircleGeometry(scorchRadius, segments);
        const scorchMat = new this.THREE.MeshBasicMaterial({
            color: 0x333333,
            side: this.THREE.DoubleSide,
            transparent: true,
            opacity: 0.4,
            depthWrite: false
        });
        
        const scorch = new this.THREE.Mesh(scorchGeo, scorchMat);
        scorch.position.copy(position).add(offset.clone().multiplyScalar(0.5)); // Slightly less offset
        scorch.quaternion.copy(quaternion);
        scorch.rotateOnAxis(normal, Math.random() * Math.PI * 2);
        
        this.game.scene.add(scorch);
        
        // Track bullet holes for cleanup
        const bulletHole = {
            hole: hole,
            scorch: scorch,
            material: holeMat,
            scorchMaterial: scorchMat,
            createdAt: Date.now()
        };
        
        this.bulletHoles.push(bulletHole);
        
        // Remove old bullet holes if we have too many
        while (this.bulletHoles.length > this.maxBulletHoles) {
            const oldest = this.bulletHoles.shift();
            this.removeBulletHole(oldest);
        }
        
        // Schedule fade out and removal
        setTimeout(() => {
            this.fadeBulletHole(bulletHole);
        }, this.bulletHoleLifetime);
    }
    
    fadeBulletHole(bulletHole) {
        const fadeTime = 2000; // 2 seconds fade
        const startTime = Date.now();
        const startOpacity = bulletHole.material.opacity;
        const startScorchOpacity = bulletHole.scorchMaterial.opacity;
        
        const fade = () => {
            const elapsed = Date.now() - startTime;
            const progress = Math.min(1, elapsed / fadeTime);
            
            bulletHole.material.opacity = startOpacity * (1 - progress);
            bulletHole.scorchMaterial.opacity = startScorchOpacity * (1 - progress);
            
            if (progress < 1) {
                requestAnimationFrame(fade);
            } else {
                this.removeBulletHole(bulletHole);
                const index = this.bulletHoles.indexOf(bulletHole);
                if (index > -1) {
                    this.bulletHoles.splice(index, 1);
                }
            }
        };
        
        fade();
    }
    
    removeBulletHole(bulletHole) {
        if (bulletHole.hole) {
            this.game.scene.remove(bulletHole.hole);
            bulletHole.hole.geometry.dispose();
            bulletHole.material.dispose();
        }
        if (bulletHole.scorch) {
            this.game.scene.remove(bulletHole.scorch);
            bulletHole.scorch.geometry.dispose();
            bulletHole.scorchMaterial.dispose();
        }
    }
    
    createExplosion(position, radius, damage) {
        // Simple explosion sphere - minimal for performance
        const geo = new this.THREE.SphereGeometry(radius * 0.5, 6, 6);
        const mat = new this.THREE.MeshBasicMaterial({ color: 0xff6600 });
        const explosion = new this.THREE.Mesh(geo, mat);
        explosion.position.copy(position);
        this.game.scene.add(explosion);
        
        setTimeout(() => this.game.scene.remove(explosion), 150);
    }
    
    clear() {
        for (const proj of this.projectiles) {
            this.game.scene.remove(proj.mesh);
        }
        this.projectiles = [];
        
        // Also clear bullet holes
        for (const bulletHole of this.bulletHoles) {
            this.removeBulletHole(bulletHole);
        }
        this.bulletHoles = [];
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = ProjectileSystem;
}

