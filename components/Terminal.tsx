'use client';

import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import '@xterm/xterm/css/xterm.css';

export default function TerminalComponent() {
  const terminalRef = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal | null>(null);
  const ws = useRef<WebSocket | null>(null);
  const fitAddon = useRef<FitAddon | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    if (!terminalRef.current) return;

    // Initialize xterm.js terminal
    terminal.current = new Terminal({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: 'Monaco, "Cascadia Code", "Ubuntu Mono", monospace',
      theme: {
        background: '#0a0a0a',
        foreground: '#ffffff',
        cursor: '#ffffff',
        selection: '#3a3a3a',
        black: '#000000',
        red: '#cd3131',
        green: '#0dbc79',
        yellow: '#e5e510',
        blue: '#2472c8',
        magenta: '#bc3fbc',
        cyan: '#11a8cd',
        white: '#e5e5e5',
        brightBlack: '#666666',
        brightRed: '#f14c4c',
        brightGreen: '#23d18b',
        brightYellow: '#f5f543',
        brightBlue: '#3b8eea',
        brightMagenta: '#d670d6',
        brightCyan: '#29b8db',
        brightWhite: '#e5e5e5'
      },
      allowTransparency: true
    });

    // Add fit addon
    fitAddon.current = new FitAddon();
    terminal.current.loadAddon(fitAddon.current);

    // Attach to DOM
    terminal.current.open(terminalRef.current);
    
    // Initial fit
    setTimeout(() => {
      fitAddon.current?.fit();
    }, 100);

    // Connect to WebSocket server
    const connectWebSocket = () => {
      const wsPort = process.env.NEXT_PUBLIC_WS_PORT || '3003';
      ws.current = new WebSocket(`ws://localhost:${wsPort}`);

      ws.current.onopen = () => {
        setIsConnected(true);
        terminal.current?.writeln('\x1b[32mConnected to PAICDE Terminal Server\x1b[0m');
        terminal.current?.writeln('Starting Claude Code CLI...\n');
      };

      ws.current.onmessage = (event) => {
        terminal.current?.write(event.data);
      };

      ws.current.onclose = () => {
        setIsConnected(false);
        terminal.current?.writeln('\n\x1b[31mConnection lost. Attempting to reconnect...\x1b[0m');
        setTimeout(connectWebSocket, 3000);
      };

      ws.current.onerror = (error) => {
        console.error('WebSocket error:', error);
        terminal.current?.writeln('\x1b[31mConnection error. Check terminal server.\x1b[0m');
      };
    };

    // Send terminal input to server
    terminal.current.onData((data) => {
      if (ws.current?.readyState === WebSocket.OPEN) {
        ws.current.send(data);
      }
    });

    // Handle window resize
    const handleResize = () => {
      fitAddon.current?.fit();
      if (ws.current?.readyState === WebSocket.OPEN) {
        ws.current.send(JSON.stringify({
          type: 'resize',
          cols: terminal.current?.cols,
          rows: terminal.current?.rows
        }));
      }
    };

    window.addEventListener('resize', handleResize);

    // Connect
    connectWebSocket();

    return () => {
      window.removeEventListener('resize', handleResize);
      ws.current?.close();
      terminal.current?.dispose();
    };
  }, []);

  return (
    <div className="w-full h-full relative">
      <div 
        ref={terminalRef} 
        className="w-full h-full"
        style={{ minHeight: '400px' }}
      />
      {!isConnected && (
        <div className="absolute inset-0 bg-[#0a0a0a] bg-opacity-90 flex items-center justify-center">
          <div className="text-center text-gray-400">
            <div className="animate-spin text-2xl mb-2">⚡</div>
            <div>Connecting to terminal server...</div>
          </div>
        </div>
      )}
    </div>
  );
}