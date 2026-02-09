# Plan-Act Framework

A comprehensive agentic framework for intelligent task planning, execution, monitoring, and adaptation. The Plan-Act framework implements the Plan-Act-Observe-Adapt cycle to provide autonomous task execution with real-time adaptation capabilities.

## 🎯 Overview

The Plan-Act Framework provides:

- **Intelligent Planning**: Automatic goal decomposition into executable tasks
- **Flexible Execution**: Multiple execution strategies with parallel processing
- **Real-time Monitoring**: Performance metrics, alerts, and resource tracking
- **Adaptive Behavior**: Automatic adaptation to changing conditions and failures
- **Extensible Architecture**: Easy to extend with custom strategies and behaviors

## 🚀 Quick Start

### Basic Usage

```javascript
const { PlanActAgentBuilder } = require('./src/planact/planact-agent');

// Create an agent using the builder pattern
const agent = new PlanActAgentBuilder()
  .withName('MyAgent')
  .withDetailedLogging(true)
  .withAutoAdaptation(true)
  .withExecution({ maxConcurrentTasks: 3 })
  .build();

// Initialize the agent
await agent.initialize();

// Execute a goal
const result = await agent.executeGoal('Build a web application with user authentication');

console.log('Success:', result.success);
console.log('Tasks completed:', result.plan.successfulTasks);
console.log('Quality score:', result.evaluation.quality);

// Shutdown when done
await agent.shutdown();
```

### Advanced Configuration

```javascript
const agent = new PlanActAgentBuilder()
  .withName('AdvancedAgent')
  .withPlanning({ maxPlanningDepth: 5 })
  .withExecution({ 
    maxConcurrentTasks: 5,
    adaptation: true 
  })
  .withMonitoring({ 
    interval: 1000,
    thresholds: { 
      successRate: { min: 80 },
      executionTime: { max: 30000 }
    }
  })
  .withAdaptation({ learning: true })
  .withAutoAdaptation(true)
  .withDetailedLogging(false)
  .build();
```

## 🏗️ Architecture

### Core Components

1. **Task & Plan Management** (`task-planning.js`)
   - `Task`: Individual task with dependencies, priorities, and metadata
   - `Plan`: Collection of tasks with validation and optimization
   - `Planner`: Goal analysis and task decomposition

2. **Execution Engine** (`task-execution.js`)
   - `Executor`: Task execution with concurrency control
   - `TaskScheduler`: Priority-based task scheduling
   - Execution strategies for different task types

3. **Monitoring System** (`monitoring-adaptation.js`)
   - `MetricsCollector`: Real-time metrics collection
   - `PerformanceMonitor`: Threshold-based alerting
   - `ResourceMonitor`: System resource tracking

4. **Adaptive Engine** (`monitoring-adaptation.js`)
   - `AdaptiveStrategyEngine`: Rule-based adaptation
   - Automatic strategy selection and optimization

5. **Main Agent** (`planact-agent.js`)
   - `PlanActAgent`: Main orchestrator
   - `PlanActAgentBuilder`: Configuration builder

## 📋 Task States & Types

### Task States
- `planning`: Task is being planned
- `ready`: Task is ready for execution
- `executing`: Task is currently running
- `completed`: Task finished successfully
- `failed`: Task failed with error
- `paused`: Task execution is paused
- `adapting`: Task is being adapted

### Task Types
- `single`: Single action task
- `sequential`: Tasks that must execute in order
- `parallel`: Tasks that can execute concurrently
- `conditional`: Tasks with execution conditions
- `recurring`: Tasks that repeat periodically

### Task Priorities
- `critical`: Highest priority, immediate execution
- `high`: Important tasks, prioritized execution
- `medium`: Normal priority tasks
- `low`: Background tasks, lowest priority

## ⚡ Execution Strategies

### Built-in Strategies

```javascript
// Default strategy for general tasks
agent.executor.registerStrategy('default', {
  async execute(task, context) {
    // Custom execution logic
    return { success: true, result: 'completed' };
  }
});

// Sequential strategy for ordered execution
agent.executor.registerStrategy('sequential', {
  async execute(task, context) {
    // Execute subtasks in sequence
    for (const subtask of task.subtasks) {
      await context.executor.executeTask(subtask, context.plan, context);
    }
    return { success: true };
  }
});

// Parallel strategy for concurrent execution
agent.executor.registerStrategy('parallel', {
  async execute(task, context) {
    // Execute subtasks concurrently
    const promises = task.subtasks.map(subtask => 
      context.executor.executeTask(subtask, context.plan, context)
    );
    await Promise.allSettled(promises);
    return { success: true };
  }
});
```

### Custom Strategy Example

```javascript
// Register a custom strategy for API calls
agent.executor.registerStrategy('api_call', {
  async execute(task, context) {
    try {
      const endpoint = task.metadata.endpoint;
      const response = await fetch(endpoint);
      const data = await response.json();
      
      return { 
        success: true, 
        data,
        responseTime: Date.now() - context.execution.startTime
      };
    } catch (error) {
      return { 
        success: false, 
        error: error.message 
      };
    }
  }
});
```

## 📊 Monitoring & Adaptation

### Performance Monitoring

```javascript
// Get real-time status
const status = agent.getStatus();
console.log('Goals completed:', status.metrics.goalsCompleted);
console.log('Average completion time:', status.metrics.averageGoalCompletionTime);
console.log('Adaptability score:', status.metrics.adaptabilityScore);

// Get performance report
const report = agent.monitor.getReport();
console.log('Success rate:', report.summary.system.successRate);
console.log('Active alerts:', report.alerts.length);
```

