const axios = require('axios');
const chalk = require('chalk');

class OllamaClient {
  constructor(baseUrl = 'http://localhost:11434', model = 'codellama:13b', timeout = 120000) {
    this.baseUrl = baseUrl;
    this.model = model;
    this.timeout = timeout;
    this.client = axios.create({
      baseURL: baseUrl,
      timeout: timeout,
    });
  }

  async testConnection() {
    try {
      const response = await this.client.get('/api/tags');
      return response.data;
    } catch (error) {
      if (error.response?.status === 404) {
        throw new Error(`Ollama API not found. Make sure Ollama is running: 'ollama serve'`);
      }
      throw new Error(`Failed to connect to Ollama: ${error.message}`);
    }
  }

  async chat(messages, options = {}) {
    try {
      // Use generate endpoint for better compatibility and speed
      const lastMessage = messages[messages.length - 1];
      if (lastMessage && lastMessage.role === 'user') {
        return await this.generate(lastMessage.content, options);
      }
      
      // Fallback to chat endpoint if needed
      const payload = {
        model: this.model,
        messages: messages,
        stream: false,
        ...options
      };

      try {
        const response = await this.client.post('/api/chat', payload);
        return response.data.message.content;
      } catch (chatError) {
        throw chatError;
      }
    } catch (error) {
      if (error.response?.status === 404) {
        throw new Error(`Model '${this.model}' not found. Available models: ${await this.getAvailableModelsList()}`);
      }
      throw new Error(`Ollama API error: ${error.message}`);
    }
  }

  async generate(prompt, options = {}) {
    try {
      const payload = {
        model: this.model,
        prompt: prompt,
        stream: false,
        options: {
          temperature: 0.1,  // Lower temperature for faster, more deterministic responses
          num_predict: 500, // Limit response length for speed
          top_p: 0.9,
          ...options.options
        },
        ...options
      };

      const response = await this.client.post('/api/generate', payload);
      return response.data.response;
    } catch (error) {
      throw new Error(`Ollama API error: ${error.message}`);
    }
  }

  async listModels() {
    try {
      const response = await this.client.get('/api/tags');
      return response.data.models;
    } catch (error) {
      throw new Error(`Failed to list models: ${error.message}`);
    }
  }

  async getAvailableModelsList() {
    try {
      const models = await this.listModels();
      return models.map(m => m.name).join(', ') || 'none';
    } catch {
      return 'unable to fetch';
    }
  }

  setModel(model) {
    this.model = model;
  }

  async pullModel(model) {
    try {
      console.log(chalk.blue(`Pulling model ${model}...`));
      const response = await this.client.post('/api/pull', { model: model });
      return response.data;
    } catch (error) {
      throw new Error(`Failed to pull model: ${error.message}`);
    }
  }
}

module.exports = OllamaClient;