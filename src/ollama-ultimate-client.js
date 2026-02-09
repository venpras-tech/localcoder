const OllamaNativeClient = require('./ollama-native-client');
const OllamaEventClient = require('./ollama-event-client');
const chalk = require('chalk');

class OllamaUltimateClient {
  constructor(baseUrl = 'http://localhost:11434', model = 'gemma3:4b', timeout = 300000) {
    this.baseUrl = baseUrl;
    this.model = model;
    this.timeout = timeout;
    this.client = null;
    this.connectionType = null;
    this.clients = [
      { name: 'Native CLI', class: OllamaNativeClient, priority: 1 },
      { name: 'Event-Based', class: OllamaEventClient, priority: 2 }
    ];
  }

  async initialize() {
    console.log(chalk.blue('🔍 Testing connection methods...'));
    
    for (const clientType of this.clients) {
      try {
        console.log(chalk.gray(`   Trying ${clientType.name}...`));
        
        if (clientType.name === 'Native CLI') {
          this.client = new OllamaNativeClient(this.model, this.timeout);
        } else {
          this.client = new clientType.class(this.baseUrl, this.model, this.timeout);
        }
        
        const result = await this.client.testConnection();
        this.connectionType = clientType.name;
        
        console.log(chalk.green(`   ✅ Connected via ${clientType.name}`));
        return result;
        
      } catch (error) {
        console.log(chalk.yellow(`   ❌ ${clientType.name} failed: ${error.message}`));
        continue;
      }
    }
    
    throw new Error('All connection methods failed. Please ensure Ollama is installed and running.');
  }

  async testConnection() {
    if (this.client) {
      return await this.client.testConnection();
    }
    return await this.initialize();
  }

  async chat(messages, options = {}) {
    this.ensureConnected();
    return await this.client.chat(messages, options);
  }

  async generate(prompt, options = {}) {
    this.ensureConnected();
    return await this.client.generate(prompt, options);
  }

  async listModels() {
    this.ensureConnected();
    return await this.client.listModels();
  }

  setModel(model) {
    this.model = model;
    if (this.client && this.client.setModel) {
      this.client.setModel(model);
    }
  }

  async getAvailableModelsList() {
    this.ensureConnected();
    return await this.client.getAvailableModelsList ? 
           await this.client.getAvailableModelsList() : 
           'unknown';
  }

  async pullModel(model) {
    this.ensureConnected();
    if (this.client.pullModel) {
      return await this.client.pullModel(model);
    }
    throw new Error('Pull operation not supported by this connection type');
  }

  async getModelInfo(model) {
    this.ensureConnected();
    if (this.client.getModelInfo) {
      return await this.client.getModelInfo(model);
    }
    throw new Error('Model info operation not supported by this connection type');
  }

  async createCustomModel(name, template, parameters) {
    this.ensureConnected();
    if (this.client.createCustomModel) {
      return await this.client.createCustomModel(name, template, parameters);
    }
    throw new Error('Custom model creation not supported by this connection type');
  }

  async deleteModel(model) {
    this.ensureConnected();
    if (this.client.deleteModel) {
      return await this.client.deleteModel(model);
    }
    throw new Error('Model deletion not supported by this connection type');
  }

  ensureConnected() {
    if (!this.client) {
      throw new Error('Client not initialized. Call initialize() first.');
    }
  }

  getConnectionInfo() {
    return {
      type: this.connectionType,
      model: this.model,
      baseUrl: this.baseUrl,
      timeout: this.timeout
    };
  }

  disconnect() {
    if (this.client && this.client.disconnect) {
      this.client.disconnect();
    }
    this.client = null;
    this.connectionType = null;
  }
}

// Enhanced client with advanced features
class OllamaEnhancedClient extends OllamaUltimateClient {
  constructor(baseUrl = 'http://localhost:11434', model = 'gemma3:4b', timeout = 300000) {
    super(baseUrl, model, timeout);
    this.requestCache = new Map();
    this.performanceMetrics = {
      totalRequests: 0,
      successfulRequests: 0,
      failedRequests: 0,
      averageResponseTime: 0,
      connectionType: null
    };
  }

