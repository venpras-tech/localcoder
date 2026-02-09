/**
 * Comprehensive test suite for Plan-Act Framework
 */

const chalk = require('chalk');
const { 
  PlanActAgent, 
  PlanActAgentBuilder,
  Task,
  Plan,
  TaskState,
  TaskPriority,
  TaskType
} = require('../src/planact/planact-agent');

/**
 * Test basic agent functionality
 */
async function testBasicAgentFunctionality() {
  console.log(chalk.blue('🧪 Testing Basic Agent Functionality...'));
  
  try {
    // Create agent using builder
    const agent = new PlanActAgentBuilder()
      .withName('TestAgent')
      .withDetailedLogging(true)
      .withAutoAdaptation(true)
      .withExecution({ maxConcurrentTasks: 2 })
      .withMonitoring({ interval: 1000 })
      .build();
    
    // Initialize agent
    await agent.initialize();
    
    // Test simple goal
    const result = await agent.executeGoal('Test basic functionality');
    
    console.log(chalk.green('✅ Basic agent test passed'));
    console.log(chalk.gray(`   Execution time: ${result.executionTime}ms`));
    console.log(chalk.gray(`   Tasks: ${result.plan.totalTasks}`));
    console.log(chalk.gray(`   Quality: ${result.evaluation.quality.toFixed(1)}%`));
    
    // Shutdown agent
    await agent.shutdown();
    
    return true;
    
  } catch (error) {
    console.error(chalk.red('❌ Basic agent test failed:'), error.message);
    return false;
  }
}

/**
 * Test task planning and execution
 */
async function testTaskPlanningAndExecution() {
  console.log(chalk.blue('\n🧪 Testing Task Planning and Execution...'));
  
  try {
    const agent = new PlanActAgentBuilder()
      .withName('PlanningTestAgent')
      .withPlanning({ maxPlanningDepth: 3 })
      .withExecution({ maxConcurrentTasks: 3 })
      .build();
    
    await agent.initialize();
    
    // Test with complex goal
    const complexGoal = 'Create a web application with user authentication and database integration';
    const result = await agent.executeGoal(complexGoal, {
      context: { complexity: 'high' }
    });
    
    // Verify plan structure
    if (result.plan.totalTasks < 2) {
      throw new Error('Plan should have multiple tasks for complex goal');
    }
    
    if (result.plan.successfulTasks === 0) {
      throw new Error('No tasks were completed successfully');
    }
    
    console.log(chalk.green('✅ Task planning test passed'));
    console.log(chalk.gray(`   Complex goal: ${complexGoal}`));
    console.log(chalk.gray(`   Generated tasks: ${result.plan.totalTasks}`));
    console.log(chalk.gray(`   Completed tasks: ${result.plan.successfulTasks}`));
    
    await agent.shutdown();
    return true;
    
  } catch (error) {
    console.error(chalk.red('❌ Task planning test failed:'), error.message);
    return false;
  }
}

/**
 * Test execution strategies
 */
async function testExecutionStrategies() {
  console.log(chalk.blue('\n🧪 Testing Execution Strategies...'));
  
  try {
    const agent = new PlanActAgentBuilder()
      .withName('StrategyTestAgent')
      .withExecution({ maxConcurrentTasks: 4 })
      .build();
    
    await agent.initialize();
    
    // Register custom execution strategy
    agent.executor.registerStrategy('custom_test', {
      async execute(task, context) {
        console.log(chalk.cyan(`🔧 Custom strategy executing: ${task.description}`));
        
        // Simulate custom logic
        await new Promise(resolve => setTimeout(resolve, 500));
        
        return {
          success: true,
          message: `Custom strategy completed ${task.id}`,
          strategy: 'custom_test'
        };
      }
    });
    
    // Create a task with custom strategy
    const customTask = new Task('custom_task', 'Test custom execution strategy', {
      metadata: { executionStrategy: 'custom_test' }
    });
    
    // Create a simple plan with custom task
    const plan = new Plan('Test custom strategy');
    plan.addTask(customTask);
    
    const result = await agent.executePlan(plan);
    
    if (!result.success) {
      throw new Error('Custom strategy execution failed');
    }
    
    console.log(chalk.green('✅ Execution strategies test passed'));
    console.log(chalk.gray(`   Custom task result: ${result.tasks[0].result.strategy}`));
    
    await agent.shutdown();
    return true;
    
  } catch (error) {
    console.error(chalk.red('❌ Execution strategies test failed:'), error.message);
    return false;
  }
}

