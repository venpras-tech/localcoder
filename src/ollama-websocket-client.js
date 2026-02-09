const WebSocket = require('ws');
const chalk = require('chalk');

class OllamaWebSocketClient {
  constructor(baseUrl = 'http://localhost:11434', model = 'gemma3:4b', timeout = 300000) {
    this.baseUrl = baseUrl;
    this.model = model;
    this.timeout = timeout;
    this.ws = null;
    this.isConnected = false;
    this.pendingRequests = new Map();
    this.requestId = 0;
  }

  async connect() {
    if (this.isConnected) return;

    return new Promise((resolve, reject) => {
      const wsUrl = this.baseUrl.replace('http://', 'ws://').replace('https://', 'wss://');
      this.ws = new WebSocket(wsUrl);

      const timeoutId = setTimeout(() => {
        this.ws?.close();
        reject(new Error('WebSocket connection timeout'));
      }, 10000);

      this.ws.on('open', () => {
        clearTimeout(timeoutId);
        this.isConnected = true;
        console.log(chalk.green('🔌 Connected via WebSocket'));
        resolve();
      });

      this.ws.on('message', (data) => {
        try {
          const response = JSON.parse(data.toString());
          this.handleResponse(response);
        } catch (error) {
          console.error('WebSocket message parse error:', error);
        }
      });

      this.ws.on('error', (error) => {
        clearTimeout(timeoutId);
        reject(new Error(`WebSocket connection failed: ${error.message}`));
      });

      this.ws.on('close', () => {
        this.isConnected = false;
      });
    });
  }

  async testConnection() {
    try {
      await this.connect();
      const models = await this.listModels();
      return { connected: true, models };
    } catch (error) {
      throw new Error(`WebSocket connection failed: ${error.message}`);
    }
  }

