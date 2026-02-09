@echo off
echo 🚀 Setting up Local LLM Coder...

REM Check Node.js installation
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ❌ Node.js is not installed. Please install Node.js first.
    echo    Visit https://nodejs.org/ to download and install Node.js
    pause
    exit /b 1
)
echo ✅ Node.js is installed

REM Check if Ollama is installed
ollama --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ⚠️  Ollama is not installed. Please download and install Ollama from https://ollama.ai/
    pause
    exit /b 1
)
echo ✅ Ollama is installed

REM Pull a coding model
echo 📥 Pulling a coding model (codellama:13b)...
ollama pull codellama:13b

REM Install Node.js dependencies
echo 📦 Installing Node.js dependencies...
npm install

REM Create configuration directory
set CONFIG_DIR=%USERPROFILE%\.local-coder
if not exist "%CONFIG_DIR%" mkdir "%CONFIG_DIR%"

REM Create default configuration
set CONFIG_FILE=%CONFIG_DIR%\config.json
if not exist "%CONFIG_FILE%" (
    echo { > "%CONFIG_FILE%"
    echo   "model": "codellama:13b", >> "%CONFIG_FILE%"
    echo   "ollamaUrl": "http://localhost:11434", >> "%CONFIG_FILE%"
    echo   "workingDirectory": "%CD%", >> "%CONFIG_FILE%"
    echo   "favoriteCommands": [] >> "%CONFIG_FILE%"
    echo } >> "%CONFIG_FILE%"
    echo ✅ Configuration created at %CONFIG_FILE%
)

REM Run tests
echo 🧪 Running tests...
npm test

echo.
echo 🎉 Setup complete!
echo.
echo To start using Local LLM Coder:
echo   npm start                    # Start interactive mode
echo   npm run dev                  # Development mode
echo   local-coder --interactive    # Direct CLI usage
echo.
echo Make sure Ollama is running before using the tool:
echo   ollama serve
echo.
pause