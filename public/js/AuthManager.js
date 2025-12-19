// AuthManager.js - Client-side authentication handling

export class AuthManager {
    constructor(app) {
        this.app = app;
        this.user = null;
        this.token = null;
        this.isGuest = true;
        
        // Try to restore session from localStorage
        this.restoreSession();
    }
    
    // ==================== SESSION MANAGEMENT ====================
    
    restoreSession() {
        const savedToken = localStorage.getItem('dualedge_token');
        const savedUser = localStorage.getItem('dualedge_user');
        
        if (savedToken && savedUser) {
            this.token = savedToken;
            try {
                this.user = JSON.parse(savedUser);
                this.isGuest = false;
                // Verify token is still valid
                this.verifyToken();
            } catch (e) {
                this.clearSession();
            }
        }
    }
    
    saveSession(token, user) {
        this.token = token;
        this.user = user;
        this.isGuest = false;
        localStorage.setItem('dualedge_token', token);
        localStorage.setItem('dualedge_user', JSON.stringify(user));
    }
    
    clearSession() {
        this.token = null;
        this.user = null;
        this.isGuest = true;
        localStorage.removeItem('dualedge_token');
        localStorage.removeItem('dualedge_user');
    }
    
    // ==================== API CALLS ====================
    
    async register(username, email, password) {
        try {
            const response = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, password })
            });
            
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.error || 'Registration failed');
            }
            
            this.saveSession(data.token, data.user);
            return { success: true, user: data.user };
        } catch (error) {
            console.error('Registration error:', error);
            return { success: false, error: error.message };
        }
    }
    
    async login(username, password) {
        try {
            const response = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });
            
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.error || 'Login failed');
            }
            
            this.saveSession(data.token, data.user);
            return { success: true, user: data.user };
        } catch (error) {
            console.error('Login error:', error);
            return { success: false, error: error.message };
        }
    }
    
    async logout() {
        try {
            if (this.token) {
                await fetch('/api/auth/logout', {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${this.token}`
                    }
                });
            }
        } catch (error) {
            console.error('Logout error:', error);
        }
        
        this.clearSession();
        return { success: true };
    }
    
    async verifyToken() {
        if (!this.token) return false;
        
        try {
            const response = await fetch('/api/auth/verify', {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            
            if (!response.ok) {
                this.clearSession();
                return false;
            }
            
            const data = await response.json();
            if (data.valid && data.user) {
                this.user = { ...this.user, ...data.user };
                localStorage.setItem('dualedge_user', JSON.stringify(this.user));
            }
            
            return data.valid;
        } catch (error) {
            console.error('Token verification error:', error);
            return false;
        }
    }
    
    async getProfile() {
        if (!this.token) return null;
        
        try {
            const response = await fetch('/api/auth/profile', {
                headers: { 'Authorization': `Bearer ${this.token}` }
            });
            
            if (!response.ok) return null;
            
            const data = await response.json();
            return data.profile;
        } catch (error) {
            console.error('Profile fetch error:', error);
            return null;
        }
    }
    
    // ==================== LEADERBOARD ====================
    
    async getLeaderboard(type = 'global', limit = 50) {
        try {
            const response = await fetch(`/api/leaderboard/${type}?limit=${limit}`);
            
            if (!response.ok) {
                throw new Error('Failed to fetch leaderboard');
            }
            
            return await response.json();
        } catch (error) {
            console.error('Leaderboard fetch error:', error);
            return { entries: [] };
        }
    }
    
    async getUserRank(userId) {
        try {
            const response = await fetch(`/api/leaderboard/user/${userId}`);
            
            if (!response.ok) return null;
            
            return await response.json();
        } catch (error) {
            console.error('User rank fetch error:', error);
            return null;
        }
    }
    
    // ==================== HELPERS ====================
    
    isLoggedIn() {
        return !this.isGuest && this.token && this.user;
    }
    
    getDisplayName() {
        if (this.user?.displayName) return this.user.displayName;
        if (this.user?.username) return this.user.username;
        return 'Guest';
    }
    
    getUserId() {
        return this.user?.id || null;
    }
    
    getAuthHeaders() {
        if (!this.token) return {};
        return { 'Authorization': `Bearer ${this.token}` };
    }
}


