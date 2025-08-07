import { NextRequest, NextResponse } from 'next/server';
import { AIOrchestrator } from '../../../lib/ai-orchestrator';

let orchestrator: AIOrchestrator | null = null;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, data } = body;

    if (!orchestrator) {
      orchestrator = new AIOrchestrator();
      await orchestrator.initialize();
    }

    switch (action) {
      case 'text_input':
        await orchestrator.processTextInput(data.text);
        return NextResponse.json({ success: true });

      case 'voice_input':
        const audioBuffer = Buffer.from(data.audio, 'base64');
        await orchestrator.processVoiceInput(audioBuffer);
        return NextResponse.json({ success: true });

      case 'start_ai_conversation':
        await orchestrator.startAIConversation(data.topic);
        return NextResponse.json({ success: true });

      case 'status':
        return NextResponse.json({ 
          status: orchestrator ? 'initialized' : 'not_initialized' 
        });

      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (error) {
    console.error('Orchestrator API error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return NextResponse.json({ 
    status: orchestrator ? 'ready' : 'not_initialized',
    services: {
      openai: ['gpt-image-1', 'whisper-1', 'tts-1', 'text-embedding-3-small', 'codex-mini-latest'],
      grok: ['6x grok-3-mini swarm', '4x grok-4 specialized'],
      google: ['gemini-2.5-flash-exp-native-audio-thinking-dialog'],
      apis: ['firecrawl', 'tavily']
    }
  });
}