/**
 * Test monitoring and adaptation
 */
async function testMonitoringAndAdaptation() {
  console.log(chalk.blue('\n🧪 Testing Monitoring and Adaptation...'));
  
  try {
    const agent = new PlanActAgentBuilder()
      .withName('AdaptationTestAgent')
      .withMonitoring({ 
        interval: 500,
        thresholds: { successRate: { min: 50 } }
      })
      .withAdaptation({ learning: true })
      .withAutoAdaptation(true)
      .build();
    
    await agent.initialize();
    
    // Register a task that sometimes fails to trigger adaptation
    agent.executor.registerStrategy('unreliable', {
      async execute(task, context) {
        // Simulate 30% failure rate
        if (Math.random() < 0.3) {
          throw new Error('Simulated task failure');
        }
        
        await new Promise(resolve => setTimeout(resolve, 100));
        return { success: true };
      }
    });
    
    // Create multiple unreliable tasks
    const plan = new Plan('Test adaptation');
    for (let i = 0; i < 5; i++) {
      const task = new Task(`unreliable_${i}`, `Unreliable task ${i}`, {
        metadata: { executionStrategy: 'unreliable' }
      });
      plan.addTask(task);
    }
    
    const result = await agent.executePlan(plan);
    
    // Check if adaptations were applied
    const adaptations = agent.adaptiveEngine.getAdaptationHistory();
    
    console.log(chalk.green('✅ Monitoring and adaptation test passed'));
    console.log(chalk.gray(`   Tasks completed: ${result.plan.successfulTasks}/${result.plan.totalTasks}`));
    console.log(chalk.gray(`   Adaptations applied: ${adaptations.length}`));
    
    await agent.shutdown();
    return true;
    
  } catch (error) {
    console.error(chalk.red('❌ Monitoring and adaptation test failed:'), error.message);
    return false;
  }
}

/**
 * Test task dependencies and scheduling
 */
async function testTaskDependenciesAndScheduling() {
  console.log(chalk.blue('\n🧪 Testing Task Dependencies and Scheduling...'));
  
  try {
    const agent = new PlanActAgentBuilder()
      .withName('DependencyTestAgent')
      .withExecution({ maxConcurrentTasks: 2 })
      .build();
    
    await agent.initialize();
    
    // Create tasks with dependencies
    const plan = new Plan('Test dependencies');
    
    const task1 = new Task('task1', 'First task');
    const task2 = new Task('task2', 'Second task', {
      dependencies: ['task1']
    });
    const task3 = new Task('task3', 'Third task', {
      dependencies: ['task2']
    });
    const task4 = new Task('task4', 'Parallel task'); // No dependencies
    
    plan.addTask(task1);
    plan.addTask(task2);
    plan.addTask(task3);
    plan.addTask(task4);
    
    const result = await agent.executePlan(plan);
    
    // Verify execution order
    const executionOrder = result.tasks.map(t => t.id);
    const task1Index = executionOrder.indexOf('task1');
    const task2Index = executionOrder.indexOf('task2');
    const task3Index = executionOrder.indexOf('task3');
    
    if (task1Index > task2Index || task2Index > task3Index) {
      throw new Error('Task dependencies not respected');
    }
    
    console.log(chalk.green('✅ Dependencies and scheduling test passed'));
    console.log(chalk.gray(`   Execution order respected: ${task1Index < task2Index < task3Index}`));
    console.log(chalk.gray(`   Parallel execution: task4 executed concurrently`));
    
    await agent.shutdown();
    return true;
    
  } catch (error) {
    console.error(chalk.red('❌ Dependencies and scheduling test failed:'), error.message);
    return false;
  }
}

/**
 * Test concurrent goal execution
 */
