const chalk = require('chalk');
const diff = require('diff');

class DiffViewer {
  constructor(options = {}) {
    this.contextLines = options.contextLines || 3;
    this.showLineNumbers = options.showLineNumbers !== false;
    this.useColors = options.useColors !== false;
    this.compact = options.compact || false;
    this.showStats = options.showStats !== false;
    this.wordDiff = options.wordDiff || false;
    this.colorScheme = options.colorScheme || 'default';
    
    // Define color schemes
    this.colorSchemes = {
      default: {
        added: chalk.green,
        removed: chalk.red,
        context: chalk.white,
        header: chalk.cyan,
        meta: chalk.gray,
        highlight: chalk.yellow
      },
      dark: {
        added: chalk.greenBright,
        removed: chalk.redBright,
        context: chalk.gray,
        header: chalk.blue,
        meta: chalk.dim,
        highlight: chalk.yellowBright
      },
      minimal: {
        added: chalk.green,
        removed: chalk.red,
        context: chalk.reset,
        header: chalk.blue,
        meta: chalk.gray,
        highlight: chalk.reset
      }
    };
    
    this.colors = this.colorSchemes[this.colorScheme] || this.colorSchemes.default;
  }

  showDiff(oldContent, newContent, filePath = '', options = {}) {
    const opts = { ...options, useColors: this.useColors, compact: this.compact };
    
    if (!oldContent && !newContent) {
      console.log(this.useColors ? chalk.gray('No content to compare') : 'No content to compare');
      return;
    }

    if (!oldContent) {
      this.displayNewFile(newContent, filePath, opts);
      return;
    }

    if (!newContent) {
      this.displayDeletedFile(oldContent, filePath, opts);
      return;
    }

    // Show stats if enabled
    if (this.showStats) {
      this.showFileStats(oldContent, newContent, filePath);
    }

    if (this.wordDiff && !opts.compact) {
      this.showWordDiff(oldContent, newContent, filePath, opts);
    } else {
      this.showLineDiff(oldContent, newContent, filePath, opts);
    }
  }

