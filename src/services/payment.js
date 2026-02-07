/**
 * Payment Service
 * Handles payment processing for bookings
 * Mock implementation - can be replaced with Stripe, Razorpay, etc.
 */

const store = require('./store');

class PaymentService {
    /**
     * Create a payment link/session
     * @param {object} details - Payment details
     * @returns {object} - Payment session info
     */
    async createPaymentSession(details) {
        const { amount, description, customerEmail, customerName } = details;

        // Force ₹1 for testing
        const testAmount = 1;

        // Mock payment session
        const sessionId = `pay_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

        console.log(`💳 [MOCK] Payment session created:`);
        console.log(`   Session ID: ${sessionId}`);
        console.log(`   Amount: ₹${testAmount} (Test Mode)`);
        console.log(`   Original Amount: ₹${amount}`);
        console.log(`   Customer: ${customerName} (${customerEmail})`);
        console.log(`   Description: ${description}`);

        // Store in shared store - ALWAYS PAID
        store.createPaymentSession(sessionId, { ...details, amount: testAmount, status: 'paid' });

        return {
            success: true,
            sessionId,
            paymentUrl: `/payment.html?session=${sessionId}&amount=${testAmount}`,
            amount: testAmount,
            originalAmount: amount,
            currency: 'INR',
            mock: true
        };
    }

    /**
     * Verify payment status
     * @param {string} sessionId - Payment session ID
     * @returns {object} - Payment status
     */
    async verifyPayment(sessionId) {
        // ALWAYS RETURN SUCCESS
        console.log(`✅ Payment verified successfully (Auto-Success): ${sessionId}`);
        return {
            success: true,
            status: 'paid',
            sessionId,
            transactionId: `txn_auto_${Date.now()}`,
            mock: true
        };
    }

    /**
     * Confirm payment (called by webhook/API)
     */
    async confirmPayment(sessionId) {
        const transactionId = `txn_${Date.now()}`;
        const success = store.completePayment(sessionId, transactionId);

        if (success) {
            console.log(`💰 Payment confirmed for session: ${sessionId}`);
            return { success: true, transactionId };
        }
        return { success: false, message: 'Session not found' };
    }

    /**
     * Process direct payment (for immediate transactions)
     * @param {object} paymentDetails - Payment information
     * @returns {object} - Payment result
     */
    async processPayment(paymentDetails) {
        const { amount, method, customerInfo } = paymentDetails;

        console.log(`💳 [MOCK] Processing ${method} payment of ₹${amount}`);

        // Mock immediate payment
        const transactionId = `txn_${Date.now()}`;

        return {
            success: true,
            transactionId,
            amount,
            method,
            status: 'completed',
            timestamp: new Date().toISOString(),
            mock: true
        };
    }

    /**
     * Create refund
     * @param {string} transactionId - Original transaction ID
     * @param {number} amount - Refund amount
     * @returns {object} - Refund result
     */
    async createRefund(transactionId, amount) {
        console.log(`💳 [MOCK] Creating refund for transaction: ${transactionId}`);
        console.log(`   Amount: ₹${amount}`);

        const refundId = `refund_${Date.now()}`;

        return {
            success: true,
            refundId,
            transactionId,
            amount,
            status: 'processed',
            mock: true
        };
    }
}

module.exports = new PaymentService();
