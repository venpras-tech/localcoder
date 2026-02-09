const LocalCodeAgent = require('../src/agent');
const chalk = require('chalk');

async function testRealtimeExecution() {
  console.log(chalk.blue('🧪 Testing Real-Time Command Execution...\\n'));
  
  const agent = new LocalCodeAgent();
  
  try {
    // Initialize agent
    await agent.initialize();
    console.log(chalk.green('✅ Agent initialized'));
    
    // Test 1: Simple command
    console.log(chalk.blue('\\n1. Testing simple command...'));
    const result1 = await agent.processUserInput('List the files in current directory');
    console.log(chalk.gray('Command completed successfully'));
    
    // Test 2: Command with longer timeout
    console.log(chalk.blue('\\n2. Testing command with extended timeout...'));
    const result2 = await agent.processUserInput('Show system information with uname -a && echo "Memory:" && free -h');
    console.log(chalk.gray('Extended timeout command completed'));
    
    // Test 3: Tool execution test
    console.log(chalk.blue('\\n3. Testing file operations...'));
    const result3 = await agent.processUserInput('Create a test file named realtime-test.txt with some sample content');
    console.log(chalk.gray('File operation completed'));
    
    // Test 4: Read the created file
    console.log(chalk.blue('\\n4. Testing file reading...'));
    const result4 = await agent.processUserInput('Read the content of realtime-test.txt');
    console.log(chalk.gray('File read completed'));
    
    // Test 5: Multiple tool operations
    console.log(chalk.blue('\\n5. Testing multiple operations...'));
    const result5 = await agent.processUserInput('Create a directory called test-dir, create a file in it called test.js with console.log("Hello"), then list the directory contents');
    console.log(chalk.gray('Multiple operations completed'));
    
    console.log(chalk.green('\\n🎉 All real-time execution tests completed!'));
    
    // Show final connection info
    const connectionInfo = agent.ollama.getConnectionInfo();
    console.log(chalk.blue('\\n📊 Final Stats:'));
    console.log(`  Connection Type: ${connectionInfo.type}`);
    console.log(`  Timeout: ${connectionInfo.timeout}ms (${connectionInfo.timeout/60000} minutes)`);
    console.log(`  Streaming: ${connectionInfo.streaming}`);
    
  } catch (error) {
    console.log(chalk.red(`❌ Test failed: ${error.message}`));
  }
}

if (require.main === module) {
  testRealtimeExecution().catch(console.error);
}

module.exports = testRealtimeExecution;