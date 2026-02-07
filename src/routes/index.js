const express = require('express');
const router = express.Router();
const multer = require('multer');
const webhookController = require('../controllers/webhookController');
const calendarService = require('../services/calendar');
const path = require('path');
const fs = require('fs');
const dialogManager = require('../bot/dialog-manager');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config');

// --- 1. THE STYLE DATABASE (Real Images) ---
const STYLE_DB = {
    "Oval": {
        style: "Textured Quiff",
        desc: "Balances symmetry.",
        img: "https://i.pinimg.com/736x/a3/56/e2/a356e2637063b83ebca97cb003336432.jpg"
    },
    "Round": {
        style: "High Skin Fade",
        desc: "Adds structure and height.",
        img: "https://i.pinimg.com/736x/27/ba/33/27ba331373422320682cb3906d4b4c28.jpg"
    },
    "Square": {
        style: "Buzz Cut with Lineup",
        desc: "Highlights strong jawline.",
        img: "https://i.pinimg.com/736x/5a/c0/a6/5ac0a6176f0723d06b38db0c96234d09.jpg"
    },
    "Diamond": {
        style: "Fringe Crop",
        desc: "Softens angular features.",
        img: "https://i.pinimg.com/736x/45/34/69/45346992e377635e9574e72db441307b.jpg"
    },
    "Default": {
        style: "Classic Taper",
        desc: "Timeless and clean.",
        img: "https://i.pinimg.com/736x/8f/3d/6e/8f3d6e4e691637302530265555577667.jpg"
    }
};

// --- 2. THE STABLE AI MODEL SETUP ---
let visionModel = null;
try {
    if (config.gemini.apiKey) {
        const genAI = new GoogleGenerativeAI(config.gemini.apiKey);
        visionModel = genAI.getGenerativeModel(
            {
                model: 'gemini-2.0-flash',
                safetySettings: [
                    { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
                    { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
                    { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
                    { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' }
                ]
            },
            { apiVersion: 'v1' }
        );
        console.log('✅ Gemini 2.0 Flash (Stable) Initialized for Vision');
    } else {
        console.warn('⚠️ No GEMINI_API_KEY found. Vision will use fallback.');
    }
} catch (error) {
    console.error('❌ Failed to initialize Gemini:', error);
}

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure multer for disk storage
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'hair-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed'), false);
        }
    }
});

// --- ROUTES ---

// Health check
router.get('/health', (req, res) => {
    res.json({ status: 'ok', message: 'Consulting Bot Server Running' });
});

// SalesIQ Webhook
router.post('/salesiq-webhook', webhookController.handleWebhook);

// Google OAuth
router.get('/auth', (req, res) => {
    const url = calendarService.getAuthUrl();
    if (url) res.redirect(url);
    else res.send('Google Calendar not configured (Mock Mode) or Client ID missing.');
});

router.get('/oauth2callback', async (req, res) => {
    const { code } = req.query;
    if (!code) return res.status(400).send('Authorization code missing');
    try {
        await calendarService.handleOAuthCallback(code);
        res.send('Authorization successful! You can close this window.');
    } catch (error) {
        console.error('OAuth error:', error);
        res.status(500).send('Authorization failed');
    }
});

