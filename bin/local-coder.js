#!/usr/bin/env node

const { Command } = require('commander');
const chalk = require('chalk');
const inquirer = require('inquirer');
const path = require('path');
const fs = require('fs').promises;
const LocalCodeAgent = require('../src/agent');
const OpenCodeInterface = require('../src/opencode-interface');

const program = new Command();

program
  .name('local-coder')
  .description('AI-powered coding assistant using local Ollama')
  .version('1.0.0');

program
  .option('-m, --model <model>', 'Ollama model to use', 'gemma3:4b')
  .option('-u, --url <url>', 'Ollama server URL', 'http://localhost:11434')
  .option('-d, --directory <dir>', 'Working directory', process.cwd())
  .option('-i, --interactive', 'Start in legacy interactive mode')
  .option('-c, --command <cmd>', 'Execute single command and exit')
  .option('-t, --timeout <ms>', 'Request timeout in milliseconds (default: 5 minutes)', '300000')
  .option('--legacy', 'Use legacy CLI interface instead of OpenCode interface')

async function checkConfiguration() {
  // Check if config file exists, if not create it
  const configPath = path.join(process.env.HOME || process.env.USERPROFILE, '.local-coder.json');
  
  try {
    await fs.access(configPath);
  } catch {
    const defaultConfig = {
      model: 'codellama',
      ollamaUrl: 'http://localhost:11434',
      workingDirectory: process.cwd(),
      favoriteCommands: []
    };
    
    await fs.writeFile(configPath, JSON.stringify(defaultConfig, null, 2));
    console.log(chalk.blue('Created configuration file at'), configPath);
  }
}

async function startInteractiveMode(agent) {
  const currentModel = agent.ollama.model;
  let showRealtimeOutput = true;
  
  console.log(chalk.green.bold('\\n🤖 Local Coder - Interactive Mode'));
  console.log(chalk.blue(`Using model: ${currentModel}`));
  console.log(chalk.gray('Type "exit" to quit, "help" for commands\\n'));

  while (true) {
    const { input } = await inquirer.prompt([
      {
        type: 'input',
        name: 'input',
        message: chalk.cyan('local-coder>'),
        prefix: ''
      }
    ]);

    if (input.toLowerCase() === 'exit') {
      console.log(chalk.yellow('Goodbye! 👋'));
      break;
    }

    if (input.toLowerCase() === 'help') {
      showHelp();
      continue;
    }

    if (input.toLowerCase() === 'clear') {
      agent.resetConversation();
      console.log(chalk.green('Conversation cleared'));
      continue;
    }

    if (input.toLowerCase() === 'models') {
      try {
        const models = await agent.listAvailableModels();
        console.log(chalk.blue('Available models:'));
        models.forEach(model => console.log(`  - ${model}`));
      } catch (error) {
        console.error(chalk.red('Failed to list models:'), error.message);
      }
      continue;
    }

    if (input.startsWith('switch ')) {
      const model = input.substring(7).trim();
      try {
        await agent.switchModel(model);
        console.log(chalk.green(`Switched to model: ${model}`));
      } catch (error) {
        console.error(chalk.red('Failed to switch model:'), error.message);
      }
      continue;
    }

    if (input === 'benchmark') {
      try {
        console.log(chalk.blue('Running benchmark...'));
        const results = await agent.ollama.benchmarkAllModels();
        console.log(chalk.green('Benchmark complete!'));
      } catch (error) {
        console.error(chalk.red('Benchmark failed:'), error.message);
      }
      continue;
    }

    if (input === 'stats' || input === 'performance') {
      const metrics = agent.ollama.getPerformanceMetrics();
      console.log(chalk.blue('📊 Performance Statistics:'));
      console.log(`  Total Requests: ${metrics.totalRequests}`);
      console.log(`  Successful: ${metrics.successfulRequests}`);
      console.log(`  Failed: ${metrics.failedRequests}`);
      console.log(`  Success Rate: ${metrics.successRate}`);
      console.log(`  Average Response Time: ${Math.round(metrics.averageResponseTime)}ms`);
      console.log(`  Connection Type: ${metrics.connectionType}`);
      continue;
    }

    if (input === 'connection') {
      const info = agent.ollama.getConnectionInfo();
      console.log(chalk.blue('🔌 Connection Info:'));
      console.log(`  Type: ${info.type}`);
      console.log(`  Model: ${info.model}`);
      console.log(`  Base URL: ${info.baseUrl}`);
      console.log(`  Timeout: ${info.timeout}ms (${info.timeout/1000}s)`);
      console.log(`  Streaming: ${info.streaming ? 'Enabled' : 'Disabled'}`);
      continue;
    }

    if (input === 'health') {
      try {
        const health = await agent.ollama.healthCheck();
        console.log(chalk.blue('🏥 Health Status:'));
        console.log(`  Healthy: ${health.healthy ? '✅' : '❌'}`);
        console.log(`  Models Available: ${health.models}`);
        console.log(`  Current Model Available: ${health.currentModelAvailable ? '✅' : '❌'}`);
        if (health.error) {
          console.log(`  Error: ${health.error}`);
        }
      } catch (error) {
        console.log(chalk.red(`Health check failed: ${error.message}`));
      }
      continue;
    }

    if (input === 'realtime' || input === 'rt') {
      showRealtimeOutput = !showRealtimeOutput;
      console.log(chalk.blue(`Real-time output: ${showRealtimeOutput ? '✅ Enabled' : '❌ Disabled'}`));
      console.log(chalk.gray('When enabled, you will see command output as it executes.'));
      console.log(chalk.gray('Press Ctrl+C to cancel running commands.'));
      continue;
    }

    try {
      console.log(chalk.blue('\\n💭 Processing request...'));
      const result = await agent.processUserInput(input, showRealtimeOutput);
      
      console.log(chalk.green.bold('\\n🤖 Response:'));
      console.log(result.response);
      
      if (result.toolResults && result.toolResults.length > 0) {
        console.log(chalk.blue('\\n🔧 Tool Results Summary:'));
        result.toolResults.forEach((toolResult, index) => {
          const icon = toolResult.result.error ? '❌' : '✅';
          console.log(chalk.gray(`  ${icon} ${toolResult.tool}`));
          if (toolResult.result.error) {
            console.log(chalk.red(`     Error: ${toolResult.result.error}`));
          } else if (toolResult.tool === 'executeCommand') {
            console.log(chalk.gray(`     Execution time: ${toolResult.result.executionTime}ms`));
          }
        });
      }
      
      console.log(); // Add spacing
    } catch (error) {
      console.error(chalk.red('\\n❌ Error:'), error.message);
    }
  }
}

