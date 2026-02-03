/**
 * Provider Comparison Script
 * Compares nahcrof vs Canopy Wave for kimi-k2.5 model
 * Tests: basic chat, JSON mode, invoice extraction
 */

import { createChatClient } from '../apps/api/src/lib/ai/clients/chat-client';
import { readFileSync } from 'fs';
import { join } from 'path';

// Load API keys from root .env
const rootEnv = readFileSync(join(__dirname, '../.env'), 'utf-8');
const envVars: Record<string, string> = {};
rootEnv.split('\n').forEach(line => {
  const [key, value] = line.split('=');
  if (key && value) envVars[key.trim()] = value.trim();
});

const NAHCROF_API_KEY = envVars.NAHCROF_API_KEY || '';
const CW_API_KEY = envVars.CW_API_KEY || '';

// Provider configurations
const providers = {
  nahcrof: {
    name: 'Nahcrof',
    baseURL: 'https://ai.nahcrof.com/v1',
    apiKey: NAHCROF_API_KEY,
    model: 'kimi-k2.5',
  },
  canopywave: {
    name: 'Canopy Wave',
    baseURL: 'https://api.canopywave.io/v1',
    apiKey: CW_API_KEY,
    model: 'moonshotai/kimi-k2.5',
  },
};

interface TestResult {
  provider: string;
  test: string;
  success: boolean;
  duration: number;
  error?: string;
  response?: string;
}

const results: TestResult[] = [];

async function runTest(
  providerKey: keyof typeof providers,
  testName: string,
  testFn: () => Promise<string>
): Promise<TestResult> {
  const provider = providers[providerKey];
  const start = Date.now();
  
  try {
    const response = await testFn();
    const duration = Date.now() - start;
    console.log(`✅ ${provider.name} - ${testName}: ${duration}ms`);
    return {
      provider: provider.name,
      test: testName,
      success: true,
      duration,
      response: response.substring(0, 500),
    };
  } catch (error: any) {
    const duration = Date.now() - start;
    console.log(`❌ ${provider.name} - ${testName}: ${error.message}`);
    return {
      provider: provider.name,
      test: testName,
      success: false,
      duration,
      error: error.message,
    };
  }
}

// Test 1: Basic Chat
async function testBasicChat(providerKey: keyof typeof providers): Promise<string> {
  const config = providers[providerKey];
  const client = createChatClient({
    baseURL: config.baseURL,
    apiKey: config.apiKey,
    model: config.model,
  });
  
  const result = await client.generateText(
    'What is 2 + 2? Reply with just the number.',
    'You are a helpful assistant. Be concise.'
  );
  
  return result.text;
}

// Test 2: JSON Mode (without explicit JSON mode flag)
async function testJsonOutput(providerKey: keyof typeof providers): Promise<string> {
  const config = providers[providerKey];
  const client = createChatClient({
    baseURL: config.baseURL,
    apiKey: config.apiKey,
    model: config.model,
  });
  
  const result = await client.generateText(
    'List 3 colors. Return ONLY a JSON array like ["red", "blue", "green"]. No other text.',
    'You are a helpful assistant that returns only valid JSON.'
  );
  
  // Validate JSON
  const jsonMatch = result.text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) {
    throw new Error('No JSON array found in response: ' + result.text.substring(0, 200));
  }
  JSON.parse(jsonMatch[0]); // Will throw if invalid
  
  return result.text;
}

// Test 3: JSON Mode with response_format parameter (OpenAI-compatible)
async function testJsonModeFlag(providerKey: keyof typeof providers): Promise<string> {
  const config = providers[providerKey];
  
  // Test using direct fetch to check if provider supports response_format
  const response = await fetch(`${config.baseURL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      messages: [
        { role: 'system', content: 'You are a helpful assistant that returns only valid JSON.' },
        { role: 'user', content: 'List 3 fruits as a JSON object with key "fruits" containing an array.' },
      ],
      response_format: { type: 'json_object' },
    }),
  });
  
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API error ${response.status}: ${errorText.substring(0, 200)}`);
  }
  
  const data = await response.json() as any;
  const text = data.choices?.[0]?.message?.content || '';
  
  // Validate JSON
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('No JSON object found in response: ' + text.substring(0, 200));
  }
  JSON.parse(jsonMatch[0]); // Will throw if invalid
  
  return text;
}