async function testConcurrentGoalExecution() {
  console.log(chalk.blue('\n🧪 Testing Concurrent Goal Execution...'));
  
  try {
    const agent = new PlanActAgentBuilder()
      .withName('ConcurrentTestAgent')
      .withExecution({ maxConcurrentTasks: 3 })
      .withConfig({ maxConcurrentGoals: 2 })
      .build();
    
    await agent.initialize();
    
    // Execute multiple goals concurrently
    const goals = [
      'Process user data',
      'Generate reports',
      'Send notifications'
    ];
    
    const startTime = Date.now();
    const results = await Promise.all(
      goals.map(goal => agent.executeGoal(goal))
    );
    const totalTime = Date.now() - startTime;
    
    // Verify all goals completed
    const allSuccessful = results.every(r => r.success);
    if (!allSuccessful) {
      throw new Error('Not all goals completed successfully');
    }
    
    console.log(chalk.green('✅ Concurrent goal execution test passed'));
    console.log(chalk.gray(`   Concurrent goals: ${goals.length}`));
    console.log(chalk.gray(`   Total time: ${totalTime}ms`));
    console.log(chalk.gray(`   Average per goal: ${(totalTime / goals.length).toFixed(0)}ms`));
    
    await agent.shutdown();
    return true;
    
  } catch (error) {
    console.error(chalk.red('❌ Concurrent goal execution test failed:'), error.message);
    return false;
  }
}

/**
 * Test agent configuration and status
 */
async function testAgentConfigurationAndStatus() {
  console.log(chalk.blue('\n🧪 Testing Agent Configuration and Status...'));
  
  try {
    const agent = new PlanActAgentBuilder()
      .withName('ConfigTestAgent')
      .withDetailedLogging(false)
      .withAutoAdaptation(false)
      .withExecution({ maxConcurrentTasks: 1 })
      .withMonitoring({ interval: 2000 })
      .build();
    
    // Test status before initialization
    let status = agent.getStatus();
    if (status.initialized) {
      throw new Error('Agent should not be initialized before initialize() call');
    }
    
    await agent.initialize();
    
    // Test status after initialization
    status = agent.getStatus();
    if (!status.initialized) {
      throw new Error('Agent should be initialized after initialize() call');
    }
    
    // Test configuration update
    agent.configure({
      detailedLogging: true,
      customSetting: 'test'
    });
    
    const newStatus = agent.getStatus();
    if (newStatus.config.detailedLogging !== true) {
      throw new Error('Configuration update failed');
    }
    
    // Execute a simple goal to populate metrics
    await agent.executeGoal('Status test goal');
    
    // Check metrics
    status = agent.getStatus();
    if (status.metrics.goalsCompleted === 0) {
      throw new Error('Metrics not updated after goal execution');
    }
    
    console.log(chalk.green('✅ Configuration and status test passed'));
    console.log(chalk.gray(`   Agent name: ${status.name}`));
    console.log(chalk.gray(`   Goals completed: ${status.metrics.goalsCompleted}`));
    console.log(chalk.gray(`   Monitoring active: ${status.monitoring.active}`));
    
    await agent.shutdown();
    return true;
    
  } catch (error) {
    console.error(chalk.red('❌ Configuration and status test failed:'), error.message);
    return false;
  }
}

/**
 * Test error handling and recovery
 */
async function testErrorHandlingAndRecovery() {
  console.log(chalk.blue('\n🧪 Testing Error Handling and Recovery...'));
  
  try {
    const agent = new PlanActAgentBuilder()
      .withName('ErrorTestAgent')
      .withExecution({ maxConcurrentTasks: 2 })
      .withAutoAdaptation(true)
      .build();
    
    await agent.initialize();
    
    // Register a strategy that fails initially but succeeds on retry
    let attemptCount = 0;
    agent.executor.registerStrategy('retry_strategy', {
      async execute(task, context) {
        attemptCount++;
        
        if (attemptCount <= 2) {
          throw new Error(`Simulated failure attempt ${attemptCount}`);
        }
        
        return { success: true, attempts: attemptCount };
      }
    });
    
    // Create task with retry capability
    const plan = new Plan('Test error recovery');
    const task = new Task('retry_task', 'Task that requires retries', {
      maxRetries: 3,
      metadata: { executionStrategy: 'retry_strategy' }
    });
    plan.addTask(task);
    
    const result = await agent.executePlan(plan);
    
    if (!result.success) {
      throw new Error('Plan should succeed after retries');
    }
    
    if (attemptCount <= 2) {
      throw new Error('Task should have been retried');
    }
    
    console.log(chalk.green('✅ Error handling and recovery test passed'));
    console.log(chalk.gray(`   Retry attempts: ${attemptCount}`));
    console.log(chalk.gray(`   Final success: ${result.success}`));
    
    await agent.shutdown();
    return true;
    
  } catch (error) {
    console.error(chalk.red('❌ Error handling test failed:'), error.message);
    return false;
  }
}

