const DiffViewer = require('../src/diff-viewer');
const chalk = require('chalk');

function testBasicDiff() {
  console.log(chalk.blue('🧪 Testing Basic CLI Diff Viewer...'));
  
  const diffViewer = new DiffViewer({
    showLineNumbers: true,
    useColors: true,
    showStats: true
  });

  const oldCode = `
function calculateTotal(items) {
  let total = 0;
  for(let i = 0; i < items.length; i++) {
    total += items[i].price;
  }
  return total;
}

class ShoppingCart {
  constructor() {
    this.items = [];
  }
  
  addItem(item) {
    this.items.push(item);
  }
}`;

  const newCode = `
function calculateTotal(items) {
  return items.reduce((total, item) => total + item.price, 0);
}

class ShoppingCart {
  constructor() {
    this.items = [];
  }
  
  addItem(item) {
    this.items.push(item);
  }
  
  removeItem(itemId) {
    this.items = this.items.filter(item => item.id !== itemId);
  }
  
  getTotal() {
    return calculateTotal(this.items);
  }
}`;

  console.log(chalk.cyan('\n📝 Standard line diff:'));
  diffViewer.showDiff(oldCode, newCode, 'shopping-cart.js');
}

function testWordDiff() {
  console.log(chalk.blue('\n🧪 Testing Word-level Diff...'));
  
  const diffViewer = new DiffViewer({
    wordDiff: true,
    showLineNumbers: true,
    useColors: true
  });

  const oldText = `const calculatePrice = function(items) {
  return items.total;
};`;

  const newText = `const calculateTotal = (items) => {
  return items.reduce((sum, item) => sum + item.price, 0);
};`;

  console.log(chalk.cyan('\n📝 Word-level diff:'));
  diffViewer.showDiff(oldText, newText, 'calculator.js');
}

function testColorSchemes() {
  console.log(chalk.blue('\n🧪 Testing Different Color Schemes...'));
  
  const oldCode = `function hello() {
  console.log("Hello");
}`;
  const newCode = `function hello() {
  console.log("Hello World!");
}`;

  const schemes = ['default', 'dark', 'minimal'];
  
  schemes.forEach(scheme => {
    console.log(chalk.cyan(`\n🎨 Testing ${scheme} color scheme:`));
    const diffViewer = new DiffViewer({
      colorScheme: scheme,
      showStats: true
    });
    diffViewer.showDiff(oldCode, newCode, 'hello.js');
  });
}

function testCompactMode() {
  console.log(chalk.blue('\n🧪 Testing Compact Mode...'));
  
  const diffViewer = new DiffViewer({
    compact: true,
    showLineNumbers: false,
    useColors: true
  });

  const oldCode = `// Old code
const x = 1;
const y = 2;
const z = x + y;`;

  const newCode = `// New code
const x = 1;
const y = 3;
const z = x + y;
const result = z * 2;`;

  console.log(chalk.cyan('\n📝 Compact diff:'));
  diffViewer.showDiff(oldCode, newCode, 'compact-test.js');
}

function testNewAndDeletedFiles() {
  console.log(chalk.blue('\n🧪 Testing New and Deleted Files...'));
  
  const diffViewer = new DiffViewer({
    showLineNumbers: true,
    useColors: true
  });

  const newFileContent = `
// New configuration file
const config = {
  apiUrl: 'https://api.example.com',
  timeout: 5000,
  retries: 3
};

module.exports = config;`;

  const deletedFileContent = `
// Old deprecated file
function legacyFunction() {
  console.log('This is deprecated');
  return null;
}

module.exports = legacyFunction;`;

  console.log(chalk.cyan('\n📝 New file diff:'));
  diffViewer.showDiff(null, newFileContent, 'config.js');

  console.log(chalk.cyan('\n📝 Deleted file diff:'));
  diffViewer.showDiff(deletedFileContent, null, 'legacy.js');
}

function testSideBySideDiff() {
  console.log(chalk.blue('\n🧪 Testing Side-by-Side Diff...'));
  
  const diffViewer = new DiffViewer({
    useColors: true
  });

  const oldCode = `function calculate(a, b) {
  return a + b;
}`;
  const newCode = `function calculate(a, b, c = 0) {
  return a + b + c;
}`;

  console.log(chalk.cyan('\n📝 Side-by-side diff:'));
  diffViewer.showSideBySideDiff(oldCode, newCode, 'calculate.js');
}

function testNoColorMode() {
  console.log(chalk.blue('\n🧪 Testing No-Color Mode...'));
  
  const diffViewer = new DiffViewer({
    useColors: false,
    showLineNumbers: true,
    showStats: true
  });

  const oldCode = `function test() {
  return "old";`;
  const newCode = `function test() {
  return "new";`;

  console.log(chalk.cyan('\n📝 No-color diff:'));
  diffViewer.showDiff(oldCode, newCode, 'no-color-test.js');
}

function testSimpleDiffSummary() {
  console.log(chalk.blue('\n🧪 Testing Simple Diff Summary...'));
  
  const diffViewer = new DiffViewer({ useColors: true });

  const changes = [
    { type: 'added', filePath: 'src/new-file.js', stats: { added: 10 } },
    { type: 'removed', filePath: 'src/old-file.js', stats: { removed: 5 } },
    { type: 'modified', filePath: 'src/updated.js', stats: { added: 3, removed: 2 } }
  ];

  console.log(chalk.cyan('\n📝 Summary of changes:'));
  diffViewer.showSimpleDiff(changes);
}

// Run all tests
function runAllTests() {
  console.log(chalk.cyan('🚀 Starting Enhanced CLI Diff Viewer Tests\n'));
  
  try {
    testBasicDiff();
    testWordDiff();
    testColorSchemes();
    testCompactMode();
    testNewAndDeletedFiles();
    testSideBySideDiff();
    testNoColorMode();
    testSimpleDiffSummary();
    
    console.log(chalk.green('\n🎉 All CLI diff viewer tests completed!'));
    
  } catch (error) {
    console.error(chalk.red('❌ Test failed:'), error.message);
    console.error(error.stack);
  }
}

// Run tests if this script is executed directly
if (require.main === module) {
  runAllTests();
}

module.exports = { 
  runAllTests, 
  testBasicDiff, 
  testWordDiff, 
  testColorSchemes,
  testCompactMode,
  testNewAndDeletedFiles,
  testSideBySideDiff,
  testNoColorMode,
  testSimpleDiffSummary
};