const TaskListManager = require('./task-list-manager');
const LocalCodeAgent = require('./agent');
const chalk = require('chalk');
const ora = require('ora');

class TaskAgent {
  constructor(options = {}) {
    this.taskManager = new TaskListManager();
    this.agent = new LocalCodeAgent(options);
    this.currentTasks = [];
    this.workingDirectory = options.workingDirectory || process.cwd();
  }

  async initialize() {
    const spinner = ora('Initializing Task Agent...').start();
    
    try {
      await this.taskManager.loadPrompts();
      await this.agent.initialize();
      spinner.succeed('Task Agent initialized successfully');
      return true;
    } catch (error) {
      spinner.fail(`Initialization failed: ${error.message}`);
      throw error;
    }
  }

  async processUserRequest(userInput) {
    console.log(chalk.blue('\\n📋 Processing user request...'));
    
    try {
      // Step 1: Generate task list using the generate prompt
      const taskList = await this.generateTaskListFromInput(userInput);
      this.currentTasks = taskList.tasks;
      
      console.log(chalk.green(`\\n✅ Generated ${taskList.tasks.length} tasks:`));
      taskList.tasks.forEach((task, index) => {
        const priority = task.priority || 'medium';
        const priorityColor = priority === 'high' ? chalk.red : priority === 'medium' ? chalk.yellow : chalk.gray;
        console.log(`  ${index + 1}. ${priorityColor(`[${priority.toUpperCase()}]`)} ${task.content}`);
      });

      // Step 2: Execute all tasks
      const results = await this.executeAllTasks();
      
      return {
        taskList: taskList,
        results: results,
        summary: `Completed ${results.filter(r => r.success).length}/${results.length} tasks`
      };
    } catch (error) {
      throw new Error(`Failed to process request: ${error.message}`);
    }
  }

  async generateTaskListFromInput(userInput) {
    const generatePrompt = this.taskManager.getPrompt('generate');
    if (!generatePrompt) {
      throw new Error('Generate prompt not available');
    }

    // Create a specialized prompt for task generation
    const taskGenerationPrompt = `${generatePrompt}

User Request: "${userInput}"

Based on the user request above, generate a structured list of tasks to complete this request. 
Focus on breaking down complex requests into actionable steps.

Return your response as a JSON object with this format:
{
  "title": "Brief title for the task list",
  "tasks": [
    {
      "id": "unique_id",
      "content": "Task description",
      "priority": "high|medium|low",
      "status": "pending"
    }
  ]
}

Consider the context that this is a software development environment with access to file operations, code editing, and command execution tools.`;

    try {
      const response = await this.agent.ollama.generate(taskGenerationPrompt, {
        options: { temperature: 0.3, num_predict: 1000 }
      });

      // Parse the response to extract JSON
      const jsonMatch = response.match(/\\{[\\s\\S]*\\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      } else {
        // Fallback to simple task structure
        return {
          title: "User Request Tasks",
          tasks: [
            {
              id: "1",
              content: userInput,
              priority: "high",
              status: "pending"
            }
          ]
        };
      }
    } catch (error) {
      console.log(chalk.yellow(`⚠️  AI task generation failed, using fallback: ${error.message}`));
      
      // Fallback task structure
      return {
        title: "User Request",
        tasks: [
          {
            id: "1", 
            content: userInput,
            priority: "high",
            status: "pending"
          }
        ]
      };
    }
  }

  async executeAllTasks() {
    const results = [];
    
    for (let i = 0; i < this.currentTasks.length; i++) {
      const task = this.currentTasks[i];
      console.log(chalk.blue(`\\n🔧 Executing task ${i + 1}/${this.currentTasks.length}: ${task.content}`));
      
      try {
        const result = await this.executeTask(task);
        results.push({
          taskId: task.id,
          success: true,
          result: result
        });
        
        console.log(chalk.green(`✅ Task ${i + 1} completed successfully`));
      } catch (error) {
        results.push({
          taskId: task.id,
          success: false,
          error: error.message
        });
        
        console.log(chalk.red(`❌ Task ${i + 1} failed: ${error.message}`));
      }
    }
    
    return results;
  }

  async executeTask(task) {
    // Use the existing agent to process the task as a user command
    const taskPrompt = `Complete this task: ${task.content}`;
    
    const response = await this.agent.processUserInput(taskPrompt, false);
    
    return {
      response: response.response,
      toolResults: response.toolResults,
      task: task
    };
  }

  getCurrentTasks() {
    return this.currentTasks;
  }

  resetTasks() {
    this.currentTasks = [];
    this.agent.resetConversation();
  }
}

module.exports = TaskAgent;