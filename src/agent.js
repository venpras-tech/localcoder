const OllamaOpenAICompatibleClient = require('./ollama-openai-client');
const FileSystemTools = require('./filesystem-tools');
const { CommandExecutor, ShellSession } = require('./command-executor');
const chalk = require('chalk');
const ora = require('ora');
const FileContextManager = require('./file-context-manager');
const DiffViewer = require('./diff-viewer');
const CodeExplorer = require('./code-explorer');
const fs = require('fs').promises;
const path = require('path');

class LocalCodeAgent {
  constructor(options = {}) {
    // Set default timeout to 5 minutes (300000ms)
    const timeout = options.timeout || 300000;
    this.ollama = new OllamaOpenAICompatibleClient(options.ollamaUrl, options.model || 'gemma3:4b', timeout);
    this.executor = new CommandExecutor(options.executor);
    this.shellSession = null;
    this.messages = [];
    this.systemPrompt = this.buildSystemPrompt();
    this.workingDirectory = options.workingDirectory || process.cwd();
    this.performanceMetrics = null;
    
    // Initialize file context and diff viewers
    this.fileContextManager = new FileContextManager({
      workingDirectory: this.workingDirectory,
      maxContextSize: options.maxContextSize || 50000
    });
    this.diffViewer = new DiffViewer({
      contextLines: options.diffContextLines || 3,
      showLineNumbers: options.showLineNumbers !== false,
      useColors: options.useColors !== false,
      compact: options.compactDiff || false
    });
    
    // Initialize code explorer
    this.codeExplorer = new CodeExplorer({
      workingDirectory: this.workingDirectory,
      maxResults: options.maxExploreResults || 50,
      thoroughness: options.defaultThoroughness || 'medium'
    });
    
    // Track file changes for diff display
    this.fileChanges = [];
    
    // Load exploration prompt
    this.explorePrompt = '';
    this.loadExplorePrompt();
  }

  async loadExplorePrompt() {
    try {
      const explorePromptPath = path.join(__dirname, 'prompt', 'explore.txt');
      this.explorePrompt = await fs.readFile(explorePromptPath, 'utf8');
    } catch (error) {
      console.warn('Could not load explore prompt:', error.message);
      this.explorePrompt = '';
    }
  }

  buildSystemPrompt() {
    return `You are an expert software development assistant. You have access to powerful tools to help users with coding tasks.

Available tools:
1. readFile(filePath) - Read file contents
2. writeFile(filePath, content) - Write content to file
3. editFile(filePath, oldString, newString, options) - Edit file by replacing strings
4. globFiles(pattern, searchPath) - Find files matching pattern
5. searchInFiles(pattern, searchPath, filePattern) - Search for text patterns in files
6. executeCommand(command, options) - Execute shell commands
7. listDirectory(dirPath) - List directory contents
8. createDirectory(dirPath) - Create directory
9. deletePath(targetPath) - Delete file or directory
10. exploreFiles(query, thoroughness) - Explore codebase using intelligent search patterns
11. showDiff(oldContent, newContent, filePath) - Show colored CLI diff
12. showFileDiff(filePath, options) - Show diff for a specific file

Guidelines:
- Be very concise and direct
- Provide brief responses only
- Read files before editing them
- Use existing code patterns and conventions
- Prioritize security and best practices
- Handle errors gracefully

Current working directory: ${this.workingDirectory}

IMPORTANT: Respond quickly and concisely. For complex tasks, break them into smaller steps.

When you need to use a tool, format your response as:
TOOL: tool_name
PARAMS: {"param1": "value1", "param2": "value2"}

Keep responses brief and to the point.`;
  }

  async initialize() {
    try {
      // Test Ollama connection and get model info
      const spinner = ora('Connecting to Ollama...').start();
      await this.ollama.testConnection();
      
      // Get available models to verify the selected model
      const availableModels = await this.ollama.listModels();
      const currentModel = this.ollama.model;
      const isModelAvailable = availableModels.some(m => m.name === currentModel);
      
      if (isModelAvailable) {
        spinner.succeed(`Connected to Ollama with model: ${chalk.cyan(currentModel)}`);
      } else {
        spinner.warn(`Connected to Ollama but model ${chalk.red(currentModel)} not found`);
        console.log(chalk.yellow('Available models:'));
        availableModels.forEach(model => {
          console.log(`  - ${model.name}`);
        });
      }

      // Initialize shell session
      this.shellSession = await this.executor.createShellSession();
      
      // Initialize conversation
      this.messages = [
        { role: 'system', content: this.systemPrompt }
      ];

      return true;
    } catch (error) {
      throw new Error(`Initialization failed: ${error.message}`);
    }
  }