// Test 4: Invoice-like extraction
async function testInvoiceExtraction(providerKey: keyof typeof providers): Promise<string> {
  const config = providers[providerKey];
  const client = createChatClient({
    baseURL: config.baseURL,
    apiKey: config.apiKey,
    model: config.model,
  });
  
  const sampleInvoiceText = `
INVOICE #12345
Date: 2024-01-15
Due Date: 2024-02-15

From:
ABC Company Inc.
123 Main Street
New York, NY 10001
Tax ID: 12-3456789

To:
XYZ Corporation
456 Oak Avenue
Los Angeles, CA 90001

Items:
1. Widget A - Qty: 10 @ $25.00 = $250.00
2. Widget B - Qty: 5 @ $50.00 = $250.00
3. Service Fee - $100.00

Subtotal: $600.00
Tax (8%): $48.00
Total: $648.00

Payment Terms: Net 30
`;

  const systemPrompt = `You are an invoice data extraction assistant. Extract invoice data and return ONLY a valid JSON object with this structure:
{
  "invoiceNumber": string,
  "date": string (YYYY-MM-DD),
  "dueDate": string (YYYY-MM-DD),
  "supplier": { "name": string, "address": string, "taxId": string },
  "buyer": { "name": string, "address": string },
  "lineItems": [{ "description": string, "quantity": number, "unitPrice": number, "total": number }],
  "subtotal": number,
  "taxAmount": number,
  "total": number,
  "currency": string
}`;

  const result = await client.generateText(
    `Extract data from this invoice:\n\n${sampleInvoiceText}`,
    systemPrompt
  );
  
  // Validate JSON
  const jsonMatch = result.text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('No JSON object found in response: ' + result.text.substring(0, 200));
  }
  const parsed = JSON.parse(jsonMatch[0]);
  
  // Basic validation
  if (!parsed.invoiceNumber || !parsed.total) {
    throw new Error('Missing required fields in extraction');
  }
  
  return result.text;
}

// Test 5: Complex reasoning
async function testComplexReasoning(providerKey: keyof typeof providers): Promise<string> {
  const config = providers[providerKey];
  const client = createChatClient({
    baseURL: config.baseURL,
    apiKey: config.apiKey,
    model: config.model,
  });
  
  const result = await client.generateText(
    'A store has 3 apples. They receive a shipment of 12 more apples. They sell 7 apples. How many apples do they have now? Show your work briefly, then give the final answer.',
    'You are a helpful math assistant.'
  );
  
  // Check if answer contains "8"
  if (!result.text.includes('8')) {
    throw new Error('Incorrect answer. Expected 8. Got: ' + result.text.substring(0, 200));
  }
  
  return result.text;
}

async function main() {
  console.log('='.repeat(60));
  console.log('Provider Comparison: Nahcrof vs Canopy Wave (kimi-k2.5)');
  console.log('='.repeat(60));
  console.log();
  
  if (!NAHCROF_API_KEY) {
    console.error('Missing NAHCROF_API_KEY in .env');
  }
  if (!CW_API_KEY) {
    console.error('Missing CW_API_KEY in .env');
  }
  
  const tests = [
    { name: 'Basic Chat', fn: testBasicChat },
    { name: 'JSON Output (prompt only)', fn: testJsonOutput },
    { name: 'JSON Mode (flag)', fn: testJsonModeFlag },
    { name: 'Invoice Extraction', fn: testInvoiceExtraction },
    { name: 'Complex Reasoning', fn: testComplexReasoning },
  ];
  
  for (const test of tests) {
    console.log(`\n--- ${test.name} ---`);
    
    // Run for both providers
    for (const providerKey of ['nahcrof', 'canopywave'] as const) {
      const result = await runTest(providerKey, test.name, () => test.fn(providerKey));
      results.push(result);
    }
  }
  
  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('SUMMARY');
  console.log('='.repeat(60));
  
  const nahcrofResults = results.filter(r => r.provider === 'Nahcrof');
  const cwResults = results.filter(r => r.provider === 'Canopy Wave');
  
  const nahcrofSuccess = nahcrofResults.filter(r => r.success).length;
  const cwSuccess = cwResults.filter(r => r.success).length;
  
  const nahcrofAvgTime = nahcrofResults.reduce((sum, r) => sum + r.duration, 0) / nahcrofResults.length;
  const cwAvgTime = cwResults.reduce((sum, r) => sum + r.duration, 0) / cwResults.length;
  
  console.log(`\nNahcrof: ${nahcrofSuccess}/${nahcrofResults.length} tests passed, avg ${Math.round(nahcrofAvgTime)}ms`);
  console.log(`Canopy Wave: ${cwSuccess}/${cwResults.length} tests passed, avg ${Math.round(cwAvgTime)}ms`);
  
  console.log('\n--- Detailed Results ---');
  for (const result of results) {
    const status = result.success ? '✅' : '❌';
    console.log(`${status} ${result.provider} - ${result.test}: ${result.duration}ms`);
    if (result.error) {
      console.log(`   Error: ${result.error}`);
    }
  }
  
  // Recommendation
  console.log('\n--- Recommendation ---');
  if (cwSuccess > nahcrofSuccess) {
    console.log('🏆 Canopy Wave performs better (more tests passed)');
  } else if (nahcrofSuccess > cwSuccess) {
    console.log('🏆 Nahcrof performs better (more tests passed)');
  } else if (cwAvgTime < nahcrofAvgTime) {
    console.log('🏆 Canopy Wave performs better (same success rate, faster)');
  } else if (nahcrofAvgTime < cwAvgTime) {
    console.log('🏆 Nahcrof performs better (same success rate, faster)');
  } else {
    console.log('🤝 Both providers perform similarly');
  }
}

main().catch(console.error);
