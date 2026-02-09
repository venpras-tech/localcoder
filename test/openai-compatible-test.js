const OllamaOpenAICompatibleClient = require('../src/ollama-openai-client');
const chalk = require('chalk');

async function testOpenAICompatibleClient() {
  console.log(chalk.blue('🚀 Testing OpenAI-Compatible SSE Client (5min timeout)...\\n'));
  
  const client = new OllamaOpenAICompatibleClient('http://localhost:11434', 'gemma3:4b', 300000);
  
  try {
    // Test connection and OpenAI compatibility
    console.log('1. Testing connection and OpenAI compatibility...');
    const connectionResult = await client.testConnection();
    console.log(chalk.green('✅ Connection successful'));
    console.log(chalk.gray(`   Models found: ${connectionResult.models.length}`));
    console.log(chalk.gray(`   OpenAI-compatible: ${connectionResult.openaiCompatible ? 'Yes' : 'No'}`));
    
    // Test native API
    console.log('\\n2. Testing native Ollama API...');
    const nativeResponse = await client.generate('Say "Hello from native API!"');
    console.log(chalk.green('✅ Native API successful:'));
    console.log(chalk.gray(`   Response: ${nativeResponse.substring(0, 100)}...`));
    
    // Test OpenAI v1 chat completions if available
    if (connectionResult.openaiCompatible) {
      console.log('\\n3. Testing OpenAI v1 chat completions...');
      try {
        const messages = [
          { role: 'user', content: 'Say "Hello from OpenAI v1!"' }
        ];
        const openaiResponse = await client.v1ChatCompletions(messages);
        console.log(chalk.green('✅ OpenAI v1 successful:'));
        console.log(chalk.gray(`   Response: ${openaiResponse.substring(0, 100)}...`));
      } catch (error) {
        console.log(chalk.yellow(`⚠️  OpenAI v1 failed: ${error.message}`));
      }
      
      // Test OpenAI v1 streaming
      console.log('\\n4. Testing OpenAI v1 streaming...');
      try {
        let streamResponse = '';
        await client.v1ChatCompletionsStream(messages, {}, (chunk) => {
          streamResponse += chunk;
          process.stdout.write(chunk);
        });
        console.log(chalk.green('\\n✅ OpenAI v1 streaming successful'));
      } catch (error) {
        console.log(chalk.yellow(`⚠️  OpenAI v1 streaming failed: ${error.message}`));
      }
    }
    
    // Test SSE streaming
    console.log('\\n5. Testing SSE streaming...');
    let sseResponse = '';
    await client.streamGenerate('Say "Hello from SSE!"', {}, (chunk) => {
      sseResponse += chunk;
      process.stdout.write(chunk);
    });
    console.log(chalk.green('\\n✅ SSE streaming successful'));
    
    // Test health check
    console.log('\\n6. Testing health check...');
    const health = await client.healthCheck();
    console.log(chalk.green('✅ Health check successful:'));
    console.log(chalk.gray(`   Healthy: ${health.healthy}`));
    console.log(chalk.gray(`   Models: ${health.models}`));
    console.log(chalk.gray(`   Current model available: ${health.currentModelAvailable}`));
    
    // Show connection info
    console.log('\\n7. Connection info:');
    const info = client.getConnectionInfo();
    console.log(chalk.gray(`   Type: ${info.type}`));
    console.log(chalk.gray(`   Model: ${info.model}`));
    console.log(chalk.gray(`   Timeout: ${info.timeout}ms (${info.timeout/60000} minutes)`));
    console.log(chalk.gray(`   Streaming: ${info.streaming}`));
    
    console.log(chalk.green('\\n🎉 All OpenAI-Compatible tests completed successfully!'));
    
  } catch (error) {
    console.log(chalk.red(`❌ Test failed: ${error.message}`));
    
    if (error.message.includes('ECONNREFUSED')) {
      console.log(chalk.yellow('\\n💡 Make sure Ollama is running:'));
      console.log('   - ollama serve');
      console.log('   - Or start Ollama application');
    } else if (error.message.includes('not found')) {
      console.log(chalk.yellow('\\n💡 Make sure the model is available:'));
      console.log('   - ollama pull gemma3:4b');
      console.log('   - Or use a different model with -m flag');
    }
  }
}

if (require.main === module) {
  testOpenAICompatibleClient().catch(console.error);
}

module.exports = testOpenAICompatibleClient;