const { GoogleGenerativeAI } = require('@google/generative-ai');
const axios = require('axios');
const path = require('path');
// node-llama-cpp is ESM only, so we import it dynamically
const config = require('../config');

class AIService {
  constructor() {
    this.provider = config.ai.provider;
    this.genAI = null;
    this.model = null;

    if (this.provider === 'gemini' && config.gemini.apiKey) {
      this.genAI = new GoogleGenerativeAI(config.gemini.apiKey);
      this.model = this.genAI.getGenerativeModel({ model: 'gemini-pro' });
      console.log('🧠 AI Service: Using Gemini Cloud');
    } else if (this.provider === 'mistral' && config.mistral.apiKey) {
      console.log('🧠 AI Service: Using Mistral Cloud');
    } else if (this.provider === 'local') {
      console.log(`🧠 AI Service: Using Local Embedded Model (${config.local.modelPath})`);
      this.initializeLocalModel();
    } else {
      console.log(`🧠 AI Service: Using Local Ollama (${config.ai.ollamaBaseUrl})`);
    }
  }

  /**
   * Main chat method
   */
  async chat(history, userMessage, tools) {
    if (this.provider === 'gemini') {
      return this.chatGemini(history, userMessage, tools);
    } else if (this.provider === 'mistral') {
      return this.chatMistral(history, userMessage, tools);
    } else if (this.provider === 'local') {
      return this.chatLocal(history, userMessage, tools);
    } else {
      return this.chatOllama(history, userMessage, tools);
    }
  }

  /**
   * Chat using Gemini Cloud
   */
  async chatGemini(history, userMessage, tools) {
    if (!this.model) {
      return { type: 'response', content: "Gemini API Key missing." };
    }

    try {
      const systemPrompt = this.getSystemPrompt(tools);
      const chatHistory = history.map(msg => ({
        role: msg.role === 'bot' ? 'model' : 'user',
        parts: [{ text: msg.content }]
      }));

      const prompt = `
        ${systemPrompt}
        Current Conversation:
        ${JSON.stringify(chatHistory)}
        User's Latest Message: "${userMessage}"
        Respond with JSON only:
      `;

      const result = await this.model.generateContent(prompt);
      const response = await result.response;
      return this.parseResponse(response.text());
    } catch (error) {
      console.error('Gemini Error:', error);
      return { type: 'response', content: "Error with Gemini AI." };
    }
  }