  displayNewFile(content, filePath, options) {
    const icon = options.useColors ? '📄' : '[NEW]';
    const message = `${icon} New file: ${filePath}`;
    console.log(options.useColors ? chalk.green(message) : message);
    
    if (content) {
      const lines = content.split('\n');
      lines.forEach((line, index) => {
        const prefix = options.useColors ? chalk.green('+') : '+';
        const lineNumber = options.showLineNumbers ? String(index + 1).padStart(4) + ': ' : '';
        const output = prefix + ' ' + lineNumber + line;
        console.log(options.useColors ? output : output.replace(/[+\x1b\[[0-9;]*m]/g, ''));
      });
    }
  }

  displayDeletedFile(content, filePath, options) {
    const icon = options.useColors ? '🗑️' : '[DEL]';
    const message = `${icon} Deleted file: ${filePath}`;
    console.log(options.useColors ? chalk.red(message) : message);
    
    if (content) {
      const lines = content.split('\n');
      lines.forEach((line, index) => {
        const prefix = options.useColors ? chalk.red('-') : '-';
        const lineNumber = options.showLineNumbers ? String(index + 1).padStart(4) + ': ' : '';
        const output = prefix + ' ' + lineNumber + line;
        console.log(options.useColors ? output : output.replace(/[-\x1b\[[0-9;]*m]/g, ''));
      });
    }
  }

  showLineDiff(oldContent, newContent, filePath, options) {
    const lines = diff.createPatch(
      filePath || 'file',
      oldContent,
      newContent,
      '',
      '',
      { context: this.contextLines }
    );

    this.displayLineDiff(lines, filePath, options);
  }

  showWordDiff(oldContent, newContent, filePath, options) {
    const oldLines = oldContent.split('\n');
    const newLines = newContent.split('\n');
    const maxLines = Math.max(oldLines.length, newLines.length);
    
    this.displayDiffHeader(filePath, options);
    
    for (let i = 0; i < maxLines; i++) {
      const oldLine = oldLines[i] || '';
      const newLine = newLines[i] || '';
      
      if (oldLine === newLine) {
        this.displayContextLine(newLine, i + 1, options);
      } else {
        this.displayWordDiffLine(oldLine, newLine, i + 1, options);
      }
    }
  }

  displayWordDiffLine(oldLine, newLine, lineNumber, options) {
    const wordDiff = diff.diffWords(oldLine, newLine);
    
    // Show removed line
    if (oldLine) {
      const prefix = options.useColors ? this.colors.removed('-') : '-';
      const lineNum = options.showLineNumbers ? String(lineNumber).padStart(4) : '';
      const content = options.useColors ? 
        wordDiff.map(part => part.removed ? this.colors.removed(part.value) : part.value).join('') :
        wordDiff.map(part => part.value).join('');
      console.log(prefix + ' ' + lineNum + content);
    }
    
    // Show added line
    if (newLine) {
      const prefix = options.useColors ? this.colors.added('+') : '+';
      const lineNum = options.showLineNumbers ? String(lineNumber).padStart(4) : '';
      const content = options.useColors ? 
        wordDiff.map(part => part.added ? this.colors.added(part.value) : part.value).join('') :
        wordDiff.map(part => part.value).join('');
      console.log(prefix + ' ' + lineNum + content);
    }
  }

  displayContextLine(line, lineNumber, options) {
    const prefix = options.useColors ? this.colors.context(' ') : ' ';
    const lineNum = options.showLineNumbers ? String(lineNumber).padStart(4) : '';
    console.log(prefix + ' ' + lineNum + line);
  }

  displayLineDiff(patchLines, filePath, options) {
    const lines = patchLines.split('\n');
    let oldLineNumber = 0;
    let newLineNumber = 0;
    let inHunk = false;

    this.displayDiffHeader(filePath, options);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      if (line.startsWith('@@')) {
        // Parse hunk header to get line numbers
        const match = line.match(/@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
        if (match) {
          oldLineNumber = parseInt(match[1]);
          newLineNumber = parseInt(match[2]);
        }
        
        if (!options.compact) {
          console.log(options.useColors ? this.colors.header(line) : line);
        }
        inHunk = true;
        continue;
      }

      if (line.startsWith('---') || line.startsWith('+++')) {
        if (!options.compact) {
          console.log(options.useColors ? this.colors.meta(line) : line);
        }
        continue;
      }

      if (line === '' || line.startsWith('\\ ')) {
        continue;
      }

      if (inHunk) {
        if (line.startsWith('+')) {
          newLineNumber++;
          const lineNumberStr = options.showLineNumbers ? this.formatLineNumber(newLineNumber, '+', options) : '';
          const content = options.useColors ? 
            this.colors.added(line.substring(1)) : 
            line.substring(1);
          console.log((options.useColors ? this.colors.added('+') : '+') + lineNumberStr + content);
        } else if (line.startsWith('-')) {
          oldLineNumber++;
          const lineNumberStr = options.showLineNumbers ? this.formatLineNumber(oldLineNumber, '-', options) : '';
          const content = options.useColors ? 
            this.colors.removed(line.substring(1)) : 
            line.substring(1);
          console.log((options.useColors ? this.colors.removed('-') : '-') + lineNumberStr + content);
        } else {
          oldLineNumber++;
          newLineNumber++;
          const lineNumberStr = options.showLineNumbers ? this.formatLineNumber(newLineNumber, ' ', options) : '';
          const content = options.useColors ? 
            this.colors.context(line.substring(1)) : 
            line.substring(1);
          console.log((options.useColors ? this.colors.context(' ') : ' ') + lineNumberStr + content);
        }
      }
    }
  }

  displayDiffHeader(filePath, options) {
    if (filePath) {
      const icon = options.useColors ? '📝' : '[DIFF]';
      const message = `\n${icon} Changes in ${filePath}:`;
      console.log(options.useColors ? chalk.blue(message) : message);
    }
  }

  formatLineNumber(lineNumber, type, options) {
    if (!this.showLineNumbers) {
      return '';
    }

    const number = String(lineNumber).padStart(4, ' ');
    const separator = options.useColors && !options.compact ? '│' : '|';
    return ` ${number}${separator} `;
  }

  showFileStats(oldContent, newContent, filePath) {
    const oldLines = oldContent ? oldContent.split('\n').length : 0;
    const newLines = newContent ? newContent.split('\n').length : 0;
    const added = Math.max(0, newLines - oldLines);
    const removed = Math.max(0, oldLines - newLines);

    const icon = this.useColors ? '📊' : '[STATS]';
    const header = `${icon} ${filePath || 'File'} stats:`;
    console.log(this.useColors ? chalk.blue(header) : header);
    
    if (added > 0) {
      const message = `  +${added} lines added`;
      console.log(this.useColors ? this.colors.added(message) : message);
    }
    if (removed > 0) {
      const message = `  -${removed} lines removed`;
      console.log(this.useColors ? this.colors.removed(message) : message);
    }
    if (added === 0 && removed === 0) {
      const message = '  No changes in line count';
      console.log(this.useColors ? this.colors.context(message) : message);
    }
    
    const totalMessage = `  Total: ${newLines} lines`;
    console.log(this.useColors ? this.colors.meta(totalMessage) : totalMessage);
  }

  showSimpleDiff(changes) {
    const icon = this.useColors ? '📋' : '[SUMMARY]';
    const header = '\n' + icon + ' Summary of Changes:';
    console.log(this.useColors ? chalk.blue(header) : header);
    
    changes.forEach((change, index) => {
      let status;
      if (this.useColors) {
        status = change.type === 'added' ? this.colors.added('+') : 
                 change.type === 'removed' ? this.colors.removed('-') : 
                 change.type === 'modified' ? this.colors.highlight('~') : 
                 this.colors.meta('?');
      } else {
        status = change.type === 'added' ? '[+]' : 
                 change.type === 'removed' ? '[-]' : 
                 change.type === 'modified' ? '[~]' : 
                 '[?]';
      }
      
      console.log(`  ${index + 1}. ${status} ${change.filePath}`);
      
      if (change.type === 'modified' && change.stats) {
        const statsMessage = `     ${change.stats.added || 0} added, ${change.stats.removed || 0} removed`;
        console.log(this.useColors ? this.colors.meta(statsMessage) : statsMessage);
      }
    });
  }

  // Additional methods for enhanced diff display
  showSideBySideDiff(oldContent, newContent, filePath) {
    console.log('\n' + (this.useColors ? '🔀' : '[SIDE-BY-SIDE]') + ` Side-by-side diff for ${filePath}:`);
    
    const oldLines = oldContent.split('\n');
    const newLines = newContent.split('\n');
    const maxLines = Math.max(oldLines.length, newLines.length);
    
    for (let i = 0; i < maxLines; i++) {
      const oldLine = oldLines[i] || '';
      const newLine = newLines[i] || '';
      const lineNumber = String(i + 1).padStart(4);
      
      if (oldLine === newLine) {
        const output = `${lineNumber} │ ${this.useColors ? this.colors.context(oldLine) : oldLine} │ ${this.useColors ? this.colors.context(newLine) : newLine}`;
        console.log(output);
      } else {
        const leftSide = oldLine ? `${this.useColors ? this.colors.removed('-') : '-'} ${lineNumber} │ ${this.useColors ? this.colors.removed(oldLine) : oldLine}` : `${lineNumber} │ `;
        const rightSide = newLine ? `${this.useColors ? this.colors.added('+') : '+'} ${lineNumber} │ ${this.useColors ? this.colors.added(newLine) : newLine}` : `${lineNumber} │ `;
        console.log(leftSide);
        console.log(rightSide);
      }
    }
  }

  setColorScheme(scheme) {
    if (this.colorSchemes[scheme]) {
      this.colorScheme = scheme;
      this.colors = this.colorSchemes[scheme];
    }
  }
}

module.exports = DiffViewer;