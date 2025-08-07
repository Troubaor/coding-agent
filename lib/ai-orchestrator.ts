import { GoogleGenAI, Modality } from '@google/genai';
import OpenAI from 'openai';
import WebSocket from 'ws';
import { EventEmitter } from 'events';
import { XAIClient } from './xai-client';

// OpenAI Service Clients
class OpenAIServices {
  private clients: Map<string, OpenAI> = new Map();

  constructor() {
    this.initializeClients();
  }

  private initializeClients() {
    const services = [
      { name: 'image', key: process.env.OPENAI_IMAGE_KEY, model: 'gpt-image-1' },
      { name: 'whisper', key: process.env.OPENAI_WHISPER_KEY, model: 'whisper-1' },
      { name: 'tts', key: process.env.OPENAI_TTS_KEY, model: 'tts-1' },
      { name: 'embedding', key: process.env.OPENAI_EMBEDDING_KEY, model: 'text-embedding-3-small' },
      { name: 'codex', key: process.env.OPENAI_CODEX_KEY, model: 'codex-mini-latest' }
    ];

    services.forEach(service => {
      if (service.key) {
        this.clients.set(service.name, new OpenAI({
          apiKey: service.key,
          baseURL: 'https://api.openai.com/v1'
        }));
      }
    });
  }

  async generateImage(prompt: string): Promise<string | null> {
    const client = this.clients.get('image');
    if (!client) return null;

    try {
      const response = await client.images.generate({
        model: 'gpt-image-1',
        prompt,
        n: 1,
        size: '1024x1024'
      });
      return response.data[0]?.url || null;
    } catch (error) {
      console.error('Image generation error:', error);
      return null;
    }
  }

  async transcribeAudio(audioBuffer: Buffer): Promise<string | null> {
    const client = this.clients.get('whisper');
    if (!client) return null;

    try {
      const file = new File([audioBuffer], 'audio.wav', { type: 'audio/wav' });
      const response = await client.audio.transcriptions.create({
        file,
        model: 'whisper-1'
      });
      return response.text;
    } catch (error) {
      console.error('Transcription error:', error);
      return null;
    }
  }

  async synthesizeSpeech(text: string, voice: string = 'alloy'): Promise<Buffer | null> {
    const client = this.clients.get('tts');
    if (!client) return null;

    try {
      const response = await client.audio.speech.create({
        model: 'tts-1',
        voice: voice as any,
        input: text
      });
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      console.error('TTS error:', error);
      return null;
    }
  }

  async createEmbedding(text: string): Promise<number[] | null> {
    const client = this.clients.get('embedding');
    if (!client) return null;

    try {
      const response = await client.embeddings.create({
        model: 'text-embedding-3-small',
        input: text
      });
      return response.data[0]?.embedding || null;
    } catch (error) {
      console.error('Embedding error:', error);
      return null;
    }
  }

  async executeCode(code: string): Promise<string | null> {
    const client = this.clients.get('codex');
    if (!client) return null;

    try {
      // Note: This would need actual CODEX API implementation
      const response = await client.completions.create({
        model: 'codex-mini-latest',
        prompt: code,
        max_tokens: 1000
      });
      return response.choices[0]?.text || null;
    } catch (error) {
      console.error('Codex error:', error);
      return null;
    }
  }
}

// XAI/Grok Agent System
class GrokAgentSystem {
  private swarmAgents: any[] = [];
  private specializedAgents: Map<string, any> = new Map();
  private xaiClients: Map<string, any> = new Map();

  constructor() {
    this.initializeClients();
    this.initializeAgents();
  }

  private initializeClients() {
    // Initialize XAI API clients for all 10 agents
    for (let i = 1; i <= 10; i++) {
      const apiKey = process.env[`XAI_API_KEY_${i}`];
      if (apiKey) {
        const model = i <= 6 ? 'grok-beta' : 'grok-beta'; // Use appropriate models
        const client = new XAIClient(apiKey, model);
        this.xaiClients.set(`xai-${i}`, client);
      }
    }
  }