  async generateWithRetry(prompt, options = {}, maxRetries = 3) {
    let lastError;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const startTime = Date.now();
        this.performanceMetrics.totalRequests++;
        
        const result = await this.generate(prompt, {
          ...options,
          timeout: this.timeout - (attempt - 1) * 30000 // Reduce timeout on retries
        });
        
        const responseTime = Date.now() - startTime;
        this.updatePerformanceMetrics(responseTime, true);
        
        return result;
        
      } catch (error) {
        lastError = error;
        this.performanceMetrics.failedRequests++;
        
        if (attempt < maxRetries) {
          console.log(chalk.yellow(`⚠️  Attempt ${attempt} failed, retrying... (${error.message})`));
          await this.sleep(2000 * attempt); // Exponential backoff
          
          // Try to reconnect if it's a connection issue
          if (error.message.includes('connection') || error.message.includes('timeout')) {
            try {
              await this.initialize();
            } catch (reconnectError) {
              console.log(chalk.red(`Reconnection failed: ${reconnectError.message}`));
            }
          }
        }
      }
    }
    
    throw lastError;
  }

  updatePerformanceMetrics(responseTime, success) {
    if (success) {
      this.performanceMetrics.successfulRequests++;
      const totalTime = this.performanceMetrics.averageResponseTime * (this.performanceMetrics.successfulRequests - 1) + responseTime;
      this.performanceMetrics.averageResponseTime = totalTime / this.performanceMetrics.successfulRequests;
    }
    
    this.performanceMetrics.connectionType = this.connectionType;
  }

  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  getPerformanceMetrics() {
    return {
      ...this.performanceMetrics,
      successRate: this.performanceMetrics.totalRequests > 0 ? 
                 (this.performanceMetrics.successfulRequests / this.performanceMetrics.totalRequests * 100).toFixed(2) + '%' : 
                 'N/A'
    };
  }

  async generateStream(prompt, options = {}, onChunk) {
    // For native client, we can implement streaming
    if (this.connectionType === 'Native CLI') {
      return await this.generateStreamNative(prompt, options, onChunk);
    }
    
    // Fallback to regular generate
    const result = await this.generate(prompt, options);
    if (onChunk) {
      onChunk(result);
    }
    return result;
  }

  async generateStreamNative(prompt, options = {}, onChunk) {
    const { spawn } = require('child_process');
    
    await this.initialize();
    
    return new Promise((resolve, reject) => {
      const args = [
        'run', this.model,
        '--prompt', prompt,
        '--opts', `temperature ${options.options?.temperature || 0.1}`,
        '--opts', `num_predict ${options.options?.num_predict || 500}`,
        '--opts', `top_p ${options.options?.top_p || 0.9}`
      ];

      const child = spawn(this.client.ollamaPath, args, {
        stdio: ['pipe', 'pipe', 'pipe']
      });

      let fullResponse = '';
      let buffer = '';

      child.stdout.on('data', (data) => {
        const chunk = data.toString();
        buffer += chunk;
        
        // Try to extract complete responses from buffer
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep incomplete line in buffer
        
        for (const line of lines) {
          if (line.trim()) {
            fullResponse += line + '\n';
            if (onChunk) {
              onChunk(line + '\n');
            }
          }
        }
      });

      child.stderr.on('data', (data) => {
        console.log(chalk.red(`Stderr: ${data.toString()}`));
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve(fullResponse.trim());
        } else {
          reject(new Error(`Stream generation failed with code ${code}`));
        }
      });

      setTimeout(() => {
        child.kill('SIGTERM');
        resolve(fullResponse.trim()); // Return what we have
      }, this.timeout);
    });
  }

  async benchmarkModel(model, testPrompt = 'Hello, how are you?') {
    const originalModel = this.model;
    this.setModel(model);
    
    console.log(chalk.blue(`🏃 Benchmarking ${model}...`));
    
    try {
      const startTime = Date.now();
      await this.generate(testPrompt);
      const responseTime = Date.now() - startTime;
      
      const result = {
        model,
        responseTime,
        status: 'success'
      };
      
      console.log(chalk.green(`✅ ${model}: ${responseTime}ms`));
      return result;
      
    } catch (error) {
      console.log(chalk.red(`❌ ${model}: ${error.message}`));
      return {
        model,
        responseTime: -1,
        status: 'failed',
        error: error.message
      };
    } finally {
      this.setModel(originalModel);
    }
  }

  async benchmarkAllModels() {
    const models = await this.listModels();
    console.log(chalk.blue(`🏃 Benchmarking ${models.length} models...`));
    
    const testPrompt = 'Write a simple "Hello World" function in Python.';
    const results = [];
    
    for (const model of models) {
      const result = await this.benchmarkModel(model.name, testPrompt);
      results.push(result);
    }
    
    // Sort by response time
    results.sort((a, b) => {
      if (a.responseTime === -1) return 1;
      if (b.responseTime === -1) return -1;
      return a.responseTime - b.responseTime;
    });
    
    console.log(chalk.green('\n🏆 Benchmark Results:'));
    results.forEach((result, index) => {
      const status = result.status === 'success' ? 
                   `${result.responseTime}ms` : 
                   `Failed: ${result.error}`;
      console.log(`  ${index + 1}. ${result.model} - ${status}`);
    });
    
    return results;
  }
}

module.exports = OllamaEnhancedClient;