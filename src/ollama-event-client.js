const EventEmitter = require('events');
const { spawn } = require('child_process');
const chalk = require('chalk');

class OllamaEventClient extends EventEmitter {
  constructor(baseUrl = 'http://localhost:11434', model = 'gemma3:4b', timeout = 120000) {
    super();
    this.baseUrl = baseUrl;
    this.model = model;
    this.timeout = timeout;
    this.isReady = false;
    this.requestQueue = [];
    this.isProcessing = false;
  }

  async testConnection() {
    return new Promise((resolve, reject) => {
      const requestId = `test_${Date.now()}`;
      const timeoutId = setTimeout(() => {
        this.emit('requestTimeout', requestId);
        reject(new Error('Connection timeout'));
      }, 5000);

      this.once(`response_${requestId}`, (data) => {
        clearTimeout(timeoutId);
        if (data.error) {
          reject(new Error(data.error));
        } else {
          resolve(data);
        }
      });

      this.executeOllamaCommand(['show'], requestId);
    });
  }

  async chat(messages, options = {}) {
    return new Promise((resolve, reject) => {
      const requestId = `chat_${Date.now()}`;
      const timeoutId = setTimeout(() => {
        this.emit('requestTimeout', requestId);
        reject(new Error(`Chat timeout after ${this.timeout}ms`));
      }, this.timeout);

      this.once(`response_${requestId}`, (data) => {
        clearTimeout(timeoutId);
        if (data.error) {
          reject(new Error(data.error));
        } else {
          resolve(data.response);
        }
      });

      const lastMessage = messages[messages.length - 1];
      if (lastMessage && lastMessage.role === 'user') {
        this.generateRequest(lastMessage.content, requestId, options);
      } else {
        reject(new Error('No user message found'));
      }
    });
  }

  async generate(prompt, options = {}) {
    return new Promise((resolve, reject) => {
      const requestId = `gen_${Date.now()}`;
      const timeoutId = setTimeout(() => {
        this.emit('requestTimeout', requestId);
        reject(new Error(`Generate timeout after ${this.timeout}ms`));
      }, this.timeout);

      this.once(`response_${requestId}`, (data) => {
        clearTimeout(timeoutId);
        if (data.error) {
          reject(new Error(data.error));
        } else {
          resolve(data.response);
        }
      });

      this.generateRequest(prompt, requestId, options);
    });
  }

  async listModels() {
    return new Promise((resolve, reject) => {
      const requestId = `list_${Date.now()}`;
      const timeoutId = setTimeout(() => {
        this.emit('requestTimeout', requestId);
        reject(new Error('List models timeout'));
      }, 10000);

      this.once(`response_${requestId}`, (data) => {
        clearTimeout(timeoutId);
        if (data.error) {
          reject(new Error(data.error));
        } else {
          resolve(data.models || []);
        }
      });

      this.executeOllamaCommand(['list'], requestId);
    });
  }

  setModel(model) {
    this.model = model;
  }

  async pullModel(model) {
    return new Promise((resolve, reject) => {
      const requestId = `pull_${Date.now()}`;
      
      console.log(chalk.blue(`Pulling model ${model}...`));
      
      this.on(`progress_${requestId}`, (progress) => {
        process.stdout.write(`\\r${chalk.blue('Pulling...')} ${progress.status} ${progress.completed || ''}`);
      });

      const timeoutId = setTimeout(() => {
        this.removeAllListeners(`progress_${requestId}`);
        reject(new Error('Pull model timeout'));
      }, 600000); // 10 minutes for pull

      this.once(`response_${requestId}`, (data) => {
        clearTimeout(timeoutId);
        this.removeAllListeners(`progress_${requestId}`);
        console.log('\\n');
        if (data.error) {
          reject(new Error(data.error));
        } else {
          resolve(data);
        }
      });

      this.executeOllamaCommand(['pull', model], requestId, true);
    });
  }

  executeOllamaCommand(args, requestId, trackProgress = false) {
    const ollama = spawn('ollama', args);
    let stdout = '';
    let stderr = '';

    ollama.stdout.on('data', (data) => {
      const chunk = data.toString();
      stdout += chunk;

      if (trackProgress && requestId.startsWith('pull_')) {
        try {
          const lines = chunk.trim().split('\\n');
          lines.forEach(line => {
            if (line.includes('{') && line.includes('}')) {
              const progress = JSON.parse(line);
              this.emit(`progress_${requestId}`, progress);
            }
          });
        } catch (e) {
          // Ignore JSON parse errors
        }
      }
    });

    ollama.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    ollama.on('close', (code) => {
      if (code === 0) {
        let response;
        
        // Parse different command responses
        if (args[0] === 'show') {
          response = { connected: true };
        } else if (args[0] === 'list') {
          try {
            const models = this.parseModelsList(stdout);
            response = { models };
          } catch (e) {
            response = { error: 'Failed to parse models list' };
          }
        } else if (args[0] === 'run') {
          try {
            const lines = stdout.trim().split('\\n');
            const responseLine = lines.find(line => line.trim() && !line.includes('==='));
            response = { response: responseLine || stdout.trim() };
          } catch (e) {
            response = { response: stdout.trim() };
          }
        } else if (args[0] === 'pull') {
          response = { success: true };
        } else {
          response = { response: stdout.trim() };
        }
        
        this.emit(`response_${requestId}`, response);
      } else {
        this.emit(`response_${requestId}`, { 
          error: `Command failed: ${stderr || stdout}` 
        });
      }
    });

    ollama.on('error', (error) => {
      this.emit(`response_${requestId}`, { 
        error: `Ollama not found: ${error.message}` 
      });
    });
  }

  generateRequest(prompt, requestId, options = {}) {
    const args = [
      'run',
      this.model,
      '--prompt', prompt
    ];

    // Add model options
    const modelOptions = [
      `temperature ${options.options?.temperature || 0.1}`,
      `num_predict ${options.options?.num_predict || 500}`,
      `top_p ${options.options?.top_p || 0.9}`
    ];

    modelOptions.forEach(opt => {
      args.push('--opts', opt);
    });

    this.executeOllamaCommand(args, requestId);
  }

  parseModelsList(stdout) {
    const models = [];
    const lines = stdout.trim().split('\\n');
    
    lines.forEach(line => {
      const match = line.match(/^([^\\s]+)\\s+(.+)$/);
      if (match) {
        models.push({
          name: match[1].trim(),
          size: match[2].trim()
        });
      }
    });
    
    return models;
  }

  async getAvailableModelsList() {
    try {
      const models = await this.listModels();
      return models.map(m => m.name).join(', ') || 'none';
    } catch {
      return 'unable to fetch';
    }
  }
}

module.exports = OllamaEventClient;