function showHelp() {
  console.log(chalk.blue.bold('Available commands:'));
  console.log('  help        - Show this help message');
  console.log('  clear       - Clear conversation history');
  console.log('  models      - List available Ollama models');
  console.log('  switch <model> - Switch to a different model');
  console.log('  health      - Check Ollama health status');
  console.log('  connection  - Show connection information');
  console.log('  realtime    - Toggle real-time command output');
  console.log('  exit        - Exit the program');
  console.log(chalk.gray('\\nYou can also ask me to help with coding tasks like:'));
  console.log('  - "Read the package.json file"');
  console.log('  - "Create a new React component"');
  console.log('  - "Find all JavaScript files"');
  console.log('  - "Run npm test"');
  console.log('  - "Explain this function"');
  console.log(chalk.gray('\\n💡 Tips:'));
  console.log('  - Commands execute with real-time output');
  console.log('  - Press Ctrl+C to cancel long-running commands');
  console.log('  - Timeouts automatically extend for complex tasks');
}

async function executeSingleCommand(agent, command) {
  try {
    const result = await agent.processUserInput(command);
    
    console.log(result.response);
    
    if (result.toolResults && result.toolResults.length > 0) {
      result.toolResults.forEach(toolResult => {
        console.log(chalk.blue(`\\nTool: ${toolResult.tool}`));
        if (toolResult.result.error) {
          console.log(chalk.red(`Error: ${toolResult.result.error}`));
        } else {
          console.log(JSON.stringify(toolResult.result, null, 2));
        }
      });
    }
  } catch (error) {
    console.error(chalk.red('Error:'), error.message);
    process.exit(1);
  }
}

async function main() {
  try {
    await checkConfiguration();
    
    const options = program.opts();
    
    // Create and initialize agent
    const agent = new LocalCodeAgent({
      ollamaUrl: options.url,
      model: options.model,
      workingDirectory: options.directory,
      timeout: parseInt(options.timeout)
    });
    
    console.log(chalk.blue('🤖 Initializing OpenCode Assistant...'));
    await agent.initialize();
    
    if (options.command) {
      await executeSingleCommand(agent, options.command);
    } else if (options.legacy || options.interactive) {
      await startInteractiveMode(agent);
    } else {
      // Default to OpenCode interface
      const interface = new OpenCodeInterface(agent);
      await interface.start();
    }
  } catch (error) {
    console.error(chalk.red('Fatal error:'), error.message);
    process.exit(1);
  }
}

program.parse();
main();