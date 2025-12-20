// Maps API Routes
// Handles custom map saving, loading, and management

const express = require('express');
const router = express.Router();
const fs = require('fs').promises;
const path = require('path');

// Maps storage directory
const MAPS_DIR = path.join(__dirname, '../../public/maps');

// Ensure maps directory exists
async function ensureMapsDir() {
    try {
        await fs.access(MAPS_DIR);
    } catch {
        await fs.mkdir(MAPS_DIR, { recursive: true });
    }
}

// Initialize
ensureMapsDir();

/**
 * GET /api/maps
 * Get list of all custom maps
 */
router.get('/', async (req, res) => {
    try {
        await ensureMapsDir();
        
        const files = await fs.readdir(MAPS_DIR);
        const maps = [];
        
        for (const file of files) {
            if (file.endsWith('.json')) {
                try {
                    const filePath = path.join(MAPS_DIR, file);
                    const content = await fs.readFile(filePath, 'utf8');
                    const mapData = JSON.parse(content);
                    
                    maps.push({
                        id: mapData.id,
                        name: mapData.name,
                        description: mapData.description || '',
                        size: mapData.size || 'medium',
                        thumbnail: mapData.thumbnail,
                        createdAt: mapData.createdAt,
                        updatedAt: mapData.updatedAt
                    });
                } catch (err) {
                    console.error(`Error reading map file ${file}:`, err);
                }
            }
        }
        
        // Sort by most recent
        maps.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
        
        res.json(maps);
    } catch (error) {
        console.error('Error listing maps:', error);
        res.status(500).json({ error: 'Failed to list maps' });
    }
});

/**
 * GET /api/maps/:id
 * Get a specific map by ID
 */
router.get('/:id', async (req, res) => {
    try {
        const mapId = req.params.id;
        const filePath = path.join(MAPS_DIR, `${mapId}.json`);
        
        try {
            await fs.access(filePath);
        } catch {
            return res.status(404).json({ error: 'Map not found' });
        }
        
        const content = await fs.readFile(filePath, 'utf8');
        const mapData = JSON.parse(content);
        
        res.json(mapData);
    } catch (error) {
        console.error('Error reading map:', error);
        res.status(500).json({ error: 'Failed to read map' });
    }
});

/**
 * POST /api/maps
 * Create or update a map
 */
router.post('/', async (req, res) => {
    try {
        await ensureMapsDir();
        
        const mapData = req.body;
        
        // Validate required fields
        if (!mapData.id || !mapData.name) {
            return res.status(400).json({ error: 'Map ID and name are required' });
        }
        
        // Sanitize map ID
        const safeId = mapData.id.toLowerCase()
            .replace(/[^a-z0-9_-]/g, '_')
            .substring(0, 50);
        
        // Add timestamps
        const now = new Date().toISOString();
        mapData.id = safeId;
        mapData.updatedAt = now;
        
        // Check if map exists (update vs create)
        const filePath = path.join(MAPS_DIR, `${safeId}.json`);
        try {
            await fs.access(filePath);
            // Existing map - preserve creation date
            const existing = JSON.parse(await fs.readFile(filePath, 'utf8'));
            mapData.createdAt = existing.createdAt;
        } catch {
            // New map
            mapData.createdAt = now;
        }
        
        // Save map
        await fs.writeFile(filePath, JSON.stringify(mapData, null, 2));
        
        console.log(`📝 Saved map: ${mapData.name} (${safeId})`);
        
        res.json({
            success: true,
            id: safeId,
            name: mapData.name,
            message: 'Map saved successfully'
        });
    } catch (error) {
        console.error('Error saving map:', error);
        res.status(500).json({ error: 'Failed to save map' });
    }
});

/**
 * DELETE /api/maps/:id
 * Delete a map
 */
router.delete('/:id', async (req, res) => {
    try {
        const mapId = req.params.id;
        const filePath = path.join(MAPS_DIR, `${mapId}.json`);
        
        try {
            await fs.access(filePath);
        } catch {
            return res.status(404).json({ error: 'Map not found' });
        }
        
        await fs.unlink(filePath);
        
        console.log(`🗑️ Deleted map: ${mapId}`);
        
        res.json({
            success: true,
            message: 'Map deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting map:', error);
        res.status(500).json({ error: 'Failed to delete map' });
    }
});

/**
 * GET /api/maps/:id/data
 * Get map data for game use (without thumbnail for lighter payload)
 */
router.get('/:id/data', async (req, res) => {
    try {
        const mapId = req.params.id;
        const filePath = path.join(MAPS_DIR, `${mapId}.json`);
        
        try {
            await fs.access(filePath);
        } catch {
            return res.status(404).json({ error: 'Map not found' });
        }
        
        const content = await fs.readFile(filePath, 'utf8');
        const mapData = JSON.parse(content);
        
        // Remove thumbnail to reduce payload
        const gameData = { ...mapData };
        delete gameData.thumbnail;
        
        res.json(gameData);
    } catch (error) {
        console.error('Error reading map:', error);
        res.status(500).json({ error: 'Failed to read map' });
    }
});

module.exports = router;

