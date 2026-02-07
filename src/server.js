const app = require('./app');
const config = require('./config');

app.listen(config.port, () => {
    console.log(`🤖 Consulting Bot Server running on port ${config.port}`);
    console.log(`🌍 Environment: ${config.env}`);
    console.log(`📅 Google Calendar: ${config.google.clientId ? 'Configured' : 'Mock Mode'}`);
    console.log(`💳 Payment Gateway: ${config.payment.gateway}`);
    console.log(`🧠 AI Integration: ${config.gemini.apiKey ? 'Active' : 'Inactive'}`);
});
