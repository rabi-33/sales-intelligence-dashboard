const { google } = require('googleapis');
const nodemailer = require('nodemailer');
const store = require('./store');

// In-memory store for tokens (in production, use a database)
let cachedTokens = null;

/**
 * Google Calendar Service
 * Handles OAuth 2.0 authentication and calendar operations
 */
class CalendarService {
    constructor() {
        this.oauth2Client = null;
        this.calendar = null;
        this.initializeClient();
    }

    initializeClient() {
        // Check if real credentials are provided
        const clientId = process.env.GOOGLE_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
        const redirectUri = process.env.GOOGLE_REDIRECT_URI;

        if (clientId && clientId !== 'mock_client_id') {
            this.oauth2Client = new google.auth.OAuth2(
                clientId,
                clientSecret,
                redirectUri
            );

            // If we have cached tokens, set them
            if (cachedTokens) {
                this.oauth2Client.setCredentials(cachedTokens);
            }

            this.calendar = google.calendar({ version: 'v3', auth: this.oauth2Client });
        } else {
            console.log('⚠️  Running in MOCK mode - using simulated calendar data');
        }
    }

    /**
     * Get OAuth authorization URL
     */
    getAuthUrl() {
        if (!this.oauth2Client) {
            return null;
        }

        const scopes = [
            'https://www.googleapis.com/auth/calendar',
            'https://www.googleapis.com/auth/calendar.events'
        ];

        return this.oauth2Client.generateAuthUrl({
            access_type: 'offline',
            scope: scopes,
        });
    }

    /**
     * Handle OAuth callback and exchange code for tokens
     */
    async handleOAuthCallback(code) {
        if (!this.oauth2Client) {
            throw new Error('OAuth client not initialized');
        }

        const { tokens } = await this.oauth2Client.getToken(code);
        this.oauth2Client.setCredentials(tokens);
        cachedTokens = tokens;

        console.log('✅ Google Calendar authenticated successfully');
        return tokens;
    }

    /**
     * Get free time slots for a given date
     * @param {string} date - Date in YYYY-MM-DD format
     * @returns {Array} Array of available time slots
     */
    async getFreeSlots(date) {
        // If using mock mode, return simulated slots
        if (!this.calendar) {
            return this.getMockSlots(date);
        }

        try {
            const startOfDay = new Date(date);
            startOfDay.setHours(9, 0, 0, 0);

            const endOfDay = new Date(date);
            endOfDay.setHours(17, 0, 0, 0);

            const response = await this.calendar.events.list({
                calendarId: process.env.CALENDAR_ID || 'primary',
                timeMin: startOfDay.toISOString(),
                timeMax: endOfDay.toISOString(),
                singleEvents: true,
                orderBy: 'startTime',
            });

            const busySlots = response.data.items || [];
            const allSlots = this.generateSlots(startOfDay, endOfDay, 30);

            // Filter out busy slots
            const freeSlots = allSlots.filter(slot => {
                return !busySlots.some(busy => {
                    const busyStart = new Date(busy.start.dateTime);
                    const busyEnd = new Date(busy.end.dateTime);
                    const slotStart = new Date(slot.start);
                    const slotEnd = new Date(slot.end);

                    return (slotStart >= busyStart && slotStart < busyEnd) ||
                        (slotEnd > busyStart && slotEnd <= busyEnd);
                });
            });

            return freeSlots;
        } catch (error) {
            console.error('Error fetching calendar slots:', error);
            return this.getMockSlots(date);
        }
    }

    /**
     * Generate time slots between start and end time
     */
    generateSlots(startTime, endTime, intervalMinutes) {
        const slots = [];
        let current = new Date(startTime);

        while (current < endTime) {
            const slotEnd = new Date(current.getTime() + intervalMinutes * 60000);

            slots.push({
                start: current.toISOString(),
                end: slotEnd.toISOString(),
                label: `${this.formatTime(current)} - ${this.formatTime(slotEnd)}`
            });

            current = slotEnd;
        }

        return slots;
    }

