#!/usr/bin/env node

const TaskExecutionEngine = require('./task-execution-engine');
const { Command } = require('commander');
const chalk = require('chalk');

const program = new Command();

program
  .name('task-agent')
  .description('AI-powered task automation agent that creates and executes task lists based on user input')
  .version('1.0.0');

program
  .option('-m, --model <model>', 'Ollama model to use', 'gemma3:4b')
  .option('-u, --url <url>', 'Ollama server URL', 'http://localhost:11434')
  .option('-d, --directory <dir>', 'Working directory', process.cwd())
  .option('-t, --timeout <timeout>', 'Request timeout in milliseconds', '300000')
  .option('--no-interactive', 'Run in non-interactive mode')
  .option('--request <request>', 'Single request to process (non-interactive mode)')
  .action(async (options) => {
    try {
      const engineOptions = {
        model: options.model,
        ollamaUrl: options.url,
        workingDirectory: options.directory,
        timeout: parseInt(options.timeout)
      };

      const engine = new TaskExecutionEngine(engineOptions);

      if (!options.interactive && options.request) {
        // Non-interactive mode: process single request and exit
        console.log(chalk.blue('🚀 Processing single request...'));
        await engine.initialize();
        
        const result = await engine.taskAgent.processUserRequest(options.request);
        
        console.log(chalk.green('\\n✅ Request completed successfully!'));
        console.log(chalk.blue('📊 Results:'));
        console.log(`   ${result.summary}`);
        
        if (result.results && result.results.length > 0) {
          console.log(chalk.blue('\\n📝 Task Details:'));
          result.results.forEach((taskResult, index) => {
            const status = taskResult.success ? chalk.green('✅') : chalk.red('❌');
            console.log(`   ${index + 1}. ${status} Task ${taskResult.taskId}`);
            
            if (taskResult.success && taskResult.result.response) {
              const preview = taskResult.result.response.substring(0, 100);
              console.log(`      ${chalk.gray(preview + (taskResult.result.response.length > 100 ? '...' : ''))}`);
            }
            
            if (!taskResult.success) {
              console.log(`      ${chalk.red('Error: ' + taskResult.error)}`);
            }
          });
        }
        
        await engine.stop();
        process.exit(0);
      } else {
        // Interactive mode: start the REPL
        await engine.start();
      }
    } catch (error) {
      console.error(chalk.red(`❌ Fatal error: ${error.message}`));
      process.exit(1);
    }
  });

program.parse();