  /**
   * Chat using Mistral Cloud
   */
  async chatMistral(history, userMessage, tools) {
    if (!config.mistral.apiKey) {
      return { type: 'response', content: "Mistral API Key missing." };
    }

    try {
      const systemPrompt = this.getSystemPrompt(tools);
      const messages = [
        { role: "system", content: systemPrompt },
        ...history.map(msg => ({
          role: msg.role === 'bot' ? 'assistant' : 'user',
          content: msg.content
        })),
        { role: "user", content: userMessage }
      ];

      const response = await axios.post(
        'https://api.mistral.ai/v1/chat/completions',
        {
          model: "mistral-small-latest",
          messages: messages,
          response_format: { type: "json_object" }
        },
        {
          headers: {
            'Authorization': `Bearer ${config.mistral.apiKey}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        }
      );

      const content = response.data.choices[0].message.content;
      return this.parseResponse(content);
    } catch (error) {
      console.error('Mistral Error:', error.response ? error.response.data : error.message);
      return { type: 'response', content: "Error with Mistral AI." };
    }
  }

  async chatLocal(history, userMessage, tools) {
    if (!this.llamaSession) {
      // Try to initialize if not ready (e.g. first request)
      await this.initializeLocalModel();
      if (!this.llamaSession) {
        return { type: 'response', content: "Local AI model is still loading or failed to load." };
      }
    }

    try {
      const systemPrompt = this.getSystemPrompt(tools);

      // For node-llama-cpp, we can just use the session. 
      // However, session management is tricky if we want to keep history per user.
      // For this simple bot, we might need to recreate session or reset it if we want stateless-like behavior 
      // or manage a map of sessions.
      // BUT, the 'history' argument passed here implies the caller manages history.
      // node-llama-cpp session manages its own history.

      // Simplified approach: Create a new session for each turn (inefficient context reloading) 
      // OR assume single user for now (since it's a local bot).
      // Let's try to use the prompt() method with the full conversation.

      // Actually, node-llama-cpp is best used with a session.
      // Let's just prompt the model with the full formatted prompt manually if we want to be stateless,
      // or use the session.prompt().

      // Let's use the session but reset it? No, that clears context.
      // Given the architecture, let's just feed the user message to the session.
      // BUT wait, the `history` array contains previous messages. If we use a persistent session, 
      // we don't need to feed history again.
      // If the server restarts, history is lost in the session anyway.

      // Let's assume the session is persistent for the lifetime of the app (Single User Mode).
      // If we need multi-user, we need a map of sessions.

      // Define JSON schema for the response
      const { LlamaJsonSchemaGrammar } = await import('node-llama-cpp');
      const llama = await import('node-llama-cpp').then(m => m.getLlama()); // Re-get llama instance if needed or just use the class

      // We need the grammar instance. 
      // Since we are inside chatLocal, we might want to cache the grammar or create it here.
      // The schema should match what we expect: { type: "response" | "tool_call", content: string, ... }

      const responseSchema = {
        type: "object",
        properties: {
          type: { type: "string", enum: ["response", "tool_call"] },
          content: { type: "string" },
          tool: { type: "string" },
          parameters: { type: "object" }
        },
        required: ["type", "content"]
      };

      const grammar = new LlamaJsonSchemaGrammar(this.llama, responseSchema);

      const response = await this.llamaSession.prompt(userMessage, {
        systemPrompt: systemPrompt,
        grammar: grammar,
        // maxTokens: 1024,
      });

      return this.parseResponse(response);

    } catch (error) {
      console.error('Local AI Error:', error);
      return { type: 'response', content: "I'm having trouble thinking right now." };
    }
  }

  async initializeLocalModel() {
    try {
      if (this.llamaSession) return;

      console.log('Loading local model... this may take a moment.');

      // Dynamic import for ESM module
      const { getLlama, LlamaChatSession, LlamaJsonSchemaGrammar } = await import('node-llama-cpp');

      const llama = await getLlama();
      this.llama = llama; // Store for later use
      const model = await llama.loadModel({
        modelPath: config.local.modelPath
      });
      const context = await model.createContext({
        contextSize: 2048
      });
      this.llamaSession = new LlamaChatSession({
        contextSequence: context.getSequence()
      });
      console.log('✅ Local model loaded!');
    } catch (e) {
      console.error('❌ Failed to load local model:', e);
    }
  }

  /**
   * Chat using Local Ollama
   */
  async chatOllama(history, userMessage, tools) {
    try {
      const systemPrompt = this.getSystemPrompt(tools);

      // Format history for Llama 3
      let prompt = `<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\n${systemPrompt}<|eot_id|>`;

      history.forEach(msg => {
        const role = msg.role === 'bot' ? 'assistant' : 'user';
        prompt += `<|start_header_id|>${role}<|end_header_id|>\n\n${msg.content}<|eot_id|>`;
      });

      prompt += `<|start_header_id|>user<|end_header_id|>\n\n${userMessage}<|eot_id|><|start_header_id|>assistant<|end_header_id|>\n\n`;

      const response = await axios.post(`${config.ai.ollamaBaseUrl}/api/generate`, {
        model: 'consulting-bot', // Custom trained model
        prompt: prompt,
        stream: false,
        format: 'json'
      });

      return this.parseResponse(response.data.response);
    } catch (error) {
      console.error('Ollama Error:', error.message);
      return {
        type: 'response',
        content: "I'm having trouble connecting to my local brain (Ollama). Please ensure it's running."
      };
    }
  }

  getSystemPrompt(tools) {
    return `You are a salon receptionist named Maya. You book appointments through chat.

Services: Haircut 300, Hair Styling 500, Facial 800, Massage 1000

Your job: Ask questions to book appointment. Collect name, phone, service, date, time. Then ask if they want to pay 1 rupee now or cash later.

NEVER say "visit website" or "fill form". Only ask questions in chat.

Example:
User: I want haircut
You: What is your name?
User: Raj
You: Phone number?
User: 9876543210
You: Which date - tomorrow or day after?
User: Tomorrow
You: What time - 10 AM, 2 PM, or 5 PM?
User: 2 PM
You: Pay 1 rupee now or cash later?

Always respond in JSON: {"type":"response","content":"your message"}

Tools available: ${JSON.stringify(tools)}`;
  }

  parseResponse(text) {
    try {
      const cleanText = text.replace(/```json/g, '').replace(/```/g, '').trim();
      return JSON.parse(cleanText);
    } catch (e) {
      console.error('JSON Parse Error:', text);
      return { type: 'response', content: "I'm thinking..." };
    }
  }
}

module.exports = new AIService();