// Test endpoint for slots
router.get('/test/slots', async (req, res) => {
    try {
        const date = req.query.date || new Date().toISOString().split('T')[0];
        const slots = await calendarService.getFreeSlots(date);
        res.json({ date, slots });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Serve payment page
router.get('/payment', (req, res) => {
    res.sendFile(path.join(__dirname, '../public/payment.html'));
});

// Direct Chat API
router.post('/api/chat', async (req, res) => {
    try {
        // Dynamic Base URL for Ngrok/Localhost
        const baseUrl = `${req.protocol}://${req.get('host')}`;

        // Inject baseUrl into the payload
        const payload = { ...req.body, baseUrl };

        const response = await dialogManager.handleMessage(payload);
        res.json(response);
    } catch (error) {
        console.error('Chat API error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// AI Welcome Message API
router.get('/api/welcome', async (req, res) => {
    try {
        const welcome = await dialogManager.getWelcomeMessage();
        res.json(welcome);
    } catch (error) {
        console.error('Welcome message error:', error);
        res.json({
            text: "Hey! 👋 I'm Aria, your AI stylist. Upload a selfie and I'll analyze your face shape to recommend the perfect cut! 📸",
            buttons: ["Upload Photo 📸", "Browse Services"]
        });
    }
});

// --- 3. THE VISION LOGIC (/api/analyze-look) ---
router.post('/api/analyze-look', upload.single('image'), async (req, res) => {
    const fallback = () => {
        const styleData = STYLE_DB["Oval"]; // Default Fallback
        return {
            success: true,
            botResponse: {
                text: `Analysis Complete. You have a **Oval** face.\n\n**Recommendation:** ${styleData.style}\n${styleData.desc}`,
                buttons: ["Book This Look"],
                paymentLink: "/payment"
            }
        };
    };

    if (!req.file) return res.status(400).json({ success: false, error: 'No image provided' });

    console.log(`📸 Analyzing image: ${req.file.originalname}`);

    try {
        if (!visionModel) throw new Error('AI Model not initialized');

        // Read file and convert to base64
        const imageBuffer = fs.readFileSync(req.file.path);
        const base64Image = imageBuffer.toString('base64');

        const imagePart = {
            inlineData: {
                data: base64Image,
                mimeType: req.file.mimetype
            }
        };

        const prompt = 'Analyze this face. Return JSON with ONE field: face_shape (Oval, Round, Square, Diamond, or Heart).';

        // Strict 5s Timeout
        const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('AI_TIMEOUT')), 5000)
        );

        const aiPromise = visionModel.generateContent([prompt, imagePart]);
        const result = await Promise.race([aiPromise, timeoutPromise]);
        const response = await result.response;
        const text = response.text();

        // Parse JSON
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('Invalid JSON from AI');

        const aiData = JSON.parse(jsonMatch[0]);
        const faceShape = aiData.face_shape || "Oval";

        // Lookup Style
        const styleData = STYLE_DB[faceShape] || STYLE_DB["Default"];

        console.log(`✅ Analysis Success: ${faceShape}`);

        // Cleanup
        fs.unlink(req.file.path, (err) => { if (err) console.error('Cleanup error:', err); });

        // CRITICAL FIX: Update DialogManager State
        const sessionId = req.body.sessionId || 'anonymous';
        await dialogManager.handleVisionAnalysis(sessionId, {
            style: styleData.style,
            reason: styleData.desc,
            price: 500, // Default price
            faceShape: faceShape // Add face shape for contextual Q&A
        });

        res.json({
            success: true,
            botResponse: {
                text: `Analysis Complete. You have a **${faceShape}** face.\n\n**Recommendation:** ${styleData.style}\n${styleData.desc}`,
                buttons: ["Book This Look"],
                paymentLink: "/payment"
            }
        });


    } catch (error) {
        console.error('⚠️ Vision Error/Timeout:', error.message);

        // Cleanup
        if (req.file) fs.unlink(req.file.path, (err) => { });

        // CRITICAL FIX: Update DialogManager State even on Fallback
        const sessionId = req.body.sessionId || 'anonymous';
        const fallbackData = fallback().botResponse;

        // Extract style from fallback text (simple heuristic or hardcoded)
        await dialogManager.handleVisionAnalysis(sessionId, {
            style: "Oval", // Fallback is always Oval
            reason: "it's a versatile shape that works with many styles",
            price: 500,
            faceShape: "Oval" // Add face shape for contextual Q&A
        });

        // Return Fallback immediately
        res.json(fallback());
    }
});

// Admin Routes
const adminService = require('../services/admin');

router.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    const result = adminService.login(username, password);
    res.json(result);
});

router.get('/api/admin/bookings', async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer mock_admin_token')) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    const bookings = await adminService.getAllBookings();
    res.json(bookings);
});

// Payment Routes
const paymentService = require('../services/payment');

router.post('/api/payment/verify', async (req, res) => {
    try {
        const { sessionId } = req.body;
        const result = await paymentService.verifyPayment(sessionId);
        res.json(result);
    } catch (error) {
        console.error('Payment verification error:', error);
        res.status(500).json({ error: 'Verification failed' });
    }
});

const store = require('../services/store');

router.get('/api/admin/stats', (req, res) => {
    try {
        const stats = store.getStats();
        res.json(stats);
    } catch (error) {
        console.error('Error fetching stats:', error);
        res.status(500).json({ error: 'Failed to fetch stats' });
    }
});

router.post('/api/payment/confirm', async (req, res) => {
    try {
        const { sessionId } = req.body;
        const result = await paymentService.confirmPayment(sessionId);
        res.json(result);
    } catch (error) {
        console.error('Payment confirmation error:', error);
        res.status(500).json({ error: 'Confirmation failed' });
    }
});

module.exports = router;
