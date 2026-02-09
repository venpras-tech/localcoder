const chalk = require('chalk');
const FileSystemTools = require('./filesystem-tools');
const path = require('path');

class CodeExplorer {
  constructor(options = {}) {
    this.workingDirectory = options.workingDirectory || process.cwd();
    this.maxResults = options.maxResults || 50;
    this.thoroughness = options.thoroughness || 'medium';
  }

  async explore(query, options = {}) {
    const thoroughness = options.thoroughness || this.thoroughness;
    
    console.log(chalk.blue(`🔍 Exploring codebase for: ${query}`));
    console.log(chalk.gray(`Thoroughness: ${thoroughness} | Working directory: ${this.workingDirectory}`));
    
    const results = {
      query,
      thoroughness,
      files: [],
      patterns: [],
      summary: ''
    };

    try {
      // Step 1: Analyze the query to determine search strategy
      const searchStrategy = this.analyzeQuery(query);
      
      // Step 2: Execute search based on strategy
      const searchResults = await this.executeSearch(searchStrategy, thoroughness);
      
      // Step 3: Analyze and categorize results
      const categorizedResults = await this.categorizeResults(searchResults, query);
      
      results.files = categorizedResults.files;
      results.patterns = categorizedResults.patterns;
      results.summary = this.generateSummary(query, categorizedResults);
      
      // Step 4: Display results
      this.displayResults(results);
      
      return results;
      
    } catch (error) {
      console.error(chalk.red('Exploration failed:'), error.message);
      throw error;
    }
  }

