// PlayerController.js - Player movement, input handling, and collision

class PlayerController {
    constructor(game) {
        this.game = game;
        this.THREE = game.THREE;
        
        // Input state
        this.keys = {};
        this.mouse = { x: 0, y: 0, dx: 0, dy: 0, leftButton: false, rightButton: false };
        this.isPointerLocked = false;
        
        // Movement physics
        this.moveSpeed = 12;
        this.sprintMultiplier = 1.4;
        this.velocity = { x: 0, y: 0, z: 0 };
        this.gravity = -30;
        this.jumpForce = 12;
        
        // Player state
        this.isGrounded = true;
        this.isCrouching = false;
        this.standingHeight = 1.8;
        this.crouchHeight = 1.0;
        this.currentHeight = this.standingHeight;
        this.groundY = 0;
        
        // Camera rotation
        this.cameraRotation = { x: 0, y: 0 };
        this.cameraSensitivity = 0.002;
        
        // Collision
        this.playerRadius = 0.4;
        this.colliders = [];
        this.stepHeight = 0.6; // Max height player can step up automatically (allows walking over small rocks)
    }
    
    setupInput(canvas) {
        document.addEventListener('keydown', (e) => this.onKeyDown(e));
        document.addEventListener('keyup', (e) => this.onKeyUp(e));
        document.addEventListener('mousemove', (e) => this.onMouseMove(e));
        document.addEventListener('mousedown', (e) => this.onMouseDown(e));
        document.addEventListener('mouseup', (e) => this.onMouseUp(e));
        
        // Pointer lock
        canvas.addEventListener('click', () => {
            if (!this.isPointerLocked && this.game.isRunning) {
                canvas.requestPointerLock();
            }
        });
        
        document.addEventListener('pointerlockchange', () => {
            this.isPointerLocked = document.pointerLockElement === canvas;
        });
    }
    
    onKeyDown(e) {
        this.keys[e.code] = true;
        
        // Crouch toggle
        if (e.code === 'KeyC' || e.code === 'ControlLeft') {
            this.isCrouching = !this.isCrouching;
        }
        
        // Jump
        if (e.code === 'Space') {
            this.game.jump();
        }
        
        // Abilities
        if (e.code === 'KeyQ') {
            this.game.useAbility('slot1');
        }
        
        // E key - Start ADS
        if (e.code === 'KeyE') {
            this.game.startADS();
        }
        
        // F key - Secondary ability
        if (e.code === 'KeyF') {
            this.game.useAbility('slot2');
        }
        
        // Reload
        if (e.code === 'KeyR') {
            this.game.weaponSystem.reload();
        }
        
        // Weapon switch (1-6)
        const weaponKeys = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];
        const weaponNames = ['pistol', 'smg', 'assault', 'shotgun', 'sniper', 'rocket'];
        const keyIndex = weaponKeys.indexOf(e.code);
        if (keyIndex !== -1) {
            this.game.weaponSystem.switchWeapon(weaponNames[keyIndex]);
        }
        
        // Escape - pause
        if (e.code === 'Escape') {
            this.game.togglePause();
        }
        