### Adaptive Strategies

The framework includes built-in adaptive strategies:

- **High Failure Rate**: Reduces concurrency, increases retries
- **Slow Execution**: Increases parallelism if resources allow
- **Resource Constraints**: Reduces resource usage
- **Successful Execution**: Optimizes for efficiency

### Custom Adaptation

```javascript
// Register custom adaptation strategy
agent.adaptiveEngine.registerStrategy('custom_adaptation', {
  condition: (metrics) => {
    return metrics.system.successRate < 50;
  },
  adapt: async (context) => {
    // Custom adaptation logic
    context.executor.maxConcurrentTasks = 1;
    return {
      action: 'conservative_mode',
      impact: 'reduced_parallelism'
    };
  }
});
```

## 🔧 Advanced Features

### Task Dependencies

```javascript
// Create tasks with dependencies
const task1 = new Task('setup', 'Setup environment');
const task2 = new Task('build', 'Build application', {
  dependencies: ['setup']
});
const task3 = new Task('test', 'Run tests', {
  dependencies: ['build']
});

// Add to plan
const plan = new Plan('Application deployment');
plan.addTask(task1);
plan.addTask(task2);
plan.addTask(task3);
```

### Conditional Tasks

```javascript
const conditionalTask = new Task('deploy', 'Deploy if tests pass', {
  dependencies: ['test'],
  type: TaskType.CONDITIONAL,
  metadata: {
    condition: 'context.testResults.success === true',
    executionStrategy: 'conditional'
  }
});
```

### Error Handling & Recovery

```javascript
const robustTask = new Task('robust_task', 'Task with error handling', {
  maxRetries: 5,
  timeout: 30000,
  metadata: {
    recoveryStrategy: 'fallback_to_backup'
  }
});
```

### Resource Management

```javascript
const agent = new PlanActAgentBuilder()
  .withResources({
    thresholds: {
      cpu: 80,
      memory: 85,
      disk: 90
    },
    monitoring: true
  })
  .build();
```

## 📈 Metrics & Analytics

### Available Metrics

- **Task Metrics**: Execution time, success rate, retry count
- **Plan Metrics**: Completion rate, adaptation frequency
- **System Metrics**: Resource utilization, throughput
- **Quality Metrics**: Quality score, efficiency rating

### Historical Data

```javascript
// Get execution history
const history = agent.getExecutionHistory(10);
history.forEach(record => {
  console.log(`${record.goal}: ${record.executionTime}ms`);
});

// Get adaptation history
const adaptations = agent.adaptiveEngine.getAdaptationHistory();
adaptations.forEach(adaptation => {
  console.log(`${adaptation.strategy}: ${adaptation.action}`);
});
```

## 🧪 Testing

Run the comprehensive test suite:

```bash
# Run all tests
node test/planact-test.js

# Run simple test
node test/simple-planact-test.js

# Run demonstration
node demo/planact-demo.js
```

## 📚 Examples

### Example 1: Web Application Development

```javascript
const result = await agent.executeGoal(
  'Create an e-commerce platform with user authentication, product catalog, and payment integration'
);

console.log('Platform built:', result.success);
console.log('Components created:', result.plan.successfulTasks);
```

### Example 2: Data Processing Pipeline

```javascript
const pipeline = await agent.executeGoal(
  'Process daily sales data, generate reports, and send notifications to stakeholders',
  {
    context: {
      dataSource: 'sales_db',
      recipients: ['management@company.com'],
      reportFormat: 'pdf'
    }
  }
);
```

### Example 3: System Maintenance

```javascript
const maintenance = await agent.executeGoal(
  'Perform system backup, update dependencies, and restart services',
  {
    context: {
      backupLocation: '/backups/daily',
      maintenanceWindow: '2:00-4:00 AM'
    }
  }
);
```

## 🔍 Best Practices

1. **Goal Definition**: Be specific and break down complex goals
2. **Task Dependencies**: Define clear dependencies to ensure proper execution order
3. **Resource Planning**: Monitor resource usage and set appropriate thresholds
4. **Error Handling**: Implement proper retry mechanisms and fallback strategies
5. **Monitoring**: Enable detailed logging for debugging and optimization
6. **Adaptation**: Use adaptive strategies for dynamic environments

## 🛠️ Configuration Options

### Agent Configuration

```javascript
{
  planning: {
    maxPlanningDepth: 5,
    contextWindow: 10000
  },
  execution: {
    maxConcurrentTasks: 3,
    adaptation: true,
    monitoring: true
  },
  scheduling: {
    maxQueueSize: 100
  },
  monitoring: {
    interval: 5000,
    thresholds: {
      successRate: { min: 80 },
      executionTime: { max: 30000 }
    }
  },
  adaptation: {
    learning: true,
    adaptationHistory: 100
  },
  resources: {
    thresholds: {
      cpu: 80,
      memory: 85,
      disk: 90
    }
  }
}
```

## 🤝 Contributing

The Plan-Act framework is designed to be extensible. You can contribute by:

- Adding new execution strategies
- Implementing adaptive algorithms
- Enhancing monitoring capabilities
- Improving performance optimization
- Adding integration points for external systems

## 📄 License

This project is part of the ChatCode ecosystem and follows the same licensing terms.

## 🔗 Related Projects

- **ChatCode**: Main AI assistant framework
- **Code Explorer**: Intelligent codebase navigation
- **CLI Diff Viewer**: Enhanced terminal-based diff visualization

---

For more information and examples, see the `demo/` and `test/` directories.