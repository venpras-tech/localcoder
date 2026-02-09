#!/bin/bash

# Setup script for Local LLM Coder

echo "🚀 Setting up Local LLM Coder..."

# Check Node.js installation
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js first."
    echo "   Visit https://nodejs.org/ to download and install Node.js"
    exit 1
fi

echo "✅ Node.js is installed"

# Check if Ollama is installed
if ! command -v ollama &> /dev/null; then
    echo "⚠️  Ollama is not installed. Installing Ollama..."
    
    # Detect OS
    if [[ "$OSTYPE" == "darwin"* ]]; then
        # macOS
        if command -v brew &> /dev/null; then
            brew install ollama
        else
            echo "❌ Homebrew not found. Please install Ollama manually from https://ollama.ai/"
            exit 1
        fi
    elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
        # Linux
        curl -fsSL https://ollama.ai/install.sh | sh
    else
        echo "❌ Unsupported OS. Please install Ollama manually from https://ollama.ai/"
        exit 1
    fi
else
    echo "✅ Ollama is installed"
fi

# Start Ollama service
echo "🔄 Starting Ollama service..."
if [[ "$OSTYPE" == "darwin"* ]] || [[ "$OSTYPE" == "linux-gnu"* ]]; then
    ollama serve > /dev/null 2>&1 &
    OLLAMA_PID=$!
    echo "✅ Ollama service started (PID: $OLLAMA_PID)"
    
    # Give Ollama time to start
    sleep 3
else
    echo "⚠️  Please start Ollama manually on Windows"
fi

# Pull a coding model
echo "📥 Pulling a coding model (codellama:13b)..."
ollama pull codellama:13b

# Install Node.js dependencies
echo "📦 Installing Node.js dependencies..."
npm install

# Create configuration directory
CONFIG_DIR="$HOME/.local-coder"
mkdir -p "$CONFIG_DIR"

# Create default configuration
CONFIG_FILE="$CONFIG_DIR/config.json"
if [[ ! -f "$CONFIG_FILE" ]]; then
    cat > "$CONFIG_FILE" << EOF
{
  "model": "codellama:13b",
  "ollamaUrl": "http://localhost:11434",
  "workingDirectory": "$(pwd)",
  "favoriteCommands": []
}
EOF
    echo "✅ Configuration created at $CONFIG_FILE"
fi

# Run tests
echo "🧪 Running tests..."
npm test

echo ""
echo "🎉 Setup complete!"
echo ""
echo "To start using Local LLM Coder:"
echo "  npm start                    # Start interactive mode"
echo "  npm run dev                  # Development mode"
echo "  local-coder --interactive    # Direct CLI usage"
echo ""
echo "Make sure Ollama is running before using the tool:"
echo "  ollama serve"
echo ""