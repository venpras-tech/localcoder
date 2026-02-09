# Performance Optimization Guide

If you're experiencing timeouts with Local LLM Coder, here are several optimization strategies:

## Quick Fixes

### 1. Use a Smaller Model
```bash
# Try smaller models for faster responses
local-coder -m qwen2.5-coder:3b -i
local-coder -m codellama:7b -i
local-coder -m gemma2:9b -i
```

### 2. Increase Timeout
```bash
# Increase timeout to 5 minutes
local-coder -t 300000 -i
```

### 3. Use Simpler Prompts
- Be specific and concise
- Avoid asking for very long responses
- Break complex tasks into smaller steps

## System Optimizations

### 1. Check Available Memory
```bash
# Monitor memory usage
htop  # Linux/macOS
# or Task Manager on Windows
```

### 2. Close Unnecessary Applications
- Free up RAM for the model
- Close browser tabs and other memory-intensive apps

### 3. Use GPU Acceleration (if available)
If you have a compatible GPU:
```bash
# Install Ollama with GPU support
curl -fsSL https://ollama.ai/install.sh | sh -s -- --cuda
# or
curl -fsSL https://ollama.ai/install.sh | sh -s -- --rocm
```

## Model Recommendations for Performance

| Model | Size | Speed | Quality | Best For |
|-------|------|-------|---------|----------|
| qwen2.5-coder:1.5b | 1.5GB | ⚡ Very Fast | Good | Quick tasks |
| gemma2:9b | 5GB | 🚀 Fast | Very Good | Most tasks |
| qwen2.5-coder:7b | 4GB | ⚡ Fast | Excellent | Coding |
| codellama:13b | 7GB | 🐢 Moderate | Excellent | Complex tasks |
| codellama:34b | 20GB | 🐌 Slow | Best | Large projects |

## Advanced Configuration

### 1. Create Performance Profile
```bash
# Edit ~/.local-coder.json
{
  "model": "qwen2.5-coder:7b",
  "ollamaUrl": "http://localhost:11434",
  "workingDirectory": "/your/project",
  "timeout": 180000,
  "favoriteCommands": []
}
```

### 2. Use Stream Processing
For long operations, the tool automatically uses streaming when available.

### 3. Batch Commands
Instead of multiple requests, combine them:
```bash
local-coder -c "Create index.js, app.js, and package.json for an Express server"
```

## Troubleshooting

### If Timeouts Persist:

1. **Check Model Download Status**
   ```bash
   ollama list
   ```

2. **Monitor Ollama Logs**
   ```bash
   # Linux/macOS
   journalctl -u ollama -f
   
   # Windows
   # Check Ollama application logs
   ```

3. **Restart Ollama**
   ```bash
   pkill ollama
   ollama serve
   ```

4. **Reduce Model Complexity**
   Try smaller models first, then upgrade if needed.

### Memory Requirements:
- **1.5GB models**: 4GB RAM minimum
- **7GB models**: 8GB RAM minimum  
- **12GB models**: 16GB RAM recommended
- **34GB models**: 32GB RAM required

## Usage Tips

1. **Start Small**: Begin with smaller models for quick responses
2. **Be Specific**: Clear, concise prompts work faster
3. **Use Tool Directly**: For file operations, use specific commands
4. **Cache Results**: The tool remembers conversation context

## Best Models by Use Case:

**Fastest for simple tasks:**
- `qwen2.5-coder:1.5b`
- `gemma2:2b`

**Best balance for most coding:**
- `qwen2.5-coder:7b`
- `gemma2:9b`

**Best for complex analysis:**
- `codellama:13b`
- `codellama:13b`