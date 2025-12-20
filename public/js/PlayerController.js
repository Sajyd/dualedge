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
        
        // Cover system
        this.isInCover = false;
        this.coverInfo = null; // { collider, side, normal, coverHeight, isLowCover, isEdge, edgeSide }
        this.coverDetectionRange = 1.0; // How close player needs to be to take cover
        this.coverPeekOffset = 0.6; // How far player peeks out on edges
        this.isPeeking = false;
        this.peekDirection = null; // 'left', 'right', or 'above'
        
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
        
        // Store old position
        const oldX = player.x;
        const oldY = player.y;
        const oldZ = player.z;
        
        // Apply horizontal movement first
        player.x += this.velocity.x * delta;
        player.z += this.velocity.z * delta;
        
        // Check for step-up opportunities and collision
        const groundHeight = this.getGroundHeight(player.x, player.z, player.y);
        const currentFeetY = player.y - this.currentHeight / 2;
        const heightDiff = groundHeight - (oldY - this.currentHeight / 2);
        
        // Step up if ground is higher but within step height
        if (this.isGrounded && heightDiff > 0 && heightDiff <= this.stepHeight) {
            player.y = groundHeight + this.currentHeight / 2;
            this.velocity.y = 0;
            this.isGrounded = true;
        } else {
            // Check collision with obstacles
            const collision = this.checkCollision(player, oldX, oldZ);
            if (collision.collidedX) {
                player.x = collision.newX;
                this.velocity.x = 0;
            }
            if (collision.collidedZ) {
                player.z = collision.newZ;
                this.velocity.z = 0;
            }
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
                if (playerHeadY < collider.min.y || effectiveFeetY > collider.max.y) {
                    continue;
                }
                
                const insideX = player.x + this.playerRadius > collider.min.x && 
                                player.x - this.playerRadius < collider.max.x;
                const insideZ = player.z + this.playerRadius > collider.min.z && 
                                player.z - this.playerRadius < collider.max.z;
                
                if (insideX && insideZ) {
                    const overlapLeft = (player.x + this.playerRadius) - collider.min.x;
                    const overlapRight = collider.max.x - (player.x - this.playerRadius);
                    const overlapBack = (player.z + this.playerRadius) - collider.min.z;
                    const overlapFront = collider.max.z - (player.z - this.playerRadius);
                    
                    const minOverlapX = Math.min(overlapLeft, overlapRight);
                    const minOverlapZ = Math.min(overlapBack, overlapFront);
                    
                    if (minOverlapX < minOverlapZ) {
                        result.newX = overlapLeft < overlapRight 
                            ? collider.min.x - this.playerRadius 
                            : collider.max.x + this.playerRadius;
                        result.collidedX = true;
                    } else {
                        result.newZ = overlapBack < overlapFront 
                            ? collider.min.z - this.playerRadius 
                            : collider.max.z + this.playerRadius;
                        result.collidedZ = true;
                    }
                }
            }
        }
        
        return result;
    }
    
    jump() {
        // Cannot jump while in cover
        if (this.isInCover) return false;
        
        if (this.isGrounded) {
            this.velocity.y = this.jumpForce;
            this.isGrounded = false;
            return true;
        }
        return false;
    }
    
    setColliders(colliders) {
        this.colliders = colliders;
    }
    
    // ==================== COVER SYSTEM ====================
    
    /**
     * Toggle cover mode - called when player presses cover key
     */
    toggleCover(player) {
        if (this.isInCover) {
            this.exitCover();
            return false;
        } else {
            return this.enterCover(player);
        }
    }
    
    /**
     * Attempt to enter cover behind a nearby object
     */
    enterCover(player) {
        if (!this.isGrounded) return false;
        
        // Find nearest cover
        const coverInfo = this.findNearestCover(player);
        
        if (coverInfo) {
            this.isInCover = true;
            this.coverInfo = coverInfo;
            this.isCrouching = true; // Cover mode is automatically crouch
            this.isPeeking = false;
            this.peekDirection = null;
            console.log(`🛡️ Entered cover (${coverInfo.isLowCover ? 'low' : 'high'} cover, edge: ${coverInfo.isEdge ? coverInfo.edgeSide : 'none'})`);
            return true;
        }
        
        return false;
    }
    
    /**
     * Exit cover mode
     */
    exitCover() {
        if (this.isInCover) {
            this.isInCover = false;
            this.coverInfo = null;
            this.isPeeking = false;
            this.peekDirection = null;
            // isCrouching stays as-is; player can stand up separately
            console.log('🛡️ Exited cover');
        }
    }
    
    /**
     * Find the nearest suitable cover object
     */
    findNearestCover(player) {
        let nearestCover = null;
        let nearestDist = this.coverDetectionRange;
        
        const playerX = player.x;
        const playerZ = player.z;
        const playerY = player.y;
        const playerFeetY = playerY - this.currentHeight / 2;
        
        for (const collider of this.colliders) {
            if (collider.type !== 'box') continue;
            
            // Check if box is suitable for cover (not too short, not too tall relative to player)
            const boxHeight = collider.max.y - collider.min.y;
            const boxTop = collider.max.y;
            
            // Skip boxes that are too short (lower than knee height) or player is standing on top
            if (boxHeight < 0.5 || playerFeetY >= boxTop - 0.1) continue;
            
            // Calculate distance to each side of the box
            const sides = this.getBoxSides(collider, playerX, playerZ);
            
            for (const side of sides) {
                if (side.distance < nearestDist && side.distance < this.coverDetectionRange) {
                    // Verify line of sight / accessibility
                    const isAccessible = this.isCoverAccessible(player, collider, side);
                    
                    if (isAccessible) {
                        // Determine if this is low cover (player can peek above)
                        const isLowCover = boxTop < playerFeetY + this.crouchHeight + 0.3;
                        
                        // Check if player is at an edge
                        const edgeInfo = this.checkCoverEdge(playerX, playerZ, collider, side);
                        
                        nearestDist = side.distance;
                        nearestCover = {
                            collider: collider,
                            side: side.name,
                            normal: side.normal,
                            coverHeight: boxTop,
                            isLowCover: isLowCover,
                            isEdge: edgeInfo.isEdge,
                            edgeSide: edgeInfo.edgeSide,
                            moveAxis: side.moveAxis, // 'x' or 'z' - the axis player can move along
                            minMove: side.minMove,
                            maxMove: side.maxMove
                        };
                    }
                }
            }
        }
        
        return nearestCover;
    }
    
    /**
     * Get information about all sides of a box collider
     */
    getBoxSides(collider, playerX, playerZ) {
        const sides = [];
        const boxCenterX = (collider.min.x + collider.max.x) / 2;
        const boxCenterZ = (collider.min.z + collider.max.z) / 2;
        const boxWidth = collider.max.x - collider.min.x;
        const boxDepth = collider.max.z - collider.min.z;
        
        // North side (positive Z)
        sides.push({
            name: 'north',
            distance: Math.abs(playerZ - collider.max.z),
            normal: { x: 0, z: 1 },
            moveAxis: 'x',
            minMove: collider.min.x + this.playerRadius,
            maxMove: collider.max.x - this.playerRadius
        });
        
        // South side (negative Z)
        sides.push({
            name: 'south',
            distance: Math.abs(playerZ - collider.min.z),
            normal: { x: 0, z: -1 },
            moveAxis: 'x',
            minMove: collider.min.x + this.playerRadius,
            maxMove: collider.max.x - this.playerRadius
        });
        
        // East side (positive X)
        sides.push({
            name: 'east',
            distance: Math.abs(playerX - collider.max.x),
            normal: { x: 1, z: 0 },
            moveAxis: 'z',
            minMove: collider.min.z + this.playerRadius,
            maxMove: collider.max.z - this.playerRadius
        });
        
        // West side (negative X)
        sides.push({
            name: 'west',
            distance: Math.abs(playerX - collider.min.x),
            normal: { x: -1, z: 0 },
            moveAxis: 'z',
            minMove: collider.min.z + this.playerRadius,
            maxMove: collider.max.z - this.playerRadius
        });
        
        // Filter to only sides the player is actually facing
        return sides.filter(side => {
            if (side.name === 'north') return playerZ > collider.max.z - 0.1;
            if (side.name === 'south') return playerZ < collider.min.z + 0.1;
            if (side.name === 'east') return playerX > collider.max.x - 0.1;
            if (side.name === 'west') return playerX < collider.min.x + 0.1;
            return false;
        });
    }
    
    /**
     * Check if cover is accessible (player can actually take cover there)
     */
    isCoverAccessible(player, collider, side) {
        // Player must be on the outside of the cover, not inside it
        const playerX = player.x;
        const playerZ = player.z;
        
        const insideX = playerX > collider.min.x && playerX < collider.max.x;
        const insideZ = playerZ > collider.min.z && playerZ < collider.max.z;
        
        // If player is inside the box bounds (horizontally), they can't take cover
        if (insideX && insideZ) return false;
        
        return true;
    }
    
    /**
     * Check if player is at an edge of the cover
     */
    checkCoverEdge(playerX, playerZ, collider, side) {
        const edgeThreshold = 0.8; // How close to edge to be considered "at edge"
        
        let isEdge = false;
        let edgeSide = null;
        
        if (side.moveAxis === 'x') {
            // Moving along X axis (north/south cover)
            const distToLeftEdge = playerX - collider.min.x;
            const distToRightEdge = collider.max.x - playerX;
            
            if (distToLeftEdge < edgeThreshold) {
                isEdge = true;
                edgeSide = 'left';
            } else if (distToRightEdge < edgeThreshold) {
                isEdge = true;
                edgeSide = 'right';
            }
        } else {
            // Moving along Z axis (east/west cover)
            const distToBackEdge = playerZ - collider.min.z;
            const distToFrontEdge = collider.max.z - playerZ;
            
            if (distToBackEdge < edgeThreshold) {
                isEdge = true;
                edgeSide = 'left'; // Back = left when facing east/west
            } else if (distToFrontEdge < edgeThreshold) {
                isEdge = true;
                edgeSide = 'right'; // Front = right when facing east/west
            }
        }
        
        return { isEdge, edgeSide };
    }
    
    /**
     * Update cover state each frame
     */
    updateCover(player, isAiming) {
        if (!this.isInCover) return;
        
        // Update edge detection
        if (this.coverInfo) {
            const edgeInfo = this.checkCoverEdge(
                player.x, 
                player.z, 
                this.coverInfo.collider, 
                { moveAxis: this.coverInfo.moveAxis }
            );
            this.coverInfo.isEdge = edgeInfo.isEdge;
            this.coverInfo.edgeSide = edgeInfo.edgeSide;
        }
        
        // Handle peeking when aiming
        if (isAiming && this.coverInfo) {
            if (this.coverInfo.isLowCover) {
                // Low cover - peek above
                this.isPeeking = true;
                this.peekDirection = 'above';
            } else if (this.coverInfo.isEdge) {
                // High cover at edge - peek around the side
                this.isPeeking = true;
                this.peekDirection = this.coverInfo.edgeSide;
            } else {
                // High cover not at edge - can't peek
                this.isPeeking = false;
                this.peekDirection = null;
            }
        } else {
            this.isPeeking = false;
            this.peekDirection = null;
        }
    }
    
    /**
     * Get movement vector modified for cover mode
     * Returns the allowed movement direction when in cover
     */
    getCoverMovement(inputForward, inputRight, cameraRotation) {
        if (!this.isInCover || !this.coverInfo) {
            return { inputForward, inputRight, restricted: false };
        }
        
        // In cover mode, only allow movement along the cover
        // Calculate the cover's orientation
        const normal = this.coverInfo.normal;
        
        // Get camera-relative right direction (this is the direction player wants to strafe)
        const camRight = {
            x: Math.cos(cameraRotation.y),
            z: -Math.sin(cameraRotation.y)
        };
        
        // Determine which input direction aligns with the cover movement axis
        let coverInput = 0;
        
        if (this.coverInfo.moveAxis === 'x') {
            // Cover runs along X axis - allow left/right strafing
            // Use the camera's right direction to determine movement
            coverInput = inputRight * camRight.x + inputForward * (-Math.sin(cameraRotation.y));
        } else {
            // Cover runs along Z axis
            coverInput = inputRight * camRight.z + inputForward * (-Math.cos(cameraRotation.y));
        }
        
        // Convert back to world movement along the cover axis
        let worldMoveX = 0;
        let worldMoveZ = 0;
        
        if (this.coverInfo.moveAxis === 'x') {
            worldMoveX = Math.sign(coverInput) * Math.min(Math.abs(coverInput), 1);
        } else {
            worldMoveZ = Math.sign(coverInput) * Math.min(Math.abs(coverInput), 1);
        }
        
        return {
            worldMoveX,
            worldMoveZ,
            restricted: true
        };
    }
    
    /**
     * Get the camera offset when peeking
     */
    getPeekCameraOffset() {
        if (!this.isPeeking || !this.coverInfo) {
            return { x: 0, y: 0, z: 0 };
        }
        
        const offset = { x: 0, y: 0, z: 0 };
        
        if (this.peekDirection === 'above') {
            // Peeking above low cover - raise camera
            offset.y = 0.5;
        } else if (this.peekDirection === 'left' || this.peekDirection === 'right') {
            // Peeking around corner
            const peekSign = this.peekDirection === 'right' ? 1 : -1;
            
            if (this.coverInfo.moveAxis === 'x') {
                // Cover runs along X, so peek along X
                offset.x = peekSign * this.coverPeekOffset;
            } else {
                // Cover runs along Z, so peek along Z
                offset.z = peekSign * this.coverPeekOffset;
            }
        }
        
        return offset;
    }
    
    /**
     * Check if player can aim based on cover and peek state
     */
    canAimInCover() {
        if (!this.isInCover) return { canAim: true, restriction: null };
        
        if (!this.coverInfo) return { canAim: false, restriction: 'no_cover_info' };
        
        // If peeking, can aim
        if (this.isPeeking) {
            return {
                canAim: true,
                restriction: this.peekDirection === 'left' ? 'left_only' :
                            this.peekDirection === 'right' ? 'right_only' :
                            null
            };
        }
        
        // If at edge but not aiming yet, can aim (will trigger peek)
        if (this.coverInfo.isEdge || this.coverInfo.isLowCover) {
            return { canAim: true, restriction: null };
        }
        
        // High cover, not at edge - cannot aim
        return { canAim: false, restriction: 'high_cover' };
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = PlayerController;
}

