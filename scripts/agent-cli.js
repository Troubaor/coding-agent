#!/usr/bin/env node

const axios = require('axios');

// Configuration
const API_BASE = process.env.PAICDE_API_BASE || 'http://localhost:3002';
const AGENT_API = `${API_BASE}/api/agents`;

// Colors for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function error(message) {
  log(`❌ ERROR: ${message}`, colors.red);
}

function success(message) {
  log(`✅ ${message}`, colors.green);
}

function info(message) {
  log(`ℹ️  ${message}`, colors.blue);
}

function warning(message) {
  log(`⚠️  ${message}`, colors.yellow);
}

async function callAgentAPI(action, params = {}) {
  try {
    const response = await axios.post(AGENT_API, {
      action,
      ...params
    }, {
      timeout: 60000 // 60 second timeout
    });
    return response.data;
  } catch (err) {
    if (err.response) {
      throw new Error(`API Error: ${err.response.status} - ${JSON.stringify(err.response.data)}`);
    } else if (err.code === 'ECONNREFUSED') {
      throw new Error('Cannot connect to PAICDE server. Is it running on port 3002?');
    } else {
      throw new Error(`Network Error: ${err.message}`);
    }
  }
}

async function getStatus() {
  try {
    const result = await callAgentAPI('get_status');
    if (result.success) {
      const status = result.status;
      
      log('\n🤖 PAICDE Agent Pool Status', colors.cyan);
      log('━'.repeat(50), colors.cyan);
      log(`Total Agents: ${colors.bright}${status.totalAgents}${colors.reset}`);
      log(`Active Tasks: ${colors.bright}${status.activeTasks}${colors.reset}`);
      log(`Max Concurrent: ${colors.bright}${status.maxConcurrent}${colors.reset}`);
      log(`Completed Tasks: ${colors.bright}${status.completedTasks}${colors.reset}`);
      
      if (status.activeTaskDetails.length > 0) {
        log('\n📋 Active Tasks:', colors.yellow);
        status.activeTaskDetails.forEach(task => {
          log(`  • ${task.taskId.substring(0, 8)}... (${task.agentId}) - ${Math.round(task.runningTimeMs / 1000)}s`);
        });
      }
      log('');
    } else {
      error(result.error || 'Unknown error');
    }
  } catch (err) {
    error(err.message);
  }
}

async function delegateTask(type, prompt, systemPrompt = null) {
  try {
    info(`Delegating ${type} task to Grok agent pool...`);
    log(`Prompt: ${prompt}`, colors.cyan);
    
    const startTime = Date.now();
    const result = await callAgentAPI('execute_task', {
      type,
      prompt,
      systemPrompt,
      timeoutMs: 45000 // 45 second timeout
    });
    
    const executionTime = Date.now() - startTime;
    
    if (result.success && result.result.success) {
      const taskResult = result.result;
      
      success(`Task completed by ${taskResult.agentId} in ${taskResult.executionTimeMs}ms (total: ${executionTime}ms)`);
      
      log('\n📄 Result:', colors.bright);
      log('━'.repeat(60), colors.cyan);
      log(taskResult.result);
      log('━'.repeat(60), colors.cyan);
      
      if (taskResult.tokensUsed) {
        log(`\nTokens used: ${taskResult.tokensUsed}`, colors.yellow);
      }
    } else {
      error(result.result?.error || result.error || 'Task failed');
    }
  } catch (err) {
    error(err.message);
  }
}

async function runCodeAnalysis(code) {
  const systemPrompt = `You are a senior software engineer conducting a comprehensive code review. Analyze the provided code for:

1. **Bug Detection**: Identify potential bugs, logic errors, and edge cases
2. **Security Issues**: Look for security vulnerabilities and unsafe practices  
3. **Performance**: Suggest optimizations and identify bottlenecks
4. **Best Practices**: Check adherence to coding standards and conventions
5. **Maintainability**: Assess readability, modularity, and documentation

Provide specific, actionable feedback with line references where possible.`;

  await delegateTask('code_analysis', code, systemPrompt);
}

async function runResearch(topic) {
  const systemPrompt = `You are a technical research specialist. Provide a comprehensive analysis of the given topic including:

1. **Current State**: Latest developments and trends
2. **Key Technologies**: Important tools, frameworks, and approaches
3. **Best Practices**: Industry standards and recommendations
4. **Challenges**: Common problems and how to solve them
5. **Resources**: Useful documentation, tutorials, and references

Be thorough but concise, focusing on practical, actionable information.`;

  await delegateTask('research', `Research topic: ${topic}`, systemPrompt);
}

