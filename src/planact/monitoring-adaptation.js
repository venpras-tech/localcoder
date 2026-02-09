/**
 * Monitoring and Adaptation System for Plan-Act Framework
 * 
 * Provides real-time monitoring, performance tracking, and adaptive behaviors
 */

const EventEmitter = require('events');
const chalk = require('chalk');
const { TaskState, TaskPriority } = require('./task-planning');

/**
 * Metrics collector for task execution
 */
class MetricsCollector {
  constructor(options = {}) {
    this.metrics = {
      taskMetrics: new Map(),
      planMetrics: new Map(),
      systemMetrics: {
        totalTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        averageExecutionTime: 0,
        successRate: 0,
        resourceUtilization: 0
      },
      timeSeriesData: []
    };
    this.enabled = options.enabled !== false;
    this.maxHistorySize = options.maxHistorySize || 1000;
  }

  /**
   * Record task start
   */
  recordTaskStart(task, execution) {
    if (!this.enabled) return;
    
    const metric = {
      taskId: task.id,
      startTime: Date.now(),
      startTimestamp: new Date(),
      priority: task.priority,
      type: task.type,
      planId: execution.plan.id,
      dependencies: task.dependencies.length,
      subtasks: task.subtasks.length
    };
    
    this.metrics.taskMetrics.set(task.id, metric);
    this.updateSystemMetrics();
  }

  /**
   * Record task completion
   */
  recordTaskComplete(task, result, execution) {
    if (!this.enabled) return;
    
    const metric = this.metrics.taskMetrics.get(task.id);
    if (!metric) return;
    
    metric.endTime = Date.now();
    metric.endTimestamp = new Date();
    metric.duration = metric.endTime - metric.startTime;
    metric.success = task.state === TaskState.COMPLETED;
    metric.error = task.error;
    metric.result = result;
    metric.retries = task.retryCount;
    
    // Update time series data
    this.addTimeSeriesData({
      timestamp: metric.endTime,
      type: 'task_completion',
      taskId: task.id,
      success: metric.success,
      duration: metric.duration
    });
    
    this.updateSystemMetrics();
  }

  /**
   * Record plan events
   */
  recordPlanEvent(plan, eventType, data = {}) {
    if (!this.enabled) return;
    
    if (!this.metrics.planMetrics.has(plan.id)) {
      this.metrics.planMetrics.set(plan.id, {
        planId: plan.id,
        goal: plan.goal,
        startTime: Date.now(),
        events: []
      });
    }
    
    const planMetric = this.metrics.planMetrics.get(plan.id);
    planMetric.events.push({
      timestamp: Date.now(),
      type: eventType,
      data
    });
    
    if (eventType === 'completed' || eventType === 'failed') {
      planMetric.endTime = Date.now();
      planMetric.duration = planMetric.endTime - planMetric.startTime;
    }
    
    this.addTimeSeriesData({
      timestamp: Date.now(),
      type: 'plan_event',
      planId: plan.id,
      eventType,
      data
    });
  }

  /**
   * Add time series data point
   */
  addTimeSeriesData(data) {
    this.metrics.timeSeriesData.push(data);
    
    // Maintain max size
    if (this.metrics.timeSeriesData.length > this.maxHistorySize) {
      this.metrics.timeSeriesData.shift();
    }
  }

  /**
   * Update system-wide metrics
   */
  updateSystemMetrics() {
    const taskMetrics = Array.from(this.metrics.taskMetrics.values());
    const completedTasks = taskMetrics.filter(m => m.endTime);
    
    this.metrics.systemMetrics.totalTasks = taskMetrics.length;
    this.metrics.systemMetrics.completedTasks = completedTasks.length;
    this.metrics.systemMetrics.failedTasks = completedTasks.filter(m => !m.success).length;
    
    if (completedTasks.length > 0) {
      this.metrics.systemMetrics.averageExecutionTime = 
        completedTasks.reduce((sum, m) => sum + m.duration, 0) / completedTasks.length;
      this.metrics.systemMetrics.successRate = 
        (completedTasks.filter(m => m.success).length / completedTasks.length) * 100;
    }
  }

  /**
   * Get metrics summary
   */
  getSummary() {
    return {
      system: this.metrics.systemMetrics,
      tasks: this.metrics.taskMetrics.size,
      plans: this.metrics.planMetrics.size,
      dataPoints: this.metrics.timeSeriesData.length
    };
  }

  /**
   * Get task performance metrics
   */
  getTaskPerformance(taskId) {
    return this.metrics.taskMetrics.get(taskId);
  }

