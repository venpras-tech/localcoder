const FileSystemTools = require('./filesystem-tools');
const path = require('path');
const fs = require('fs').promises;

class FileContextManager {
  constructor(options = {}) {
    this.maxContextSize = options.maxContextSize || 50000; // characters
    this.workingDirectory = options.workingDirectory || process.cwd();
    this.cache = new Map();
    this.cacheTimeout = options.cacheTimeout || 300000; // 5 minutes
  }

  async getFileContext(filePath, options = {}) {
    const cacheKey = `${filePath}:${JSON.stringify(options)}`;
    
    // Check cache first
    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      if (Date.now() - cached.timestamp < this.cacheTimeout) {
        return cached.context;
      }
    }

    try {
      const absolutePath = path.resolve(this.workingDirectory, filePath);
      const fileExists = await this.fileExists(absolutePath);
      
      if (!fileExists) {
        const context = {
          filePath: filePath,
          exists: false,
          error: 'File does not exist'
        };
        this.cache.set(cacheKey, { context, timestamp: Date.now() });
        return context;
      }

      const stats = await fs.stat(absolutePath);
      const content = await FileSystemTools.readFile(absolutePath);
      const language = this.detectLanguage(filePath);
      
      const context = {
        filePath: filePath,
        absolutePath: absolutePath,
        exists: true,
        content: content,
        size: content.length,
        lastModified: stats.mtime,
        language: language,
        extension: path.extname(filePath),
        isBinary: this.isBinaryFile(filePath, content),
        structure: this.analyzeStructure(content, language),
        imports: this.extractImports(content, language),
        exports: this.extractExports(content, language),
        functions: this.extractFunctions(content, language),
        classes: this.extractClasses(content, language)
      };

      // Truncate content if too large
      if (context.content.length > this.maxContextSize) {
        context.truncated = true;
        context.originalSize = context.content.length;
        context.content = this.truncateContent(context.content, this.maxContextSize);
      }

      this.cache.set(cacheKey, { context, timestamp: Date.now() });
      return context;
      
    } catch (error) {
      const context = {
        filePath: filePath,
        exists: false,
        error: error.message
      };
      this.cache.set(cacheKey, { context, timestamp: Date.now() });
      return context;
    }
  }

  async getMultipleFileContexts(filePaths, options = {}) {
    const contexts = await Promise.all(
      filePaths.map(filePath => this.getFileContext(filePath, options))
    );
    
    return {
      files: contexts,
      summary: this.generateMultiFileSummary(contexts)
    };
  }

  async getProjectContext(options = {}) {
    const maxFiles = options.maxFiles || 20;
    const includePattern = options.includePattern || '**/*.{js,ts,jsx,tsx,json,md}';
    const excludePattern = options.excludePattern || '**/node_modules/**';
    
    try {
      const files = await FileSystemTools.globFiles(includePattern, this.workingDirectory);
      const filteredFiles = files.filter(file => !file.match(excludePattern));
      const selectedFiles = filteredFiles.slice(0, maxFiles);
      
      const contexts = await Promise.all(
        selectedFiles.map(filePath => this.getFileContext(path.relative(this.workingDirectory, filePath)))
      );
      
      return {
        files: contexts,
        summary: {
          totalFiles: contexts.length,
          languages: this.getLanguageDistribution(contexts),
          totalSize: contexts.reduce((sum, ctx) => sum + (ctx.size || 0), 0)
        }
      };
      
    } catch (error) {
      return {
        files: [],
        summary: { totalFiles: 0, languages: {}, totalSize: 0 },
        error: error.message
      };
    }
  }

  generateContextPrompt(fileContext, options = {}) {
    if (!fileContext.exists) {
      return `File: ${fileContext.filePath} (does not exist)`;
    }

    let prompt = `File: ${fileContext.filePath}`;
    prompt += `\\nLanguage: ${fileContext.language}`;
    prompt += `\\nSize: ${fileContext.size} characters`;
    
    if (fileContext.truncated) {
      prompt += ` (truncated from ${fileContext.originalSize} characters)`;
    }
    
    prompt += `\\nLast Modified: ${fileContext.lastModified.toISOString()}`;
    
    if (fileContext.imports && fileContext.imports.length > 0) {
      prompt += `\\nImports: ${fileContext.imports.join(', ')}`;
    }
    
    if (fileContext.exports && fileContext.exports.length > 0) {
      prompt += `\\nExports: ${fileContext.exports.join(', ')}`;
    }
    
    if (fileContext.functions && fileContext.functions.length > 0) {
      prompt += `\\nFunctions: ${fileContext.functions.join(', ')}`;
    }
    
    if (fileContext.classes && fileContext.classes.length > 0) {
      prompt += `\\nClasses: ${fileContext.classes.join(', ')}`;
    }
    
    prompt += `\\n\\n--- Content ---\\n${fileContext.content}`;
    
    if (options.includeInstructions) {
      prompt += `\\n\\n--- Instructions ---\\n`;
      prompt += `When making changes to this file:`;
      prompt += `\\n- Follow the existing code style and conventions`;
      prompt += `\\n- Maintain the current imports/exports structure`;
      prompt += `\\n- Preserve existing functionality unless explicitly asked to modify`;
      prompt += `\\n- Use the same ${fileContext.language} patterns and best practices`;
    }
    
    return prompt;
  }

  detectLanguage(filePath) {
    const ext = path.extname(filePath).toLowerCase();
    const languageMap = {
      '.js': 'javascript',
      '.jsx': 'react',
      '.ts': 'typescript',
      '.tsx': 'react-typescript',
      '.py': 'python',
      '.java': 'java',
      '.cpp': 'cpp',
      '.c': 'c',
      '.cs': 'csharp',
      '.php': 'php',
      '.rb': 'ruby',
      '.go': 'go',
      '.rs': 'rust',
      '.swift': 'swift',
      '.kt': 'kotlin',
      '.html': 'html',
      '.css': 'css',
      '.scss': 'scss',
      '.sass': 'sass',
      '.less': 'less',
      '.json': 'json',
      '.xml': 'xml',
      '.yaml': 'yaml',
      '.yml': 'yaml',
      '.md': 'markdown',
      '.txt': 'text',
      '.sql': 'sql',
      '.sh': 'shell',
      '.bash': 'bash',
      '.zsh': 'zsh'
    };
    
    return languageMap[ext] || 'unknown';
  }

  analyzeStructure(content, language) {
    const lines = content.split('\\n');
    const nonEmptyLines = lines.filter(line => line.trim().length > 0);
    const commentLines = lines.filter(line => {
      const trimmed = line.trim();
      return trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*') || 
             trimmed.startsWith('#') || trimmed.startsWith('<!--') || trimmed.startsWith('"""');
    });
    
    return {
      totalLines: lines.length,
      nonEmptyLines: nonEmptyLines.length,
      commentLines: commentLines.length,
      complexity: Math.min(100, Math.round((nonEmptyLines.length / lines.length) * 100))
    };
  }

  extractImports(content, language) {
    const imports = [];
    const lines = content.split('\\n');
    
    lines.forEach(line => {
      const trimmed = line.trim();
      
      if (language === 'javascript' || language === 'typescript' || language === 'react' || language === 'react-typescript') {
        const importMatch = trimmed.match(/^(import|const\\s+\\w+\\s*=\\s*require)\\s+['"]([^'"]+)['"]/);
        if (importMatch) {
          imports.push(importMatch[2]);
        }
      } else if (language === 'python') {
        const importMatch = trimmed.match(/^(import|from)\\s+([^\\s]+)/);
        if (importMatch) {
          imports.push(importMatch[2]);
        }
      }
      // Add more language patterns as needed
    });
    
    return imports;
  }

  extractExports(content, language) {
    const exports = [];
    const lines = content.split('\\n');
    
    lines.forEach(line => {
      const trimmed = line.trim();
      
      if (language === 'javascript' || language === 'typescript' || language === 'react' || language === 'react-typescript') {
        const exportMatch = trimmed.match(/^(export\\s+(default\\s+)?(class|function|const|let|var)\\s+(\\w+)|module\\.exports\\s*=\\s*(\\w+))/);
        if (exportMatch) {
          exports.push(exportMatch[4] || exportMatch[5]);
        }
      }
      // Add more language patterns as needed
    });
    
    return exports;
  }

  extractFunctions(content, language) {
    const functions = [];
    const lines = content.split('\\n');
    
    lines.forEach(line => {
      const trimmed = line.trim();
      
      if (['javascript', 'typescript', 'react', 'react-typescript'].includes(language)) {
        const funcMatch = trimmed.match(/^(function\s+(\w+)|const\s+(\w+)\s*=\s*(?:function|\([^)]*\)\s*=>)|(\w+)\s*\([^)]*\)\s*[{])/);
        if (funcMatch) {
          functions.push(funcMatch[2] || funcMatch[3] || funcMatch[4]);
        }
      } else if (language === 'python') {
        const funcMatch = trimmed.match(/^def\s+(\w+)\s*\(/);
        if (funcMatch) {
          functions.push(funcMatch[1]);
        }
      }
      // Add more language patterns as needed
    });
    
    return functions;
  }

  extractClasses(content, language) {
    const classes = [];
    const lines = content.split('\\n');
    
    lines.forEach(line => {
      const trimmed = line.trim();
      
      if (['javascript', 'typescript', 'react', 'react-typescript'].includes(language)) {
        const classMatch = trimmed.match(/^^(export\\s+)?class\\s+(\\w+)/);
        if (classMatch) {
          classes.push(classMatch[2]);
        }
      } else if (language === 'python') {
        const classMatch = trimmed.match(/^class\\s+(\\w+)/);
        if (classMatch) {
          classes.push(classMatch[1]);
        }
      }
      // Add more language patterns as needed
    });
    
    return classes;
  }

  truncateContent(content, maxSize) {
    if (content.length <= maxSize) {
      return content;
    }
    
    const halfSize = Math.floor(maxSize / 2);
    const truncationIndicator = '\\n\\n... [CONTENT TRUNCATED] ...\\n\\n';
    
    return content.substring(0, halfSize) + truncationIndicator + content.substring(content.length - halfSize);
  }

  isBinaryFile(filePath, content) {
    const binaryExtensions = ['.jpg', '.jpeg', '.png', '.gif', '.bmp', '.ico', '.svg', '.webp',
                            '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
                            '.zip', '.tar', '.gz', '.rar', '.7z', '.exe', '.dll', '.so',
                            '.mp3', '.mp4', '.avi', '.mov', '.wav', '.flac'];
    
    const ext = path.extname(filePath).toLowerCase();
    if (binaryExtensions.includes(ext)) {
      return true;
    }
    
    // Check for null bytes in content (indicative of binary files)
    return content.includes('\\u0000');
  }

  async fileExists(filePath) {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  getLanguageDistribution(contexts) {
    const distribution = {};
    
    contexts.forEach(ctx => {
      if (ctx.exists) {
        distribution[ctx.language] = (distribution[ctx.language] || 0) + 1;
      }
    });
    
    return distribution;
  }

  generateMultiFileSummary(contexts) {
    const existingFiles = contexts.filter(ctx => ctx.exists);
    const languages = this.getLanguageDistribution(existingFiles);
    
    return {
      totalFiles: contexts.length,
      existingFiles: existingFiles.length,
      languages: languages,
      totalSize: existingFiles.reduce((sum, ctx) => sum + (ctx.size || 0), 0)
    };
  }

  clearCache() {
    this.cache.clear();
  }

  getCacheStats() {
    return {
      size: this.cache.size,
      maxSize: this.cacheTimeout
    };
  }
}

module.exports = FileContextManager;