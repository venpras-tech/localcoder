const chalk = require('chalk');
const inquirer = require('inquirer');
const fs = require('fs').promises;
const path = require('path');

class OpenCodeInterface {
  constructor(agent) {
    this.agent = agent;
    this.workingDir = process.cwd();
    this.commands = [];
    this.currentContext = 'chat';
  }

  async start() {
    this.showWelcome();
    await this.mainLoop();
  }

  showWelcome() {
    console.clear();
    console.log(chalk.blue.bold(`
╔══════════════════════════════════════════════════════════════╗
║                                                              ║
║                    🤖 OPENCODE ASSISTANT                     ║
║                                                              ║
║  AI-powered coding assistant with local model integration    ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
`));

    console.log(chalk.cyan(`📍 Working Directory: ${this.workingDir}`));
    console.log(chalk.cyan(`🧠 Model: ${this.agent.ollama.model}`));
    console.log(chalk.cyan(`🔌 Ollama Server: ${this.agent.ollama.baseUrl}`));
    
    console.log(chalk.gray(`
┌────────────────────────────────────────────────────────────────┐
│  Available Modes:                                             │
│  💬 Chat    - Ask coding questions and get help               │
│  📁 Explore  - Browse files and directories                   │
│  🔧 Execute - Run commands and scripts                         │
│  ⚙️  Settings - Configure the assistant                      │
│  ❌ Exit    - Quit the application                             │
└────────────────────────────────────────────────────────────────┘
`));
  }