  /**
   * Get plan performance metrics
   */
  getPlanPerformance(planId) {
    return this.metrics.planMetrics.get(planId);
  }

  /**
   * Get time series data for a time range
   */
  getTimeSeriesData(startTime, endTime) {
    return this.metrics.timeSeriesData.filter(
      data => data.timestamp >= startTime && data.timestamp <= endTime
    );
  }

  /**
   * Clear all metrics
   */
  clear() {
    this.metrics.taskMetrics.clear();
    this.metrics.planMetrics.clear();
    this.metrics.timeSeriesData = [];
    this.metrics.systemMetrics = {
      totalTasks: 0,
      completedTasks: 0,
      failedTasks: 0,
      averageExecutionTime: 0,
      successRate: 0,
      resourceUtilization: 0
    };
  }
}

/**
 * Performance Monitor for real-time monitoring
 */
class PerformanceMonitor extends EventEmitter {
  constructor(options = {}) {
    super();
    this.metricsCollector = new MetricsCollector(options);
    this.alerts = [];
    this.thresholds = options.thresholds || {};
    this.monitoringInterval = options.interval || 5000;
    this.isMonitoring = false;
    this.monitorTimer = null;
    
    this.setupDefaultThresholds();
  }

  /**
   * Start monitoring
   */
  startMonitoring() {
    if (this.isMonitoring) return;
    
    this.isMonitoring = true;
    this.monitorTimer = setInterval(() => {
      this.      checkThresholds();
      const summary = this.metricsCollector.getSummary();
      this.emit('monitoring:tick', summary);
    }, this.monitoringInterval);
    
    console.log(chalk.green('📊 Performance monitoring started'));
  }

  /**
   * Stop monitoring
   */
  stopMonitoring() {
    if (!this.isMonitoring) return;
    
    this.isMonitoring = false;
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
    
    console.log(chalk.yellow('⏸️  Performance monitoring stopped'));
  }

  /**
   * Setup default thresholds
   */
  setupDefaultThresholds() {
    this.thresholds = {
      successRate: {
        min: 80,
        max: 100
      },
      averageExecutionTime: {
        max: 30000 // 30 seconds
      },
      failedTasks: {
        max: 5
      },
      resourceUtilization: {
        max: 90
      }
    };
  }

  /**
   * Check thresholds and emit alerts
   */
  checkThresholds() {
    const metrics = this.metricsCollector.metrics.systemMetrics;
    
    // Check success rate
    if (metrics.successRate < this.thresholds.successRate.min) {
      this.emitAlert('low_success_rate', `Success rate dropped to ${metrics.successRate.toFixed(1)}%`);
    }
    
    // Check average execution time
    if (metrics.averageExecutionTime > this.thresholds.averageExecutionTime.max) {
      this.emitAlert('high_execution_time', `Average execution time is ${metrics.averageExecutionTime}ms`);
    }
    
    // Check failed tasks
    if (metrics.failedTasks > this.thresholds.failedTasks.max) {
      this.emitAlert('high_failure_rate', `${metrics.failedTasks} tasks have failed`);
    }
  }

  /**
   * Emit alert
   */
  emitAlert(type, message) {
    const alert = {
      id: Date.now(),
      type,
      message,
      timestamp: new Date(),
      severity: this.getAlertSeverity(type)
    };
    
    this.alerts.push(alert);
    this.emit('alert', alert);
    
    console.log(chalk.red(`🚨 Alert: ${alert.severity.toUpperCase()} - ${message}`));
  }

  /**
   * Get alert severity
   */
  getAlertSeverity(type) {
    const severities = {
      low_success_rate: 'high',
      high_execution_time: 'medium',
      high_failure_rate: 'critical',
      resource_exhaustion: 'critical'
    };
    
    return severities[type] || 'medium';
  }

  /**
   * Record plan event (delegated to metrics collector)
   */
  recordPlanEvent(plan, eventType, data = {}) {
    return this.metricsCollector.recordPlanEvent(plan, eventType, data);
  }

  /**
   * Record task start (delegated to metrics collector)
   */
  recordTaskStart(task, execution) {
    return this.metricsCollector.recordTaskStart(task, execution);
  }

  /**
   * Record task complete (delegated to metrics collector)
   */
  recordTaskComplete(task, result, execution) {
    return this.metricsCollector.recordTaskComplete(task, result, execution);
  }

