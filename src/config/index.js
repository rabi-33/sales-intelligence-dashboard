require('dotenv').config();

module.exports = {
    port: process.env.PORT || 3000,
    env: process.env.NODE_ENV || 'development',
    google: {
        clientId: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/oauth2callback',
        refreshToken: process.env.GOOGLE_REFRESH_TOKEN
    },
    gemini: {
        apiKey: process.env.GEMINI_API_KEY
    },
    mistral: {
        apiKey: process.env.MISTRAL_API_KEY
    },
    local: {
        modelPath: process.env.LOCAL_MODEL_PATH || 'models/tinyllama-1.1b-chat-v1.0.Q8_0.gguf'
    },
    ai: {
        provider: 'local', // Using TinyLlama
        ollamaBaseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434',
        ollamaModel: 'llama3.2:1b'
    },
    payment: {
        gateway: process.env.PAYMENT_GATEWAY || 'mock'
    }
};