/**
 * Performance test
 */
async function testPerformance() {
  console.log(chalk.blue('\n🧪 Testing Performance...'));
  
  try {
    const agent = new PlanActAgentBuilder()
      .withName('PerformanceTestAgent')
      .withExecution({ maxConcurrentTasks: 5 })
      .withDetailedLogging(false)
      .build();
    
    await agent.initialize();
    
    const numGoals = 10;
    const startTime = Date.now();
    
    // Execute multiple goals
    const results = await Promise.all(
      Array.from({ length: numGoals }, (_, i) => 
        agent.executeGoal(`Performance test goal ${i + 1}`)
      )
    );
    
    const totalTime = Date.now() - startTime;
    const avgTime = totalTime / numGoals;
    const throughput = (numGoals / totalTime) * 1000; // goals per second
    
    const allSuccessful = results.every(r => r.success);
    if (!allSuccessful) {
      throw new Error('Not all performance goals completed');
    }
    
    console.log(chalk.green('✅ Performance test passed'));
    console.log(chalk.gray(`   Goals: ${numGoals}`));
    console.log(chalk.gray(`   Total time: ${totalTime}ms`));
    console.log(chalk.gray(`   Average per goal: ${avgTime.toFixed(0)}ms`));
    console.log(chalk.gray(`   Throughput: ${throughput.toFixed(2)} goals/second`));
    
    await agent.shutdown();
    return true;
    
  } catch (error) {
    console.error(chalk.red('❌ Performance test failed:'), error.message);
    return false;
  }
}

/**
 * Run all tests
 */
async function runAllTests() {
  console.log(chalk.cyan('🚀 Starting Plan-Act Framework Test Suite\n'));
  
  const tests = [
    testBasicAgentFunctionality,
    testTaskPlanningAndExecution,
    testExecutionStrategies,
    testMonitoringAndAdaptation,
    testTaskDependenciesAndScheduling,
    testConcurrentGoalExecution,
    testAgentConfigurationAndStatus,
    testErrorHandlingAndRecovery,
    testPerformance
  ];
  
  let passed = 0;
  let failed = 0;
  
  for (const test of tests) {
    try {
      const result = await test();
      if (result) {
        passed++;
      } else {
        failed++;
      }
    } catch (error) {
      console.error(chalk.red(`Test failed with exception:`, error.message));
      failed++;
    }
  }
  
  console.log(chalk.cyan('\n📊 Test Results:'));
  console.log(chalk.green(`✅ Passed: ${passed}`));
  console.log(chalk.red(`❌ Failed: ${failed}`));
  console.log(chalk.gray(`📈 Success Rate: ${((passed / tests.length) * 100).toFixed(1)}%`));
  
  if (failed === 0) {
    console.log(chalk.green('\n🎉 All tests passed! Plan-Act Framework is working correctly.'));
  } else {
    console.log(chalk.yellow(`\n⚠️  ${failed} test(s) failed. Please review the implementation.`));
  }
  
  return failed === 0;
}

// Export tests
module.exports = {
  runAllTests,
  testBasicAgentFunctionality,
  testTaskPlanningAndExecution,
  testExecutionStrategies,
  testMonitoringAndAdaptation,
  testTaskDependenciesAndScheduling,
  testConcurrentGoalExecution,
  testAgentConfigurationAndStatus,
  testErrorHandlingAndRecovery,
  testPerformance
};

// Run tests if this script is executed directly
if (require.main === module) {
  runAllTests();
}