  private async initializeAgents() {
    // Initialize 6 Grok-3-mini swarm agents (using keys 1-6)
    for (let i = 0; i < 6; i++) {
      const clientKey = `xai-${i + 1}`;
      this.swarmAgents.push({
        id: `grok-mini-${i}`,
        model: 'grok-3-mini',
        clientKey,
        status: 'idle',
        currentTask: null,
        apiKey: process.env[`XAI_API_KEY_${i + 1}`]
      });
    }

    // Initialize 4 specialized Grok-4 agents (using keys 7-10)
    const specializedConfigs = [
      { name: 'firecrawl', model: 'grok-4', clientKey: 'xai-7', thirdPartyAPI: process.env.FIRECRAWL_API_KEY },
      { name: 'tavily', model: 'grok-4', clientKey: 'xai-8', thirdPartyAPI: process.env.TAVILY_API_KEY },
      { name: 'frontend', model: 'grok-4', clientKey: 'xai-9', specialty: 'ui/ux' },
      { name: 'reserve', model: 'grok-4', clientKey: 'xai-10', specialty: 'general' }
    ];

    specializedConfigs.forEach(config => {
      this.specializedAgents.set(config.name, {
        ...config,
        status: 'idle',
        currentTask: null,
        apiKey: process.env[`XAI_API_KEY_${config.clientKey.split('-')[1]}`]
      });
    });

    console.log('🤖 Initialized Grok Agent System:');
    console.log(`   📊 ${this.swarmAgents.length}x Grok-3-mini swarm agents`);
    console.log(`   🎯 ${this.specializedAgents.size}x Grok-4 specialized agents`);
    console.log(`   🔑 ${this.xaiClients.size}x XAI API clients ready`);
  }

  async deploySwarmTask(task: any): Promise<string[]> {
    const availableAgents = this.swarmAgents.filter(agent => agent.status === 'idle');
    const results: string[] = [];
    
    // Distribute task across available agents
    const taskChunks = this.chunkTask(task, availableAgents.length);
    
    const promises = taskChunks.map(async (chunk, index) => {
      const agent = availableAgents[index];
      if (agent) {
        agent.status = 'working';
        agent.currentTask = chunk;
        
        try {
          // Execute task chunk (would integrate with actual Grok API)
          const result = await this.executeGrokTask(agent, chunk);
          results.push(result);
        } finally {
          agent.status = 'idle';
          agent.currentTask = null;
        }
      }
    });

    await Promise.all(promises);
    return results;
  }

  private chunkTask(task: any, numChunks: number): any[] {
    // Task chunking logic
    return Array(numChunks).fill(task);
  }

  private async executeGrokTask(agent: any, task: any): Promise<string> {
    const client = this.xaiClients.get(agent.clientKey);
    if (!client) {
      return `Agent ${agent.id} - XAI client not available`;
    }

    try {
      const systemPrompt = `You are ${agent.id}, a specialized AI agent in a distributed swarm. Your model: ${agent.model}. Execute the given task efficiently and return results.`;
      const response = await client.sendMessage(JSON.stringify(task), systemPrompt);
      return `Agent ${agent.id}: ${response}`;
    } catch (error: any) {
      console.error(`Agent ${agent.id} error:`, error.message);
      return `Agent ${agent.id} - Error: ${error.message}`;
    }
  }
}

// Google Live API Client
class LiveAPIClient extends EventEmitter {
  private ai: GoogleGenAI;
  private session: any = null;
  private responseQueue: any[] = [];
  private isConnected = false;

  constructor() {
    super();
    this.ai = new GoogleGenAI({
      apiKey: process.env.GOOGLE_API_KEY || ''
    });
  }

