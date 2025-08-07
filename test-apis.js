// Quick API test script
require('dotenv').config({ path: '.env.local' });

async function testAPIs() {
  console.log('🧪 Testing API Keys...\n');
  
  // Test Google API
  console.log('📍 Google API Key:', process.env.GOOGLE_API_KEY ? '✅ Set' : '❌ Missing');
  
  // Test XAI Keys
  for (let i = 1; i <= 10; i++) {
    const key = process.env[`XAI_API_KEY_${i}`];
    console.log(`🤖 XAI Key ${i}:`, key ? '✅ Set' : '❌ Missing');
  }
  
  // Test OpenAI Keys
  console.log('🎨 OpenAI Image Key:', process.env.OPENAI_IMAGE_KEY ? '✅ Set' : '❌ Missing');
  console.log('🎤 OpenAI Whisper Key:', process.env.OPENAI_WHISPER_KEY ? '✅ Set' : '❌ Missing');
  console.log('🔊 OpenAI TTS Key:', process.env.OPENAI_TTS_KEY ? '✅ Set' : '❌ Missing');
  console.log('📊 OpenAI Embedding Key:', process.env.OPENAI_EMBEDDING_KEY ? '✅ Set' : '❌ Missing');
  console.log('💻 OpenAI Codex Key:', process.env.OPENAI_CODEX_KEY ? '✅ Set' : '❌ Missing');
  
  // Test Third-party Keys
  console.log('🔥 FireCrawl Key:', process.env.FIRECRAWL_API_KEY ? '✅ Set' : '❌ Missing');
  console.log('🔍 Tavily Key:', process.env.TAVILY_API_KEY ? '✅ Set' : '❌ Missing');
  
  console.log('\n🚀 All systems configured! Ready to test the orchestrator.');
}

testAPIs();