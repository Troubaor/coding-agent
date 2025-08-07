import { NextRequest, NextResponse } from 'next/server';
import { GrokAgentPool, AgentTask, AgentResult } from '../../../lib/grok-client';
import { v4 as uuidv4 } from 'uuid';

// Global agent pool instance
let agentPool: GrokAgentPool | null = null;

function getAgentPool(): GrokAgentPool {
  if (!agentPool) {
    agentPool = new GrokAgentPool();
  }
  return agentPool;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, ...params } = body;

    const pool = getAgentPool();

    switch (action) {
      case 'execute_task': {
        const { type, prompt, systemPrompt, context, priority, timeoutMs } = params;
        
        const task: AgentTask = {
          id: uuidv4(),
          type: type || 'custom',
          prompt,
          systemPrompt,
          context,
          priority: priority || 'medium',
          timeoutMs: timeoutMs || 30000,
          createdAt: new Date(),
        };

        const result = await pool.executeTask(task);
        
        return NextResponse.json({
          success: true,
          task,
          result,
        });
      }

      case 'execute_batch': {
        const { tasks: taskData } = params;
        
        const tasks: AgentTask[] = taskData.map((data: any) => ({
          id: uuidv4(),
          type: data.type || 'custom',
          prompt: data.prompt,
          systemPrompt: data.systemPrompt,
          context: data.context,
          priority: data.priority || 'medium',
          timeoutMs: data.timeoutMs || 30000,
          createdAt: new Date(),
        }));

        const results = await pool.executeTaskBatch(tasks);
        
        return NextResponse.json({
          success: true,
          tasks,
          results,
        });
      }

      case 'get_status': {
        const status = pool.getPoolStatus();
        return NextResponse.json({
          success: true,
          status,
        });
      }

      case 'get_result': {
        const { taskId } = params;
        const result = pool.getTaskResult(taskId);
        
        if (!result) {
          return NextResponse.json({
            success: false,
            error: 'Task result not found',
          }, { status: 404 });
        }

        return NextResponse.json({
          success: true,
          result,
        });
      }

      case 'clear_results': {
        pool.clearCompletedTasks();
        return NextResponse.json({
          success: true,
          message: 'Completed tasks cleared',
        });
      }

      default:
        return NextResponse.json({
          success: false,
          error: 'Unknown action',
        }, { status: 400 });
    }

  } catch (error) {
    console.error('Agent API error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const pool = getAgentPool();
    const status = pool.getPoolStatus();
    
    return NextResponse.json({
      success: true,
      status,
      endpoints: {
        'POST /api/agents': {
          actions: [
            'execute_task - Execute a single task',
            'execute_batch - Execute multiple tasks',
            'get_status - Get pool status',
            'get_result - Get task result by ID',
            'clear_results - Clear completed task results'
          ]
        }
      }
    });
  } catch (error) {
    console.error('Agent API error:', error);
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}