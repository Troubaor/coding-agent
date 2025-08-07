interface GrokMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface GrokRequest {
  messages: GrokMessage[];
  model: string;
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
}

interface GrokResponse {
  choices: Array<{
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export class GrokClient {
  private apiKey: string;
  private baseUrl: string = 'https://api.x.ai/v1';

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async chat(request: GrokRequest): Promise<GrokResponse> {
    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: request.model || 'grok-beta',
          messages: request.messages,
          temperature: request.temperature || 0.7,
          max_tokens: request.max_tokens || 2000,
          stream: false,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Grok API error: ${response.status} ${response.statusText} - ${JSON.stringify(errorData)}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Failed to call Grok API: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async simpleCompletion(prompt: string, systemPrompt?: string): Promise<string> {
    const messages: GrokMessage[] = [];
    
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    
    messages.push({ role: 'user', content: prompt });

    const response = await this.chat({
      messages,
      model: 'grok-beta',
      temperature: 0.7,
      max_tokens: 2000,
    });

    return response.choices[0]?.message?.content || '';
  }
}

export interface AgentTask {
  id: string;
  type: 'code_analysis' | 'file_modification' | 'research' | 'testing' | 'documentation' | 'custom';
  prompt: string;
  systemPrompt?: string;
  context?: Record<string, any>;
  priority?: 'low' | 'medium' | 'high';
  timeoutMs?: number;
  createdAt: Date;
}

export interface AgentResult {
  taskId: string;
  agentId: string;
  success: boolean;
  result?: string;
  error?: string;
  tokensUsed?: number;
  executionTimeMs: number;
  completedAt: Date;
}

export class GrokAgentPool {
  private clients: GrokClient[] = [];
  private currentIndex: number = 0;
  private activeTasks: Map<string, { agentId: string; startTime: Date }> = new Map();
  private results: Map<string, AgentResult> = new Map();
  private maxConcurrent: number;

  constructor() {
    this.loadApiKeys();
    this.maxConcurrent = parseInt(process.env.AGENT_MAX_CONCURRENT || '5');
  }

  private loadApiKeys() {
    const keys: string[] = [];
    for (let i = 1; i <= 10; i++) {
      const key = process.env[`GROK_API_KEY_${i}`];
      if (key) {
        keys.push(key);
      }
    }

    if (keys.length === 0) {
      throw new Error('No Grok API keys found in environment variables');
    }

    this.clients = keys.map(key => new GrokClient(key));
    console.log(`🤖 Initialized Grok Agent Pool with ${this.clients.length} agents`);
  }

  private getNextClient(): { client: GrokClient; agentId: string } {
    const client = this.clients[this.currentIndex];
    const agentId = `grok-${this.currentIndex + 1}`;
    this.currentIndex = (this.currentIndex + 1) % this.clients.length;
    return { client, agentId };
  }

  async executeTask(task: AgentTask): Promise<AgentResult> {
    // Check if we're at max concurrent tasks
    if (this.activeTasks.size >= this.maxConcurrent) {
      throw new Error(`Maximum concurrent tasks (${this.maxConcurrent}) reached. Try again later.`);
    }

    const { client, agentId } = this.getNextClient();
    const startTime = new Date();
    
    this.activeTasks.set(task.id, { agentId, startTime });

    try {
      console.log(`🚀 Agent ${agentId} starting task: ${task.type} - ${task.id}`);
      
      const result = await Promise.race([
        client.simpleCompletion(task.prompt, task.systemPrompt),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Task timeout')), task.timeoutMs || 30000)
        )
      ]);

      const executionTime = Date.now() - startTime.getTime();
      const agentResult: AgentResult = {
        taskId: task.id,
        agentId,
        success: true,
        result,
        executionTimeMs: executionTime,
        completedAt: new Date(),
      };

      this.results.set(task.id, agentResult);
      console.log(`✅ Agent ${agentId} completed task ${task.id} in ${executionTime}ms`);
      
      return agentResult;

    } catch (error) {
      const executionTime = Date.now() - startTime.getTime();
      const agentResult: AgentResult = {
        taskId: task.id,
        agentId,
        success: false,
        error: error instanceof Error ? error.message : String(error),
        executionTimeMs: executionTime,
        completedAt: new Date(),
      };

      this.results.set(task.id, agentResult);
      console.error(`❌ Agent ${agentId} failed task ${task.id}:`, error);
      
      return agentResult;

    } finally {
      this.activeTasks.delete(task.id);
    }
  }

  async executeTaskBatch(tasks: AgentTask[]): Promise<AgentResult[]> {
    console.log(`🔄 Executing batch of ${tasks.length} tasks across agent pool`);
    
    const promises = tasks.map(task => this.executeTask(task));
    const results = await Promise.allSettled(promises);
    
    return results.map((result, index) => {
      if (result.status === 'fulfilled') {
        return result.value;
      } else {
        return {
          taskId: tasks[index].id,
          agentId: 'unknown',
          success: false,
          error: result.reason?.message || 'Unknown error',
          executionTimeMs: 0,
          completedAt: new Date(),
        };
      }
    });
  }

  getPoolStatus() {
    return {
      totalAgents: this.clients.length,
      activeTasks: this.activeTasks.size,
      maxConcurrent: this.maxConcurrent,
      completedTasks: this.results.size,
      activeTaskDetails: Array.from(this.activeTasks.entries()).map(([taskId, details]) => ({
        taskId,
        agentId: details.agentId,
        runningTimeMs: Date.now() - details.startTime.getTime(),
      })),
    };
  }

  getTaskResult(taskId: string): AgentResult | undefined {
    return this.results.get(taskId);
  }

  clearCompletedTasks() {
    this.results.clear();
    console.log('🧹 Cleared completed task results');
  }
}