  async connect(): Promise<void> {
    if (!process.env.GOOGLE_API_KEY || process.env.GOOGLE_API_KEY === 'your_google_api_key_here') {
      console.log('⚠️  Google API key not configured, skipping Live API connection');
      this.isConnected = true;
      this.emit('connected');
      return;
    }

    try {
      const config = {
        responseModalities: [Modality.TEXT], // Start with text only to avoid audio issues
        sessionResumption: {},
        contextWindowCompression: { slidingWindow: {} },
        tools: await this.getFunctionDeclarations()
      };

      this.session = await this.ai.live.connect({
        model: 'gemini-live-2.5-flash-preview', // Use more stable model initially
        config,
        callbacks: {
          onopen: () => {
            this.isConnected = true;
            this.emit('connected');
            console.log('🔥 Live API connected with native audio thinking');
          },
          onmessage: (message: any) => {
            this.responseQueue.push(message);
            this.processMessage(message);
          },
          onerror: (error: any) => {
            console.error('Live API error:', error);
            this.emit('error', error);
          },
          onclose: (reason: any) => {
            this.isConnected = false;
            this.emit('disconnected', reason);
            console.log('Live API disconnected:', reason);
          }
        }
      });
    } catch (error) {
      console.error('Failed to connect to Live API:', error);
      throw error;
    }
  }

  private async getFunctionDeclarations() {
    return [
      {
        functionDeclarations: [
          {
            name: "execute_code",
            description: "Execute code via Claude Code or CODEX",
            parameters: {
              type: "object",
              properties: {
                code: { type: "string" },
                language: { type: "string" },
                executor: { type: "string", enum: ["claude", "codex"] }
              }
            }
          },
          {
            name: "generate_image",
            description: "Generate an image using gpt-image-1",
            parameters: {
              type: "object",
              properties: {
                prompt: { type: "string" },
                style: { type: "string" }
              }
            }
          },
          {
            name: "search_web",
            description: "Search the web using Tavily or FireCrawl",
            parameters: {
              type: "object",
              properties: {
                query: { type: "string" },
                service: { type: "string", enum: ["tavily", "firecrawl"] }
              }
            }
          },
          {
            name: "deploy_swarm",
            description: "Deploy task to Grok agent swarm",
            parameters: {
              type: "object",
              properties: {
                task: { type: "string" },
                priority: { type: "string", enum: ["low", "medium", "high"] }
              }
            }
          },
          {
            name: "start_ai_conversation",
            description: "Start autonomous AI-to-AI conversation",
            parameters: {
              type: "object",
              properties: {
                topic: { type: "string" },
                agents: { type: "array", items: { type: "string" } }
              }
            }
          }
        ]
      }
    ];
  }

  private processMessage(message: any) {
    if (message.serverContent?.thinking) {
      this.emit('thinking', message.serverContent.thinking);
    }
    
    if (message.toolCall) {
      this.handleToolCall(message.toolCall);
    }
    
    if (message.data) {
      this.emit('audio', message.data);
    }
    
    if (message.text) {
      this.emit('text', message.text);
    }
  }

  private async handleToolCall(toolCall: any) {
    // Route tool calls to appropriate services
    for (const fc of toolCall.functionCalls) {
      let result;
      
      switch (fc.name) {
        case 'execute_code':
          result = await this.handleCodeExecution(fc.args);
          break;
        case 'generate_image':
          result = await this.handleImageGeneration(fc.args);
          break;
        case 'search_web':
          result = await this.handleWebSearch(fc.args);
          break;
        case 'deploy_swarm':
          result = await this.handleSwarmDeployment(fc.args);
          break;
        case 'start_ai_conversation':
          result = await this.handleAIConversation(fc.args);
          break;
        default:
          result = { error: `Unknown function: ${fc.name}` };
      }
      
      this.session?.sendToolResponse({
        functionResponses: [{
          id: fc.id,
          name: fc.name,
          response: result
        }]
      });
    }
  }

