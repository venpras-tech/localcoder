const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const chalk = require('chalk');

class OllamaNativeClient {
  constructor(model = 'gemma3:4b', timeout = 300000) {
    this.model = model;
    this.timeout = timeout;
    this.ollamaPath = null;
    this.isConnected = false;
  }

  async initialize() {
    // Find Ollama installation
    this.ollamaPath = await this.findOllama();
    if (!this.ollamaPath) {
      throw new Error('Ollama not found. Please install Ollama first.');
    }
    this.isConnected = true;
  }

  async findOllama() {
    const possiblePaths = [
      'ollama',
      '/usr/local/bin/ollama',
      '/opt/homebrew/bin/ollama',
      path.join(process.env.HOME || process.env.USERPROFILE, 'AppData', 'Local', 'Programs', 'Ollama', 'ollama.exe'),
      'C:\\Program Files\\Ollama\\ollama.exe'
    ];

    for (const ollamaPath of possiblePaths) {
      try {
        const result = await this.executeCommand([ollamaPath, '--version'], 5000);
        if (result.exitCode === 0) {
          return ollamaPath;
        }
      } catch {
        continue;
      }
    }
    return null;
  }

  async executeCommand(args, customTimeout) {
    return new Promise((resolve) => {
      const startTime = Date.now();
      const child = spawn(this.ollamaPath, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, OLLAMA_HOST: '127.0.0.1:11434' }
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      const timeoutId = setTimeout(() => {
        child.kill('SIGTERM');
        resolve({
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          exitCode: -1,
          timedOut: true,
          executionTime: Date.now() - startTime
        });
      }, customTimeout || this.timeout);

      child.on('close', (code) => {
        clearTimeout(timeoutId);
        resolve({
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          exitCode: code,
          timedOut: false,
          executionTime: Date.now() - startTime
        });
      });

      child.on('error', (error) => {
        clearTimeout(timeoutId);
        resolve({
          stdout: '',
          stderr: error.message,
          exitCode: -1,
          timedOut: false,
          executionTime: Date.now() - startTime
        });
      });
    });
  }

  async testConnection() {
    try {
      await this.initialize();
      const result = await this.executeCommand(['show'], 10000);
      
      if (result.exitCode !== 0) {
        throw new Error(result.stderr || 'Connection test failed');
      }

      // Test with actual models
      const models = await this.listModels();
      return { connected: true, models };
    } catch (error) {
      throw new Error(`Connection failed: ${error.message}`);
    }
  }

  async chat(messages, options = {}) {
    const lastMessage = messages[messages.length - 1];
    if (lastMessage && lastMessage.role === 'user') {
      return await this.generate(lastMessage.content, options);
    }
    throw new Error('No user message found');
  }

  async generate(prompt, options = {}) {
    await this.initialize();

    const args = [
      'run',
      this.model,
      '--prompt', prompt,
      '--opts', `temperature ${options.options?.temperature || 0.1}`,
      '--opts', `num_predict ${options.options?.num_predict || 500}`,
      '--opts', `top_p ${options.options?.top_p || 0.9}`,
      '--format', 'json'  // Request JSON output if supported
    ];

    const result = await this.executeCommand(args);
    
    if (result.exitCode !== 0) {
      if (result.stderr.includes('not found') || result.stderr.includes('pull')) {
        throw new Error(`Model '${this.model}' not found. Available models: ${await this.getAvailableModelsList()}`);
      }
      throw new Error(`Generation failed: ${result.stderr}`);
    }

    // Try to parse JSON response, fallback to raw text
    try {
      const lines = result.stdout.split('\n');
      for (const line of lines) {
        if (line.trim().startsWith('{') && line.trim().endsWith('}')) {
          const parsed = JSON.parse(line);
          if (parsed.response) {
            return parsed.response;
          }
        }
      }
    } catch {
      // Ignore JSON parse errors, use raw response
    }

    return result.stdout;
  }

  async listModels() {
    await this.initialize();

    const result = await this.executeCommand(['list']);
    
    if (result.exitCode !== 0) {
      throw new Error(`Failed to list models: ${result.stderr}`);
    }

    return this.parseModelsList(result.stdout);
  }

  parseModelsList(stdout) {
    const models = [];
    const lines = stdout.trim().split('\n');
    
    // Skip header if present
    const startIndex = lines[0]?.includes('NAME') ? 1 : 0;
    
    for (let i = startIndex; i < lines.length; i++) {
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
  }

  async getAvailableModelsList() {
    try {
      const models = await this.listModels();
      return models.map(m => m.name).join(', ') || 'none';
    } catch {
      return 'unable to fetch';
    }
  }

  async pullModel(model) {
    await this.initialize();
    
    console.log(chalk.blue(`Pulling model ${model}...`));
    
    const args = ['pull', model];
    const result = await this.executeCommand(args, 600000); // 10 minutes for pull
    
    if (result.exitCode !== 0) {
      throw new Error(`Failed to pull model: ${result.stderr}`);
    }
    
    console.log(chalk.green(`✅ Model ${model} pulled successfully`));
    return { success: true };
  }

  async getModelInfo(model) {
    await this.initialize();

    const result = await this.executeCommand(['show', model]);
    
    if (result.exitCode !== 0) {
      throw new Error(`Failed to get model info: ${result.stderr}`);
    }

    // Parse model info
    const info = {};
    const lines = result.stdout.split('\n');
    
    for (const line of lines) {
      if (line.includes(':')) {
        const [key, value] = line.split(':').map(s => s.trim());
        info[key.toLowerCase()] = value;
      }
    }
    
    return info;
  }

  async createCustomModel(name, template, parameters) {
    await this.initialize();

    const modelfile = `FROM ${template}
${parameters.map(p => `PARAMETER ${p}`).join('\n')}`;

    const tempFile = path.join(process.cwd(), 'Modelfile');
    await fs.writeFile(tempFile, modelfile);

    const result = await this.executeCommand(['create', name, '-f', tempFile]);
    
    // Cleanup
    await fs.unlink(tempFile).catch(() => {});
    
    if (result.exitCode !== 0) {
      throw new Error(`Failed to create model: ${result.stderr}`);
    }
    
    return { success: true, model: name };
  }

  async deleteModel(model) {
    await this.initialize();

    const result = await this.executeCommand(['rm', model]);
    
    if (result.exitCode !== 0) {
      throw new Error(`Failed to delete model: ${result.stderr}`);
    }
    
    return { success: true };
  }
}

module.exports = OllamaNativeClient;