/**
 * Plan-Act Agent - Main agent class that integrates the Plan-Act framework
 * 
 * Provides a complete agentic solution for task planning, execution, monitoring, and adaptation
 */

const chalk = require('chalk');
const EventEmitter = require('events');
const { Task, Plan, Planner, TaskState, TaskPriority, TaskType } = require('./task-planning');
const { Executor, TaskScheduler } = require('./task-execution');
const { PerformanceMonitor, AdaptiveStrategyEngine, ResourceMonitor } = require('./monitoring-adaptation');

/**
 * Plan-Act Agent class
 */
class PlanActAgent extends EventEmitter {
  constructor(options = {}) {
    super();
    
    // Core configuration
    this.name = options.name || 'PlanActAgent';
    this.version = '1.0.0';
    this.capabilities = options.capabilities || ['planning', 'execution', 'monitoring', 'adaptation'];
    
    // Core components
    this.planner = new Planner(options.planning || {});
    this.executor = new Executor(options.execution || {});
    this.scheduler = new TaskScheduler(options.scheduling || {});
    this.monitor = new PerformanceMonitor(options.monitoring || {});
    this.adaptiveEngine = new AdaptiveStrategyEngine(options.adaptation || {});
    this.resourceMonitor = new ResourceMonitor(options.resources || {});
    
    // Agent state
    this.isInitialized = false;
    this.isRunning = false;
    this.currentPlan = null;
    this.executionHistory = [];
    this.agentMetrics = {
      goalsCompleted: 0,
      totalTasks: 0,
      averageGoalCompletionTime: 0,
      adaptabilityScore: 0
    };
    
    // Configuration
    this.config = {
      autoAdaptation: options.autoAdaptation !== false,
      detailedLogging: options.detailedLogging !== false,
      persistHistory: options.persistHistory || false,
      maxConcurrentGoals: options.maxConcurrentGoals || 1,
      ...options.config
    };
    
    // Setup event handlers
    this.setupEventHandlers();
  }

  /**
   * Initialize the agent
   */
  async initialize() {
    if (this.isInitialized) {
      console.log(chalk.yellow('⚠️  Agent is already initialized'));
      return;
    }

    console.log(chalk.blue(`🚀 Initializing ${this.name} v${this.version}...`));
    
    try {
      // Start monitoring systems
      this.monitor.startMonitoring();
      this.resourceMonitor.start();
      
    // Setup adaptation if enabled
    if (this.config.autoAdaptation && this.adaptiveEngine) {
      this.setupAdaptation();
    }
      
      this.isInitialized = true;
      this.emit('agent:initialized', { agent: this });
      
      console.log(chalk.green(`✅ ${this.name} initialized successfully`));
      console.log(chalk.gray(`   Capabilities: ${this.capabilities.join(', ')}`));
      
    } catch (error) {
      console.error(chalk.red(`❌ Failed to initialize ${this.name}:`), error);
      throw error;
    }
  }

  /**
   * Execute a goal using the Plan-Act cycle
   */
  async executeGoal(goal, options = {}) {
    if (!this.isInitialized) {
      throw new Error('Agent must be initialized before executing goals');
    }

    console.log(chalk.cyan(`🎯 Executing goal: ${goal}`));
    
    const startTime = Date.now();
    let plan = null;
    let result = null;
    
    try {
      // Phase 1: Plan
      console.log(chalk.blue('📋 Planning phase...'));
      plan = await this.createPlan(goal, options);
      this.currentPlan = plan;
      
      this.emit('goal:planned', { goal, plan });
      
      // Phase 2: Execute
      console.log(chalk.green('⚡ Execution phase...'));
      result = await this.executePlan(plan, options);
      
      // Phase 3: Evaluate
      console.log(chalk.magenta('🔍 Evaluation phase...'));
      const evaluation = await this.evaluateResult(goal, plan, result);
      
      // Update metrics
      this.updateAgentMetrics(goal, plan, result, startTime);
      
      this.emit('goal:completed', { goal, plan, result, evaluation });
      
      console.log(chalk.green(`✅ Goal completed successfully in ${Date.now() - startTime}ms`));
      
      return {
        success: true,
        goal,
        plan: plan.getSummary(),
        result,
        evaluation,
        executionTime: Date.now() - startTime
      };
      
    } catch (error) {
      console.error(chalk.red(`❌ Goal execution failed:`, error.message));
      
      this.emit('goal:failed', { goal, plan, error });
      
      return {
        success: false,
        goal,
        plan: plan ? plan.getSummary() : null,
        error: error.message,
        executionTime: Date.now() - startTime
      };
    } finally {
      this.currentPlan = null;
    }
  }

