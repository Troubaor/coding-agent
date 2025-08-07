const WebSocket = require('ws');
const pty = require('node-pty');
const os = require('os');
const path = require('path');

// Create WebSocket server
const PORT = process.env.WS_PORT || 3003;
const wss = new WebSocket.Server({ 
  port: PORT,
  perMessageDeflate: false 
});

console.log(`🚀 PAICDE Terminal Server started on ws://localhost:${PORT}`);

wss.on('connection', (ws, req) => {
  console.log('📱 New client connected from:', req.socket.remoteAddress);

  // Determine shell based on platform
  const shell = os.platform() === 'win32' ? 'powershell.exe' : 'bash';
  
  // Spawn pseudo-terminal
  const ptyProcess = pty.spawn(shell, [], {
    name: 'xterm-256color',
    cols: 120,
    rows: 30,
    cwd: process.env.HOME || process.cwd(),
    env: {
      ...process.env,
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
      // Custom prompt for PAICDE
      PS1: '\\[\\e[36m\\]PAICDE\\[\\e[0m\\]:\\[\\e[32m\\]\\w\\[\\e[0m\\]$ ',
      // Ensure Claude Code CLI is available
      PATH: process.env.PATH + (os.platform() === 'win32' ? '' : ':/usr/local/bin:/opt/homebrew/bin')
    },
  });

  console.log('🖥️  PTY process started for client');

  // Send welcome message
  const welcomeMsg = `\x1b[36m╭─────────────────────────────────────────────────╮\x1b[0m
\x1b[36m│\x1b[0m  🚀 \x1b[1mPAICDE - Personal AI Cloud Dev Environment\x1b[0m  \x1b[36m│\x1b[0m
\x1b[36m│\x1b[0m     Terminal Server v1.0 - Ready for Action!    \x1b[36m│\x1b[0m
\x1b[36m╰─────────────────────────────────────────────────╯\x1b[0m

\x1b[32mChecking Claude Code CLI availability...\x1b[0m
`;
  
  setTimeout(() => {
    ptyProcess.write(welcomeMsg);
    ptyProcess.write('which claude 2>/dev/null && echo "✅ Claude Code CLI found" || echo "❌ Claude Code CLI not found - install with: npm install -g @anthropic/claude-3-5-sonnet"\r');
  }, 500);

  // Forward PTY output to WebSocket
  ptyProcess.onData((data) => {
    try {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    } catch (error) {
      console.error('Error sending data to client:', error);
    }
  });

  // Handle messages from WebSocket
  ws.on('message', (data) => {
    try {
      // Try to parse as JSON for special commands
      const message = JSON.parse(data.toString());
      
      if (message.type === 'resize') {
        // Handle terminal resize
        ptyProcess.resize(message.cols || 120, message.rows || 30);
        console.log(`📐 Terminal resized to ${message.cols}x${message.rows}`);
      }
    } catch (error) {
      // Not JSON, treat as regular terminal input
      ptyProcess.write(data.toString());
    }
  });

  // Handle WebSocket close
  ws.on('close', (code, reason) => {
    console.log(`📴 Client disconnected: ${code} ${reason}`);
    ptyProcess.kill();
  });

  // Handle WebSocket error
  ws.on('error', (error) => {
    console.error('WebSocket error:', error);
    ptyProcess.kill();
  });

  // Handle PTY exit
  ptyProcess.onExit((exitCode, signal) => {
    console.log(`💀 PTY process exited: code=${exitCode}, signal=${signal}`);
    if (ws.readyState === WebSocket.OPEN) {
      ws.close();
    }
  });
});

// Handle server errors
wss.on('error', (error) => {
  console.error('WebSocket server error:', error);
});

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down terminal server...');
  wss.close(() => {
    console.log('✅ Terminal server closed');
    process.exit(0);
  });
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Shutting down terminal server...');
  wss.close(() => {
    console.log('✅ Terminal server closed');
    process.exit(0);
  });
});

console.log('🎯 Ready to accept connections. Start your Next.js app and navigate to the terminal!');