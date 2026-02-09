const TaskAgent = require('./task-agent');
const chalk = require('chalk');
const ora = require('ora');
const readline = require('readline');

class TaskExecutionEngine {
  constructor(options = {}) {
    this.taskAgent = new TaskAgent(options);
    this.isRunning = false;
    this.rl = null;
  }

  async initialize() {
    const spinner = ora('Initializing Task Execution Engine...').start();
    
    try {
      await this.taskAgent.initialize();
      this.setupReadlineInterface();
      spinner.succeed('Task Execution Engine ready');
      this.isRunning = true;
      return true;
    } catch (error) {
      spinner.fail(`Failed to initialize: ${error.message}`);
      throw error;
    }
  }

  setupReadlineInterface() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: chalk.cyan('task-agent> ')
    });

    this.rl.on('close', () => {
      console.log(chalk.yellow('\\n👋 Task Agent shutting down...'));
      this.isRunning = false;
      process.exit(0);
    });

    this.rl.on('line', async (input) => {
      await this.handleUserInput(input.trim());
    });
  }

  async handleUserInput(input) {
    if (!input) {
      this.rl.prompt();
      return;
    }

    try {
      switch (input.toLowerCase()) {
        case 'help':
          this.showHelp();
          break;
          
        case 'status':
          this.showStatus();
          break;
          
        case 'clear':
        case 'reset':
          this.taskAgent.resetTasks();
          console.log(chalk.green('✅ Tasks and conversation cleared'));
          break;
          
        case 'exit':
        case 'quit':
          this.rl.close();
          return;
          
        default:
          await this.processRequest(input);
          break;
      }
    } catch (error) {
      console.log(chalk.red(`❌ Error: ${error.message}`));
    }
    
    this.rl.prompt();
  }

  async processRequest(userInput) {
    const spinner = ora('Processing request...').start();
    
    try {
      const result = await this.taskAgent.processUserRequest(userInput);
      spinner.stop();
      
      console.log(chalk.green('\\n📊 Results:'));
      console.log(`   ${result.summary}`);
      
      if (result.results && result.results.length > 0) {
        console.log(chalk.blue('\\n📝 Task Details:'));
        result.results.forEach((taskResult, index) => {
          const status = taskResult.success ? chalk.green('✅') : chalk.red('❌');
          console.log(`   ${index + 1}. ${status} Task ${taskResult.taskId}`);
          
          if (taskResult.success && taskResult.result.response) {
            // Show a brief preview of the response
            const preview = taskResult.result.response.substring(0, 100);
            console.log(`      ${chalk.gray(preview + (taskResult.result.response.length > 100 ? '...' : ''))}`);
          }
          
          if (!taskResult.success) {
            console.log(`      ${chalk.red('Error: ' + taskResult.error)}`);
          }
        });
      }
      
    } catch (error) {
      spinner.fail(`Request failed: ${error.message}`);
    }
  }

  showHelp() {
    console.log(chalk.blue('\\n📖 Task Agent Help:'));
    console.log('  help     - Show this help message');
    console.log('  status   - Show current status and tasks');
    console.log('  clear    - Clear all tasks and conversation');
    console.log('  reset    - Same as clear');
    console.log('  exit/quit- Exit the application');
    console.log('');
    console.log(chalk.green('Any other input will be processed as a task request.'));
    console.log(chalk.gray('Examples:'));
    console.log('  "Create a new React component for user profile"');
    console.log('  "Set up a basic Express server with authentication"');
    console.log('  "Debug the failing test in test/user.test.js"');
  }

  showStatus() {
    const currentTasks = this.taskAgent.getCurrentTasks();
    
    console.log(chalk.blue('\\n📊 Current Status:'));
    console.log(`   Tasks in queue: ${currentTasks.length}`);
    
    if (currentTasks.length > 0) {
      console.log(chalk.blue('\\n📋 Current Tasks:'));
      currentTasks.forEach((task, index) => {
        const priority = task.priority || 'medium';
        const priorityColor = priority === 'high' ? chalk.red : priority === 'medium' ? chalk.yellow : chalk.gray;
        console.log(`   ${index + 1}. ${priorityColor(`[${priority.toUpperCase()}]`)} ${task.content}`);
      });
    } else {
      console.log(chalk.gray('   No active tasks'));
    }
  }

  async start() {
    console.log(chalk.blue('🚀 Task Execution Engine Starting...'));
    
    await this.initialize();
    
    console.log(chalk.green('\\n✅ Task Execution Engine is ready!'));
    console.log(chalk.gray('Type "help" for available commands or enter a task request.'));
    console.log('');
    
    this.rl.prompt();
  }

  async stop() {
    this.isRunning = false;
    if (this.rl) {
      this.rl.close();
    }
  }
}

module.exports = TaskExecutionEngine;