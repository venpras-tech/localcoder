/**
 * Execution Engine for Plan-Act Framework
 * 
 * Handles task execution, orchestration, and coordination
 */

const EventEmitter = require('events');
const chalk = require('chalk');
const { TaskState, TaskPriority, TaskType } = require('./task-planning');

/**
 * Executor class - manages task execution
 */
class Executor extends EventEmitter {
  constructor(options = {}) {
    super();
    this.maxConcurrentTasks = options.maxConcurrentTasks || 3;
    this.executionHistory = [];
    this.activeExecutions = new Map();
    this.executionStrategies = new Map();
    this.resourceManager = options.resourceManager || null;
    this.monitoring = options.monitoring !== false;
    this.adaptation = options.adaptation !== false;
    
    // Register default execution strategies
    this.registerDefaultStrategies();
  }

  /**
   * Execute a plan
   */
  async executePlan(plan, context = {}) {
    this.emit('plan:started', { plan, context });
    
    try {
      plan.state = TaskState.EXECUTING;
      let executionResult = await this.executeTasks(plan, context);
      
      plan.state = executionResult.success ? TaskState.COMPLETED : TaskState.FAILED;
      plan.completedAt = new Date();
      
      this.emit('plan:completed', { plan, result: executionResult });
      return executionResult;
      
    } catch (error) {
      plan.state = TaskState.FAILED;
      plan.error = error.message;
      this.emit('plan:failed', { plan, error });
      throw error;
    }
  }

  /**
   * Execute tasks in a plan
   */
  async executeTasks(plan, context) {
    const results = [];
    let completedTasks = 0;
    const totalTasks = plan.tasks.size;

    while (completedTasks < totalTasks) {
      // Get tasks ready for execution
      const readyTasks = plan.getReadyTasks();
      
      if (readyTasks.length === 0) {
        // Check if any tasks are still executing
        const executingTasks = plan.getTasksByState(TaskState.EXECUTING);
        if (executingTasks.length === 0) {
          break; // No more tasks can be executed
        }
        await this.sleep(100); // Wait for executing tasks
        continue;
      }

      // Limit concurrent execution
      const tasksToExecute = readyTasks.slice(0, this.maxConcurrentTasks - this.activeExecutions.size);
      
      // Execute tasks concurrently
      const taskPromises = tasksToExecute.map(task => 
        this.executeTask(task, plan, context)
      );
      
      const taskResults = await Promise.allSettled(taskPromises);
      completedTasks += taskResults.filter(r => r.status === 'fulfilled').length;
      
      // Process results
      taskResults.forEach((result, index) => {
        const task = tasksToExecute[index];
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          console.error(chalk.red(`Task ${task.id} failed:`, result.reason));
          task.state = TaskState.FAILED;
          task.error = result.reason.message;
        }
      });
      
      // Update plan state
      plan.updateState();
      
      // Check if we need to adapt
      if (this.adaptation) {
        await this.adaptExecution(plan, context);
      }
    }