  async processUserInput(userInput, showRealtimeOutput = true) {
    try {
      // Add user message to conversation
      this.messages.push({ role: 'user', content: userInput });

      // Get AI response with streaming fallback and dynamic timeout
      const spinner = ora('Thinking...').start();
      
      let response;
      try {
        // Try streaming first for better timeout handling
        response = await this.ollama.chatWithStreamFallback(this.messages, {
          temperature: 0.1,
          max_tokens: 2000,
          top_p: 0.9
        });
      } catch (error) {
        // Fallback to simple generate if all streaming methods fail
        response = await this.ollama.generate(userInput, {
          options: { temperature: 0.1, num_predict: 2000, top_p: 0.9 }
        });
      }
      
      spinner.stop();

      // Add AI response to conversation
      this.messages.push({ role: 'assistant', content: response });

      // Process any tool calls in the response with real-time output
      const toolResults = await this.processToolCalls(response, showRealtimeOutput);

      // Return the AI response and any tool results
      return {
        response: response,
        toolResults: toolResults,
        connection: this.ollama.getConnectionInfo()
      };
    } catch (error) {
      throw new Error(`Failed to process input: ${error.message}`);
    }
  }

  async processToolCalls(response, showRealtimeOutput = true) {
    const toolResults = [];
    const lines = response.split('\n');
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      
      if (line.startsWith('TOOL:')) {
        const toolName = line.substring(5).trim();
        let params = {};
        let context = '';
        
        // Look for PARAMS on next lines
        for (let j = i + 1; j < lines.length; j++) {
          const nextLine = lines[j].trim();
          if (nextLine.startsWith('PARAMS:')) {
            try {
              params = JSON.parse(nextLine.substring(7).trim());
            } catch (error) {
              console.error(chalk.red('Invalid PARAMS format'));
            }
          } else if (nextLine.startsWith('CONTEXT:')) {
            context = nextLine.substring(8).trim();
          } else if (nextLine.startsWith('TOOL:') || nextLine === '') {
            break;
          }
        }

        // Execute the tool with real-time output for commands
        const result = await this.executeTool(toolName, params, context, showRealtimeOutput);
        toolResults.push({
          tool: toolName,
          params: params,
          context: context,
          result: result
        });

        // Add tool result to conversation
        this.messages.push({
          role: 'assistant',
          content: `Tool result for ${toolName}: ${JSON.stringify(result, null, 2)}`
        });
      }
    }

