const EventSource = require('eventsource');
const axios = require('axios');
const chalk = require('chalk');

class OllamaSSEClient {
  constructor(baseUrl = 'http://localhost:11434', model = 'gemma3:4b', timeout = 300000) {
    this.baseUrl = baseUrl;
    this.model = model;
    this.timeout = timeout;
    this.headers = {
      'Content-Type': 'application/json',
      'Accept': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    };
  }

  async testConnection() {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`, {
        timeout: 10000,
        headers: { 'Content-Type': 'application/json' }
      });
      return { connected: true, models: response.data.models || [] };
    } catch (error) {
      throw new Error(`Connection test failed: ${error.message}`);
    }
  }

  async chat(messages, options = {}) {
    const openaiFormat = this.convertToOpenAIFormat(messages, options);
    return await this.sendSSERequest('/api/chat', openaiFormat);
  }

  async generate(prompt, options = {}) {
    const payload = {
      model: this.model,
      prompt: prompt,
      stream: true, // Use streaming for better timeout handling
      options: {
        temperature: options.options?.temperature || 0.1,
        num_predict: options.options?.num_predict || 2000,
        top_p: options.options?.top_p || 0.9,
        stop: options.options?.stop || [],
        ...options.options
      },
      ...options
    };

    return await this.sendSSERequest('/api/generate', payload);
  }

  async sendSSERequest(endpoint, payload) {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      let fullResponse = '';
      let hasError = false;

      // Create EventSource for streaming
      const eventSource = new EventSource(`${this.baseUrl}${endpoint}?${this.buildQueryString(payload)}`);

      const timeoutId = setTimeout(() => {
        if (!hasError) {
          hasError = true;
          eventSource.close();
          reject(new Error(`Request timeout after ${this.timeout}ms`));
        }
      }, this.timeout);

      eventSource.onopen = () => {
        console.log(chalk.gray('📡 SSE connection opened'));
      };

      eventSource.onmessage = (event) => {
        try {
          if (event.data === '[DONE]') {
            clearTimeout(timeoutId);
            eventSource.close();
            resolve(fullResponse);
            return;
          }

          const data = JSON.parse(event.data);
          
          if (data.error) {
            hasError = true;
            clearTimeout(timeoutId);
            eventSource.close();
            reject(new Error(data.error));
            return;
          }

          // Handle different response formats
          let chunk = '';
          if (data.choices && data.choices[0] && data.choices[0].delta) {
            // OpenAI format
            chunk = data.choices[0].delta.content || '';
          } else if (data.response) {
            // Ollama format
            chunk = data.response;
          } else if (data.content) {
            chunk = data.content;
          }

          fullResponse += chunk;

          // Reset timeout on progress
          if (!hasError) {
            clearTimeout(timeoutId);
            setTimeout(() => {
              if (!hasError) {
                hasError = true;
                eventSource.close();
                reject(new Error(`Request timeout after ${this.timeout}ms`));
              }
            }, this.timeout);
          }

        } catch (parseError) {
          console.log(chalk.yellow(`⚠️  Failed to parse SSE data: ${parseError.message}`));
        }
      };

      eventSource.onerror = (error) => {
        if (!hasError) {
          hasError = true;
          clearTimeout(timeoutId);
          eventSource.close();
          reject(new Error(`SSE connection error: ${error.message || 'Unknown error'}`));
        }
      };

      // Send initial POST request to start streaming
      this.startStreamingRequest(endpoint, payload).catch(error => {
        if (!hasError) {
          hasError = true;
          clearTimeout(timeoutId);
          eventSource.close();
          reject(error);
        }
      });
    });
  }

  async startStreamingRequest(endpoint, payload) {
    try {
      await axios.post(`${this.baseUrl}${endpoint}`, {
        ...payload,
        stream: true
      }, {
        headers: this.headers,
        timeout: 5000 // Only for initial request
      });
    } catch (error) {
      // Some servers might not support POST for streaming start
      // That's okay, we'll continue with SSE
      console.log(chalk.gray('Note: Streaming request method fallback'));
    }
  }

  buildQueryString(payload) {
    const params = new URLSearchParams();
    
    // Add model
    if (payload.model) {
      params.append('model', payload.model);
    }
    
    // Add prompt if present
    if (payload.prompt) {
      params.append('prompt', payload.prompt);
    }
    
    // Add options as JSON
    if (payload.options) {
      params.append('options', JSON.stringify(payload.options));
    }
    
    return params.toString();
  }

  convertToOpenAIFormat(messages, options = {}) {
    return {
      model: this.model,
      messages: messages,
      stream: true,
      temperature: options.temperature || 0.1,
      max_tokens: options.max_tokens || 2000,
      top_p: options.top_p || 0.9,
      frequency_penalty: options.frequency_penalty || 0,
      presence_penalty: options.presence_penalty || 0,
      stop: options.stop || [],
      ...options
    };
  }

  async listModels() {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`, {
        timeout: 10000,
        headers: { 'Content-Type': 'application/json' }
      });
      return response.data.models || [];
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

