/**
 * OTP Service
 * Handles phone verification via OTP
 * Mock implementation - can be replaced with Twilio or similar
 */

// In-memory store for OTPs (in production, use Redis or database)
const otpStore = new Map();

class OTPService {
    /**
     * Generate and send OTP to phone number
     * @param {string} phone - Phone number
     * @returns {object} - OTP details
     */
    async generateOTP(phone) {
        // Generate 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();

        // Store OTP with expiry
        const expiryTime = Date.now() + (parseInt(process.env.OTP_EXPIRY_MINUTES) || 5) * 60 * 1000;

        otpStore.set(phone, {
            otp,
            expiryTime,
            attempts: 0
        });

        // In production, send SMS via Twilio
        console.log(`📱 [MOCK] OTP for ${phone}: ${otp}`);
        console.log(`   Expires at: ${new Date(expiryTime).toLocaleTimeString()}`);

        return {
            success: true,
            message: `OTP sent to ${phone}`,
            mock: true,
            // In demo mode, we can return the OTP for testing
            ...(process.env.NODE_ENV === 'development' && { otp })
        };
    }

    /**
     * Verify OTP
     * @param {string} phone - Phone number
     * @param {string} otp - OTP to verify
     * @returns {object} - Verification result
     */
    async verifyOTP(phone, otp) {
        const stored = otpStore.get(phone);

        if (!stored) {
            return {
                success: false,
                message: 'OTP not found. Please request a new one.'
            };
        }

        // Check if expired
        if (Date.now() > stored.expiryTime) {
            otpStore.delete(phone);
            return {
                success: false,
                message: 'OTP has expired. Please request a new one.'
            };
        }

        // Check attempts
        if (stored.attempts >= 3) {
            otpStore.delete(phone);
            return {
                success: false,
                message: 'Too many failed attempts. Please request a new OTP.'
            };
        }

        // Verify OTP
        if (stored.otp === otp) {
            otpStore.delete(phone);
            console.log(`✅ OTP verified successfully for ${phone}`);
            return {
                success: true,
                message: 'Phone number verified successfully!'
            };
        } else {
            stored.attempts++;
            return {
                success: false,
                message: `Invalid OTP. ${3 - stored.attempts} attempts remaining.`
            };
        }
    }

    /**
     * Resend OTP
     * @param {string} phone - Phone number
     */
    async resendOTP(phone) {
        // Delete existing OTP
        otpStore.delete(phone);

        // Generate new OTP
        return this.generateOTP(phone);
    }
}

module.exports = new OTPService();