    formatTime(date) {
        return date.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });
    }

    /**
     * Get mock slots for demonstration
     */
    getMockSlots(date) {
        const slots = [];
        const baseDate = new Date(date);

        // Generate slots from 9 AM to 5 PM
        for (let hour = 9; hour < 17; hour++) {
            for (let minute = 0; minute < 60; minute += 30) {
                const start = new Date(baseDate);
                start.setHours(hour, minute, 0, 0);

                const end = new Date(start);
                end.setMinutes(start.getMinutes() + 30);

                // Randomly mark some as busy for realism
                if (Math.random() > 0.3) {
                    slots.push({
                        start: start.toISOString(),
                        end: end.toISOString(),
                        label: `${this.formatTime(start)} - ${this.formatTime(end)}`
                    });
                }
            }
        }

        return slots;
    }



    /**
     * Book an appointment
     */
    async bookAppointment(appointmentDetails) {
        const { name, email, phone, service, slot, notes } = appointmentDetails;

        // Save to shared store first (so it appears in admin even if calendar fails or is mock)
        const bookingId = `bk_${Date.now()}`;
        store.addBooking({
            id: bookingId,
            customerName: name,
            service: service,
            date: slot.start.split('T')[0],
            time: this.formatTime(new Date(slot.start)),
            status: 'Confirmed',
            paymentStatus: notes === 'paid' ? 'Paid' : 'Pay Later', // Simple check
            amount: 500 // Mock amount
        });

        if (!this.calendar) {
            return this.mockBookAppointment(appointmentDetails, bookingId);
        }

        try {
            const event = {
                summary: `${service} - ${name}`,
                description: `
          Service: ${service}
          Client: ${name}
          Phone: ${phone}
          Email: ${email}
          Notes: ${notes || 'None'}
        `.trim(),
                start: {
                    dateTime: slot.start,
                    timeZone: 'Asia/Kolkata',
                },
                end: {
                    dateTime: slot.end,
                    timeZone: 'Asia/Kolkata',
                },
                attendees: [{ email }],
                reminders: {
                    useDefault: false,
                    overrides: [
                        { method: 'email', minutes: 24 * 60 },
                        { method: 'popup', minutes: 30 },
                    ],
                },
            };

            const response = await this.calendar.events.insert({
                calendarId: process.env.CALENDAR_ID || 'primary',
                resource: event,
                sendUpdates: 'all',
            });

            console.log(`✅ Appointment booked: ${response.data.id}`);

            // Send confirmation email
            await this.sendConfirmationEmail(appointmentDetails, response.data.id);

            return {
                success: true,
                eventId: response.data.id,
                eventLink: response.data.htmlLink
            };
        } catch (error) {
            console.error('Error booking appointment:', error);
            return this.mockBookAppointment(appointmentDetails, bookingId);
        }
    }

    mockBookAppointment(details, eventId) {
        console.log(`📅 [MOCK] Appointment booked:`, details);

        return {
            success: true,
            eventId,
            eventLink: `https://calendar.google.com/calendar/event?eid=${eventId}`,
            mock: true
        };
    }

    /**
     * Get upcoming appointments for a user by email
     */
    async getAppointmentsByEmail(email) {
        if (!this.calendar) {
            return this.getMockAppointments(email);
        }

        try {
            const now = new Date();
            const response = await this.calendar.events.list({
                calendarId: process.env.CALENDAR_ID || 'primary',
                timeMin: now.toISOString(),
                q: email,
                singleEvents: true,
                orderBy: 'startTime',
            });

            return response.data.items || [];
        } catch (error) {
            console.error('Error fetching appointments:', error);
            return this.getMockAppointments(email);
        }
    }

    getMockAppointments(email) {
        // Return mock appointments for demo
        const appointments = [];
        const now = new Date();

        for (let i = 1; i <= 3; i++) {
            const appointmentDate = new Date(now.getTime() + i * 24 * 60 * 60 * 1000);
            appointmentDate.setHours(10 + i, 0, 0, 0);

            const endDate = new Date(appointmentDate);
            endDate.setMinutes(appointmentDate.getMinutes() + 30);

            appointments.push({
                id: `mock_${i}`,
                summary: `Consultation ${i}`,
                start: { dateTime: appointmentDate.toISOString() },
                end: { dateTime: endDate.toISOString() },
                description: `Mock appointment for ${email}`
            });
        }

        return appointments;
    }

    /**
     * Update/Reschedule an appointment
     */
    async updateAppointment(eventId, newSlot) {
        if (!this.calendar) {
            console.log(`📅 [MOCK] Rescheduled appointment ${eventId} to`, newSlot);
            return { success: true, mock: true };
        }

        try {
            const event = await this.calendar.events.get({
                calendarId: process.env.CALENDAR_ID || 'primary',
                eventId,
            });

            event.data.start = {
                dateTime: newSlot.start,
                timeZone: 'Asia/Kolkata',
            };
            event.data.end = {
                dateTime: newSlot.end,
                timeZone: 'Asia/Kolkata',
            };

            await this.calendar.events.update({
                calendarId: process.env.CALENDAR_ID || 'primary',
                eventId,
                resource: event.data,
                sendUpdates: 'all',
            });

            console.log(`✅ Appointment rescheduled: ${eventId}`);
            return { success: true };
        } catch (error) {
            console.error('Error updating appointment:', error);
            throw error;
        }
    }

    /**
     * Cancel an appointment
     */
    async cancelAppointment(eventId) {
        if (!this.calendar) {
            console.log(`📅 [MOCK] Cancelled appointment ${eventId}`);
            return { success: true, mock: true };
        }

        try {
            await this.calendar.events.delete({
                calendarId: process.env.CALENDAR_ID || 'primary',
                eventId,
                sendUpdates: 'all',
            });

            console.log(`✅ Appointment cancelled: ${eventId}`);
            return { success: true };
        } catch (error) {
            console.error('Error cancelling appointment:', error);
            throw error;
        }
    }

    /**
     * Send confirmation email
     */
    async sendConfirmationEmail(details, eventId) {
        // Mock email sending (in production, use nodemailer with real SMTP)
        console.log(`📧 [MOCK] Sending confirmation email to ${details.email}`);
        console.log(`   Service: ${details.service}`);
        console.log(`   Time: ${new Date(details.slot.start).toLocaleString()}`);
        console.log(`   Event ID: ${eventId}`);

        return { success: true, mock: true };
    }
}

module.exports = new CalendarService();
