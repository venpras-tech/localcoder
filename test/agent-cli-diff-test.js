const LocalCodeAgent = require('../src/agent');

async function testAgentWithCliDiff() {
  console.log('🧪 Testing Agent with CLI Diff Viewer...\n');
  
  try {
    // Create agent with CLI diff options
    const agent = new LocalCodeAgent({
      workingDirectory: process.cwd(),
      diffContextLines: 3,
      showLineNumbers: true,
      useColors: true,
      compactDiff: false
    });

    await agent.initialize();
    
    // Test diff functionality
    const oldContent = `
function calculateTotal(items) {
  let total = 0;
  for(let i = 0; i < items.length; i++) {
    total += items[i].price;
  }
  return total;
}`;

    const newContent = `
function calculateTotal(items) {
  return items.reduce((total, item) => total + item.price, 0);
}`;

    console.log('Testing showDiff method:');
    await agent.showDiff(oldContent, newContent, 'test.js');
    
    console.log('\nTesting showFileDiff method:');
    const testFilePath = 'test/agent-diff-test.js';
    
    // Create a temporary test file
    const fs = require('fs').promises;
    await fs.writeFile(testFilePath, oldContent);
    
    await agent.showFileDiff(testFilePath, { newContent });
    
    // Clean up
    await fs.unlink(testFilePath);
    
    console.log('\n✅ Agent CLI diff tests completed successfully!');
    
  } catch (error) {
    console.error('❌ Agent CLI diff test failed:', error.message);
    console.error(error.stack);
  }
}

if (require.main === module) {
  testAgentWithCliDiff();
}

module.exports = testAgentWithCliDiff;