const OllamaEventClient = require('../src/ollama-event-client');
const chalk = require('chalk');

async function testEventClient() {
  console.log(chalk.blue('🚀 Testing Event-Based Ollama Client...\\n'));
  
  const client = new OllamaEventClient();
  
  try {
    // Test connection
    console.log('1. Testing connection...');
    const connectionResult = await client.testConnection();
    console.log(chalk.green('✅ Connection successful'));
    
    // List models
    console.log('\\n2. Listing models...');
    const models = await client.listModels();
    console.log(chalk.green(`✅ Found ${models.length} models:`));
    models.forEach(model => console.log(`   - ${model.name}`));
    
    if (models.length > 0) {
      // Test generation
      console.log('\\n3. Testing text generation...');
      const response = await client.generate('Say "Hello from event client!"');
      console.log(chalk.green('✅ Generation successful:'));
      console.log(`   Response: ${response.substring(0, 100)}...`);
    }
    
    console.log(chalk.green('\\n🎉 Event client test complete!'));
    
  } catch (error) {
    console.log(chalk.red(`❌ Test failed: ${error.message}`));
    
    if (error.message.includes('Ollama not found')) {
      console.log(chalk.yellow('\\n💡 Make sure Ollama is installed and in PATH'));
    }
  }
}

if (require.main === module) {
  testEventClient().catch(console.error);
}

module.exports = testEventClient;