  analyzeQuery(query) {
    const strategy = {
      type: 'general',
      patterns: [],
      filePatterns: [],
      searchPaths: [this.workingDirectory]
    };

    const lowerQuery = query.toLowerCase();

    // Special handling for JavaScript file searches
    if (lowerQuery.includes('javascript') || lowerQuery.includes('js files')) {
      strategy.type = 'technology-search';
      strategy.filePatterns.push('**/*.{js,jsx,ts,tsx}');
    }
    // Determine if it's a file name search
    else if (lowerQuery.includes('.js') || lowerQuery.includes('.ts') || 
             lowerQuery.includes('.py') || lowerQuery.includes('.java') ||
             lowerQuery.includes('.html') || lowerQuery.includes('.css')) {
      strategy.type = 'file-search';
      const ext = query.toLowerCase().match(/\.(js|ts|py|java|html|css)/);
      if (ext) {
        strategy.filePatterns.push(`**/*${ext[0]}`);
      }
    }
    // Determine if it's a test file search
    else if (lowerQuery.includes('test') || lowerQuery.includes('spec')) {
      strategy.type = 'test-search';
      strategy.filePatterns.push('**/*{test,spec}*.{js,ts,jsx,tsx,py}');
      strategy.patterns.push(/(test|spec|describe|it\()/gi);
    }
    // Determine if it's a function/class search
    else if (lowerQuery.includes('function') || lowerQuery.includes('class') ||
             lowerQuery.includes('method') || lowerQuery.includes('def ')) {
      strategy.type = 'code-structure';
      strategy.patterns.push(/(function|class|def|const\s+\w+\s*=)/g);
    }

    // Determine if it's a specific technology search
    const techPatterns = {
      'react': [/react|jsx|tsx/gi, '**/*.{jsx,tsx}'],
      'vue': [/vue/gi, '**/*.vue'],
      'angular': [/angular/gi, '**/*.{component,service,module}.ts'],
      'node': [/node|express/gi, '**/package.json'],
      'python': [/python|django|flask/gi, '**/*.py'],
      'java': [/java|spring/gi, '**/*.java'],
      'docker': [/docker/gi, '**/{Dockerfile,docker-compose.*,*.dockerfile}'],
      'kubernetes': [/k8s|kubernetes/gi, '**/*.{yaml,yml}']
    };

    for (const [tech, patterns] of Object.entries(techPatterns)) {
      if (lowerQuery.includes(tech)) {
        strategy.type = 'technology-search';
        strategy.patterns.push(patterns[0]);
        if (patterns[1]) strategy.filePatterns.push(patterns[1]);
        break;
      }
    }

    // If no specific type detected, use general content search
    if (strategy.type === 'general') {
      strategy.patterns.push(new RegExp(query, 'gi'));
    }

    return strategy;
  }

  async executeSearch(strategy, thoroughness) {
    const results = [];

    // 1. File pattern search
    if (strategy.filePatterns.length > 0) {
      for (const pattern of strategy.filePatterns) {
        const files = await FileSystemTools.globFiles(pattern, this.workingDirectory);
        results.push(...files.slice(0, this.maxResults));
      }
    }

    // 2. Content search for different thoroughness levels
    let searchDepth = 1; // Default to shallow
    if (thoroughness === 'medium') searchDepth = 2;
    if (thoroughness === 'deep') searchDepth = 5;

    for (const pattern of strategy.patterns) {
      const searchResults = await FileSystemTools.searchInFiles(
        pattern,
        this.workingDirectory,
        this.getFilePatternForThoroughness(thoroughness)
      );
      
      results.push(...searchResults.slice(0, this.maxResults));
    }

    // Remove duplicates and convert to absolute paths
    const uniqueResults = [...new Set(results.map(r => {
      // Handle both string and object results
      const filePath = typeof r === 'string' ? r : (r.file || r);
      return path.resolve(filePath);
    }))];
    return uniqueResults.slice(0, this.maxResults);
  }

  getFilePatternForThoroughness(thoroughness) {
    switch (thoroughness) {
      case 'quick':
        return '*.{js,ts,jsx,tsx,py,java}';
      case 'medium':
        return '*.{js,ts,jsx,tsx,py,java,html,css,md,json,yml,yaml}';
      case 'deep':
        return '*';
      default:
        return '*.{js,ts,jsx,tsx,py,java,html,css,md,json,yml,yaml}';
    }
  }

  async categorizeResults(files, query) {
    const categorized = {
      files: [],
      patterns: [],
      byType: {},
      byDirectory: {}
    };

    for (const file of files) {
      try {
        const fileStats = await FileSystemTools.getFileStats(file);
        const relativePath = path.relative(this.workingDirectory, file);
        const ext = path.extname(file).toLowerCase();
        const dir = path.dirname(relativePath);

        // Categorize by file type
        if (!categorized.byType[ext]) {
          categorized.byType[ext] = [];
        }
        categorized.byType[ext].push({
          path: relativePath,
          size: fileStats.size,
          modified: fileStats.modified
        });

        // Categorize by directory
        if (!categorized.byDirectory[dir]) {
          categorized.byDirectory[dir] = [];
        }
        categorized.byDirectory[dir].push(relativePath);

        // Add to main files array with metadata
        categorized.files.push({
          path: relativePath,
          fullPath: file,
          type: ext,
          size: fileStats.size,
          modified: fileStats.modified,
          directory: dir
        });

      } catch (error) {
        // Skip files that can't be accessed
        continue;
      }
    }

    // Analyze patterns found
    categorized.patterns = this.analyzePatterns(categorized.files, query);

    return categorized;
  }

  analyzePatterns(files, query) {
    const patterns = [];

    // Common code patterns that might be relevant
    const commonPatterns = [
      { name: 'Configuration files', regex: /\.(json|yaml|yml|toml|ini|conf|config)$/i },
      { name: 'Source code', regex: /\.(js|ts|jsx|tsx|py|java|cpp|c|cs|rb|go|rs|php)$/i },
      { name: 'Web files', regex: /\.(html|css|scss|less|vue|svelte)$/i },
      { name: 'Documentation', regex: /\.(md|txt|rst|doc|docx|pdf)$/i },
      { name: 'Tests', regex: /(test|spec)\./i },
      { name: 'Build files', regex: /(webpack|vite|rollup|gulp|grunt|makefile|build)\./i }
    ];

    for (const pattern of commonPatterns) {
      const matchingFiles = files.filter(file => pattern.regex.test(file.path));
      if (matchingFiles.length > 0) {
        patterns.push({
          name: pattern.name,
          count: matchingFiles.length,
          files: matchingFiles.slice(0, 5) // Show first 5 examples
        });
      }
    }

    return patterns;
  }

  generateSummary(query, results) {
    const totalFiles = results.files.length;
    const types = Object.keys(results.byType).length;
    const directories = Object.keys(results.byDirectory).length;

    let summary = `Found ${totalFiles} files across ${types} file types and ${directories} directories.`;

    if (totalFiles === 0) {
      summary = `No files found matching "${query}". Try a broader search or check the spelling.`;
    } else if (totalFiles < 10) {
      summary += ' Limited results - consider using a more thorough search.';
    } else if (totalFiles >= this.maxResults) {
      summary += ` Results limited to ${this.maxResults} files. Use more specific search terms.`;
    }

    return summary;
  }

  displayResults(results) {
    console.log(chalk.blue('\n📊 Exploration Results:'));
    console.log(chalk.gray(results.summary));

    if (results.files.length === 0) {
      return;
    }

    // Display by patterns found
    if (results.patterns.length > 0) {
      console.log(chalk.cyan('\n🏗️  File Patterns Found:'));
      results.patterns.forEach(pattern => {
        console.log(chalk.yellow(`  ${pattern.name}: ${pattern.count} files`));
        pattern.files.forEach(file => {
          console.log(chalk.gray(`    - ${file.path}`));
        });
      });
    }

    // Display top files
    console.log(chalk.cyan('\n📁 Files Found:'));
    const displayFiles = results.files.slice(0, 20); // Show first 20
    displayFiles.forEach((file, index) => {
      const icon = this.getFileIcon(file.type);
      console.log(`${icon} ${chalk.green(file.path)} (${this.formatFileSize(file.size)})`);
    });

    if (results.files.length > 20) {
      console.log(chalk.gray(`... and ${results.files.length - 20} more files`));
    }

    // Display directory breakdown
    if (results.byDirectory && typeof results.byDirectory === 'object') {
      const dirs = Object.entries(results.byDirectory)
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, 5);

      if (dirs.length > 0) {
        console.log(chalk.cyan('\n📂 Top Directories:'));
        dirs.forEach(([dir, files]) => {
          console.log(chalk.yellow(`  ${dir}/: ${files.length} files`));
        });
      }
    }
  }

  getFileIcon(extension) {
    const iconMap = {
      '.js': '📜',
      '.ts': '📘',
      '.jsx': '⚛️',
      '.tsx': '⚛️',
      '.py': '🐍',
      '.java': '☕',
      '.html': '🌐',
      '.css': '🎨',
      '.json': '📋',
      '.md': '📝',
      '.yml': '⚙️',
      '.yaml': '⚙️',
      '.vue': '💚',
      '.test.js': '🧪',
      '.spec.js': '🧪'
    };
    return iconMap[extension] || '📄';
  }

  formatFileSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }
}

module.exports = CodeExplorer;