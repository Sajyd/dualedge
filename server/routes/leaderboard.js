// Leaderboard Routes
const express = require('express');
const router = express.Router();
const { Leaderboard, User } = require('../database/models');

// ==================== GLOBAL LEADERBOARD ====================
router.get('/global', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit) || 100, 500);
        const offset = parseInt(req.query.offset) || 0;
        
        const leaderboard = await Leaderboard.getGlobalLeaderboard(limit, offset);
        
        res.json({
            type: 'global',
            entries: leaderboard,
            limit,
            offset
        });
        
    } catch (error) {
        console.error('Global leaderboard error:', error);
        res.status(500).json({ error: 'Failed to get leaderboard.' });
    }
});

// ==================== KILLS LEADERBOARD ====================
router.get('/kills', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit) || 100, 500);
        const offset = parseInt(req.query.offset) || 0;
        
        const leaderboard = await Leaderboard.getKillsLeaderboard(limit, offset);
        
        res.json({
            type: 'kills',
            entries: leaderboard,
            limit,
            offset
        });
        
    } catch (error) {
        console.error('Kills leaderboard error:', error);
        res.status(500).json({ error: 'Failed to get leaderboard.' });
    }
});

// ==================== WINS LEADERBOARD ====================
router.get('/wins', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit) || 100, 500);
        const offset = parseInt(req.query.offset) || 0;
        
        const leaderboard = await Leaderboard.getWinsLeaderboard(limit, offset);
        
        res.json({
            type: 'wins',
            entries: leaderboard,
            limit,
            offset
        });
        
    } catch (error) {
        console.error('Wins leaderboard error:', error);
        res.status(500).json({ error: 'Failed to get leaderboard.' });
    }
});

// ==================== K/D RATIO LEADERBOARD ====================
router.get('/kd', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit) || 100, 500);
        const offset = parseInt(req.query.offset) || 0;
        const minMatches = parseInt(req.query.minMatches) || 10;
        
        const leaderboard = await Leaderboard.getKDLeaderboard(limit, offset, minMatches);
        
        res.json({
            type: 'kd_ratio',
            entries: leaderboard,
            limit,
            offset,
            minMatches
        });
        
    } catch (error) {
        console.error('K/D leaderboard error:', error);
        res.status(500).json({ error: 'Failed to get leaderboard.' });
    }
});

// ==================== WEEKLY LEADERBOARD ====================
router.get('/weekly', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit) || 100, 500);
        const offset = parseInt(req.query.offset) || 0;
        
        const leaderboard = await Leaderboard.getWeeklyLeaderboard(limit, offset);
        
        res.json({
            type: 'weekly',
            entries: leaderboard,
            limit,
            offset,
            period: '7 days'
        });
        
    } catch (error) {
        console.error('Weekly leaderboard error:', error);
        res.status(500).json({ error: 'Failed to get leaderboard.' });
    }
});

// ==================== MONTHLY LEADERBOARD ====================
router.get('/monthly', async (req, res) => {
    try {
        const limit = Math.min(parseInt(req.query.limit) || 100, 500);
        const offset = parseInt(req.query.offset) || 0;
        
        const leaderboard = await Leaderboard.getMonthlyLeaderboard(limit, offset);
        
        res.json({
            type: 'monthly',
            entries: leaderboard,
            limit,
            offset,
            period: '30 days'
        });
        
    } catch (error) {
        console.error('Monthly leaderboard error:', error);
        res.status(500).json({ error: 'Failed to get leaderboard.' });
    }
});

// ==================== GAME MODE LEADERBOARD ====================
router.get('/mode/:gameMode', async (req, res) => {
    try {
        const { gameMode } = req.params;
        const validModes = ['ffa', 'tdm', 'ctf', 'koth'];
        
        if (!validModes.includes(gameMode)) {
            return res.status(400).json({ error: 'Invalid game mode.' });
        }
        
        const limit = Math.min(parseInt(req.query.limit) || 100, 500);
        const offset = parseInt(req.query.offset) || 0;
        
        const leaderboard = await Leaderboard.getGameModeLeaderboard(gameMode, limit, offset);
        
        res.json({
            type: `mode_${gameMode}`,
            gameMode,
            entries: leaderboard,
            limit,
            offset
        });
        
    } catch (error) {
        console.error('Game mode leaderboard error:', error);
        res.status(500).json({ error: 'Failed to get leaderboard.' });
    }
});

// ==================== USER RANK ====================
router.get('/user/:userId', async (req, res) => {
    try {
        const { userId } = req.params;
        
        const stats = await Leaderboard.getUserStats(userId);
        
        if (!stats) {
            return res.status(404).json({ error: 'User not found.' });
        }
        
        res.json({
            user: stats,
            globalRank: stats.global_rank,
            totalPlayers: stats.total_players,
            percentile: stats.total_players > 0 
                ? ((1 - stats.global_rank / stats.total_players) * 100).toFixed(1)
                : 0
        });
        
    } catch (error) {
        console.error('User rank error:', error);
        res.status(500).json({ error: 'Failed to get user rank.' });
    }
});

// ==================== SEARCH PLAYERS ====================
router.get('/search', async (req, res) => {
    try {
        const { q } = req.query;
        
        if (!q || q.length < 2) {
            return res.status(400).json({ error: 'Search query must be at least 2 characters.' });
        }
        
        const limit = Math.min(parseInt(req.query.limit) || 20, 50);
        
        const results = await Leaderboard.searchPlayers(q, limit);
        
        res.json({
            query: q,
            results,
            count: results.length
        });
        
    } catch (error) {
        console.error('Search error:', error);
        res.status(500).json({ error: 'Search failed.' });
    }
});

// ==================== TOP 10 SUMMARY ====================
router.get('/top10', async (req, res) => {
    try {
        const [global, weekly, kills] = await Promise.all([
            Leaderboard.getGlobalLeaderboard(10, 0),
            Leaderboard.getWeeklyLeaderboard(10, 0),
            Leaderboard.getKillsLeaderboard(10, 0)
        ]);
        
        res.json({
            global: global.slice(0, 10),
            weekly: weekly.slice(0, 10),
            kills: kills.slice(0, 10)
        });
        
    } catch (error) {
        console.error('Top 10 error:', error);
        res.status(500).json({ error: 'Failed to get top 10.' });
    }
});

module.exports = router;

