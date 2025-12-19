// DebugTools.js - Debug visualization and tools

class DebugTools {
    constructor(game) {
        this.game = game;
        this.THREE = game.THREE;
        
        this.showHitboxes = false;
        this.hitboxMeshes = [];
    }
    
    toggle() {
        this.showHitboxes = !this.showHitboxes;
        console.log(`Hitbox debug: ${this.showHitboxes ? 'ON' : 'OFF'} (Press H to toggle)`);
        
        if (this.showHitboxes) {
            this.createHitboxes();
        } else {
            this.removeHitboxes();
        }
    }
    
    createHitboxes() {
        this.hitboxMeshes = [];
        
        for (const [id, player] of this.game.otherPlayers) {
            const hitboxes = this.game.projectileSystem.getPlayerHitboxes(player);
            
            // Head (yellow)
            const headBox = this.createWireframeBox(hitboxes.head, 0xffcc00);
            this.game.scene.add(headBox);
            this.hitboxMeshes.push({ mesh: headBox, playerId: id, part: 'head' });
            
            // Torso (green)
            const torsoBox = this.createWireframeBox(hitboxes.torso, 0x00ff00);
            this.game.scene.add(torsoBox);
            this.hitboxMeshes.push({ mesh: torsoBox, playerId: id, part: 'torso' });
            
            // Legs (cyan)
            const legsBox = this.createWireframeBox(hitboxes.legs, 0x00ffff);
            this.game.scene.add(legsBox);
            this.hitboxMeshes.push({ mesh: legsBox, playerId: id, part: 'legs' });
        }
    }
    
    createWireframeBox(box, color) {
        const width = box.max.x - box.min.x;
        const height = box.max.y - box.min.y;
        const depth = box.max.z - box.min.z;
        
        const geometry = new this.THREE.BoxGeometry(width, height, depth);
        const edges = new this.THREE.EdgesGeometry(geometry);
        const material = new this.THREE.LineBasicMaterial({ color: color, linewidth: 2 });
        const wireframe = new this.THREE.LineSegments(edges, material);
        
        wireframe.position.set(
            (box.min.x + box.max.x) / 2,
            (box.min.y + box.max.y) / 2,
            (box.min.z + box.max.z) / 2
        );
        
        return wireframe;
    }
    
    removeHitboxes() {
        for (const item of this.hitboxMeshes) {
            this.game.scene.remove(item.mesh);
        }
        this.hitboxMeshes = [];
    }
    
    update() {
        if (!this.showHitboxes) return;
        
        // Update hitbox positions
        for (const item of this.hitboxMeshes) {
            const player = this.game.otherPlayers.get(item.playerId);
            if (player) {
                const hitboxes = this.game.projectileSystem.getPlayerHitboxes(player);
                const box = hitboxes[item.part];
                item.mesh.position.set(
                    (box.min.x + box.max.x) / 2,
                    (box.min.y + box.max.y) / 2,
                    (box.min.z + box.max.z) / 2
                );
            }
        }
    }
    
    // Add player to debug when they join
    addPlayer(playerId) {
        if (!this.showHitboxes) return;
        
        const player = this.game.otherPlayers.get(playerId);
        if (!player) return;
        
        const hitboxes = this.game.projectileSystem.getPlayerHitboxes(player);
        
        const headBox = this.createWireframeBox(hitboxes.head, 0xffcc00);
        this.game.scene.add(headBox);
        this.hitboxMeshes.push({ mesh: headBox, playerId, part: 'head' });
        
        const torsoBox = this.createWireframeBox(hitboxes.torso, 0x00ff00);
        this.game.scene.add(torsoBox);
        this.hitboxMeshes.push({ mesh: torsoBox, playerId, part: 'torso' });
        
        const legsBox = this.createWireframeBox(hitboxes.legs, 0x00ffff);
        this.game.scene.add(legsBox);
        this.hitboxMeshes.push({ mesh: legsBox, playerId, part: 'legs' });
    }
    
    // Remove player hitboxes when they leave
    removePlayer(playerId) {
        const toRemove = this.hitboxMeshes.filter(item => item.playerId === playerId);
        
        for (const item of toRemove) {
            this.game.scene.remove(item.mesh);
        }
        
        this.hitboxMeshes = this.hitboxMeshes.filter(item => item.playerId !== playerId);
    }
}

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
    module.exports = DebugTools;
}

