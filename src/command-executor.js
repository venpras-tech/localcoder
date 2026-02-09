const { spawn, exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);

class CommandExecutor {
  constructor(options = {}) {
    this.defaultTimeout = options.timeout || 30000;
    this.defaultShell = options.shell || true;
  }

  async executeCommand(command, options = {}) {
    const {
      cwd = process.cwd(),
      timeout = this.defaultTimeout,
      shell = this.defaultShell,
      env = process.env,
      realtime = false,
      onCancel = null
    } = options;

    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      
      const child = spawn(command, [], {
        cwd,
        shell,
        env,
        stdio: ['pipe', 'pipe', 'pipe']
      });

      let stdout = '';
      let stderr = '';
      let isKilled = false;

      // Real-time output handling
      if (realtime) {
        child.stdout.on('data', (data) => {
          const chunk = data.toString();
          stdout += chunk;
          process.stdout.write(chalk.gray(chunk));
        });

        child.stderr.on('data', (data) => {
          const chunk = data.toString();
          stderr += chunk;
          process.stderr.write(chalk.red(chunk));
        });
      } else {
        child.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        child.stderr.on('data', (data) => {
          stderr += data.toString();
        });
      }

      // Dynamic timeout that extends if command is still producing output
      let timeoutId = setTimeout(() => {
        if (!isKilled) {
          child.kill('SIGTERM');
          isKilled = true;
          reject(new Error(`Command timed out after ${timeout}ms`));
        }
      }, timeout);

      // Reset timeout on activity
      const resetTimeout = () => {
        if (!isKilled) {
          clearTimeout(timeoutId);
          timeoutId = setTimeout(() => {
            if (!isKilled) {
              child.kill('SIGTERM');
              isKilled = true;
              reject(new Error(`Command timed out after ${timeout}ms`));
            }
          }, timeout);
        }
      };

      child.stdout.on('data', resetTimeout);
      child.stderr.on('data', resetTimeout);

      child.on('close', (code, signal) => {
        clearTimeout(timeoutId);
        const endTime = Date.now();
        
        resolve({
          code,
          signal,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          executionTime: endTime - startTime,
          command,
          cwd,
          killed: isKilled
        });
      });

      child.on('error', (error) => {
        clearTimeout(timeoutId);
        reject(new Error(`Failed to execute command: ${error.message}`));
      });

      // Provide cancellation method
      if (onCancel) {
        onCancel(() => {
          if (!isKilled) {
            child.kill('SIGKILL');
            isKilled = true;
            clearTimeout(timeoutId);
            console.log(chalk.yellow('\\n⚠️  Command cancelled by user'));
          }
        });
      }
    });
  }

  async executeCommandWithInput(command, input, options = {}) {
    const {
      cwd = process.cwd(),
      timeout = this.defaultTimeout,
      shell = this.defaultShell,
      env = process.env
    } = options;

    return new Promise((resolve, reject) => {
      const startTime = Date.now();
      
      const child = spawn(command, [], {
        cwd,
        shell,
        env,
        stdio: ['pipe', 'pipe', 'pipe']
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      // Send input to the process
      if (input) {
        child.stdin.write(input);
        child.stdin.end();
      }

      const timer = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error(`Command timed out after ${timeout}ms`));
      }, timeout);

      child.on('close', (code, signal) => {
        clearTimeout(timer);
        const endTime = Date.now();
        
        resolve({
          code,
          signal,
          stdout: stdout.trim(),
          stderr: stderr.trim(),
          executionTime: endTime - startTime,
          command,
          cwd,
          input
        });
      });

      child.on('error', (error) => {
        clearTimeout(timer);
        reject(new Error(`Failed to execute command: ${error.message}`));
      });
    });
  }

  async executeParallel(commands, options = {}) {
    const { maxConcurrency = 5 } = options;
    
    const results = [];
    for (let i = 0; i < commands.length; i += maxConcurrency) {
      const batch = commands.slice(i, i + maxConcurrency);
      const batchPromises = batch.map(cmd => 
        this.executeCommand(cmd.command || cmd, cmd.options || {})
      );
      
      try {
        const batchResults = await Promise.all(batchPromises);
        results.push(...batchResults);
      } catch (error) {
        // For parallel execution, we collect errors rather than rejecting
        results.push({ error: error.message });
      }
    }
    
    return results;
  }

  async checkCommandExists(command) {
    try {
      const checkCommand = process.platform === 'win32' 
        ? `where ${command}` 
        : `which ${command}`;
      
      await this.executeCommand(checkCommand);
      return true;
    } catch {
      return false;
    }
  }

  async getSystemInfo() {
    const commands = [
      { name: 'node', command: 'node --version' },
      { name: 'npm', command: 'npm --version' },
      { name: 'git', command: 'git --version' },
      { name: 'python', command: 'python --version' },
      { name: 'python3', command: 'python3 --version' }
    ];

    const info = {};
    
    for (const { name, command } of commands) {
      try {
        const result = await this.executeCommand(command);
        info[name] = result.stdout || 'Available';
      } catch {
        info[name] = 'Not found';
      }
    }

    return {
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
      commands: info
    };
  }

  async createShellSession() {
    return new ShellSession(this);
  }
}

class ShellSession {
  constructor(executor) {
    this.executor = executor;
    this.history = [];
    this.cwd = process.cwd();
  }

  async execute(command, options = {}) {
    const sessionOptions = { ...options, cwd: this.cwd };
    
    try {
      const result = await this.executor.executeCommand(command, sessionOptions);
      this.history.push({
        command,
        result,
        timestamp: new Date(),
        cwd: this.cwd
      });
      
      // Update current directory if cd command was successful
      if (command.startsWith('cd ') && result.code === 0) {
        // Extract the target directory
        const targetDir = command.substring(3).trim();
        if (targetDir) {
          try {
            require('fs').statSync(targetDir);
            this.cwd = require('path').resolve(this.cwd, targetDir);
          } catch {
            // Invalid directory, don't change cwd
          }
        }
      }
      
      return result;
    } catch (error) {
      this.history.push({
        command,
        error: error.message,
        timestamp: new Date(),
        cwd: this.cwd
      });
      throw error;
    }
  }

  getHistory() {
    return this.history;
  }

  getCurrentDirectory() {
    return this.cwd;
  }
}

module.exports = { CommandExecutor, ShellSession };