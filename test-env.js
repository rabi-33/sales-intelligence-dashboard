// Quick test to check if .env is loading correctly
require('dotenv').config();

console.log('=== Environment Variable Test ===');
console.log('GEMINI_API_KEY exists:', !!process.env.GEMINI_API_KEY);
console.log('GEMINI_API_KEY length:', process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.length : 0);
console.log('GEMINI_API_KEY first 10 chars:', process.env.GEMINI_API_KEY ? process.env.GEMINI_API_KEY.substring(0, 10) + '...' : 'NOT FOUND');
console.log('\nAll GEMINI-related env vars:');
Object.keys(process.env).filter(key => key.includes('GEMINI')).forEach(key => {
    console.log(`  ${key}: ${process.env[key] ? process.env[key].substring(0, 10) + '...' : 'empty'}`);
});
