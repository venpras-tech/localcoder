# Local LLM Coder

A powerful AI coding assistant that uses local Ollama models to help with software development tasks. This tool provides a CLI interface similar to other AI coding assistants but runs entirely on your local machine.

## Features

- 🤖 **Local AI Processing**: Uses Ollama for completely offline AI assistance
- 📁 **File Operations**: Read, write, edit, search, and manage files
- 🖥️ **Command Execution**: Run shell commands and scripts
- 🔍 **Code Understanding**: Analyze and explain code
- 🛠️ **Development Tasks**: Build, test, and maintain projects
- 💬 **Interactive Mode**: Chat interface for complex conversations
- ⚡ **Batch Operations**: Execute multiple commands in parallel

## Prerequisites

1. **Node.js** (version 16 or higher)
2. **Ollama** installed and running
3. **A coding model** pulled in Ollama (recommended: `codellama`)

## Installation

### 1. Install Ollama

```bash
# macOS
brew install ollama

# Linux
curl -fsSL https://ollama.ai/install.sh | sh

# Windows
# Download from https://ollama.ai/
```

### 2. Start Ollama Server

```bash
ollama serve
```

### 3. Pull a Coding Model

```bash
ollama pull codellama
# or
ollama pull deepseek-coder
# or
ollama pull qwen2.5-coder
```

### 4. Install Local Coder

```bash
# Clone this repository
git clone <repository-url>
cd local-llm-coder

# Install dependencies
npm install

# Make the CLI executable (npm link for development)
npm link
```

## Usage

### OpenCode Interface (Default)

The new OpenCode-style interface provides an intuitive menu-driven experience:

```bash
# Launch the OpenCode interface (default)
local-coder

# Or explicitly specify OpenCode interface
local-coder
```

**Features:**
- 💬 **Chat Mode**: Interactive AI conversation with code assistance
- 📁 **File Explorer**: Browse, view, edit, and manage files
- 🔧 **Command Execution**: Run shell commands and scripts
- ⚙️ **Settings**: Configure models, directories, and preferences

### Legacy Interactive Mode

For users who prefer the classic CLI interface:

```bash
local-coder --interactive
# or simply
local-coder -i
```

### Single Command Mode

Execute a single command and exit:

```bash
local-coder --command "Create a React component for a user profile"
# or simply
local-coder -c "Explain the main function in src/index.js"
```

### Options

- `-m, --model <model>`: Specify Ollama model (default: `gemma3:4b`)
- `-u, --url <url>`: Ollama server URL (default: `http://localhost:11434`)
- `-d, --directory <dir>`: Working directory (default: current directory)
- `-i, --interactive`: Start in legacy interactive mode
- `-c, --command <cmd>`: Execute single command and exit
- `--legacy`: Use legacy CLI interface instead of OpenCode interface
- `-t, --timeout <ms>`: Request timeout in milliseconds (default: 5 minutes)

## Available Capabilities

### OpenCode Interface Features

#### 💬 Chat Mode
- Interactive AI conversation with code assistance
- Real-time tool execution and results
- Context-aware responses
- Continuous conversation support

#### 📁 File Explorer
- Browse directories and files
- View file contents with line numbers
- Edit files line-by-line
- Ask AI questions about specific files
- Navigate between directories

#### 🔧 Command Execution
- Run shell commands with real-time output
- Execute scripts and batch operations
- Install dependencies and run builds
- Git operations and version control

#### ⚙️ Settings & Configuration
- Switch between Ollama models
- Change working directory
- View connection status and health
- Monitor performance metrics

### File Operations
- Read file contents
- Write new files
- Edit existing files
- Search for files using patterns
- Search text within files
- Create and delete directories

### Command Execution
- Run shell commands
- Execute scripts
- Install dependencies
- Run tests and builds
- Git operations

### Code Assistance
- Generate code snippets
- Explain code functionality
- Debug issues
- Refactor code
- Add tests
- Optimize performance

## Interactive Commands

Once in interactive mode, you can use these special commands:

- `help` - Show available commands
- `clear` - Clear conversation history
- `models` - List available Ollama models
- `switch <model>` - Switch to a different model
- `exit` - Exit the program

## Example Usage

### 1. Create a New React Component

```
local-coder> Create a React component for a user profile card with name, email, and avatar
```

### 2. Debug an Issue

```
local-coder> I'm getting a "Cannot read property 'map' of undefined" error in my UserList component
```

### 3. Add Tests

```
local-coder> Write unit tests for the calculateTotal function in src/utils/math.js
```

### 4. Project Setup

```
local-coder> Set up a new Node.js project with Express and TypeScript
```

### 5. Code Refactoring

```
local-coder> Refactor the getUserData function to use async/await instead of promises
```

## Configuration

The tool creates a configuration file at `~/.local-coder.json` with default settings:

```json
{
  "model": "codellama",
  "ollamaUrl": "http://localhost:11434",
  "workingDirectory": "/path/to/current/directory",
  "favoriteCommands": []
}
```

## Development

### Running Tests

```bash
npm test
```

### Development Mode

```bash
npm run dev
```

### Project Structure

```
local-llm-coder/
├── bin/
│   └── local-coder.js          # CLI entry point
├── src/
│   ├── agent.js                # Main agent logic
│   ├── ollama-client.js        # Ollama API client
│   ├── filesystem-tools.js     # File operations
│   ├── command-executor.js     # Command execution
│   └── index.js                # Main application entry
├── test/
│   └── test.js                 # Test suite
├── package.json                # Dependencies and scripts
└── README.md                   # This file
```

## Troubleshooting

### Connection Issues

If you see "Failed to connect to Ollama":

1. Make sure Ollama is running: `ollama serve`
2. Check if the server is accessible: `curl http://localhost:11434/api/tags`
3. Verify the model is installed: `ollama list`

### Model Issues

If the AI doesn't respond well:

1. Try a different model: `local-coder -m deepseek-coder`
2. Pull a newer model: `ollama pull qwen2.5-coder:7b`
3. Check model compatibility with your system

### Performance

For better performance:

1. Use smaller models for faster responses
2. Ensure you have enough RAM (8GB+ recommended)
3. Consider using GPU acceleration if available

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## License

MIT License - see LICENSE file for details.

## Support

If you encounter issues:

1. Check the troubleshooting section
2. Verify Ollama is properly installed and running
3. Ensure you have a compatible model pulled
4. Create an issue in the repository with details about your setup

---

Enjoy coding with your local AI assistant! 🚀