    return this.createExecutionResult(plan, results);
  }

  /**
   * Execute a single task
   */
  async executeTask(task, plan, context) {
    const executionId = this.generateExecutionId();
    const execution = {
      id: executionId,
      task,
      plan,
      context,
      startTime: Date.now(),
      endTime: null,
      result: null,
      error: null
    };

    this.activeExecutions.set(executionId, execution);
    this.emit('task:started', { task, execution });

    try {
      task.state = TaskState.EXECUTING;
      task.startedAt = new Date();

      // Get execution strategy
      const strategy = this.getExecutionStrategy(task);
      
      // Execute with strategy
      const result = await strategy.execute(task, {
        ...context,
        execution,
        plan
      });

      // Update task
      task.result = result;
      task.state = TaskState.COMPLETED;
      task.completedAt = new Date();
      task.updateProgress(100, 'Task completed successfully');

      // Complete execution
      execution.result = result;
      execution.endTime = Date.now();
      this.activeExecutions.delete(executionId);
      
      this.emit('task:completed', { task, execution, result });
      this.executionHistory.push(execution);

      // Update dependent tasks
      this.updateDependentTasks(task, plan);

      return result;

    } catch (error) {
      // Handle task failure
      task.error = error.message;
      task.state = TaskState.FAILED;
      task.completedAt = new Date();
      
      execution.error = error;
      execution.endTime = Date.now();
      this.activeExecutions.delete(executionId);
      
      this.emit('task:failed', { task, execution, error });
      this.executionHistory.push(execution);

      // Check if we should retry
      if (task.retryCount < task.maxRetries) {
        task.retryCount++;
        task.state = TaskState.READY;
        console.log(chalk.yellow(`Retrying task ${task.id} (attempt ${task.retryCount}/${task.maxRetries})`));
        return this.executeTask(task, plan, context);
      }

      throw error;
    }
  }

  /**
   * Get execution strategy for a task
   */
  getExecutionStrategy(task) {
    const strategyName = task.metadata.executionStrategy || 'default';
    return this.executionStrategies.get(strategyName) || this.executionStrategies.get('default');
  }

  /**
   * Register execution strategy
   */
  registerStrategy(name, strategy) {
    this.executionStrategies.set(name, strategy);
  }

  /**
   * Register default execution strategies
   */
  registerDefaultStrategies() {
    // Default strategy for general tasks
    this.registerStrategy('default', {
      async execute(task, context) {
        console.log(chalk.blue(`Executing task: ${task.description}`));
        
        // Simulate task execution
        await this.sleep(Math.random() * 1000 + 500);
        
        return {
          success: true,
          message: `Task ${task.id} completed`,
          data: task.context,
          executionTime: Date.now() - context.execution.startTime
        };
      }
    });

    // Sequential strategy for ordered tasks
    this.registerStrategy('sequential', {
      async execute(task, context) {
        console.log(chalk.cyan(`Executing sequential task: ${task.description}`));
        
        if (task.subtasks.length > 0) {
          const results = [];
          for (const subtask of task.subtasks) {
            // Execute subtasks in order
            const strategy = context.executor.getExecutionStrategy(subtask);
            const result = await strategy.execute(subtask, context);
            results.push(result);
          }
          
          return {
            success: true,
            message: `Sequential task ${task.id} completed with ${results.length} subtasks`,
            subtaskResults: results
          };
        }
        
        // Fallback to default execution
        return this.executionStrategies.get('default').execute(task, context);
      }
    });

    // Parallel strategy for concurrent tasks
    this.registerStrategy('parallel', {
      async execute(task, context) {
        console.log(chalk.magenta(`Executing parallel task: ${task.description}`));
        
        if (task.subtasks.length > 0) {
          const subtaskPromises = task.subtasks.map(async subtask => {
            const strategy = context.executor.getExecutionStrategy(subtask);
            return await strategy.execute(subtask, context);
          });
          
          const results = await Promise.allSettled(subtaskPromises);
          const successful = results.filter(r => r.status === 'fulfilled');
          const failed = results.filter(r => r.status === 'rejected');
          
          return {
            success: failed.length === 0,
            message: `Parallel task ${task.id} completed: ${successful.length} successful, ${failed.length} failed`,
            results: successful.map(r => r.value),
            errors: failed.map(r => r.reason)
          };
        }
        
        // Fallback to default execution
        return this.executionStrategies.get('default').execute(task, context);
      }
    });

    // Conditional strategy for tasks with conditions
    this.registerStrategy('conditional', {
      async execute(task, context) {
        console.log(chalk.yellow(`Evaluating conditional task: ${task.description}`));
        
        const condition = task.metadata.condition;
        let shouldExecute = true;
        
        if (condition) {
          shouldExecute = await this.evaluateCondition(condition, context);
        }
        
        if (shouldExecute) {
          return this.executionStrategies.get('default').execute(task, context);
        } else {
          console.log(chalk.gray(`Condition not met, skipping task ${task.id}`));
          task.state = TaskState.COMPLETED;
          return {
            success: true,
            message: `Task ${task.id} skipped - condition not met`,
            skipped: true
          };
        }
      }
    });
  }

  /**
   * Evaluate conditional expressions
   */
  async evaluateCondition(condition, context) {
    // Simple condition evaluation - can be extended
    if (typeof condition === 'function') {
      return await condition(context);
    }
    
    if (typeof condition === 'string') {
      // Parse simple conditions like "context.success === true"
      try {
        const func = new Function('context', `return ${condition}`);
        return func(context);
      } catch (error) {
        console.warn(`Failed to evaluate condition: ${condition}`, error);
        return true;
      }
    }
    
    return condition;
  }

  /**
   * Update dependent tasks when a task completes
   */
  updateDependentTasks(completedTask, plan) {
    for (const task of plan.tasks.values()) {
      if (task.dependencies.includes(completedTask.id)) {
        // Remove completed task from dependencies
        task.dependencies = task.dependencies.filter(id => id !== completedTask.id);
        
        // If all dependencies are met, mark as ready
        if (task.dependencies.length === 0) {
          task.state = TaskState.READY;
          this.emit('task:ready', { task });
        }
      }
    }
  }

  /**
   * Adapt execution based on current state
   */
  async adaptExecution(plan, context) {
    // This would implement adaptation logic
    // For now, just monitor and potentially re-plan
    const failedTasks = plan.getTasksByState(TaskState.FAILED);
    
    if (failedTasks.length > 0) {
      console.log(chalk.yellow(`Detected ${failedTasks.length} failed tasks, considering adaptation...`));
      
      // Simple adaptation: try to create recovery tasks
      for (const failedTask of failedTasks) {
        if (failedTask.retryCount >= failedTask.maxRetries) {
          // Create recovery task if applicable
          await this.createRecoveryTask(failedTask, plan, context);
        }
      }
    }
  }

  /**
   * Create recovery task for failed task
   */
  async createRecoveryTask(failedTask, plan, context) {
    console.log(chalk.blue(`Creating recovery task for ${failedTask.id}`));
    
    const recoveryTask = new Task(
      `recovery_${failedTask.id}`,
      `Recovery for failed task: ${failedTask.description}`,
      {
        priority: TaskPriority.HIGH,
        metadata: {
          originalTask: failedTask.id,
          recovery: true
        }
      }
    );
    
    plan.addTask(recoveryTask);
    this.emit('task:created', { task: recoveryTask, reason: 'recovery' });
  }

  /**
   * Create execution result summary
   */
  createExecutionResult(plan, results) {
    const tasks = Array.from(plan.tasks.values());
    const successful = tasks.filter(t => t.state === TaskState.COMPLETED);
    const failed = tasks.filter(t => t.state === TaskState.FAILED);
    
    return {
      success: failed.length === 0,
      plan: {
        id: plan.id,
        goal: plan.goal,
        totalTasks: tasks.length,
        successfulTasks: successful.length,
        failedTasks: failed.length,
        executionTime: Date.now() - plan.createdAt.getTime()
      },
      tasks: tasks.map(t => t.getSummary()),
      results
    };
  }

  /**
   * Generate execution ID
   */
  generateExecutionId() {
    return `exec_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  }

  /**
   * Utility sleep function
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get execution statistics
   */
  getStatistics() {
    return {
      totalExecutions: this.executionHistory.length,
      activeExecutions: this.activeExecutions.size,
      averageExecutionTime: this.calculateAverageExecutionTime(),
      successRate: this.calculateSuccessRate(),
      registeredStrategies: Array.from(this.executionStrategies.keys())
    };
  }

  calculateAverageExecutionTime() {
    if (this.executionHistory.length === 0) return 0;
    
    const totalTime = this.executionHistory
      .filter(e => e.endTime)
      .reduce((sum, e) => sum + (e.endTime - e.startTime), 0);
    
    return totalTime / this.executionHistory.length;
  }

  calculateSuccessRate() {
    if (this.executionHistory.length === 0) return 0;
    
    const successful = this.executionHistory.filter(e => e.result && e.result.success).length;
    return (successful / this.executionHistory.length) * 100;
  }
}

/**
 * Task Scheduler - manages task queuing and prioritization
 */
class TaskScheduler {
  constructor(options = {}) {
    this.queues = {
      [TaskPriority.CRITICAL]: [],
      [TaskPriority.HIGH]: [],
      [TaskPriority.MEDIUM]: [],
      [TaskPriority.LOW]: []
    };
    this.maxQueueSize = options.maxQueueSize || 100;
  }

  /**
   * Add task to appropriate queue
   */
  enqueue(task) {
    const queue = this.queues[task.priority];
    
    if (queue.length >= this.maxQueueSize) {
      throw new Error(`Queue for priority ${task.priority} is full`);
    }
    
    queue.push(task);
    this.sortQueue(queue);
  }

  /**
   * Get next task to execute
   */
  dequeue() {
    // Check queues in priority order
    for (const priority of [TaskPriority.CRITICAL, TaskPriority.HIGH, TaskPriority.MEDIUM, TaskPriority.LOW]) {
      const queue = this.queues[priority];
      if (queue.length > 0) {
        return queue.shift();
      }
    }
    
    return null;
  }

  /**
   * Sort queue based on task properties
   */
  sortQueue(queue) {
    queue.sort((a, b) => {
      // Sort by priority, then by creation time
      const priorityOrder = { [TaskPriority.CRITICAL]: 0, [TaskPriority.HIGH]: 1, [TaskPriority.MEDIUM]: 2, [TaskPriority.LOW]: 3 };
      
      if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
        return priorityOrder[a.priority] - priorityOrder[b.priority];
      }
      
      return a.createdAt - b.createdAt;
    });
  }

  /**
   * Get queue statistics
   */
  getStatistics() {
    const stats = {};
    
    for (const [priority, queue] of Object.entries(this.queues)) {
      stats[priority] = {
        length: queue.length,
        oldestTask: queue.length > 0 ? queue[0].createdAt : null,
        newestTask: queue.length > 0 ? queue[queue.length - 1].createdAt : null
      };
    }
    
    return stats;
  }

  /**
   * Clear all queues
   */
  clear() {
    for (const queue of Object.values(this.queues)) {
      queue.length = 0;
    }
  }
}

module.exports = {
  Executor,
  TaskScheduler
};