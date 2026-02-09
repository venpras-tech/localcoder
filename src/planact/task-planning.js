/**
 * Plan-Act Framework for Agentic Task Execution
 * 
 * This framework implements a structured approach to AI agent task execution
 * following the Plan-Act-Observe-Adapt cycle.
 */

const chalk = require('chalk');
const EventEmitter = require('events');

/**
 * Task states in the Plan-Act cycle
 */
const TaskState = {
  PLANNING: 'planning',
  READY: 'ready',
  EXECUTING: 'executing',
  MONITORING: 'monitoring',
  COMPLETED: 'completed',
  FAILED: 'failed',
  PAUSED: 'paused',
  ADAPTING: 'adapting'
};

/**
 * Priority levels for tasks
 */
const TaskPriority = {
  CRITICAL: 'critical',
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low'
};

/**
 * Task types for categorization
 */
const TaskType = {
  SINGLE: 'single',           // Single action task
  SEQUENTIAL: 'sequential',   // Tasks that must be executed in order
  PARALLEL: 'parallel',       // Tasks that can be executed concurrently
  CONDITIONAL: 'conditional', // Tasks with conditions
  RECURRING: 'recurring'      // Tasks that repeat
};

/**
 * Base Task class
 */
class Task {
  constructor(id, description, options = {}) {
    this.id = id;
    this.description = description;
    this.state = TaskState.PLANNING;
    this.priority = options.priority || TaskPriority.MEDIUM;
    this.type = options.type || TaskType.SINGLE;
    this.dependencies = options.dependencies || [];
    this.prerequisites = options.prerequisites || [];
    this.subtasks = [];
    this.parentTask = null;
    this.createdAt = new Date();
    this.startedAt = null;
    this.completedAt = null;
    this.result = null;
    this.error = null;
    this.metadata = options.metadata || {};
    this.progress = 0;
    this.maxRetries = options.maxRetries || 3;
    this.retryCount = 0;
    this.timeout = options.timeout || 300000; // 5 minutes default
    this.context = options.context || {};
  }

  /**
   * Add a subtask to this task
   */
  addSubtask(task) {
    task.parentTask = this;
    this.subtasks.push(task);
    return this;
  }

  /**
   * Add a dependency to this task
   */
  addDependency(taskId) {
    if (!this.dependencies.includes(taskId)) {
      this.dependencies.push(taskId);
    }
    return this;
  }

  /**
   * Update task progress
   */
  updateProgress(progress, message = '') {
    this.progress = Math.max(0, Math.min(100, progress));
    this.lastUpdate = new Date();
    if (message) {
      this.lastMessage = message;
    }
    return this;
  }

  /**
   * Check if task can be executed
   */
  canExecute() {
    return this.state === TaskState.READY && this.dependencies.length === 0;
  }

  /**
   * Get task summary
   */
  getSummary() {
    return {
      id: this.id,
      description: this.description,
      state: this.state,
      priority: this.priority,
      type: this.type,
      progress: this.progress,
      dependencies: this.dependencies.length,
      subtasks: this.subtasks.length,
      created: this.createdAt,
      started: this.startedAt,
      completed: this.completedAt,
      duration: this.completedAt && this.startedAt ? 
        this.completedAt - this.startedAt : null
    };
  }

  /**
   * Serialize task for storage/transmission
   */
  serialize() {
    return {
      id: this.id,
      description: this.description,
      state: this.state,
      priority: this.priority,
      type: this.type,
      dependencies: this.dependencies,
      prerequisites: this.prerequisites,
      subtasks: this.subtasks.map(t => t.serialize()),
      progress: this.progress,
      result: this.result,
      error: this.error,
      metadata: this.metadata,
      createdAt: this.createdAt,
      startedAt: this.startedAt,
      completedAt: this.completedAt
    };
  }
}

/**
 * Plan class - represents a complete execution plan
 */
