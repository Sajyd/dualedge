// Authentication Routes
const express = require('express');
const router = express.Router();
const { User } = require('../database/models');

// Validation helpers
const isValidUsername = (username) => /^[a-zA-Z0-9_]{3,20}$/.test(username);
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const isValidPassword = (password) => password && password.length >= 6;

// ==================== REGISTER ====================
router.post('/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;
        
        // Validation
        if (!isValidUsername(username)) {
            return res.status(400).json({ 
                error: 'Invalid username. Use 3-20 alphanumeric characters or underscores.' 
            });
        }
        
        if (!isValidEmail(email)) {
            return res.status(400).json({ error: 'Invalid email address.' });
        }
        
        if (!isValidPassword(password)) {
            return res.status(400).json({ error: 'Password must be at least 6 characters.' });
        }
        
        // Check if username exists
        const existingUsername = await User.findByUsername(username);
        if (existingUsername) {
            return res.status(409).json({ error: 'Username already taken.' });
        }
        
        // Check if email exists
        const existingEmail = await User.findByEmail(email);
        if (existingEmail) {
            return res.status(409).json({ error: 'Email already registered.' });
        }
        
        // Create user
        const user = await User.create(username, email, password);
        
        // Create session
        const token = await User.createSession(
            user.id, 
            req.headers['user-agent'],
            req.ip
        );
        
        res.status(201).json({
            success: true,
            user: {
                id: user.id,
                username: user.username,
                displayName: user.display_name,
                level: user.level,
                credits: user.credits,
                rankPoints: user.rank_points,
                rankTier: user.rank_tier
            },
            token
        });
        
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
});

// ==================== LOGIN ====================
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        
        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password required.' });
        }
        
        // Find user (by username or email)
        let user = await User.findByUsername(username);
        if (!user) {
            user = await User.findByEmail(username);
        }
        
        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials.' });
        }
        
        // Check if banned
        if (user.is_banned) {
            return res.status(403).json({ 
                error: 'Account suspended.',
                reason: user.ban_reason,
                expiresAt: user.ban_expires_at
            });
        }
        
        // Verify password
        const validPassword = await User.verifyPassword(user, password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Invalid credentials.' });
        }
        
        // Update last login
        await User.updateLastLogin(user.id);
        
        // Create session
        const token = await User.createSession(
            user.id,
            req.headers['user-agent'],
            req.ip
        );
        
        // Get full profile
        const profile = await User.getProfile(user.id);
        
        res.json({
            success: true,
            user: {
                id: profile.id,
                username: profile.username,
                email: user.email,
                displayName: profile.display_name,
                avatarUrl: profile.avatar_url,
                level: profile.level,
                experience: profile.experience,
                credits: profile.credits,
                premiumCurrency: profile.premium_currency,
                rankPoints: profile.rank_points,
                rankTier: profile.rank_tier,
                rankInfo: profile.rank_info,
                stats: {
                    kills: profile.total_kills,
                    deaths: profile.total_deaths,
                    wins: profile.total_wins,
                    losses: profile.total_losses,
                    matches: profile.total_matches,
                    kdRatio: profile.kd_ratio,
                    winRate: profile.win_rate,
                    playtime: profile.total_playtime_seconds
                },
                unlockedItems: profile.unlocked_items,
                equippedLoadout: profile.equipped_loadout
            },
            token
        });
        
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed. Please try again.' });
    }
});

// ==================== LOGOUT ====================
router.post('/logout', async (req, res) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        
        if (token) {
            await User.deleteSession(token);
        }
        
        res.json({ success: true });
        
    } catch (error) {
        console.error('Logout error:', error);
        res.status(500).json({ error: 'Logout failed.' });
    }
});

// ==================== VERIFY TOKEN ====================
router.get('/verify', async (req, res) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
            return res.status(401).json({ error: 'No token provided.' });
        }
        
        const session = await User.verifySession(token);
        
        if (!session) {
            return res.status(401).json({ error: 'Invalid or expired token.' });
        }
        
        if (session.is_banned) {
            return res.status(403).json({ error: 'Account suspended.' });
        }
        
        const profile = await User.getProfile(session.user_id);
        
        res.json({
            valid: true,
            user: {
                id: profile.id,
                username: profile.username,
                displayName: profile.display_name,
                level: profile.level,
                credits: profile.credits,
                rankPoints: profile.rank_points,
                rankTier: profile.rank_tier
            }
        });
        
    } catch (error) {
        console.error('Verify error:', error);
        res.status(500).json({ error: 'Verification failed.' });
    }
});

