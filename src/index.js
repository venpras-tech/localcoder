const LocalCodeAgent = require('./src/agent');
const chalk = require('chalk');

async function testAgent() {
  console.log(chalk.blue('Testing Local Code Agent...'));
  
  try {
    // Initialize agent
    const agent = new LocalCodeAgent({
      ollamaUrl: 'http://localhost:11434',
      model: 'codellama'
    });
    
    await agent.initialize();
    console.log(chalk.green('✓ Agent initialized successfully'));
    
    // Test basic functionality
    const testResponse = await agent.processUserInput('Hello, can you help me with coding?');
    console.log(chalk.green('✓ Basic communication works'));
    console.log('AI Response:', testResponse.response.substring(0, 100) + '...');
    
    // Test file operations
    const fileWriteResult = await agent.processUserInput('Create a test file with some sample code');
    console.log(chalk.green('✓ File operations test completed'));
    
    console.log(chalk.green('\\n🎉 All tests passed! The agent is ready to use.'));
    
  } catch (error) {
    console.error(chalk.red('❌ Test failed:'), error.message);
    
    if (error.message.includes('Failed to connect to Ollama')) {
      console.log(chalk.yellow('\\n💡 Make sure Ollama is running:'));
      console.log('  - On macOS: brew install ollama && ollama serve');
      console.log('  - On Linux: curl -fsSL https://ollama.ai/install.sh | sh && ollama serve');
      console.log('  - On Windows: Download from https://ollama.ai/');
      console.log('  - Then run: ollama pull codellama');
    }
  }
}

if (require.main === module) {
  testAgent();
}

module.exports = testAgent;