const CodeExplorer = require('../src/code-explorer');
const chalk = require('chalk');

async function testCodeExplorer() {
  console.log(chalk.blue('🧪 Testing Code Explorer...'));
  
  try {
    const explorer = new CodeExplorer({
      workingDirectory: process.cwd(),
      maxResults: 20
    });
    
    // Test different exploration scenarios
    const testQueries = [
      { query: 'javascript files', thoroughness: 'quick' },
      { query: 'React components', thoroughness: 'medium' },
      { query: 'test files', thoroughness: 'quick' },
      { query: 'agent.js', thoroughness: 'medium' },
      { query: 'function', thoroughness: 'deep' }
    ];
    
    for (const test of testQueries) {
      console.log(chalk.cyan(`\n🔍 Testing: "${test.query}" (${test.thoroughness})`));
      const results = await explorer.explore(test.query, { 
        thoroughness: test.thoroughness 
      });
      
      console.log(chalk.gray(`Found ${results.files.length} files`));
      
      if (results.files.length > 0) {
        console.log(chalk.green('Sample files:'));
        results.files.slice(0, 3).forEach(file => {
          console.log(chalk.gray(`  - ${file.path}`));
        });
      }
    }
    
    console.log(chalk.green('\n✅ Code Explorer tests completed'));
    
  } catch (error) {
    console.error(chalk.red('❌ Code Explorer test failed:'), error.message);
    console.error(error.stack);
  }
}

if (require.main === module) {
  testCodeExplorer();
}

module.exports = testCodeExplorer;