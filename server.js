require('dotenv').config();
const express = require('express');
const calendarService = require('./services/calendar');
const otpService = require('./services/otp');
const paymentService = require('./services/payment');
const dialogManager = require('./bot/dialog-manager');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Welcome page
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Consulting Services Bot</title>
      <style>
        body { font-family: Arial, sans-serif; max-width: 800px; margin: 50px auto; padding: 20px; }
        h1 { color: #2563eb; }
        .endpoint { background: #f3f4f6; padding: 15px; margin: 10px 0; border-radius: 5px; }
        .method { display: inline-block; padding: 3px 10px; border-radius: 3px; font-weight: bold; margin-right: 10px; }
        .get { background: #10b981; color: white; }
        .post { background: #3b82f6; color: white; }
        code { background: #e5e7eb; padding: 2px 6px; border-radius: 3px; }
        .status { color: #059669; font-weight: bold; }
      </style>
    </head>
    <body>
      <h1>🤖 Consulting Services Bot - SalesIQ Integration</h1>
      <p class="status">✅ Server is running successfully!</p>
      
      <h2>Available Endpoints</h2>
      
      <div class="endpoint">
        <span class="method get">GET</span>
        <a href="/health">/health</a>
        <p>Check server health status</p>
      </div>
      
      <div class="endpoint">
        <span class="method post">POST</span>
        <code>/salesiq-webhook</code>
        <p>SalesIQ webhook endpoint for bot interactions</p>
        <small>Body: <code>{ "message": "hello", "sender": { "id": "user_id" } }</code></small>
      </div>
      
      <div class="endpoint">
        <span class="method get">GET</span>
        <a href="/oauth2callback">/oauth2callback</a>
        <p>Google Calendar OAuth callback (requires code parameter)</p>
      </div>
      
      <div class="endpoint">
        <span class="method get">GET</span>
        <a href="/test/slots?date=2025-11-20">/test/slots?date=YYYY-MM-DD</a>
        <p>Test endpoint to view available time slots</p>
      </div>
      
      <h2>Quick Test</h2>
      <p>Run in terminal:</p>
      <pre>node test/quick-test.js</pre>
      
      <h2>Documentation</h2>
      <ul>
        <li><a href="https://github.com">README.md</a> - Setup guide</li>
        <li><a href="https://github.com">DEPLOYMENT.md</a> - Production deployment</li>
        <li><a href="https://github.com">SUBMISSION.md</a> - Contest compliance</li>
      </ul>
      
      <h2>Bot Features</h2>
      <ul>
        <li>✅ Book appointments with Google Calendar</li>
        <li>✅ OTP phone verification</li>
        <li>✅ Payment gateway integration</li>
        <li>✅ Reschedule/cancel appointments</li>
        <li>✅ AI-powered intent detection</li>
      </ul>
      
      <footer style="margin-top: 50px; padding-top: 20px; border-top: 1px solid #e5e7eb; color: #6b7280;">
        <p>Consulting Services Bot for Zoho SalesIQ | Contest Submission 2025</p>
      </footer>
    </body>
    </html>
  `);
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Consulting Bot Server Running' });
});

// SalesIQ Webhook endpoint - Main bot interaction
app.post('/salesiq-webhook', async (req, res) => {
  try {
    console.log('Received webhook:', JSON.stringify(req.body, null, 2));

    const response = await dialogManager.handleMessage(req.body);

    res.json(response);
  } catch (error) {
    console.error('Error handling webhook:', error);
    res.status(500).json({
      type: 'text',
      text: 'Sorry, I encountered an error. Please try again.'
    });
  }
});

// OAuth callback endpoint for Google Calendar
app.get('/oauth2callback', async (req, res) => {
  const { code } = req.query;

  if (!code) {
    return res.status(400).send('Authorization code missing');
  }

  try {
    await calendarService.handleOAuthCallback(code);
    res.send('Authorization successful! You can close this window.');
  } catch (error) {
    console.error('OAuth error:', error);
    res.status(500).send('Authorization failed');
  }
});

const store = require('./services/store');

// ... existing imports ...

// Dashboard Data Endpoint
app.get('/api/dashboard-data', (req, res) => {
  const bookings = store.getAllBookings();

  // Calculate Stats
  const totalBookings = bookings.length;
  const totalRevenue = bookings.reduce((sum, b) => {
    // Count revenue if status is 'paid' or 'confirmed'
    const isPaid = b.paymentStatus && (b.paymentStatus.toLowerCase() === 'paid' || b.paymentStatus.toLowerCase() === 'confirmed');
    return isPaid ? sum + (b.amount || 0) : sum;
  }, 0);

  const pendingPayments = bookings.filter(b =>
    !b.paymentStatus ||
    (b.paymentStatus.toLowerCase() !== 'paid' && b.paymentStatus.toLowerCase() !== 'confirmed')
  ).length;

  res.json({
    bookings,
    stats: {
      totalBookings,
      totalRevenue,
      pendingPayments
    }
  });
});

// Test endpoint to get available slots (for debugging)
app.get('/test/slots', async (req, res) => {
  try {
    const date = req.query.date || new Date().toISOString().split('T')[0];
    const slots = await calendarService.getFreeSlots(date);
    res.json({ date, slots });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`🤖 Consulting Bot Server running on port ${PORT}`);
  console.log(`📅 Google Calendar Integration: ${process.env.GOOGLE_CLIENT_ID ? 'Configured' : 'Mock Mode'}`);
  console.log(`💳 Payment Gateway: ${process.env.PAYMENT_GATEWAY || 'mock'}`);
});

module.exports = app;
