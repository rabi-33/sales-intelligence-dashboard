/**
 * File-System Store
 * Persists bookings to a local JSON file.
 */

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.resolve(__dirname, 'bookings.json');

class Store {
    constructor() {
        this.payments = new Map(); // Keep payments in memory for session flow

        // Ensure data file exists
        if (!fs.existsSync(DATA_FILE)) {
            this.saveData([]);
        }
    }

    // --- File Operations ---

    loadData() {
        try {
            if (!fs.existsSync(DATA_FILE)) {
                return [];
            }
            const data = fs.readFileSync(DATA_FILE, 'utf8');
            return JSON.parse(data);
        } catch (error) {
            console.error('Error loading data:', error);
            return [];
        }
    }

    saveData(data) {
        try {
            fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
        } catch (error) {
            console.error('Error saving data:', error);
        }
    }

    // --- Booking Methods ---

    addBooking(booking) {
        const bookings = this.loadData();

        // Add timestamp if missing
        if (!booking.created) {
            booking.created = new Date().toISOString();
        }

        bookings.push(booking);
        this.saveData(bookings);

        console.log('\n--- NEW BOOKING SAVED TO FILE ---');
        return booking;
    }

    updatePaymentStatus(phone, status) {
        const bookings = this.loadData();
        const booking = bookings.find(b => b.phone === phone);

        if (booking) {
            booking.paymentStatus = status;
            this.saveData(bookings);
            console.log('\n--- PAYMENT UPDATED IN FILE ---');
            return true;
        }
        return false;
    }

    getAllBookings() {
        return this.loadData();
    }

    getBookingById(id) {
        const bookings = this.loadData();
        return bookings.find(b => b.id === id);
    }

    // --- Stats Method ---

    getStats() {
        const bookings = this.loadData();

        const totalBookings = bookings.length;

        const totalRevenue = bookings.reduce((sum, b) => {
            const isPaid = b.paymentStatus && (
                b.paymentStatus.toLowerCase() === 'paid' ||
                b.paymentStatus.toLowerCase() === 'confirmed' ||
                b.paymentStatus.includes('Pay Later')
            );
            // Only count revenue if paid or confirmed
            return isPaid ? sum + (Number(b.amount) || 0) : sum;
        }, 0);

        // Get last 5 bookings, reversed (newest first)
        const recent = [...bookings].reverse().slice(0, 5);

        return {
            revenue: totalRevenue,
            count: totalBookings,
            recent: recent
        };
    }

    // --- Payment Methods (Session Memory Only) ---
    // These are temporary for the payment flow and don't need long-term persistence

    createPaymentSession(sessionId, details) {
        this.payments.set(sessionId, {
            ...details,
            status: 'pending',
            createdAt: new Date()
        });
    }

    getPaymentSession(sessionId) {
        return this.payments.get(sessionId);
    }

    completePayment(sessionId, transactionId) {
        const session = this.payments.get(sessionId);
        if (session) {
            session.status = 'paid';
            session.transactionId = transactionId;
            session.paidAt = new Date();

            // Update booking persistence
            if (session.phone) {
                this.updatePaymentStatus(session.phone, 'Paid');
            }

            return true;
        }
        return false;
    }
}

module.exports = new Store();