async function batchProcess(tasks) {
  try {
    info(`Processing batch of ${tasks.length} tasks...`);
    
    const result = await callAgentAPI('execute_batch', { tasks });
    
    if (result.success) {
      const results = result.results;
      const successful = results.filter(r => r.success).length;
      
      success(`Batch completed! ${successful}/${results.length} tasks successful`);
      
      log('\n📊 Results Summary:', colors.bright);
      results.forEach((taskResult, index) => {
        const status = taskResult.success ? '✅' : '❌';
        const task = tasks[index];
        log(`${status} ${task.type}: ${taskResult.agentId} (${taskResult.executionTimeMs}ms)`);
        
        if (taskResult.success) {
          log(`   ${taskResult.result.substring(0, 100)}...`, colors.cyan);
        } else {
          log(`   Error: ${taskResult.error}`, colors.red);
        }
      });
    } else {
      error(result.error || 'Batch execution failed');
    }
  } catch (err) {
    error(err.message);
  }
}

function showHelp() {
  log('\n🚀 PAICDE Agent CLI - Task Delegation Tool', colors.cyan);
  log('━'.repeat(60), colors.cyan);
  log('Usage: node scripts/agent-cli.js <command> [options]');
  log('');
  log('Commands:', colors.bright);
  log('  status                    Show agent pool status');
  log('  task <type> "<prompt>"    Delegate single task');
  log('  code "<code>"            Analyze code for bugs and improvements');
  log('  research "<topic>"       Research technical topic');
  log('  batch                    Process predefined batch of tasks');
  log('  help                     Show this help');
  log('');
  log('Task Types:', colors.bright);
  log('  code_analysis    Deep code review and bug detection');
  log('  file_modification    Code generation and file editing');
  log('  research         Technical research and analysis');
  log('  testing          Test generation and validation');
  log('  documentation    Documentation creation');
  log('  custom           General purpose tasks');
  log('');
  log('Examples:', colors.bright);
  log('  node scripts/agent-cli.js status');
  log('  node scripts/agent-cli.js code "function add(a, b) { return a + b }"');
  log('  node scripts/agent-cli.js research "Next.js 15 performance optimization"');
  log('  node scripts/agent-cli.js task custom "Explain async/await in JavaScript"');
  log('');
}

// Parse command line arguments
async function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    showHelp();
    return;
  }
  
  const command = args[0];
  
  switch (command) {
    case 'status':
      await getStatus();
      break;
      
    case 'task': {
      if (args.length < 3) {
        error('Task command requires type and prompt');
        log('Usage: node scripts/agent-cli.js task <type> "<prompt>"');
        return;
      }
      
      const type = args[1];
      const prompt = args[2];
      await delegateTask(type, prompt);
      break;
    }
    
    case 'code': {
      if (args.length < 2) {
        error('Code command requires code to analyze');
        log('Usage: node scripts/agent-cli.js code "<code>"');
        return;
      }
      
      const code = args[1];
      await runCodeAnalysis(code);
      break;
    }
    
    case 'research': {
      if (args.length < 2) {
        error('Research command requires a topic');
        log('Usage: node scripts/agent-cli.js research "<topic>"');
        return;
      }
      
      const topic = args[1];
      await runResearch(topic);
      break;
    }
    
    case 'batch': {
      const sampleTasks = [
        {
          type: 'research',
          prompt: 'Latest trends in AI-powered development tools',
          systemPrompt: 'Focus on 2024-2025 developments in AI coding assistants'
        },
        {
          type: 'code_analysis',
          prompt: 'const users = []; function getUser(id) { return users[id]; }',
          systemPrompt: 'Check for potential bugs and suggest improvements'
        },
        {
          type: 'custom',
          prompt: 'Explain the benefits of using TypeScript in Next.js projects',
          systemPrompt: 'Provide practical examples and best practices'
        }
      ];
      
      await batchProcess(sampleTasks);
      break;
    }
      
    case 'help':
      showHelp();
      break;
      
    default:
      error(`Unknown command: ${command}`);
      showHelp();
  }
}

// Run the CLI
main().catch(err => {
  error(err.message);
  process.exit(1);
});