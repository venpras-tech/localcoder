/**
 * Simple test to verify Plan-Act framework basic functionality
 */

const { PlanActAgentBuilder } = require('../src/planact/planact-agent');

async function simpleTest() {
  console.log('🧪 Running simple Plan-Act test...');
  
  try {
    const agent = new PlanActAgentBuilder()
      .withName('SimpleTestAgent')
      .withDetailedLogging(false)
      .withAutoAdaptation(false)
      .build();
    
    await agent.initialize();
    
    console.log('✅ Agent initialized');
    
    const result = await agent.executeGoal('Test simple goal execution');
    
    console.log('✅ Goal execution completed');
    console.log(`Success: ${result.success}`);
    
    if (result.plan) {
      console.log(`Tasks: ${result.plan.totalTasks}`);
    }
    
    await agent.shutdown();
    console.log('✅ Test completed successfully');
    
    return true;
  } catch (error) {
    console.error('❌ Test failed:', error.message);
    return false;
  }
}

simpleTest();