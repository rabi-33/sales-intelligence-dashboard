/**
 * Hybrid Dialog Manager
 * Rule-Based State Machine for Chat + AI for Vision
 * Maximum Stability Architecture
 */

const store = require('../services/store');

// Session storage
const aiChat = require('../services/ai-chat');

// Session storage
const sessions = new Map();

// States
const STATE = {
    START: 'START',
    AWAITING_PHOTO: 'AWAITING_PHOTO',
    ANALYSIS_COMPLETE: 'ANALYSIS_COMPLETE',
    ASK_NAME: 'ASK_NAME',
    ASK_PHONE: 'ASK_PHONE',
    ASK_EMAIL: 'ASK_EMAIL',
    ASK_DAY: 'ASK_DAY',
    ASK_TIME: 'ASK_TIME',
    CONFIRM_PAYMENT: 'CONFIRM_PAYMENT'
};

class DialogManager {
    constructor() {
        console.log('🤖 Hybrid Dialog Manager initialized (Rule-Based + AI Vision)');
    }

    getSession(userId) {
        if (!sessions.has(userId)) {
            sessions.set(userId, {
                id: userId,
                state: STATE.START,
                context: {},
                history: [] // Add history tracking
            });
        }
        return sessions.get(userId);
    }

    async handleMessage(payload) {
        const { message, sender, baseUrl } = payload;
        const currentHost = baseUrl || 'http://localhost:3000';
        const userId = sender?.id || 'anonymous';
        const session = this.getSession(userId);

        // Update History
        session.history.push({ role: 'user', content: message });

        // Default response structure
        let response = {
            text: "I didn't understand that. Can we start over?",
            buttons: ["Start Over"]
        };

        // Check for "Pay Later" intent globally or within START state if it falls through
        if (message.toLowerCase().includes('pay later')) {
            if (session.context.phone) {
                store.updatePaymentStatus(session.context.phone, 'Confirmed (Pay Later)');

                // Reset state to START
                session.state = STATE.START;

                return {
                    type: 'message',
                    text: "✅ Booking Confirmed! You can pay when you arrive at the salon. We look forward to seeing you!",
                    buttons: ["Book Another Service", "Home"]
                };
            } else {
                return {
                    type: 'message',
                    text: "I can't find your booking details. Please start a new booking.",
                    buttons: ["Start Over"]
                };
            }
        }

        // State Machine
        switch (session.state) {
            case STATE.START:
                // PRIORITY 1 FIX: Use AI for general conversation, NO concatenation
                // Check for explicit commands first
                if (message.includes('AI Style Consultant') || message.includes('Consultant')) {
                    session.state = STATE.AWAITING_PHOTO;
                    response = {
                        text: "I can analyze your face shape to find the perfect look. Please upload a selfie!",
                        buttons: [],
                        showCamera: true
                    };
                } else if (message.toLowerCase().includes('book') && !message.toLowerCase().includes('consultant')) {
                    // Direct booking flow - Transition to Rule-Based
                    session.state = STATE.ASK_NAME;
                    session.context.price = 500; // Standardized Price
                    session.context.service = message.includes('Facial') ? 'Facial' : 'Haircut';

                    response = {
                        text: `Great choice! A ${session.context.service} is ₹${session.context.price}. First, what is your Name?`,
                        buttons: []
                    };
                } else {
                    // Use AI for everything else
                    try {
                        const aiResponse = await aiChat.chat(message, session.history, session.context);
                        response = aiResponse;
                    } catch (error) {
                        console.error('AI Chat Error:', error);
                        response = await this.getWelcomeMessage();
                    }
                }
                break;

            case STATE.AWAITING_PHOTO:
                // ... (rest of the cases remain mostly same, just ensuring no concatenation)
                // If they send text instead of photo
                response = {
                    text: "Please upload a photo for the analysis! 📸",
                    buttons: ["Cancel"],
                    showCamera: true
                };
                if (message.toLowerCase().includes('cancel')) {
                    session.state = STATE.START;
                    response = await this.getWelcomeMessage();
                }
                break;

            case STATE.ANALYSIS_COMPLETE:
                // CONTEXTUAL Q&A: User can ask questions about the recommended style
                // Check if user wants to book directly
                if (message.toLowerCase().includes('book') ||
                    message.toLowerCase().includes('yes') ||
                    message.toLowerCase().includes("let's do it") ||
                    message.toLowerCase().includes('okay')) {

                    session.state = STATE.ASK_NAME;
                    const price = 500; // Standardized Price
                    session.context.price = price;
                    session.context.service = session.context.lastAnalysis?.style || 'Premium Package';

                    response = {
                        text: `Excellent choice! Total is ₹${price}. What is your Name?`,
                        buttons: []
                    };
                } else if (message.toLowerCase().includes('try again') ||
                    message.toLowerCase().includes('different') ||
                    message.toLowerCase().includes('another photo')) {

                    session.state = STATE.AWAITING_PHOTO;
                    response = {
                        text: "No problem! Upload another photo and I'll analyze it.",
                        buttons: [],
                        showCamera: true
                    };
                } else {
                    // USE AI FOR CONTEXTUAL Q&A
                    try {
                        const styleContext = session.context.lastAnalysis;

                        // Build context-aware system prompt
                        const contextPrompt = `You are an Expert Hair Stylist. You just recommended a "${styleContext.style}" for the user. ${styleContext.reason}. The service costs ₹${styleContext.price}.

The user is asking questions about this recommendation. Answer their questions professionally:
- Explain styling tips and maintenance
- Discuss why this style suits them
- Answer questions about the cut, products, or upkeep
- If they express interest in booking (e.g., "I like it", "sounds good", "let's do it"), respond enthusiastically and tell them you'll help them book it.

Keep responses concise (2-3 sentences max). Be friendly and professional.`;

                        // Add context to history for AI
                        const contextualHistory = [
                            { role: 'system', content: contextPrompt },
                            ...session.history.slice(-6) // Last 3 exchanges
                        ];

                        const aiResponse = await aiChat.chat(message, contextualHistory, {
                            ...session.context,
                            recommendedStyle: styleContext.style,
                            faceShape: styleContext.faceShape || 'your face shape'
                        });

                        // Check if AI detected booking intent
                        if (aiResponse.text.toLowerCase().includes('book') &&
                            (message.toLowerCase().includes('yes') ||
                                message.toLowerCase().includes('like') ||
                                message.toLowerCase().includes('good'))) {
                            response = {
                                text: aiResponse.text + "\n\nLet me help you book this appointment!",
                                buttons: ["Book This Look", "Ask More Questions"]
                            };
                        } else {
                            response = {
                                text: aiResponse.text,
                                buttons: ["Book This Look", "Try Different Photo"]
                            };
                        }
                    } catch (error) {
                        console.error('AI Q&A Error:', error);
                        response = {
                            text: "Would you like to book this style?",
                            buttons: ["Yes, Book it", "No, Try Again"]
                        };
                    }
                }
                break;

            case STATE.ASK_NAME:
                session.context.name = message;
                session.state = STATE.ASK_PHONE;
                response = {
                    text: `Thanks ${message}. What is your Phone Number?`,
                    buttons: []
                };
                break;

            case STATE.ASK_PHONE:
                if (!/^\d{10}$/.test(message.replace(/\s/g, ''))) {
                    response = {
                        text: "Please enter a valid 10-digit Phone Number (e.g., 9876543210).",
                        buttons: []
                    };
                    // Stay in same state
                } else {
                    session.context.phone = message;
                    session.state = STATE.ASK_EMAIL;
                    response = {
                        text: "Got it. Finally, what is your Email? (Must be @gmail.com)",
                        buttons: []
                    };
                }
                break;

            case STATE.ASK_EMAIL:
                if (!message.toLowerCase().includes('@gmail.com')) {
                    response = {
                        text: "Please enter a valid Gmail address (ending with @gmail.com).",
                        buttons: []
                    };
                    // Stay in same state
                } else {
                    session.context.email = message;
                    session.state = STATE.ASK_DAY;
                    response = {
                        text: "Got it. What day would you like to come in?",
                        buttons: ["Today", "Tomorrow", "Weekend"]
                    };
                }
                break;

            case STATE.ASK_DAY:
                session.context.day = message;
                session.state = STATE.ASK_TIME;
                response = {
                    text: `Okay, ${message}. What time works best for you?`,
                    buttons: ["10:00 AM", "2:00 PM", "6:00 PM"]
                };
                break;

            case STATE.ASK_TIME:
                // Validation: 1 or 2 digits followed by AM/PM (case insensitive)
                // e.g. "10 AM", "2 PM", "10:00 AM"
                const timeRegex = /^\d{1,2}(:\d{2})?\s*(AM|PM)$/i;

                if (!timeRegex.test(message)) {
                    response = {
                        text: "Please enter a valid time (e.g., '10 AM', '2:00 PM').",
                        buttons: ["10:00 AM", "2:00 PM", "6:00 PM"]
                    };
                    // Stay in same state
                } else {
                    session.context.time = message;
                    session.state = STATE.START; // Reset state after generating link

                    // Create Booking in Store
                    const booking = {
                        id: Date.now().toString(),
                        customerName: session.context.name,
                        phone: session.context.phone,
                        email: session.context.email,
                        service: session.context.service,
                        amount: session.context.price,
                        date: session.context.day + ' at ' + session.context.time,
                        status: 'Paid',
                        paymentStatus: 'Paid',
                        created: new Date().toISOString()
                    };
                    store.addBooking(booking);

                    // Generate Payment Link (Relative Path for Ngrok Support)
                    const paymentLink = `/payment.html?amount=${session.context.price}&phone=${session.context.phone}`;

                    response = {
                        text: `Perfect! Your booking for ${session.context.service} on ${session.context.day} at ${session.context.time} is ready. Please click below to complete the payment of ₹${session.context.price}.`,
                        buttons: [`Pay Now (₹${session.context.price})`],
                        paymentLink: paymentLink
                    };
                }
                break;

            default:
                session.state = STATE.START;
                response = await this.getWelcomeMessage();
        }

        // Update History with Bot Response
        session.history.push({ role: 'model', content: response.text });

        return {
            type: 'message',
            text: response.text,
            buttons: response.buttons || [],
            showCamera: response.showCamera || false,
            paymentLink: response.paymentLink
        };
    }

    async handleVisionAnalysis(userId, analysis) {
        const session = this.getSession(userId);
        session.state = STATE.ANALYSIS_COMPLETE;
        session.context.lastAnalysis = analysis;

        const { style, reason, price } = analysis;

        return {
            type: 'message',
            text: `I recommend the ${style} because ${reason}. Cost: ₹${price}. Add to cart?`,
            buttons: ["Yes, Book it", "No, Try Again"]
        };
    }

    async getWelcomeMessage() {
        return {
            text: "Welcome to Stylist AI! How can I help?",
            buttons: ["Book Haircut", "Book Facial", "AI Style Consultant 📸"]
        };
    }
}

module.exports = new DialogManager();