  /**
   * Get performance report
   */
  getReport() {
    const summary = this.metricsCollector.getSummary();
    const recentAlerts = this.alerts.slice(-10);
    
    return {
      timestamp: new Date(),
      summary,
      alerts: recentAlerts,
      thresholds: this.thresholds,
      isMonitoring: this.isMonitoring
    };
  }

  /**
   * Update thresholds
   */
  updateThresholds(newThresholds) {
    this.thresholds = { ...this.thresholds, ...newThresholds };
  }
}

/**
 * Adaptive Strategy Engine for dynamic behavior adaptation
 */
class AdaptiveStrategyEngine extends EventEmitter {
  constructor(options = {}) {
    super();
    this.strategies = new Map();
    this.activeAdaptations = new Map();
    this.adaptationHistory = [];
    this.learningEnabled = options.learning !== false;
    this.performanceWindow = options.performanceWindow || 60000; // 1 minute
    
    this.registerDefaultStrategies();
  }

  /**
   * Register adaptive strategy
   */
  registerStrategy(name, strategy) {
    this.strategies.set(name, strategy);
  }

  /**
   * Register default adaptive strategies
   */
  registerDefaultStrategies() {
    // Adapt to high failure rate
    this.registerStrategy('high_failure_rate', {
      condition: (metrics) => {
        const systemMetrics = metrics.system || metrics.systemMetrics;
        return (systemMetrics && systemMetrics.failedTasks > 3 && systemMetrics.successRate < 70) ||
               (metrics.systemMetrics && metrics.systemMetrics.failedTasks > 3 && metrics.systemMetrics.successRate < 70);
      },
      adapt: async (context) => {
        const { plan, executor } = context;
        
        console.log(chalk.yellow('🔄 Adapting to high failure rate...'));
        
        // Increase retry limits for failed tasks
        for (const task of plan.tasks.values()) {
          if (task.state === TaskState.FAILED && task.retryCount < task.maxRetries) {
            task.maxRetries += 2;
            task.state = TaskState.READY;
            console.log(chalk.blue(`Increased retry limit for task ${task.id}`));
          }
        }
        
        // Reduce concurrent execution
        executor.maxConcurrentTasks = Math.max(1, executor.maxConcurrentTasks - 1);
        
        return {
          action: 'reduced_concurrency_and_increased_retries',
          impact: 'conservative_execution'
        };
      }
    });

    // Adapt to slow execution
    this.registerStrategy('slow_execution', {
      condition: (metrics) => {
        const systemMetrics = metrics.system || metrics.systemMetrics;
        return (systemMetrics && systemMetrics.averageExecutionTime > 20000) ||
               (metrics.systemMetrics && metrics.systemMetrics.averageExecutionTime > 20000);
      },
      adapt: async (context) => {
        const { plan, executor } = context;
        
        console.log(chalk.yellow('🔄 Adapting to slow execution...'));
        
        // Increase parallelism if possible
        if (executor.maxConcurrentTasks < 5) {
          executor.maxConcurrentTasks += 1;
        }
        
        return {
          action: 'increased_parallelism',
          impact: 'faster_execution'
        };
      }
    });

    // Adapt to resource constraints
    this.registerStrategy('resource_constraint', {
      condition: (metrics) => {
        const systemMetrics = metrics.system || metrics.systemMetrics;
        return (systemMetrics && systemMetrics.resourceUtilization > 85) ||
               (metrics.systemMetrics && metrics.systemMetrics.resourceUtilization > 85);
      },
      adapt: async (context) => {
        const { executor } = context;
        
        console.log(chalk.yellow('🔄 Adapting to resource constraints...'));
        
        // Reduce concurrent tasks
        executor.maxConcurrentTasks = Math.max(1, executor.maxConcurrentTasks - 2);
        
        return {
          action: 'reduced_resource_usage',
          impact: 'conservative_execution'
        };
      }
    });

    // Adapt to successful execution
    this.registerStrategy('successful_execution', {
      condition: (metrics) => {
        const systemMetrics = metrics.system || metrics.systemMetrics;
        return (systemMetrics && systemMetrics.successRate > 95 && systemMetrics.averageExecutionTime < 10000) ||
               (metrics.systemMetrics && metrics.systemMetrics.successRate > 95 && metrics.systemMetrics.averageExecutionTime < 10000);
      },
      adapt: async (context) => {
        const { executor } = context;
        
        console.log(chalk.green('🔄 Optimizing for successful execution...'));
        
        // Increase parallelism if resources allow
        if (executor.maxConcurrentTasks < 8) {
          executor.maxConcurrentTasks += 1;
        }
        
        return {
          action: 'increased_efficiency',
          impact: 'optimized_execution'
        };
      }
    });
  }

