const OllamaSSEClient = require('./ollama-sse-client');
const axios = require('axios');
const chalk = require('chalk');

class OllamaOpenAICompatibleClient {
  constructor(baseUrl = 'http://localhost:11434', model = 'gemma3:4b', timeout = 300000) {
    this.baseUrl = baseUrl;
    this.model = model;
    this.timeout = timeout;
    this.sseClient = new OllamaSSEClient(baseUrl, model, timeout);
    this.useStreaming = true; // Default to streaming for better timeout handling
  }

  async testConnection() {
    try {
      // Test both standard API and OpenAI compatibility
      const result = await this.sseClient.testConnection();
      
      // Test OpenAI compatibility
      try {
        await axios.get(`${this.baseUrl}/v1/models`, {
          timeout: 5000,
          headers: { 'Content-Type': 'application/json' }
        });
        result.openaiCompatible = true;
        console.log(chalk.green('✅ OpenAI-compatible API available'));
      } catch {
        result.openaiCompatible = false;
        console.log(chalk.yellow('⚠️  Using native Ollama API'));
      }

      return result;
    } catch (error) {
      throw new Error(`Connection test failed: ${error.message}`);
    }
  }

  async chat(messages, options = {}) {
    if (this.useStreaming) {
      return await this.sseClient.chat(messages, options);
    } else {
      return await this.sseClient.chatCompletions(messages, options);
    }
  }

  async generate(prompt, options = {}) {
    if (this.useStreaming) {
      return await this.sseClient.generate(prompt, options);
    } else {
      return await this.sseClient.completions(prompt, options);
    }
  }

  async listModels() {
    return await this.sseClient.listModels();
  }

  setModel(model) {
    this.model = model;
    this.sseClient.setModel(model);
  }

  async getAvailableModelsList() {
    return await this.sseClient.getAvailableModelsList();
  }

  // OpenAI-compatible API methods
  async v1ChatCompletions(messages, options = {}) {
    try {
      const response = await axios.post(`${this.baseUrl}/v1/chat/completions`, {
        model: this.model,
        messages: messages,
        stream: false,
        temperature: options.temperature || 0.1,
        max_tokens: options.max_tokens || 2000,
        top_p: options.top_p || 0.9,
        frequency_penalty: options.frequency_penalty || 0,
        presence_penalty: options.presence_penalty || 0,
        stop: options.stop || [],
        ...options
      }, {
        timeout: this.timeout,
        headers: { 'Content-Type': 'application/json' }
      });

      return response.data.choices[0]?.message?.content || '';
    } catch (error) {
      if (error.response?.status === 404) {
        // Fallback to native API
        console.log(chalk.yellow('⚠️  OpenAI v1 endpoint not found, using native API'));
        return await this.chat(messages, options);
      }
      throw new Error(`v1 chat completions failed: ${error.message}`);
    }
  }

  async v1Completions(prompt, options = {}) {
    try {
      const response = await axios.post(`${this.baseUrl}/v1/completions`, {
        model: this.model,
        prompt: prompt,
        stream: false,
        temperature: options.temperature || 0.1,
        max_tokens: options.max_tokens || 2000,
        top_p: options.top_p || 0.9,
        frequency_penalty: options.frequency_penalty || 0,
        presence_penalty: options.presence_penalty || 0,
        stop: options.stop || [],
        ...options
      }, {
        timeout: this.timeout,
        headers: { 'Content-Type': 'application/json' }
      });

      return response.data.choices[0]?.text || '';
    } catch (error) {
      if (error.response?.status === 404) {
        // Fallback to native API
        console.log(chalk.yellow('⚠️  OpenAI v1 completions not found, using native API'));
        return await this.generate(prompt, options);
      }
      throw new Error(`v1 completions failed: ${error.message}`);
    }
  }

  async v1Embeddings(input, options = {}) {
    try {
      const response = await axios.post(`${this.baseUrl}/v1/embeddings`, {
        model: this.model,
        input: Array.isArray(input) ? input : [input],
        ...options
      }, {
        timeout: 60000,
        headers: { 'Content-Type': 'application/json' }
      });

      return response.data;
    } catch (error) {
      throw new Error(`v1 embeddings failed: ${error.message}`);
    }
  }

  async v1Models() {
    try {
      const response = await axios.get(`${this.baseUrl}/v1/models`, {
        timeout: 10000,
        headers: { 'Content-Type': 'application/json' }
      });
      return response.data;
    } catch (error) {
      throw new Error(`v1 models failed: ${error.message}`);
    }
  }

  // Streaming OpenAI-compatible methods
  async v1ChatCompletionsStream(messages, options = {}, onChunk) {
    try {
      const response = await axios.post(`${this.baseUrl}/v1/chat/completions`, {
        model: this.model,
        messages: messages,
        stream: true,
        temperature: options.temperature || 0.1,
        max_tokens: options.max_tokens || 2000,
        top_p: options.top_p || 0.9,
        ...options
      }, {
        timeout: this.timeout,
        headers: { 
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          'Cache-Control': 'no-cache'
        },
        responseType: 'stream'
      });

      return await this.processStream(response.data, onChunk);
    } catch (error) {
      if (error.response?.status === 404) {
        // Fallback to native streaming
        console.log(chalk.yellow('⚠️  OpenAI v1 streaming not found, using native streaming'));
        return await this.sseClient.streamChat(messages, options, onChunk);
      }
      throw new Error(`v1 chat completions stream failed: ${error.message}`);
    }
  }