        // H - Toggle hitbox debug
        if (e.code === 'KeyH') {
            this.game.toggleHitboxDebug();
        }
    }
    
    onKeyUp(e) {
        this.keys[e.code] = false;
        
        // E key released - Stop ADS
        if (e.code === 'KeyE') {
            this.game.stopADS();
        }
    }
    
    onMouseMove(e) {
        if (!this.isPointerLocked) return;
        
        this.mouse.dx = e.movementX;
        this.mouse.dy = e.movementY;
        
        // Update camera rotation
        this.cameraRotation.y -= e.movementX * this.cameraSensitivity;
        this.cameraRotation.x += e.movementY * this.cameraSensitivity;
    }
    
    onMouseDown(e) {
        if (e.button === 0) {
            this.mouse.leftButton = true;
            this.game.shoot();
        }
        if (e.button === 2) {
            this.mouse.rightButton = true;
        }
    }
    
    onMouseUp(e) {
        if (e.button === 0) this.mouse.leftButton = false;
        if (e.button === 2) this.mouse.rightButton = false;
    }
    
    updateMovement(delta, player) {
        if (!player) return;
        
        // Get movement input
        let inputForward = 0;
        let inputRight = 0;
        
        if (this.keys['KeyW'] || this.keys['ArrowUp']) inputForward = 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) inputForward = -1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) inputRight = -1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) inputRight = 1;
        
        // Normalize diagonal movement
        const length = Math.sqrt(inputForward * inputForward + inputRight * inputRight);
        if (length > 0) {
            inputForward /= length;
            inputRight /= length;
        }
        
        // Calculate world-space movement
        const forwardX = -Math.sin(this.cameraRotation.y);
        const forwardZ = -Math.cos(this.cameraRotation.y);
        const rightX = Math.cos(this.cameraRotation.y);
        const rightZ = -Math.sin(this.cameraRotation.y);
        
        const worldMoveX = inputForward * forwardX + inputRight * rightX;
        const worldMoveZ = inputForward * forwardZ + inputRight * rightZ;
        
        // Speed calculation
        let speed = this.moveSpeed;
        if (this.keys['ShiftLeft'] && !this.isCrouching) {
            speed *= this.sprintMultiplier;
        }
        if (this.isCrouching) {
            speed *= 0.5;
        }
        
        // Apply movement
        this.velocity.x = worldMoveX * speed;
        this.velocity.z = worldMoveZ * speed;
        
        // Gravity
        if (!this.isGrounded) {
            this.velocity.y += this.gravity * delta;
        }
        
        // Store old position for collision resolution
        const oldX = player.x;
        const oldY = player.y;
        const oldZ = player.z;
        
        // Apply X movement and check collision
        player.x += this.velocity.x * delta;
        let collisionX = this.checkCollision(player, oldX, oldZ);
        if (collisionX.collidedX) {
            player.x = collisionX.newX;
            this.velocity.x = 0;
        }
        
        // Apply Z movement and check collision
        // We use the updated player.x but original oldZ for checking Z collision
        const xAfterXMove = player.x;
        player.z += this.velocity.z * delta;
        let collisionZ = this.checkCollision(player, xAfterXMove, oldZ);
        if (collisionZ.collidedZ) {
            player.z = collisionZ.newZ;
            this.velocity.z = 0;
        }
        
        // Vertical step-up and ground check
        const groundHeight = this.getGroundHeight(player.x, player.z, player.y);
        const heightDiff = groundHeight - (oldY - this.currentHeight / 2);
        
        // Step up if ground is higher but within step height
        if (this.isGrounded && heightDiff > 0 && heightDiff <= this.stepHeight) {
            player.y = groundHeight + this.currentHeight / 2;
            this.velocity.y = 0;
            this.isGrounded = true;
        }
        
        // Apply vertical movement
        player.y += this.velocity.y * delta;
        
        // Final ground check
        const finalGroundHeight = this.getGroundHeight(player.x, player.z, player.y);
        const feetY = player.y - this.currentHeight / 2;
        
        if (feetY <= finalGroundHeight) {
            player.y = finalGroundHeight + this.currentHeight / 2;
            this.velocity.y = 0;
            this.isGrounded = true;
        } else if (this.velocity.y <= 0 && feetY - finalGroundHeight < 0.15) {
            player.y = finalGroundHeight + this.currentHeight / 2;
            this.velocity.y = 0;
            this.isGrounded = true;
        } else if (feetY > finalGroundHeight + 0.2) {
            this.isGrounded = false;
        }
        
        // Update height for crouching
        const targetHeight = this.isCrouching ? this.crouchHeight : this.standingHeight;
        this.currentHeight += (targetHeight - this.currentHeight) * 10 * delta;
        
        // Boundary check
        const boundary = 48;
        player.x = Math.max(-boundary, Math.min(boundary, player.x));
        player.z = Math.max(-boundary, Math.min(boundary, player.z));
        
        return { worldMoveX, worldMoveZ };
    }
    
    getGroundHeight(x, z, playerY) {
        let maxHeight = this.groundY;
        const playerFeetY = playerY - this.currentHeight / 2;
        
        for (const collider of this.colliders) {
            if (collider.type === 'box') {
                const margin = this.playerRadius * 0.3;
                if (x > collider.min.x - margin && 
                    x < collider.max.x + margin &&
                    z > collider.min.z - margin && 
                    z < collider.max.z + margin) {
                    
                    const boxTop = collider.max.y;
                    const heightAboveFeet = boxTop - playerFeetY;
                    
                    if (heightAboveFeet <= this.stepHeight + 0.1 ||
                        playerFeetY >= boxTop - 0.3 ||
                        (this.velocity.y <= 0 && playerFeetY >= boxTop - 1.0)) {
                        maxHeight = Math.max(maxHeight, boxTop);
                    }
                }
            } else if (collider.type === 'ramp') {
                const dx = x - collider.x;
                const dz = z - collider.z;
                const localX = dx * Math.cos(-collider.rotation) - dz * Math.sin(-collider.rotation);
                const localZ = dx * Math.sin(-collider.rotation) + dz * Math.cos(-collider.rotation);
                
                const halfWidth = collider.width / 2;
                const halfLength = collider.length / 2;
                const rampMargin = this.playerRadius * 0.5;
                
                if (Math.abs(localX) < halfWidth + rampMargin && 
                    Math.abs(localZ) < halfLength + rampMargin) {
                    const clampedLocalZ = Math.max(-halfLength, Math.min(halfLength, localZ));
                    const rampProgress = (clampedLocalZ + halfLength) / collider.length;
                    const rampHeight = Math.max(0, rampProgress * collider.height);
                    
                    const heightAboveFeet = rampHeight - playerFeetY;
                    
                    if (heightAboveFeet <= this.stepHeight + 0.2 ||
                        playerFeetY >= rampHeight - 0.5 ||
                        (this.velocity.y <= 0 && playerFeetY >= rampHeight - 1.0)) {
                        maxHeight = Math.max(maxHeight, rampHeight);
                    }
                }
            }
        }
        
        return maxHeight;
    }
    
    checkCollision(player, oldX, oldZ) {
        const result = {
            collidedX: false,
            collidedZ: false,
            newX: player.x,
            newZ: player.z
        };
        
        const playerFeetY = player.y - this.currentHeight / 2;
        const playerHeadY = player.y + this.currentHeight / 2;
        
        for (const collider of this.colliders) {
            if (collider.type === 'box') {
                const boxTopHeight = collider.max.y - playerFeetY;
                
                // Skip if box is short enough to step onto
                if (boxTopHeight > 0 && boxTopHeight <= this.stepHeight && this.isGrounded) {
                    continue;
                }
                
                const effectiveFeetY = playerFeetY + (this.isGrounded ? this.stepHeight * 0.5 : 0);
                
                // Vertical check with a small margin (0.15) to allow landing on top of boxes 
                // without being pushed back horizontally.
                if (playerHeadY < collider.min.y || effectiveFeetY > collider.max.y - 0.15) {
                    continue;
                }
                
                // Swept volume check for thin walls
                const minX = Math.min(oldX, player.x) - this.playerRadius;
                const maxX = Math.max(oldX, player.x) + this.playerRadius;
                const minZ = Math.min(oldZ, player.z) - this.playerRadius;
                const maxZ = Math.max(oldZ, player.z) + this.playerRadius;
                
                const overlapsX = maxX > collider.min.x && minX < collider.max.x;
                const overlapsZ = maxZ > collider.min.z && minZ < collider.max.z;
                
                if (overlapsX && overlapsZ) {
                    // Decide if it's an X or Z collision based on which axis was already overlapping
                    const oldInsideX = oldX + this.playerRadius > collider.min.x && 
                                       oldX - this.playerRadius < collider.max.x;
                    const oldInsideZ = oldZ + this.playerRadius > collider.min.z && 
                                       oldZ - this.playerRadius < collider.max.z;
                    
                    if (oldInsideX && !oldInsideZ) {
                        // Collision on Z axis
                        result.newZ = oldZ < (collider.min.z + collider.max.z) / 2 
                            ? collider.min.z - this.playerRadius 
                            : collider.max.z + this.playerRadius;
                        result.collidedZ = true;
                    } else if (oldInsideZ && !oldInsideX) {
                        // Collision on X axis
                        result.newX = oldX < (collider.min.x + collider.max.x) / 2 
                            ? collider.min.x - this.playerRadius 
                            : collider.max.x + this.playerRadius;
                        result.collidedX = true;
                    } else {
                        // Falling back to closest overlap if we can't determine (e.g. diagonal entry)
                        const overlapLeft = (player.x + this.playerRadius) - collider.min.x;
                        const overlapRight = collider.max.x - (player.x - this.playerRadius);
                        const overlapBack = (player.z + this.playerRadius) - collider.min.z;
                        const overlapFront = collider.max.z - (player.z - this.playerRadius);
                        
                        const minOverlapX = Math.min(Math.abs(overlapLeft), Math.abs(overlapRight));
                        const minOverlapZ = Math.min(Math.abs(overlapBack), Math.abs(overlapFront));
                        
                        if (minOverlapX < minOverlapZ) {
                            result.newX = oldX < (collider.min.x + collider.max.x) / 2 
                                ? collider.min.x - this.playerRadius 
                                : collider.max.x + this.playerRadius;
                            result.collidedX = true;
                        } else {
                            result.newZ = oldZ < (collider.min.z + collider.max.z) / 2 
                                ? collider.min.z - this.playerRadius 
                                : collider.max.z + this.playerRadius;
                            result.collidedZ = true;
                        }
                    }
                }
            }
        }
        
        return result;
    }
    
    setColliders(colliders) {
        this.colliders = colliders;
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PlayerController;
}

