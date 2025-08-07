import axios, { AxiosInstance } from 'axios';

interface XAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface XAICompletionRequest {
  messages: XAIMessage[];
  model: string;
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
}

interface XAICompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: XAIMessage;
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export class XAIClient {
  private client: AxiosInstance;
  private apiKey: string;
  private model: string;

  constructor(apiKey: string, model: string = 'grok-beta') {
    this.apiKey = apiKey;
    this.model = model;
    
    this.client = axios.create({
      baseURL: 'https://api.x.ai/v1',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      timeout: 60000, // 60 second timeout
    });
  }

  async createCompletion(
    messages: XAIMessage[],
    options: Partial<XAICompletionRequest> = {}
  ): Promise<XAICompletionResponse> {
    try {
      const request: XAICompletionRequest = {
        model: this.model,
        messages,
        temperature: 0.7,
        max_tokens: 4096,
        ...options,
      };

      const response = await this.client.post('/chat/completions', request);
      return response.data;
    } catch (error: any) {
      console.error('XAI API Error:', error.response?.data || error.message);
      throw new Error(`XAI API Error: ${error.response?.data?.error?.message || error.message}`);
    }
  }

  async sendMessage(content: string, systemPrompt?: string): Promise<string> {
    const messages: XAIMessage[] = [];
    
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    
    messages.push({ role: 'user', content });

    const response = await this.createCompletion(messages);
    return response.choices[0]?.message?.content || 'No response received';
  }

  async generateWithContext(
    userMessage: string,
    conversationHistory: XAIMessage[] = [],
    systemPrompt?: string
  ): Promise<string> {
    const messages: XAIMessage[] = [];
    
    if (systemPrompt) {
      messages.push({ role: 'system', content: systemPrompt });
    }
    
    // Add conversation history
    messages.push(...conversationHistory);
    
    // Add current user message
    messages.push({ role: 'user', content: userMessage });

    const response = await this.createCompletion(messages);
    return response.choices[0]?.message?.content || 'No response received';
  }

  getModel(): string {
    return this.model;
  }

  setModel(model: string): void {
    this.model = model;
  }
}

export default XAIClient;