class Plan {
  constructor(goal, options = {}) {
    this.id = this.generateId();
    this.goal = goal;
    this.tasks = new Map();
    this.rootTasks = [];
    this.createdAt = new Date();
    this.state = TaskState.PLANNING;
    this.metadata = options.metadata || {};
    this.context = options.context || {};
    this.strategies = options.strategies || [];
    this.constraints = options.constraints || {};
    this.successCriteria = options.successCriteria || [];
  }

  generateId() {
    return `plan_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Add a task to the plan
   */
  addTask(task) {
    this.tasks.set(task.id, task);
    if (task.parentTask === null) {
      this.rootTasks.push(task.id);
    }
    return this;
  }

  /**
   * Get task by ID
   */
  getTask(taskId) {
    return this.tasks.get(taskId);
  }

  /**
   * Get all root tasks
   */
  getRootTasks() {
    return this.rootTasks.map(id => this.tasks.get(id));
  }

  /**
   * Get tasks by state
   */
  getTasksByState(state) {
    return Array.from(this.tasks.values()).filter(task => task.state === state);
  }

  /**
   * Get tasks ready for execution
   */
  getReadyTasks() {
    return Array.from(this.tasks.values()).filter(task => task.canExecute());
  }

  /**
   * Update plan state based on task states
   */
  updateState() {
    const tasks = Array.from(this.tasks.values());
    const completedTasks = tasks.filter(t => t.state === TaskState.COMPLETED);
    const failedTasks = tasks.filter(t => t.state === TaskState.FAILED);
    const executingTasks = tasks.filter(t => t.state === TaskState.EXECUTING);

    if (tasks.length === 0) {
      this.state = TaskState.COMPLETED;
    } else if (executingTasks.length > 0) {
      this.state = TaskState.EXECUTING;
    } else if (failedTasks.length > 0 && completedTasks.length + failedTasks.length === tasks.length) {
      this.state = TaskState.FAILED;
    } else if (completedTasks.length === tasks.length) {
      this.state = TaskState.COMPLETED;
    } else {
      this.state = TaskState.READY;
    }
  }

  /**
   * Get plan summary
   */
  getSummary() {
    const tasks = Array.from(this.tasks.values());
    const states = {};
    Object.values(TaskState).forEach(state => {
      states[state] = tasks.filter(t => t.state === state).length;
    });

    return {
      id: this.id,
      goal: this.goal,
      state: this.state,
      totalTasks: tasks.length,
      completedTasks: states[TaskState.COMPLETED],
      failedTasks: states[TaskState.FAILED],
      executingTasks: states[TaskState.EXECUTING],
      readyTasks: states[TaskState.READY],
      progress: tasks.length > 0 ? (states[TaskState.COMPLETED] / tasks.length) * 100 : 0,
      createdAt: this.createdAt
    };
  }

  /**
   * Validate plan structure
   */
  validate() {
    const errors = [];

    // Check for circular dependencies
    const visited = new Set();
    const recursionStack = new Set();

    const checkCircular = (taskId) => {
      if (recursionStack.has(taskId)) {
        errors.push(`Circular dependency detected for task: ${taskId}`);
        return true;
      }
      if (visited.has(taskId)) return false;

      visited.add(taskId);
      recursionStack.add(taskId);

      const task = this.tasks.get(taskId);
      if (task) {
        for (const depId of task.dependencies) {
          if (checkCircular(depId)) return true;
        }
      }

      recursionStack.delete(taskId);
      return false;
    };

    for (const taskId of this.tasks.keys()) {
      if (!visited.has(taskId)) {
        checkCircular(taskId);
      }
    }

    // Check for missing dependencies
    for (const task of this.tasks.values()) {
      for (const depId of task.dependencies) {
        if (!this.tasks.has(depId)) {
          errors.push(`Task ${task.id} depends on missing task: ${depId}`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}

/**
 * Planner class - responsible for creating and refining plans
 */
class Planner {
  constructor(options = {}) {
    this.strategies = options.strategies || [];
    this.maxPlanningDepth = options.maxPlanningDepth || 5;
    this.contextWindow = options.contextWindow || 10000;
  }

  /**
   * Create a plan from a goal
   */
  async createPlan(goal, context = {}) {
    const plan = new Plan(goal, { context });
    
    // Analyze goal and decompose into tasks
    const analysis = await this.analyzeGoal(goal, context);
    const tasks = await this.decomposeGoal(analysis, plan);
    
    // Add tasks to plan
    tasks.forEach(task => plan.addTask(task));
    
    // Optimize plan structure
    await this.optimizePlan(plan);
    
    // Validate plan
    const validation = plan.validate();
    if (!validation.valid) {
      throw new Error(`Plan validation failed: ${validation.errors.join(', ')}`);
    }

    plan.state = TaskState.READY;
    return plan;
  }

  /**
   * Analyze the goal to understand requirements
   */
  async analyzeGoal(goal, context) {
    return {
      goal,
      complexity: this.assessComplexity(goal),
      domain: this.identifyDomain(goal),
      requirements: this.extractRequirements(goal),
      constraints: this.identifyConstraints(context),
      resources: this.identifyResources(goal),
      successCriteria: this.defineSuccessCriteria(goal)
    };
  }

  /**
   * Decompose goal into executable tasks
   */
  async decomposeGoal(analysis, plan) {
    const tasks = [];
    
    // Main task
    const mainTask = new Task(
      this.generateTaskId('main'),
      `Execute: ${analysis.goal}`,
      {
        priority: TaskPriority.HIGH,
        type: TaskType.SEQUENTIAL
      }
    );
    
    // Planning subtask
    const planningTask = new Task(
      this.generateTaskId('planning'),
      'Detailed planning and preparation',
      {
        priority: TaskPriority.HIGH
      }
    );
    
    // Execution subtask
    const executionTask = new Task(
      this.generateTaskId('execution'),
      'Execute the main objective',
      {
        priority: TaskPriority.HIGH,
        dependencies: [planningTask.id]
      }
    );
    
    // Validation subtask
    const validationTask = new Task(
      this.generateTaskId('validation'),
      'Validate results against success criteria',
      {
        priority: TaskPriority.MEDIUM,
        dependencies: [executionTask.id]
      }
    );
    
    mainTask.addSubtask(planningTask);
    mainTask.addSubtask(executionTask);
    mainTask.addSubtask(validationTask);
    
    tasks.push(mainTask, planningTask, executionTask, validationTask);
    
    return tasks;
  }

  /**
   * Optimize the plan for better execution
   */
  async optimizePlan(plan) {
    // This would implement optimization strategies
    // such as parallelization, resource allocation, etc.
    return plan;
  }

  // Helper methods
  generateTaskId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
  }

  assessComplexity(goal) {
    // Simple complexity assessment based on goal characteristics
    const indicators = ['and', 'then', 'after', 'before', 'while', 'until', 'multiple', 'several'];
    const score = indicators.reduce((count, indicator) => {
      return count + (goal.toLowerCase().split(indicator).length - 1);
    }, 0);
    
    if (score >= 3) return 'high';
    if (score >= 1) return 'medium';
    return 'low';
  }

  identifyDomain(goal) {
    const domains = {
      'code': ['code', 'program', 'function', 'class', 'software', 'app'],
      'data': ['data', 'database', 'query', 'analysis', 'report'],
      'file': ['file', 'directory', 'document', 'read', 'write'],
      'system': ['system', 'process', 'service', 'configure', 'setup']
    };

    for (const [domain, keywords] of Object.entries(domains)) {
      if (keywords.some(keyword => goal.toLowerCase().includes(keyword))) {
        return domain;
      }
    }
    
    return 'general';
  }

  extractRequirements(goal) {
    // Extract explicit and implicit requirements from goal
    return {
      explicit: [],
      implicit: []
    };
  }

  identifyConstraints(context) {
    return context.constraints || {};
  }

  identifyResources(goal) {
    return {
      tools: [],
      data: [],
      time: null
    };
  }

  defineSuccessCriteria(goal) {
    return [
      'Goal is completed successfully',
      'No critical errors occurred',
      'Results meet expectations'
    ];
  }
}

module.exports = {
  Task,
  Plan,
  Planner,
  TaskState,
  TaskPriority,
  TaskType
};