  /**
   * Create a plan for a goal
   */
  async createPlan(goal, options = {}) {
    const context = {
      ...options.context,
      agent: this,
      capabilities: this.capabilities,
      resources: this.resourceMonitor.getResources()
    };
    
    const plan = await this.planner.createPlan(goal, context);
    
        // Add monitoring
        if (this.monitor && this.monitor.recordPlanEvent) {
          this.monitor.recordPlanEvent(plan, 'created', { goal, options });
        }
    
    return plan;
  }

  /**
   * Execute a plan
   */
  async executePlan(plan, options = {}) {
    const context = {
      ...options.context,
      agent: this,
      executor: this.executor,
      monitor: this.monitor,
      adaptiveEngine: this.adaptiveEngine
    };
    
    // Setup execution event handlers
    this.setupPlanExecutionHandlers(plan);
    
    // Execute the plan
    const result = await this.executor.executePlan(plan, context);
    
    // Record plan completion
    if (this.monitor && this.monitor.recordPlanEvent) {
      this.monitor.recordPlanEvent(plan, result.success ? 'completed' : 'failed', { result });
    }
    
    return result;
  }

  /**
   * Evaluate execution result
   */
  async evaluateResult(goal, plan, result) {
    const evaluation = {
      goalAchieved: result.success,
      tasksCompleted: result.plan.successfulTasks,
      tasksFailed: result.plan.failedTasks,
      totalExecutionTime: result.plan.executionTime,
      adaptationsApplied: this.adaptiveEngine.getActiveAdaptations().length,
      quality: this.calculateQuality(result),
      efficiency: this.calculateEfficiency(plan, result),
      recommendations: []
    };
    
    // Generate recommendations
    evaluation.recommendations = this.generateRecommendations(evaluation);
    
    return evaluation;
  }

  /**
   * Calculate quality score
   */
  calculateQuality(result) {
    const successRate = result.plan.totalTasks > 0 ? 
      (result.plan.successfulTasks / result.plan.totalTasks) * 100 : 0;
    
    const adaptations = this.adaptiveEngine.getActiveAdaptations().length;
    const adaptationPenalty = Math.min(adaptations * 5, 20); // Max 20% penalty
    
    return Math.max(0, successRate - adaptationPenalty);
  }

  /**
   * Calculate efficiency score
   */
  calculateEfficiency(plan, result) {
    const expectedTime = plan.tasks.size * 2000; // 2 seconds per task
    const actualTime = result.plan.executionTime;
    
    return Math.min(100, (expectedTime / actualTime) * 100);
  }

  /**
   * Generate recommendations
   */
  generateRecommendations(evaluation) {
    const recommendations = [];
    
    if (evaluation.quality < 80) {
      recommendations.push({
        type: 'quality',
        message: 'Consider reviewing task definitions and dependencies',
        priority: 'medium'
      });
    }
    
    if (evaluation.efficiency < 70) {
      recommendations.push({
        type: 'efficiency',
        message: 'Execution was inefficient, consider parallelization or optimization',
        priority: 'high'
      });
    }
    
    if (evaluation.adaptationsApplied > 3) {
      recommendations.push({
        type: 'adaptation',
        message: 'Many adaptations were applied, consider reviewing initial planning',
        priority: 'medium'
      });
    }
    
    return recommendations;
  }