// ==================== GET PROFILE ====================
router.get('/profile', async (req, res) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
            return res.status(401).json({ error: 'Authentication required.' });
        }
        
        const session = await User.verifySession(token);
        if (!session) {
            return res.status(401).json({ error: 'Invalid token.' });
        }
        
        const profile = await User.getProfile(session.user_id);
        
        res.json({ profile });
        
    } catch (error) {
        console.error('Profile error:', error);
        res.status(500).json({ error: 'Failed to get profile.' });
    }
});

// ==================== UPDATE PROFILE ====================
router.put('/profile', async (req, res) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
            return res.status(401).json({ error: 'Authentication required.' });
        }
        
        const session = await User.verifySession(token);
        if (!session) {
            return res.status(401).json({ error: 'Invalid token.' });
        }
        
        const { displayName, avatar, avatarUrl, settings, equippedLoadout, currentPassword, newPassword } = req.body;
        
        // Handle password change
        if (currentPassword && newPassword) {
            // Get current user to verify password
            const currentUser = await User.findById(session.user_id);
            if (!currentUser) {
                return res.status(404).json({ error: 'User not found.' });
            }
            
            // Verify current password
            const validPassword = await User.verifyPassword(currentUser, currentPassword);
            if (!validPassword) {
                return res.status(401).json({ error: 'Current password is incorrect.' });
            }
            
            // Validate new password
            if (!isValidPassword(newPassword)) {
                return res.status(400).json({ error: 'New password must be at least 6 characters.' });
            }
            
            // Update password
            await User.updatePassword(session.user_id, newPassword);
        }
        
        const updates = {};
        
        // Handle display name with uniqueness check
        if (displayName !== undefined) {
            const trimmedName = displayName.trim().substring(0, 20);
            
            if (trimmedName.length < 3) {
                return res.status(400).json({ error: 'Display name must be at least 3 characters.' });
            }
            
            // Check if display name is taken by another user
            const existingUser = await User.findByDisplayName(trimmedName);
            if (existingUser && existingUser.id !== session.user_id) {
                return res.status(409).json({ error: 'This display name is already taken.' });
            }
            
            updates.display_name = trimmedName;
        }
        
        // Handle avatar (emoji or URL)
        if (avatar) updates.avatar_url = avatar;
        if (avatarUrl) updates.avatar_url = avatarUrl;
        if (settings) updates.settings = settings;
        if (equippedLoadout) updates.equipped_loadout = equippedLoadout;
        
        const updated = await User.updateProfile(session.user_id, updates);
        
        res.json({ success: true, profile: updated });
        
    } catch (error) {
        console.error('Update profile error:', error);
        res.status(500).json({ error: 'Failed to update profile.' });
    }
});

// ==================== GUEST LOGIN ====================
router.post('/guest', async (req, res) => {
    try {
        // Generate a random guest name
        const guestId = Math.random().toString(36).substring(2, 8).toUpperCase();
        
        res.json({
            success: true,
            guest: true,
            user: {
                id: `guest_${guestId}`,
                username: `Guest_${guestId}`,
                displayName: `Guest ${guestId}`,
                level: 1,
                credits: 0,
                rankPoints: 1000,
                rankTier: 'bronze',
                unlockedItems: ['doubleJump', 'dash', 'pistol'],
                equippedLoadout: {
                    abilities: ['doubleJump', 'dash'],
                    weapon: 'pistol'
                }
            }
        });
        
    } catch (error) {
        console.error('Guest login error:', error);
        res.status(500).json({ error: 'Guest login failed.' });
    }
});

// ==================== MERGE GUEST STATS ====================
router.post('/merge-guest-stats', async (req, res) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        
        if (!token) {
            return res.status(401).json({ error: 'Authentication required.' });
        }
        
        const session = await User.verifySession(token);
        if (!session) {
            return res.status(401).json({ error: 'Invalid token.' });
        }
        
        const { kills, deaths, wins, matches, experience } = req.body;
        
        // Add guest stats to user's existing stats
        if (kills > 0 || deaths > 0 || wins > 0 || matches > 0 || experience > 0) {
            await User.updateStats(session.user_id, {
                kills: kills || 0,
                deaths: deaths || 0,
                won: false, // Don't count as a win for this merge
                playtime: 0,
                experience: experience || 0,
                credits: 0,
                rankChange: 0
            });
            
            // Update total wins separately if any
            if (wins > 0) {
                await User.addWins(session.user_id, wins);
            }
        }
        
        // Get updated profile
        const profile = await User.getProfile(session.user_id);
        
        res.json({ 
            success: true, 
            message: 'Guest stats merged successfully',
            profile 
        });
        
    } catch (error) {
        console.error('Merge guest stats error:', error);
        res.status(500).json({ error: 'Failed to merge guest stats.' });
    }
});

module.exports = router;

