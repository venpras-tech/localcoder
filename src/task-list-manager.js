const fs = require('fs').promises;
const path = require('path');
const FileSystemTools = require('./filesystem-tools');

class TaskListManager {
  constructor() {
    this.promptDir = path.join(__dirname, 'prompt');
    this.prompts = {};
  }

  async loadPrompts() {
    try {
      const promptFiles = await FileSystemTools.globFiles('*.txt', this.promptDir);
      
      for (const filePath of promptFiles) {
        const fileName = path.basename(filePath, '.txt');
        const content = await FileSystemTools.readFile(filePath);
        this.prompts[fileName] = content;
      }
      
      return this.prompts;
    } catch (error) {
      throw new Error(`Failed to load prompts: ${error.message}`);
    }
  }

  getPrompt(type) {
    return this.prompts[type] || null;
  }

  async generateTaskList(userInput) {
    await this.loadPrompts();
    
    const generatePrompt = this.getPrompt('generate');
    if (!generatePrompt) {
      throw new Error('Generate prompt not found');
    }

    // For now, return a basic structure - this will be enhanced in the next step
    return {
      title: "User Request Processing",
      tasks: [
        {
          id: "1",
          content: `Process user request: ${userInput}`,
          status: "pending",
          priority: "high"
        }
      ]
    };
  }

  async createTodoList(tasks) {
    return tasks.map((task, index) => ({
      id: task.id || String(index + 1),
      content: task.content || task.description || 'Task',
      status: task.status || 'pending',
      priority: task.priority || 'medium'
    }));
  }
}

module.exports = TaskListManager;