  /**
   * Setup event handlers
   */
  setupEventHandlers() {
    // Task events
    this.executor.on('task:started', (data) => {
      if (this.monitor && this.monitor.recordTaskStart) {
        this.monitor.recordTaskStart(data.task, data.execution);
      }
      if (this.config.detailedLogging) {
        console.log(chalk.blue(`📝 Task started: ${data.task.description}`));
      }
    });
    
    this.executor.on('task:completed', (data) => {
      if (this.monitor && this.monitor.recordTaskComplete) {
        this.monitor.recordTaskComplete(data.task, data.result, data.execution);
      }
      if (this.config.detailedLogging) {
        console.log(chalk.green(`✅ Task completed: ${data.task.description}`));
      }
    });
    
    this.executor.on('task:failed', (data) => {
      if (this.monitor && this.monitor.recordTaskComplete) {
        this.monitor.recordTaskComplete(data.task, null, data.execution);
      }
      if (this.config.detailedLogging) {
        console.log(chalk.red(`❌ Task failed: ${data.task.description} - ${data.error.message}`));
      }
    });
    
    // Plan events
    this.executor.on('plan:started', (data) => {
      if (this.monitor && this.monitor.recordPlanEvent) {
        this.monitor.recordPlanEvent(data.plan, 'started');
      }
    });
    
    this.executor.on('plan:completed', (data) => {
      if (this.monitor && this.monitor.recordPlanEvent) {
        this.monitor.recordPlanEvent(data.plan, 'completed', data.result);
      }
    });
    
    // Monitoring events
    this.monitor.on('alert', (alert) => {
      if (this.config.autoAdaptation) {
        this.handleAlert(alert);
      }
    });
    
    // Adaptation events
    this.adaptiveEngine.on('adaptation:applied', (adaptation) => {
      console.log(chalk.magenta(`🔄 Adaptation applied: ${adaptation.strategy} - ${adaptation.action}`));
    });
  }

  /**
   * Setup plan execution handlers
   */
  setupPlanExecutionHandlers(plan) {
    // Add adaptation context
    const originalExecute = this.executor.executeTask.bind(this.executor);
    this.executor.executeTask = async (task, plan, context) => {
      // Add adaptation to context
      context.adaptiveEngine = this.adaptiveEngine;
      context.metricsCollector = this.monitor.metricsCollector;
      
      // Check for adaptations before execution
      if (this.config.autoAdaptation) {
        await this.adaptiveEngine.adaptToConditions({
          plan,
          executor: this.executor,
          metricsCollector: this.monitor.metricsCollector
        });
      }
      
      return originalExecute(task, plan, context);
    };
  }

  /**
   * Setup automatic adaptation
   */
  setupAdaptation() {
    this.monitor.on('monitoring:tick', (metrics) => {
      this.adaptiveEngine.adaptToConditions({
        plan: this.currentPlan,
        executor: this.executor,
        metricsCollector: this.monitor.metricsCollector
      });
    });
  }

  /**
   * Handle monitoring alerts
   */
  async handleAlert(alert) {
    console.log(chalk.yellow(`🚨 Handling alert: ${alert.type}`));
    
    // Implement alert-specific handling logic
    switch (alert.type) {
      case 'low_success_rate':
        // Reduce concurrency, increase retries
        this.executor.maxConcurrentTasks = Math.max(1, this.executor.maxConcurrentTasks - 1);
        break;
        
      case 'high_execution_time':
        // Increase parallelism if resources allow
        if (!this.resourceMonitor.isConstrained()) {
          this.executor.maxConcurrentTasks = Math.min(5, this.executor.maxConcurrentTasks + 1);
        }
        break;
        
      case 'high_failure_rate':
        // Apply conservative strategy
        this.executor.maxConcurrentTasks = 1;
        break;
    }
  }

  /**
   * Update agent metrics
   */
  updateAgentMetrics(goal, plan, result, startTime) {
    this.agentMetrics.goalsCompleted++;
    this.agentMetrics.totalTasks += plan.tasks.size;
    
    const executionTime = Date.now() - startTime;
    if (this.executionHistory.length > 0) {
      const totalTime = this.executionHistory.reduce((sum, h) => sum + h.executionTime, 0);
      this.agentMetrics.averageGoalCompletionTime = (totalTime + executionTime) / (this.executionHistory.length + 1);
    } else {
      this.agentMetrics.averageGoalCompletionTime = executionTime;
    }
    
    this.executionHistory.push({
      goal,
      plan: plan.getSummary(),
      result,
      executionTime,
      timestamp: new Date()
    });
    
    // Update adaptability score
    const adaptations = this.adaptiveEngine.getAdaptationHistory();
    const successRate = result.success ? 100 : 0;
    this.agentMetrics.adaptabilityScore = Math.min(100, (adaptations.length * 10) + successRate);
  }