  async mainLoop() {
    while (true) {
      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: chalk.yellow('What would you like to do?'),
          choices: [
            { name: '💬  Chat with AI Assistant', value: 'chat' },
            { name: '📁  Explore Files', value: 'explore' },
            { name: '🔧  Execute Commands', value: 'execute' },
            { name: '⚙️  Settings', value: 'settings' },
            { name: '❌  Exit', value: 'exit' }
          ],
          pageSize: 10
        }
      ]);

      switch (action) {
        case 'chat':
          await this.chatMode();
          break;
        case 'explore':
          await this.exploreMode();
          break;
        case 'execute':
          await this.executeMode();
          break;
        case 'settings':
          await this.settingsMode();
          break;
        case 'exit':
          console.log(chalk.green('\n👋 Goodbye! Thanks for using OpenCode Assistant.'));
          process.exit(0);
      }
    }
  }

  async chatMode() {
    console.log(chalk.blue('\n🎯 Chat Mode - Ask me anything about coding!\n'));
    
    while (true) {
      const { input } = await inquirer.prompt([
        {
          type: 'input',
          name: 'input',
          message: chalk.cyan('💬 Your question (or "back" to exit):'),
          prefix: ''
        }
      ]);

      if (input.toLowerCase() === 'back' || input.toLowerCase() === 'exit') {
        break;
      }

      if (input.toLowerCase() === 'clear') {
        console.clear();
        this.showWelcome();
        continue;
      }

      if (input.trim()) {
        const shouldContinue = await this.processChatInput(input);
        if (!shouldContinue) {
          break;
        }
      }
    }
  }

  async processChatInput(input) {
    try {
      console.log(chalk.blue('\n🤔 Thinking...'));
      
      const result = await this.agent.processUserInput(input, false);
      
      console.log(chalk.green.bold('\n🤖 AI Response:'));
      console.log(chalk.white(result.response));
      
      if (result.toolResults && result.toolResults.length > 0) {
        console.log(chalk.blue('\n🔧 Tool Actions:'));
        result.toolResults.forEach((toolResult, index) => {
          const icon = toolResult.result.error ? '❌' : '✅';
          console.log(chalk.gray(`  ${icon} ${toolResult.tool}`));
          if (toolResult.result.error) {
            console.log(chalk.red(`     Error: ${toolResult.result.error}`));
          }
        });
      }
      
      console.log(); // Add spacing
      
      // Ask if user wants to continue
      const { continue: continueChat } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'continue',
          message: 'Continue chatting?',
          default: true
        }
      ]);
      
      return continueChat;
      
    } catch (error) {
      console.error(chalk.red('\n❌ Error:'), error.message);
      return true; // Continue on error
    }
  }

  async exploreMode() {
    console.log(chalk.blue('\n📁 File Explorer - Browse your project\n'));
    
    while (true) {
      try {
        const files = await fs.readdir(this.workingDir, { withFileTypes: true });
        
        const choices = files
          .sort((a, b) => {
            if (a.isDirectory() && !b.isDirectory()) return -1;
            if (!a.isDirectory() && b.isDirectory()) return 1;
            return a.name.localeCompare(b.name);
          })
          .map(file => ({
            name: `${file.isDirectory() ? '📁' : '📄'} ${file.name}`,
            value: file.name,
            short: file.name
          }));

        choices.push(
          { name: '🔄 Refresh', value: 'refresh' },
          { name: '📤 Change Directory', value: 'changedir' },
          { name: '⬅️  Back to Main Menu', value: 'back' }
        );

        const { selection } = await inquirer.prompt([
          {
            type: 'list',
            name: 'selection',
            message: chalk.yellow(`Current: ${this.workingDir}`),
            choices: choices,
            pageSize: 15
          }
        ]);

        if (selection === 'back') {
          break;
        }

        if (selection === 'refresh') {
          continue;
        }

        if (selection === 'changedir') {
          const { newDir } = await inquirer.prompt([
            {
              type: 'input',
              name: 'newDir',
              message: chalk.cyan('Enter directory path:'),
              default: this.workingDir
            }
          ]);
          
          try {
            await fs.access(newDir);
            this.workingDir = path.resolve(newDir);
            console.log(chalk.green(`✅ Changed to: ${this.workingDir}`));
          } catch (error) {
            console.log(chalk.red(`❌ Cannot access directory: ${error.message}`));
          }
          continue;
        }

        const fullPath = path.join(this.workingDir, selection);
        const stats = await fs.stat(fullPath);
        
        if (stats.isDirectory()) {
          this.workingDir = fullPath;
          console.log(chalk.green(`✅ Entered: ${fullPath}`));
        } else {
          await this.showFileOptions(fullPath, selection);
        }
        
      } catch (error) {
        console.log(chalk.red(`❌ Error: ${error.message}`));
      }
    }
  }

  async showFileOptions(filePath, fileName) {
    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: chalk.yellow(`File: ${fileName}`),
        choices: [
          { name: '👀 View Contents', value: 'view' },
          { name: '✏️  Edit File', value: 'edit' },
          { name: '🤖 Ask AI About This File', value: 'ask' },
          { name: '⬅️  Back', value: 'back' }
        ]
      }
    ]);

    switch (action) {
      case 'view':
        await this.viewFile(filePath);
        break;
      case 'edit':
        await this.editFile(filePath);
        break;
      case 'ask':
        await this.askAboutFile(filePath);
        break;
    }
  }

  async viewFile(filePath) {
    try {
      const content = await fs.readFile(filePath, 'utf8');
      const lines = content.split('\n');
      
      console.log(chalk.blue(`\n📄 ${path.basename(filePath)}:\n`));
      
      // Show first 50 lines
      const previewLines = lines.slice(0, 50);
      previewLines.forEach((line, index) => {
        console.log(chalk.gray(`${(index + 1).toString().padStart(4)}: `) + line);
      });
      
      if (lines.length > 50) {
        console.log(chalk.gray(`\n... and ${lines.length - 50} more lines`));
      }
      
    } catch (error) {
      console.log(chalk.red(`❌ Cannot read file: ${error.message}`));
    }
  }

  async editFile(filePath) {
    console.log(chalk.yellow('\n✏️  Edit Mode: Type your changes line by line'));
    console.log(chalk.gray('Type "SAVE" when done, "CANCEL" to abort\n'));
    
    try {
      const originalContent = await fs.readFile(filePath, 'utf8');
      const lines = originalContent.split('\n');
      
      let editing = true;
      const newLines = [...lines];
      
      while (editing) {
        const { action } = await inquirer.prompt([
          {
            type: 'list',
            name: 'action',
            message: chalk.yellow('Edit Options:'),
            choices: [
              { name: '➕ Add Line', value: 'add' },
              { name: '🔄 Replace Line', value: 'replace' },
              { name: '➖ Delete Line', value: 'delete' },
              { name: '💾 Save Changes', value: 'save' },
              { name: '❌ Cancel', value: 'cancel' }
            ]
          }
        ]);

        if (action === 'save') {
          await fs.writeFile(filePath, newLines.join('\n'));
          console.log(chalk.green('✅ File saved successfully!'));
          break;
        }

        if (action === 'cancel') {
          console.log(chalk.yellow('❌ Edit cancelled'));
          break;
        }

        if (action === 'add') {
          const { lineNum, content } = await inquirer.prompt([
            {
              type: 'number',
              name: 'lineNum',
              message: chalk.cyan('Line number to insert at:'),
              validate: (input) => input > 0 && input <= newLines.length + 1
            },
            {
              type: 'input',
              name: 'content',
              message: chalk.cyan('Line content:')
            }
          ]);
          newLines.splice(lineNum - 1, 0, content);
        }

        if (action === 'replace') {
          const { lineNum, content } = await inquirer.prompt([
            {
              type: 'number',
              name: 'lineNum',
              message: chalk.cyan('Line number to replace:'),
              validate: (input) => input > 0 && input <= newLines.length
            },
            {
              type: 'input',
              name: 'content',
              message: chalk.cyan('New content:')
            }
          ]);
          newLines[lineNum - 1] = content;
        }

        if (action === 'delete') {
          const { lineNum } = await inquirer.prompt([
            {
              type: 'number',
              name: 'lineNum',
              message: chalk.cyan('Line number to delete:'),
              validate: (input) => input > 0 && input <= newLines.length
            }
          ]);
          newLines.splice(lineNum - 1, 1);
        }
      }
      
    } catch (error) {
      console.log(chalk.red(`❌ Edit failed: ${error.message}`));
    }
  }

  async askAboutFile(filePath) {
    const { question } = await inquirer.prompt([
      {
        type: 'input',
        name: 'question',
        message: chalk.cyan('What would you like to know about this file?')
      }
    ]);

    const context = `Regarding the file at ${path.relative(process.cwd(), filePath)}: ${question}`;
    await this.processChatInput(context);
  }

  async executeMode() {
    console.log(chalk.blue('\n🔧 Command Execution Mode\n'));
    
    const { command } = await inquirer.prompt([
      {
        type: 'input',
        name: 'command',
        message: chalk.cyan('Enter command to execute:'),
        validate: (input) => input.trim().length > 0
      }
    ]);

    try {
      console.log(chalk.blue(`\n🚀 Executing: ${command}\n`));
      
      const result = await this.agent.processUserInput(`executeCommand: ${command}`, true);
      
      if (result.toolResults && result.toolResults.length > 0) {
        const toolResult = result.toolResults[0];
        if (toolResult.result.error) {
          console.log(chalk.red(`❌ Error: ${toolResult.result.error}`));
        } else {
          console.log(chalk.green('✅ Command executed successfully'));
          if (toolResult.result.stdout) {
            console.log(chalk.blue('\n📤 Output:'));
            console.log(toolResult.result.stdout);
          }
          if (toolResult.result.stderr) {
            console.log(chalk.red('\n⚠️  Errors:'));
            console.log(toolResult.result.stderr);
          }
        }
      }
      
    } catch (error) {
      console.log(chalk.red(`❌ Execution failed: ${error.message}`));
    }
  }

  async settingsMode() {
    console.log(chalk.blue('\n⚙️  Settings & Configuration\n'));
    
    while (true) {
      const { setting } = await inquirer.prompt([
        {
          type: 'list',
          name: 'setting',
          message: chalk.yellow('What would you like to configure?'),
          choices: [
            { name: '🧠 Switch Model', value: 'model' },
            { name: '🔌 Change Ollama URL', value: 'url' },
            { name: '📁 Change Working Directory', value: 'directory' },
            { name: '📊 View Current Status', value: 'status' },
            { name: '🩺 Health Check', value: 'health' },
            { name: '⬅️  Back to Main Menu', value: 'back' }
          ]
        }
      ]);

      if (setting === 'back') {
        break;
      }

      switch (setting) {
        case 'model':
          await this.switchModel();
          break;
        case 'url':
          await this.changeUrl();
          break;
        case 'directory':
          await this.changeDirectory();
          break;
        case 'status':
          this.showStatus();
          break;
        case 'health':
          await this.healthCheck();
          break;
      }
    }
  }

  async switchModel() {
    try {
      const models = await this.agent.listAvailableModels();
      
      const { model } = await inquirer.prompt([
        {
          type: 'list',
          name: 'model',
          message: chalk.yellow('Select model:'),
          choices: models,
          default: this.agent.ollama.model
        }
      ]);

      await this.agent.switchModel(model);
      console.log(chalk.green(`✅ Switched to model: ${model}`));
      
    } catch (error) {
      console.log(chalk.red(`❌ Failed to switch model: ${error.message}`));
    }
  }

  async changeUrl() {
    const { url } = await inquirer.prompt([
      {
        type: 'input',
        name: 'url',
        message: chalk.cyan('Ollama server URL:'),
        default: this.agent.ollama.baseUrl
      }
    ]);

    // This would require reconnecting the agent
    console.log(chalk.yellow('⚠️  URL change requires restart to take effect'));
  }

  async changeDirectory() {
    const { directory } = await inquirer.prompt([
      {
        type: 'input',
        name: 'directory',
        message: chalk.cyan('Working directory:'),
        default: this.workingDir
      }
    ]);

    try {
      await fs.access(directory);
      this.workingDir = path.resolve(directory);
      console.log(chalk.green(`✅ Working directory changed to: ${this.workingDir}`));
    } catch (error) {
      console.log(chalk.red(`❌ Cannot access directory: ${error.message}`));
    }
  }

  showStatus() {
    console.log(chalk.blue('\n📊 Current Status:'));
    console.log(chalk.cyan(`  Model: ${this.agent.ollama.model}`));
    console.log(chalk.cyan(`  Server: ${this.agent.ollama.baseUrl}`));
    console.log(chalk.cyan(`  Working Dir: ${this.workingDir}`));
    
    const metrics = this.agent.ollama.getPerformanceMetrics();
    console.log(chalk.cyan(`  Total Requests: ${metrics.totalRequests}`));
    console.log(chalk.cyan(`  Success Rate: ${metrics.successRate}`));
    console.log(chalk.cyan(`  Avg Response Time: ${Math.round(metrics.averageResponseTime)}ms`));
  }

  async healthCheck() {
    try {
      const health = await this.agent.ollama.healthCheck();
      console.log(chalk.blue('\n🏥 Health Status:'));
      console.log(chalk.green(`  Healthy: ${health.healthy ? '✅' : '❌'}`));
      console.log(chalk.cyan(`  Models Available: ${health.models}`));
      console.log(chalk.cyan(`  Current Model Available: ${health.currentModelAvailable ? '✅' : '❌'}`));
      
      if (health.error) {
        console.log(chalk.red(`  Error: ${health.error}`));
      }
    } catch (error) {
      console.log(chalk.red(`❌ Health check failed: ${error.message}`));
    }
  }
}

module.exports = OpenCodeInterface;