  // OpenAI-compatible API methods
  async completions(prompt, options = {}) {
    const payload = {
      model: this.model,
      prompt: prompt,
      stream: false,
      temperature: options.temperature || 0.1,
      max_tokens: options.max_tokens || 2000,
      top_p: options.top_p || 0.9,
      ...options
    };

    try {
      const response = await axios.post(`${this.baseUrl}/api/completions`, payload, {
        timeout: this.timeout,
        headers: { 'Content-Type': 'application/json' }
      });

      return response.data.choices[0]?.text || '';
    } catch (error) {
      // Fallback to SSE if direct request fails
      if (error.code === 'ECONNABORTED') {
        return await this.generate(prompt, options);
      }
      throw error;
    }
  }

  async chatCompletions(messages, options = {}) {
    const payload = this.convertToOpenAIFormat(messages, { ...options, stream: false });

    try {
      const response = await axios.post(`${this.baseUrl}/api/chat`, payload, {
        timeout: this.timeout,
        headers: { 'Content-Type': 'application/json' }
      });

      return response.data.choices[0]?.message?.content || '';
    } catch (error) {
      // Fallback to SSE streaming if direct request fails
      if (error.code === 'ECONNABORTED') {
        return await this.chat(messages, options);
      }
      throw error;
    }
  }

  async embeddings(input, options = {}) {
    const payload = {
      model: this.model,
      input: Array.isArray(input) ? input : [input],
      ...options
    };

    try {
      const response = await axios.post(`${this.baseUrl}/api/embeddings`, payload, {
        timeout: 60000, // Shorter timeout for embeddings
        headers: { 'Content-Type': 'application/json' }
      });

      return response.data;
    } catch (error) {
      throw new Error(`Embeddings failed: ${error.message}`);
    }
  }

  // Streaming methods with callbacks
  async streamChat(messages, options = {}, onChunk) {
    const payload = this.convertToOpenAIFormat(messages, options);
    return await this.streamRequest('/api/chat', payload, onChunk);
  }

  async streamGenerate(prompt, options = {}, onChunk) {
    const payload = {
      model: this.model,
      prompt: prompt,
      stream: true,
      options: {
        temperature: options.options?.temperature || 0.1,
        num_predict: options.options?.num_predict || 2000,
        top_p: options.options?.top_p || 0.9,
        ...options.options
      }
    };
    return await this.streamRequest('/api/generate', payload, onChunk);
  }

  async streamRequest(endpoint, payload, onChunk) {
    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      let fullResponse = '';
      let hasError = false;

      const eventSource = new EventSource(`${this.baseUrl}${endpoint}?${this.buildQueryString(payload)}`);

      const timeoutId = setTimeout(() => {
        if (!hasError) {
          hasError = true;
          eventSource.close();
          reject(new Error(`Stream timeout after ${this.timeout}ms`));
        }
      }, this.timeout);

      eventSource.onmessage = (event) => {
        try {
          if (event.data === '[DONE]') {
            clearTimeout(timeoutId);
            eventSource.close();
            resolve(fullResponse);
            return;
          }

          const data = JSON.parse(event.data);
          
          if (data.error) {
            hasError = true;
            clearTimeout(timeoutId);
            eventSource.close();
            reject(new Error(data.error));
            return;
          }

          let chunk = '';
          if (data.choices && data.choices[0] && data.choices[0].delta) {
            chunk = data.choices[0].delta.content || '';
          } else if (data.response) {
            chunk = data.response;
          }

          fullResponse += chunk;

          if (onChunk && chunk) {
            onChunk(chunk);
          }

          // Reset timeout on progress
          if (!hasError) {
            clearTimeout(timeoutId);
            setTimeout(() => {
              if (!hasError) {
                hasError = true;
                eventSource.close();
                reject(new Error(`Stream timeout after ${this.timeout}ms`));
              }
            }, this.timeout);
          }

        } catch (parseError) {
          console.log(chalk.yellow(`⚠️  Stream parse error: ${parseError.message}`));
        }
      };

      eventSource.onerror = (error) => {
        if (!hasError) {
          hasError = true;
          clearTimeout(timeoutId);
          eventSource.close();
          reject(new Error(`Stream error: ${error.message || 'Unknown error'}`));
        }
      };
    });
  }
}

module.exports = OllamaSSEClient;