    return toolResults;
  }

  async executeTool(toolName, params, context, showRealtimeOutput = true) {
    let spinner;
    let isCommandTool = toolName === 'executeCommand';
    
    // For commands, we show real-time output instead of spinner
    if (!isCommandTool) {
      spinner = ora(`Executing ${toolName}...`).start();
    } else {
      console.log(chalk.blue(`\\n🔧 Executing: ${params.command}`));
      console.log(chalk.gray('Press Ctrl+C to cancel'));
    }
    
    try {
      let result;
      
      switch (toolName) {
        case 'readFile':
          result = await FileSystemTools.readFile(params.filePath);
          break;
          
        case 'writeFile':
          result = await FileSystemTools.writeFile(params.filePath, params.content);
          break;
          
        case 'editFile':
          result = await FileSystemTools.editFile(
            params.filePath, 
            params.oldString, 
            params.newString, 
            params.options
          );
          break;
          
        case 'globFiles':
          result = await FileSystemTools.globFiles(params.pattern, params.searchPath);
          break;
          
        case 'searchInFiles':
          result = await FileSystemTools.searchInFiles(
            params.pattern, 
            params.searchPath, 
            params.filePattern
          );
          break;
          
        case 'executeCommand':
          // Dynamic timeout based on command type
          const commandTimeout = this.calculateCommandTimeout(params.command);
          
          result = await this.executor.executeCommand(params.command, {
            ...params.options,
            timeout: commandTimeout,
            realtime: showRealtimeOutput,
            onCancel: showRealtimeOutput ? (cancelFn) => {
              // Set up cancellation handler
              process.once('SIGINT', () => {
                cancelFn();
              });
            } : null
          });
          break;
          
        case 'listDirectory':
          result = await FileSystemTools.listDirectory(params.dirPath);
          break;
          
        case 'createDirectory':
          result = await FileSystemTools.createDirectory(params.dirPath);
          break;
          
        case 'deletePath':
          result = await FileSystemTools.deletePath(params.targetPath);
          break;
          
        case 'exploreFiles':
          result = await this.exploreFiles(params.query, params.thoroughness);
          break;
          
        case 'showDiff':
          result = await this.showDiff(params.oldContent, params.newContent, params.filePath, params.options);
          break;
          
        case 'showFileDiff':
          result = await this.showFileDiff(params.filePath, params.options);
          break;
          
        default:
          throw new Error(`Unknown tool: ${toolName}`);
      }

      if (!isCommandTool && spinner) {
        spinner.succeed(`${toolName} completed`);
      } else if (isCommandTool && showRealtimeOutput) {
        console.log(chalk.green('\\n✅ Command completed'));
        if (result.killed) {
          console.log(chalk.yellow('⚠️  Command was cancelled'));
        }
      }
      
      return result;
    } catch (error) {
      if (!isCommandTool && spinner) {
        spinner.fail(`${toolName} failed`);
      } else if (isCommandTool) {
        console.log(chalk.red(`\\n❌ Command failed: ${error.message}`));
      }
      return { error: error.message };
    }
  }

  calculateCommandTimeout(command) {
    // Base timeout is 5 minutes
    let timeout = 300000;
    
    const lowerCommand = command.toLowerCase();
    
    // Extend timeout for long-running operations
    if (lowerCommand.includes('npm install') || lowerCommand.includes('yarn install') || lowerCommand.includes('pip install')) {
      timeout = 600000; // 10 minutes for package installation
    } else if (lowerCommand.includes('docker build') || lowerCommand.includes('docker-compose up')) {
      timeout = 1200000; // 20 minutes for Docker operations
    } else if (lowerCommand.includes('git clone') || lowerCommand.includes('git pull')) {
      timeout = 300000; // 5 minutes for Git operations
    } else if (lowerCommand.includes('make') || lowerCommand.includes('cmake') || lowerCommand.includes('gradle build')) {
      timeout = 600000; // 10 minutes for build operations
    } else if (lowerCommand.includes('test') || lowerCommand.includes('mocha') || lowerCommand.includes('jest')) {
      timeout = 900000; // 15 minutes for test suites
    }
    
    return Math.min(timeout, 1800000); // Cap at 30 minutes maximum
  }

  async listAvailableModels() {
    try {
      const models = await this.ollama.listModels();
      return models.map(model => model.name);
    } catch (error) {
      throw new Error(`Failed to list models: ${error.message}`);
    }
  }

  async switchModel(modelName) {
    try {
      this.ollama.setModel(modelName);
      return true;
    } catch (error) {
      throw new Error(`Failed to switch model: ${error.message}`);
    }
  }

  getConversationHistory() {
    return this.messages;
  }

  resetConversation() {
    this.messages = [
      { role: 'system', content: this.systemPrompt }
    ];
  }

  async exploreFiles(query, thoroughness = 'medium') {
    if (!this.explorePrompt) {
      await this.loadExplorePrompt();
    }

    try {
      // Use the enhanced CodeExplorer for intelligent file search
      const exploreResults = await this.codeExplorer.explore(query, { thoroughness });
      
      // If AI-powered exploration is also requested, combine with LLM analysis
      if (this.explorePrompt && thoroughness === 'deep') {
        const exploreMessages = [
          { 
            role: 'system', 
            content: this.explorePrompt 
          },
          { 
            role: 'user', 
            content: `Explore the codebase for: ${query}\nThoroughness level: ${thoroughness}\nWorking directory: ${this.workingDirectory}\n\nInitial results found ${exploreResults.files.length} files. Please provide additional insights and analysis.` 
          }
        ];

        try {
          const aiResponse = await this.ollama.chat(exploreMessages);
          exploreResults.aiAnalysis = aiResponse.choices[0].message.content;
        } catch (error) {
          console.warn('AI analysis failed, using only file-based exploration:', error.message);
        }
      }
      
      return exploreResults;
      
    } catch (error) {
      throw new Error(`Exploration failed: ${error.message}`);
    }
  }

  async showDiff(oldContent, newContent, filePath = '', options = {}) {
    // Pass through all diff options including color scheme, compact mode, etc.
    return this.diffViewer.showDiff(oldContent, newContent, filePath, {
      useColors: options.useColors !== false, // Default to true
      compact: options.compact || false,
      wordDiff: options.wordDiff || false,
      ...options
    });
  }

  async showFileDiff(filePath, options = {}) {
    try {
      const originalContent = await FileSystemTools.readFile(filePath);
      const modifiedContent = options.newContent || '';
      return this.showDiff(originalContent.content, modifiedContent, filePath, options);
    } catch (error) {
      console.error(chalk.red(`Failed to show diff for ${filePath}:`), error.message);
      return false;
    }
  }
}

module.exports = LocalCodeAgent;