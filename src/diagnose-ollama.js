const { spawn } = require('child_process');
const chalk = require('chalk');

async function diagnoseOllama() {
  console.log(chalk.blue('🔍 Diagnosing Ollama setup...\\n'));
  
  try {
    // Test 1: Check if Ollama command is available
    console.log('1. Testing Ollama command availability...');
    await testOllamaCommand();
    
    // Test 2: List available models
    console.log('\\n2. Checking available models...');
    const models = await listModels();
    
    // Test 3: Test model functionality
    if (models.length > 0) {
      console.log('\\n3. Testing model functionality...');
      await testModelGeneration(models[0].name);
    }
    
    console.log(chalk.green('\\n✅ Diagnosis complete!'));
    
    // Recommendations
    console.log(chalk.blue('\\n💡 Recommendations:'));
    
    if (models.length === 0) {
      console.log('   - Pull a coding model: ollama pull gemma3:4b');
      console.log('   - Or: ollama pull codellama');
      console.log('   - Or: ollama pull qwen2.5-coder');
    } else {
      const hasCodingModel = models.some(m => 
        m.name.includes('codellama') || 
        m.name.includes('deepseek') || 
        m.name.includes('qwen2.5-coder') ||
        m.name.includes('code') ||
        m.name.includes('gemma3')
      );
      
      if (!hasCodingModel) {
        console.log('   - Consider pulling a coding-specific model:');
        console.log('     ollama pull gemma3:4b');
      }
      
      console.log('\\n   Available models:');
      models.forEach(model => {
        const isRecommended = model.name.includes('gemma3') || 
                             model.name.includes('codellama') || 
                             model.name.includes('qwen2.5-coder');
        const icon = isRecommended ? '⭐' : '  ';
        console.log(`   ${icon} ${model.name}`);
      });
    }
    
  } catch (error) {
    console.log(chalk.red(`❌ Error: ${error.message}`));
    
    if (error.message.includes('Ollama not found')) {
      console.log(chalk.yellow('\\n💡 Ollama is not installed or not in PATH'));
      console.log('   - macOS: brew install ollama');
      console.log('   - Linux: curl -fsSL https://ollama.ai/install.sh | sh');
      console.log('   - Windows: Download from https://ollama.ai/');
    } else if (error.message.includes('ECONNREFUSED')) {
      console.log(chalk.yellow('\\n💡 Ollama server is not running'));
      console.log('   - Start with: ollama serve');
      console.log('   - Or start Ollama application on Windows');
    }
  }
}

async function testOllamaCommand() {
  return new Promise((resolve, reject) => {
    const ollama = spawn('ollama', ['--version'], { stdio: 'pipe' });
    let output = '';

    ollama.stdout.on('data', (data) => {
      output += data.toString();
    });

    ollama.stderr.on('data', (data) => {
      output += data.toString();
    });

    ollama.on('close', (code) => {
      if (code === 0) {
        console.log(chalk.green(`   ✅ Ollama is available: ${output.trim()}`));
        resolve();
      } else {
        reject(new Error('Ollama not found'));
      }
    });

    ollama.on('error', (error) => {
      reject(new Error(`Ollama not found: ${error.message}`));
    });

    setTimeout(() => {
      ollama.kill();
      reject(new Error('Ollama command timeout'));
    }, 5000);
  });
}

async function listModels() {
  return new Promise((resolve, reject) => {
    const ollama = spawn('ollama', ['list'], { stdio: 'pipe' });
    let stdout = '';
    let stderr = '';

    ollama.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    ollama.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    ollama.on('close', (code) => {
      if (code === 0) {
        const models = parseModelsList(stdout);
        console.log(chalk.green(`   ✅ Found ${models.length} model(s)`));
        
        if (models.length > 0) {
          console.log(chalk.gray('   Available models:'));
          models.forEach(model => {
            console.log(chalk.gray(`     - ${model.name}`));
          });
        } else {
          console.log(chalk.yellow('   ⚠️  No models found'));
        }
        
        resolve(models);
      } else {
        reject(new Error(`Failed to list models: ${stderr}`));
      }
    });

    ollama.on('error', (error) => {
      reject(new Error(`Failed to list models: ${error.message}`));
    });

    setTimeout(() => {
      ollama.kill();
      reject(new Error('List models timeout'));
    }, 10000);
  });
}

async function testModelGeneration(modelName) {
  return new Promise((resolve, reject) => {
    const ollama = spawn('ollama', ['run', modelName, '--prompt', 'Say "Hello"'], { stdio: 'pipe' });
    let stdout = '';
    let stderr = '';

    ollama.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    ollama.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    ollama.on('close', (code) => {
      if (code === 0) {
        console.log(chalk.green(`   ✅ Model ${modelName} is working`));
        resolve();
      } else {
        console.log(chalk.yellow(`   ⚠️  Model ${modelName} test failed: ${stderr}`));
        resolve(); // Don't reject, just warn
      }
    });

    ollama.on('error', (error) => {
      console.log(chalk.red(`   ❌ Model ${modelName} test error: ${error.message}`));
      resolve(); // Don't reject, just warn
    });

    setTimeout(() => {
      ollama.kill();
      console.log(chalk.yellow(`   ⚠️  Model ${modelName} test timeout`));
      resolve();
    }, 30000);
  });
}

function parseModelsList(stdout) {
  const models = [];
  const lines = stdout.trim().split('\\n');
  
  // Skip header line
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line) {
      const parts = line.split(/\\s+/);
      if (parts.length >= 2) {
        models.push({
          name: parts[0],
          size: parts.slice(1).join(' ')
        });
      }
    }
  }
  
  return models;
}

if (require.main === module) {
  diagnoseOllama().catch(console.error);
}

module.exports = diagnoseOllama;