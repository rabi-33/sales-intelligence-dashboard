# Aria - Salon Consulting Bot

A smart AI-powered appointment booking assistant for salons, featuring **AI Vision Analysis** for face shape detection and Google Calendar integration.

![Salon Bot Interface](src/public/images/web.png)

## Features
- **AI Vision Stylist**: Upload a selfie, and Aria analyzes your face shape (Oval, Round, Square, etc.) to recommend the perfect hairstyle.
- **Smart Conversations**: Natural language booking assistance powered by AI (TinyLlama/Gemini).
- **Google Calendar Integration**: Real-time slot checking and appointment scheduling.
- **Secure Mock Payments**: Integrated payment gateway flow for booking confirmation.

## Prerequisites
- Node.js (v18+)
- Google Cloud Console Project (for Calendar API)
- Gemini API Key (Optional for AI features)

## Quick Start

1.  **Clone and Install**
    ```bash
    git clone <repository-url>
    cd consulting-bot
    npm install
    ```

2.  **Configuration (Optional)**
    Copy `.env.example` to `.env` if you want to configure real API keys.
    ```bash
    cp .env.example .env
    ```
    *Note: The bot can run in a demo mode without these keys for UI testing.*

3.  **Run the Bot**
    ```bash
    npm start
    ```
    Access the bot at `http://localhost:3000`.

## Project Structure
- `src/bot`: Dialog management logic.
- `src/services`: AI, Calendar, and Payment services.
- `src/public`: Frontend assets and images.

---
*Created for the Consulting Bot Project.*