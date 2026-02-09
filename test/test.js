const LocalCodeAgent = require('../src/agent');
const FileSystemTools = require('../src/filesystem-tools');
const { CommandExecutor } = require('../src/command-executor');

async function runTests() {
  console.log('🧪 Running Local LLM Coder Tests\\n');
  
  let testsPassed = 0;
  let testsTotal = 0;
  
  function test(description, testFn) {
    testsTotal++;
    try {
      testFn();
      console.log(`✅ ${description}`);
      testsPassed++;
    } catch (error) {
      console.log(`❌ ${description}: ${error.message}`);
    }
  }
  
  // Test FileSystemTools
  console.log('📁 Testing FileSystemTools...');
  
  test('Should create and read a test file', async () => {
    const testContent = 'Hello, this is a test file!';
    await FileSystemTools.writeFile('test.txt', testContent);
    const result = await FileSystemTools.readFile('test.txt');
    if (result.content !== testContent) {
      throw new Error('File content mismatch');
    }
    // Cleanup
    await FileSystemTools.deletePath('test.txt');
  });
  
  test('Should edit file content', async () => {
    const originalContent = 'Hello world';
    const newContent = 'Hello universe';
    
    await FileSystemTools.writeFile('edit-test.txt', originalContent);
    await FileSystemTools.editFile('edit-test.txt', 'world', 'universe');
    
    const result = await FileSystemTools.readFile('edit-test.txt');
    if (result.content !== newContent) {
      throw new Error('Edit failed');
    }
    // Cleanup
    await FileSystemTools.deletePath('edit-test.txt');
  });
  
  test('Should find files with glob pattern', async () => {
    // Create test files
    await FileSystemTools.writeFile('test1.js', '// test js file');
    await FileSystemTools.writeFile('test2.js', '// another js file');
    await FileSystemTools.writeFile('test.txt', '// text file');
    
    const jsFiles = await FileSystemTools.globFiles('*.js');
    if (jsFiles.length < 2) {
      throw new Error('Should find at least 2 js files');
    }
    
    // Cleanup
    await FileSystemTools.deletePath('test1.js');
    await FileSystemTools.deletePath('test2.js');
    await FileSystemTools.deletePath('test.txt');
  });
  
  test('Should search in files', async () => {
    await FileSystemTools.writeFile('search-test.js', 'const test = "hello world";');
    
    const results = await FileSystemTools.searchInFiles('hello');
    if (results.length === 0) {
      throw new Error('Should find the search term');
    }
    
    // Cleanup
    await FileSystemTools.deletePath('search-test.js');
  });
  
  // Test CommandExecutor
  console.log('\\n🖥️ Testing CommandExecutor...');
  
  const executor = new CommandExecutor();
  
  test('Should execute simple command', async () => {
    const result = await executor.executeCommand('echo "Hello World"');
    if (!result.stdout.includes('Hello World')) {
      throw new Error('Command output mismatch');
    }
  });
  
  test('Should handle command errors gracefully', async () => {
    try {
      await executor.executeCommand('nonexistent-command-12345');
      throw new Error('Should have thrown an error');
    } catch (error) {
      if (!error.message.includes('Failed to execute command')) {
        throw error;
      }
    }
  });
  
  test('Should get system info', async () => {
    const info = await executor.getSystemInfo();
    if (!info.platform || !info.arch) {
      throw new Error('Missing system info');
    }
  });
  
  // Test Agent (if Ollama is available)
  console.log('\\n🤖 Testing Agent (requires Ollama)...');
  
  test('Should create agent instance', () => {
    const agent = new LocalCodeAgent({
      ollamaUrl: 'http://localhost:11434',
      model: 'gemma3:4b'
    });
    if (!agent.ollama || !agent.executor) {
      throw new Error('Agent not properly initialized');
    }
  });
  
  // Optional: Test actual Ollama connection
  try {
    const agent = new LocalCodeAgent();
    await agent.initialize();
    test('Should connect to Ollama', () => {
      // If we reach here, connection succeeded
    });
    
    // Test model listing
    const models = await agent.listAvailableModels();
    test('Should list available models', () => {
      if (!Array.isArray(models)) {
        throw new Error('Models should be an array');
      }
    });
  } catch (error) {
    console.log(`⚠️  Skipping Ollama connection tests: ${error.message}`);
    console.log('   Make sure Ollama is running with: ollama serve');
  }
  
  // Summary
  console.log(`\\n📊 Test Results: ${testsPassed}/${testsTotal} tests passed`);
  
  if (testsPassed === testsTotal) {
    console.log('🎉 All tests passed!');
    process.exit(0);
  } else {
    console.log('❌ Some tests failed');
    process.exit(1);
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  runTests().catch(error => {
    console.error('Test runner failed:', error);
    process.exit(1);
  });
}

module.exports = runTests;