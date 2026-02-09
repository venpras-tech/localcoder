# Task Agent

An AI-powered task automation agent that creates structured task lists from user input and executes them autonomously using prompt templates from the `src/prompt` folder.

## Features

- **Automatic Task Generation**: Uses AI to break down user requests into actionable tasks
- **Prompt Template System**: Leverages templates in `src/prompt/` for consistent behavior
- **Autonomous Execution**: Completes tasks using the existing agent framework
- **Interactive & Non-Interactive Modes**: Use as a REPL or process single requests
- **Progress Tracking**: Shows real-time task execution progress and results

## Installation

```bash
npm install
```

## Usage

### Interactive Mode (Default)

```bash
npm run task-agent
```

Or directly:

```bash
node src/task-agent-cli.js
```

### Non-Interactive Mode

```bash
node src/task-agent-cli.js --request "Create a React component for user profiles"
```

### Options

- `-m, --model <model>`: Ollama model to use (default: gemma3:4b)
- `-u, --url <url>`: Ollama server URL (default: http://localhost:11434)
- `-d, --directory <dir>`: Working directory (default: current directory)
- `-t, --timeout <timeout>`: Request timeout in milliseconds (default: 300000)
- `--no-interactive`: Run in non-interactive mode
- `--request <request>`: Single request to process (non-interactive mode)

## Commands

In interactive mode:

- `help` - Show available commands
- `status` - Show current task queue
- `clear/reset` - Clear tasks and conversation
- `exit/quit` - Exit the application
- Any other input - Process as a task request

## How It Works

1. **Task Generation**: When you provide a request, the agent uses the `generate.txt` prompt template to create a structured task list
2. **Task Execution**: Each task is executed using the existing `LocalCodeAgent` framework
3. **Progress Tracking**: Real-time feedback on task completion and results
4. **Error Handling**: Failed tasks are logged but don't stop execution of remaining tasks

## Examples

```bash
# Create a new project feature
"Add user authentication to the Express server"

# Debug and fix issues
"Debug why the tests are failing in test/user.test.js"

# Code generation
"Create a React component for displaying user profiles with avatar and bio"

# Project setup
"Set up a new Node.js project with Express, TypeScript, and testing framework"
```

## Prompt Templates

The system uses prompt templates from `src/prompt/`:

- `generate.txt` - Template for generating task lists from user input
- `title.txt` - For generating conversation titles
- `summary.txt` - For summarizing completed work
- `explore.txt` - File search specialist behavior
- `compaction.txt` - Conversation summarization

## Architecture

- `TaskListManager` - Loads and manages prompt templates
- `TaskAgent` - Coordinates task generation and execution
- `TaskExecutionEngine` - Provides the CLI interface and user interaction
- Integration with existing `LocalCodeAgent` for tool execution