  async sendRequest(endpoint, payload) {
    await this.connect();

    return new Promise((resolve, reject) => {
      const id = ++this.requestId;
      const request = { id, endpoint, payload, timestamp: Date.now() };
      
      // Store the promise callbacks
      this.pendingRequests.set(id, { resolve, reject });

      // Set timeout
      const timeoutId = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Request timeout after ${this.timeout}ms`));
      }, this.timeout);

      // Add timeout to request data
      request.timeoutId = timeoutId;

      // Send the request
      this.ws.send(JSON.stringify({
        ...payload,
        _requestId: id,
        _endpoint: endpoint
      }));

      // Cleanup timeout on resolve
      const originalResolve = this.pendingRequests.get(id)?.resolve;
      if (originalResolve) {
        this.pendingRequests.get(id).resolve = (...args) => {
          clearTimeout(timeoutId);
          originalResolve(...args);
        };
      }
    });
  }

  handleResponse(response) {
    const requestId = response._requestId || response.id;
    const request = this.pendingRequests.get(requestId);

    if (request) {
      this.pendingRequests.delete(requestId);
      
      if (response.error) {
        request.reject(new Error(response.error));
      } else {
        request.resolve(response);
      }
    }
  }

  async chat(messages, options = {}) {
    // Convert chat to generate for simplicity
    const lastMessage = messages[messages.length - 1];
    if (lastMessage && lastMessage.role === 'user') {
      return await this.generate(lastMessage.content, options);
    }
    throw new Error('No user message found');
  }

  async generate(prompt, options = {}) {
    try {
      const response = await this.sendRequest('generate', {
        model: this.model,
        prompt: prompt,
        stream: false,
        options: {
          temperature: options.options?.temperature || 0.1,
          num_predict: options.options?.num_predict || 500,
          top_p: options.options?.top_p || 0.9,
          ...options.options
        }
      });

      return response.response || '';
    } catch (error) {
      if (error.message.includes('Model')) {
        throw new Error(`Model '${this.model}' not found. Available models: ${await this.getAvailableModelsList()}`);
      }
      throw error;
    }
  }

  async listModels() {
    try {
      const response = await this.sendRequest('list', {});
      return response.models || [];
    } catch (error) {
      throw new Error(`Failed to list models: ${error.message}`);
    }
  }

  setModel(model) {
    this.model = model;
  }

  async getAvailableModelsList() {
    try {
      const models = await this.listModels();
      return models.map(m => m.name).join(', ') || 'none';
    } catch {
      return 'unable to fetch';
    }
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    this.pendingRequests.clear();
  }
}

// Fallback to HTTP client if WebSocket fails
class OllamaHybridClient {
  constructor(baseUrl = 'http://localhost:11434', model = 'gemma3:4b', timeout = 300000) {
    this.baseUrl = baseUrl;
    this.model = model;
    this.timeout = timeout;
    this.wsClient = new OllamaWebSocketClient(baseUrl, model, timeout);
    this.httpClient = null; // Fallback to original HTTP client if needed
    this.useWebSocket = true;
  }

  async testConnection() {
    try {
      // Try WebSocket first
      const result = await this.wsClient.testConnection();
      console.log(chalk.green('✅ Using WebSocket connection'));
      return result;
    } catch (wsError) {
      console.log(chalk.yellow('⚠️  WebSocket failed, falling back to CLI...'));
      this.useWebSocket = false;
      
      // Fall back to CLI-based approach
      const { spawn } = require('child_process');
      return new Promise((resolve, reject) => {
        const ollama = spawn('ollama', ['list'], { stdio: 'pipe' });
        let stdout = '';

        ollama.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        ollama.on('close', (code) => {
          if (code === 0) {
            const models = this.parseModelsList(stdout);
            resolve({ connected: true, models });
          } else {
            reject(new Error('CLI fallback failed'));
          }
        });

        ollama.on('error', () => {
          reject(wsError); // Return original WebSocket error
        });
      });
    }
  }

  async chat(messages, options = {}) {
    if (this.useWebSocket) {
      return await this.wsClient.chat(messages, options);
    } else {
      // Use CLI fallback
      const lastMessage = messages[messages.length - 1];
      if (lastMessage && lastMessage.role === 'user') {
        return await this.generate(lastMessage.content, options);
      }
    }
  }

  async generate(prompt, options = {}) {
    if (this.useWebSocket) {
      return await this.wsClient.generate(prompt, options);
    } else {
      // CLI fallback
      const { spawn } = require('child_process');
      return new Promise((resolve, reject) => {
        const ollama = spawn('ollama', ['run', this.model, '--prompt', prompt], { stdio: 'pipe' });
        let stdout = '';
        let stderr = '';

        ollama.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        ollama.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        ollama.on('close', (code) => {
          if (code === 0) {
            resolve(stdout.trim());
          } else {
            reject(new Error(stderr || 'CLI generation failed'));
          }
        });

        setTimeout(() => {
          ollama.kill();
          reject(new Error('CLI generation timeout'));
        }, this.timeout);
      });
    }
  }

  async listModels() {
    if (this.useWebSocket) {
      return await this.wsClient.listModels();
    } else {
      // CLI fallback
      const { spawn } = require('child_process');
      return new Promise((resolve, reject) => {
        const ollama = spawn('ollama', ['list'], { stdio: 'pipe' });
        let stdout = '';

        ollama.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        ollama.on('close', (code) => {
          if (code === 0) {
            const models = this.parseModelsList(stdout);
            resolve(models);
          } else {
            reject(new Error('CLI list failed'));
          }
        });
      });
    }
  }

  parseModelsList(stdout) {
    const models = [];
    const lines = stdout.trim().split('\n');
    
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line) {
        const parts = line.split(/\s+/);
        if (parts.length >= 2) {
          models.push({
            name: parts[0],
            size: parts.slice(1).join(' ')
          });
        }
      }
    }
    return models;
  }

  setModel(model) {
    this.model = model;
    if (this.wsClient) {
      this.wsClient.setModel(model);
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

  disconnect() {
    if (this.wsClient) {
      this.wsClient.disconnect();
    }
  }
}

module.exports = OllamaHybridClient;