  /**
   * Check and apply adaptations
   */
  async adaptToConditions(context) {
    if (!this.learningEnabled) return [];
    
    const metrics = context.metricsCollector.getSummary();
    const appliedAdaptations = [];
    
    for (const [name, strategy] of this.strategies) {
      try {
        if (strategy.condition(metrics)) {
          console.log(chalk.cyan(`🎯 Applying adaptive strategy: ${name}`));
          
          const adaptation = await strategy.adapt(context);
          
          const adaptationRecord = {
            id: Date.now(),
            strategy: name,
            timestamp: new Date(),
            condition: metrics,
            action: adaptation.action,
            impact: adaptation.impact
          };
          
          this.adaptationHistory.push(adaptationRecord);
          this.activeAdaptations.set(name, adaptationRecord);
          
          appliedAdaptations.push(adaptationRecord);
          this.emit('adaptation:applied', adaptationRecord);
        }
      } catch (error) {
        console.error(chalk.red(`Failed to apply strategy ${name}:`, error));
      }
    }
    
    return appliedAdaptations;
  }

  /**
   * Get adaptation history
   */
  getAdaptationHistory(limit = 50) {
    return this.adaptationHistory.slice(-limit);
  }

  /**
   * Get active adaptations
   */
  getActiveAdaptations() {
    return Array.from(this.activeAdaptations.values());
  }

  /**
   * Clear adaptation history
   */
  clearHistory() {
    this.adaptationHistory = [];
    this.activeAdaptations.clear();
  }

  /**
   * Get strategy effectiveness
   */
  getStrategyEffectiveness() {
    const effectiveness = new Map();
    
    for (const adaptation of this.adaptationHistory) {
      const current = effectiveness.get(adaptation.strategy) || {
        count: 0,
        impacts: []
      };
      
      current.count++;
      current.impacts.push(adaptation.impact);
      effectiveness.set(adaptation.strategy, current);
    }
    
    return effectiveness;
  }
}

/**
 * Resource Monitor for tracking system resources
 */
class ResourceMonitor {
  constructor(options = {}) {
    this.resources = {
      cpu: 0,
      memory: 0,
      disk: 0,
      network: 0
    };
    this.thresholds = options.thresholds || {
      cpu: 80,
      memory: 85,
      disk: 90,
      network: 75
    };
    this.monitoring = false;
    this.interval = options.interval || 2000;
    this.monitorTimer = null;
  }

  /**
   * Start resource monitoring
   */
  start() {
    if (this.monitoring) return;
    
    this.monitoring = true;
    this.monitorTimer = setInterval(() => {
      this.updateResources();
    }, this.interval);
    
    console.log(chalk.green('💻 Resource monitoring started'));
  }

  /**
   * Stop resource monitoring
   */
  stop() {
    if (!this.monitoring) return;
    
    this.monitoring = false;
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
    
    console.log(chalk.yellow('💻 Resource monitoring stopped'));
  }

  /**
   * Update resource measurements
   */
  updateResources() {
    // This would implement actual resource monitoring
    // For now, using simulated values
    this.resources = {
      cpu: Math.random() * 100,
      memory: Math.random() * 100,
      disk: Math.random() * 100,
      network: Math.random() * 100
    };
    
    this.checkThresholds();
  }

  /**
   * Check resource thresholds
   */
  checkThresholds() {
    const alerts = [];
    
    for (const [resource, value] of Object.entries(this.resources)) {
      if (value > this.thresholds[resource]) {
        alerts.push({
          resource,
          value,
          threshold: this.thresholds[resource],
          severity: value > this.thresholds[resource] * 1.2 ? 'critical' : 'warning'
        });
      }
    }
    
    if (alerts.length > 0) {
      console.log(chalk.yellow('⚠️  Resource alerts:'), alerts);
    }
    
    return alerts;
  }

  /**
   * Get current resource usage
   */
  getResources() {
    return { ...this.resources };
  }

  /**
   * Check if resources are constrained
   */
  isConstrained() {
    for (const [resource, value] of Object.entries(this.resources)) {
      if (value > this.thresholds[resource]) {
        return true;
      }
    }
    return false;
  }
}

module.exports = {
  MetricsCollector,
  PerformanceMonitor,
  AdaptiveStrategyEngine,
  ResourceMonitor
};