  private async handleCodeExecution(args: any) {
    // Route to Claude Code or CODEX
    return { result: "Code execution placeholder" };
  }

  private async handleImageGeneration(args: any) {
    // Route to OpenAI image service
    return { result: "Image generation placeholder" };
  }

  private async handleWebSearch(args: any) {
    // Route to Tavily or FireCrawl
    return { result: "Web search placeholder" };
  }

  private async handleSwarmDeployment(args: any) {
    // Route to Grok swarm
    return { result: "Swarm deployment placeholder" };
  }

  private async handleAIConversation(args: any) {
    // Start autonomous AI conversation
    return { result: "AI conversation placeholder" };
  }

  async sendAudio(audioData: string) {
    if (!this.session) return;
    
    this.session.sendRealtimeInput({
      audio: {
        data: audioData,
        mimeType: "audio/pcm;rate=16000"
      }
    });
  }

  async sendText(text: string) {
    if (!this.session) {
      console.log('💬 Simulated Live API response:', text);
      this.emit('text', `Echo: ${text} (Live API not connected)`);
      return;
    }
    
    this.session.sendClientContent({ 
      turns: [{ role: "user", parts: [{ text }] }]
    });
  }

  disconnect() {
    if (this.session) {
      this.session.close();
      this.session = null;
    }
  }
}

// Main AI Orchestrator
export class AIOrchestrator extends EventEmitter {
  private openaiServices: OpenAIServices;
  private grokSystem: GrokAgentSystem;
  private liveAPI: LiveAPIClient;
  private isInitialized = false;

  constructor() {
    super();
    this.openaiServices = new OpenAIServices();
    this.grokSystem = new GrokAgentSystem();
    this.liveAPI = new LiveAPIClient();
    
    this.setupEventHandlers();
  }

  private setupEventHandlers() {
    this.liveAPI.on('connected', () => {
      console.log('🚀 AI Orchestrator connected to Live API');
      this.emit('ready');
    });

    this.liveAPI.on('thinking', (thinking) => {
      console.log('🧠 AI Thinking:', thinking);
      this.emit('thinking', thinking);
    });

    this.liveAPI.on('text', (text) => {
      console.log('💬 AI Response:', text);
      this.emit('response', { type: 'text', data: text });
    });

    this.liveAPI.on('audio', (audio) => {
      console.log('🎵 AI Audio received');
      this.emit('response', { type: 'audio', data: audio });
    });
  }

  async initialize(): Promise<void> {
    try {
      console.log('🔧 Initializing AI Orchestrator...');
      await this.liveAPI.connect();
      this.isInitialized = true;
      console.log('✅ AI Orchestrator ready!');
    } catch (error) {
      console.error('❌ Failed to initialize AI Orchestrator:', error);
      throw error;
    }
  }

  async startAIConversation(topic: string): Promise<void> {
    if (!this.isInitialized) {
      throw new Error('Orchestrator not initialized');
    }
    
    console.log(`🤖 Starting AI conversation on topic: ${topic}`);
    this.emit('response', { 
      type: 'system', 
      data: `🤖 Starting autonomous AI conversation about: ${topic}` 
    });
    
    // Start autonomous conversation between AI agents
    await this.liveAPI.sendText(`Start an autonomous conversation with another AI agent about: ${topic}. Use TTS and Whisper for voice communication.`);
  }

  async processVoiceInput(audioBuffer: Buffer): Promise<void> {
    // Transcribe with Whisper
    const transcript = await this.openaiServices.transcribeAudio(audioBuffer);
    if (transcript) {
      console.log('🎤 User said:', transcript);
      await this.liveAPI.sendText(transcript);
    }
  }

  async processTextInput(text: string): Promise<void> {
    await this.liveAPI.sendText(text);
  }

  async shutdown(): Promise<void> {
    console.log('🛑 Shutting down AI Orchestrator...');
    this.liveAPI.disconnect();
    this.isInitialized = false;
  }
}

export default AIOrchestrator;