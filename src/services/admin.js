/**
 * Admin Service
 * Handles admin authentication and dashboard data
 */
const store = require('./store');

class AdminService {
    constructor() {
        // Mock admin credentials
        this.adminUser = 'admin';
        this.adminPass = 'admin123';
    }

    /**
     * Verify admin credentials
     */
    login(username, password) {
        if (username === this.adminUser && password === this.adminPass) {
            return {
                success: true,
                token: 'mock_admin_token_' + Date.now()
            };
        }
        return { success: false, message: 'Invalid credentials' };
    }

    /**
     * Get all bookings
     */
    async getAllBookings() {
        return store.getAllBookings();
    }
}

module.exports = new AdminService();
