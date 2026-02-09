const fs = require('fs').promises;
const path = require('path');
const { glob } = require('glob');
const { execSync } = require('child_process');

class FileSystemTools {
  static async readFile(filePath) {
    try {
      const absolutePath = path.resolve(filePath);
      const content = await fs.readFile(absolutePath, 'utf8');
      const lines = content.split('\n');
      
      return {
        content: content,
        lines: lines,
        lineCount: lines.length,
        absolutePath: absolutePath
      };
    } catch (error) {
      throw new Error(`Failed to read file ${filePath}: ${error.message}`);
    }
  }

  static async writeFile(filePath, content) {
    try {
      const absolutePath = path.resolve(filePath);
      await fs.writeFile(absolutePath, content, 'utf8');
      return { success: true, absolutePath };
    } catch (error) {
      throw new Error(`Failed to write file ${filePath}: ${error.message}`);
    }
  }

  static async editFile(filePath, oldString, newString, options = {}) {
    try {
      const { content } = await this.readFile(filePath);
      
      if (options.replaceAll) {
        if (!content.includes(oldString)) {
          throw new Error(`String "${oldString}" not found in file`);
        }
        const newContent = content.split(oldString).join(newString);
        await this.writeFile(filePath, newContent);
        return { success: true, replacements: (content.match(new RegExp(oldString, 'g')) || []).length };
      } else {
        const index = content.indexOf(oldString);
        if (index === -1) {
          throw new Error(`String "${oldString}" not found in file`);
        }
        
        // Check if oldString appears multiple times
        const occurrences = (content.match(new RegExp(this.escapeRegExp(oldString), 'g')) || []).length;
        if (occurrences > 1) {
          throw new Error(`String "${oldString}" found ${occurrences} times. Use replaceAll: true or provide more context.`);
        }
        
        const newContent = content.replace(oldString, newString);
        await this.writeFile(filePath, newContent);
        return { success: true, replacements: 1 };
      }
    } catch (error) {
      throw new Error(`Failed to edit file ${filePath}: ${error.message}`);
    }
  }

  static escapeRegExp(string) {
    return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  static async globFiles(pattern, searchPath = process.cwd()) {
    try {
      // Use the promise-based glob with proper async/await
      const files = await new Promise((resolve, reject) => {
        glob(pattern, { 
          cwd: searchPath,
          absolute: true,
          nodir: true,
          ignore: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/build/**']
        }, (err, files) => {
          if (err) reject(err);
          else resolve(files || []);
        });
      });
      
      // Ensure we always return an array
      const fileArray = Array.isArray(files) ? files : [];
      return fileArray.sort();
    } catch (error) {
      throw new Error(`Failed to glob files with pattern "${pattern}": ${error.message}`);
    }
  }

  static async searchInFiles(pattern, searchPath = process.cwd(), filePattern = null) {
    try {
      const files = await this.globFiles(filePattern || '**/*', searchPath);
      const results = [];
      
      for (const file of files) {
        try {
          const { content } = await this.readFile(file);
          const regex = new RegExp(pattern, 'g');
          const matches = [];
          let match;
          
          const lines = content.split('\n');
          for (let i = 0; i < lines.length; i++) {
            const lineMatches = [...lines[i].matchAll(regex)];
            if (lineMatches.length > 0) {
              matches.push({
                line: i + 1,
                text: lines[i],
                matches: lineMatches.map(m => m.index)
              });
            }
          }
          
          if (matches.length > 0) {
            results.push({
              file: file,
              matches: matches
            });
          }
        } catch (error) {
          // Skip files that can't be read
          continue;
        }
      }
      
      return results;
    } catch (error) {
      throw new Error(`Failed to search in files: ${error.message}`);
    }
  }

  static async listDirectory(dirPath = process.cwd()) {
    try {
      const items = await fs.readdir(dirPath, { withFileTypes: true });
      return items.map(item => ({
        name: item.name,
        isDirectory: item.isDirectory(),
        isFile: item.isFile(),
        path: path.join(dirPath, item.name)
      }));
    } catch (error) {
      throw new Error(`Failed to list directory ${dirPath}: ${error.message}`);
    }
  }

  static async createDirectory(dirPath) {
    try {
      const absolutePath = path.resolve(dirPath);
      await fs.mkdir(absolutePath, { recursive: true });
      return { success: true, absolutePath };
    } catch (error) {
      throw new Error(`Failed to create directory ${dirPath}: ${error.message}`);
    }
  }

  static async getFileStats(filePath) {
    try {
      const absolutePath = path.resolve(filePath);
      const stats = await fs.stat(absolutePath);
      
      return {
        size: stats.size,
        modified: stats.mtime,
        created: stats.birthtime,
        isDirectory: stats.isDirectory(),
        isFile: stats.isFile()
      };
    } catch (error) {
      throw new Error(`Failed to get stats for ${filePath}: ${error.message}`);
    }
  }

  static async deletePath(targetPath) {
    try {
      const absolutePath = path.resolve(targetPath);
      const stats = await fs.stat(absolutePath);
      
      if (stats.isDirectory()) {
        await fs.rmdir(absolutePath, { recursive: true });
      } else {
        await fs.unlink(absolutePath);
      }
      
      return { success: true, absolutePath };
    } catch (error) {
      throw new Error(`Failed to delete ${targetPath}: ${error.message}`);
    }
  }
}

module.exports = FileSystemTools;