  /**
   * Get agent status
   */
  getStatus() {
    return {
      name: this.name,
      version: this.version,
      initialized: this.isInitialized,
      running: this.isRunning,
      currentGoal: this.currentPlan ? this.currentPlan.goal : null,
      metrics: this.agentMetrics,
      capabilities: this.capabilities,
      monitoring: {
        active: this.monitor.isMonitoring,
        alerts: this.monitor.alerts.slice(-5),
        performance: this.monitor.getReport()
      },
      adaptation: {
        enabled: this.config.autoAdaptation,
        activeAdaptations: this.adaptiveEngine.getActiveAdaptations(),
        history: this.adaptiveEngine.getAdaptationHistory(5)
      },
      resources: this.resourceMonitor.getResources()
    };
  }

  /**
   * Get execution history
   */
  getExecutionHistory(limit = 10) {
    return this.executionHistory.slice(-limit);
  }

  /**
   * Configure agent
   */
  configure(newConfig) {
    this.config = { ...this.config, ...newConfig };
    
    // Update component configurations if needed
    if (newConfig.monitoring) {
      this.monitor.updateThresholds(newConfig.monitoring.thresholds || {});
    }
    
    this.emit('agent:configured', { config: this.config });
  }

  /**
   * Shutdown the agent
   */
  async shutdown() {
    console.log(chalk.yellow('🛑 Shutting down Plan-Act agent...'));
    
    try {
      // Stop monitoring
      this.monitor.stopMonitoring();
      this.resourceMonitor.stop();
      
      // Clear event handlers
      this.removeAllListeners();
      
      this.isInitialized = false;
      this.isRunning = false;
      
      console.log(chalk.green('✅ Agent shutdown complete'));
      
    } catch (error) {
      console.error(chalk.red('❌ Error during shutdown:'), error);
    }
  }

  /**
   * Reset agent state
   */
  reset() {
    this.currentPlan = null;
    this.executionHistory = [];
    this.agentMetrics = {
      goalsCompleted: 0,
      totalTasks: 0,
      averageGoalCompletionTime: 0,
      adaptabilityScore: 0
    };
    
    this.monitor.metricsCollector.clear();
    this.adaptiveEngine.clearHistory();
    this.scheduler.clear();
    
    console.log(chalk.blue('🔄 Agent state reset'));
  }
}

/**
 * Agent Builder for easy configuration
 */
class PlanActAgentBuilder {
  constructor() {
    this.options = {
      planning: {},
      execution: {},
      scheduling: {},
      monitoring: {},
      adaptation: {},
      resources: {},
      config: {}
    };
  }

  withPlanning(options) {
    this.options.planning = { ...this.options.planning, ...options };
    return this;
  }

  withExecution(options) {
    this.options.execution = { ...this.options.execution, ...options };
    return this;
  }

  withMonitoring(options) {
    this.options.monitoring = { ...this.options.monitoring, ...options };
    return this;
  }

  withAdaptation(options) {
    this.options.adaptation = { ...this.options.adaptation, ...options };
    return this;
  }

  withAutoAdaptation(enabled = true) {
    this.options.config.autoAdaptation = enabled;
    return this;
  }

  withDetailedLogging(enabled = true) {
    this.options.config.detailedLogging = enabled;
    return this;
  }

  withName(name) {
    this.options.name = name;
    return this;
  }

  build() {
    return new PlanActAgent(this.options);
  }
}

module.exports = {
  PlanActAgent,
  PlanActAgentBuilder,
  // Export core classes for direct use
  Task,
  Plan,
  Planner,
  Executor,
  TaskScheduler,
  PerformanceMonitor,
  AdaptiveStrategyEngine,
  ResourceMonitor,
  TaskState,
  TaskPriority,
  TaskType
};