  async processStream(stream, onChunk) {
    return new Promise((resolve, reject) => {
      let fullResponse = '';
      let buffer = '';

      stream.on('data', (chunk) => {
        buffer += chunk.toString();
        
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep incomplete line
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.substring(6);
            if (data === '[DONE]') {
              resolve(fullResponse);
              return;
            }
            
            try {
              const parsed = JSON.parse(data);
              if (parsed.choices && parsed.choices[0] && parsed.choices[0].delta) {
                const content = parsed.choices[0].delta.content || '';
                fullResponse += content;
                
                if (onChunk) {
                  onChunk(content);
                }
              }
            } catch (parseError) {
              // Ignore parse errors for malformed chunks
            }
          }
        }
      });

      stream.on('error', (error) => {
        reject(new Error(`Stream error: ${error.message}`));
      });

      stream.on('end', () => {
        resolve(fullResponse);
      });

      setTimeout(() => {
        stream.destroy();
        resolve(fullResponse); // Return what we have
      }, this.timeout);
    });
  }

  // Advanced streaming with automatic fallback
  async chatWithStreamFallback(messages, options = {}) {
    // Calculate dynamic timeout based on task complexity
    const taskComplexity = this.estimateTaskComplexity(messages);
    const dynamicTimeout = Math.min(this.timeout * (1 + taskComplexity), 600000); // Max 10 minutes
    
    try {
      // Try OpenAI-compatible streaming first with dynamic timeout
      return await this.v1ChatCompletionsStream(messages, { ...options, timeout: dynamicTimeout });
    } catch (error) {
      console.log(chalk.yellow('⚠️  OpenAI streaming failed, trying native SSE...'));
      
      try {
        // Try native SSE with dynamic timeout
        return await this.sseClient.chat(messages, { ...options, timeout: dynamicTimeout });
      } catch (sseError) {
        console.log(chalk.yellow('⚠️  SSE failed, trying non-streaming...'));
        
        // Final fallback to non-streaming with dynamic timeout
        return await this.v1ChatCompletions(messages, { ...options, timeout: dynamicTimeout });
      }
    }
  }

  estimateTaskComplexity(messages) {
    let complexity = 0;
    const lastMessage = messages[messages.length - 1];
    
    if (!lastMessage) return 0;
    
    const content = lastMessage.content.toLowerCase();
    
    // Add complexity based on task indicators
    if (content.includes('create') || content.includes('build') || content.includes('implement')) {
      complexity += 0.5;
    }
    if (content.includes('analyze') || content.includes('explain') || content.includes('refactor')) {
      complexity += 0.3;
    }
    if (content.includes('test') || content.includes('debug') || content.includes('fix')) {
      complexity += 0.4;
    }
    if (content.includes('multiple') || content.includes('several') || content.includes('all')) {
      complexity += 0.2;
    }
    if (content.length > 200) {
      complexity += 0.1; // Longer prompts need more time
    }
    
    return Math.min(complexity, 1.0); // Cap at 1.0 (100% increase)
  }

  // Model operations
  async pullModel(model, onProgress) {
    return await this.sseClient.pullModel(model, onProgress);
  }

  async getModelInfo(model) {
    try {
      const response = await axios.post(`${this.baseUrl}/api/show`, {
        name: model
      }, {
        timeout: 30000,
        headers: { 'Content-Type': 'application/json' }
      });

      return response.data;
    } catch (error) {
      throw new Error(`Get model info failed: ${error.message}`);
    }
  }

  async deleteModel(model) {
    try {
      const response = await axios.delete(`${this.baseUrl}/api/delete`, {
        data: { name: model }
      }, {
        timeout: 30000,
        headers: { 'Content-Type': 'application/json' }
      });

      return response.data;
    } catch (error) {
      throw new Error(`Delete model failed: ${error.message}`);
    }
  }

  // Health check and metrics
  async healthCheck() {
    try {
      const response = await axios.get(`${this.baseUrl}/api/tags`, {
        timeout: 5000,
        headers: { 'Content-Type': 'application/json' }
      });

      const models = response.data.models || [];
      const currentModelExists = models.some(m => m.name === this.model);

      return {
        healthy: true,
        models: models.length,
        currentModelAvailable: currentModelExists,
        responseTime: response.headers['x-response-time'] || 'unknown'
      };
    } catch (error) {
      return {
        healthy: false,
        error: error.message
      };
    }
  }

  // Configuration
  setStreamingMode(enabled) {
    this.useStreaming = enabled;
  }

  getConnectionInfo() {
    return {
      type: 'OpenAI-Compatible SSE',
      baseUrl: this.baseUrl,
      model: this.model,
      timeout: this.timeout,
      streaming: this.useStreaming
    };
  }
}

module.exports = OllamaOpenAICompatibleClient;