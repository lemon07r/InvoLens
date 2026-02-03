<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { sendChatMessage, clearChatHistory, getChatHistory, type ChatMessage, type ChatSource, type ChatMode } from '$lib/api/client';
  import Button from '$lib/components/ui/Button.svelte';
  import MarkdownText from '$lib/components/MarkdownText.svelte';
  import { Send, Trash2, MessageSquare, FileText, Bot, User, Shield, Sparkles } from 'lucide-svelte';

  let messages = $state<ChatMessage[]>([]);
  let input = $state('');
  let loading = $state(false);
  let loadingHistory = $state(true);
  let messagesContainer: HTMLDivElement;
  let chatMode = $state<ChatMode>('general');
  let lastSourceIndexMap = $state<Record<number, { invoiceId: string; invoiceNumber?: string }>>({});

  onMount(async () => {
    try {
      const res = await getChatHistory();
      if (res.success && res.data?.messages) {
        messages = res.data.messages;
        await scrollToBottom();
      }
    } catch (error) {
      console.error('Failed to load chat history:', error);
    } finally {
      loadingHistory = false;
    }
  });

  async function scrollToBottom() {
    await tick();
    if (messagesContainer) {
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }
  }

  async function send() {
    if (!input.trim() || loading) return;
    
    const userMessage: ChatMessage = { role: 'user', content: input.trim() };
    messages = [...messages, userMessage];
    const currentInput = input;
    input = '';
    loading = true;
    
    await scrollToBottom();
    
    try {
      const history = messages.slice(0, -1).map(m => ({ role: m.role, content: m.content }));
      const res = await sendChatMessage(currentInput, history, undefined, { mode: chatMode });
      
      if (res.success && res.data) {
        // Store source index map for citation linking
        lastSourceIndexMap = res.data.sourceIndexMap || {};
        
        const assistantMessage: ChatMessage = {
          role: 'assistant',
          content: res.data.response,
          sources: res.data.sources,
        };
        messages = [...messages, assistantMessage];
      } else {
        const errorMessage: ChatMessage = {
          role: 'assistant',
          content: `Sorry, I encountered an error: ${res.error?.message || 'Unknown error'}`,
        };
        messages = [...messages, errorMessage];
      }
    } catch (error) {
      const errorMessage: ChatMessage = {
        role: 'assistant',
        content: 'Sorry, I encountered a network error. Please try again.',
      };
      messages = [...messages, errorMessage];
    } finally {
      loading = false;
      await scrollToBottom();
    }
  }

  async function handleClear() {
    if (!confirm('Clear all chat history?')) return;
    await clearChatHistory();
    messages = [];
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  function formatSourceLabel(source: ChatSource): string {
    if (source.invoiceNumber) {
      return `[${source.sourceIndex}] Invoice #${source.invoiceNumber}`;
    }
    if (source.supplierName) {
      return `[${source.sourceIndex}] ${source.supplierName}`;
    }
    return `[${source.sourceIndex}] Invoice ${source.invoiceId.slice(0, 8)}`;
  }

  function toggleMode() {
    chatMode = chatMode === 'general' ? 'citation-only' : 'general';
  }
</script>

<div class="flex flex-col h-[calc(100vh-2rem)]">
  <!-- Header -->
  <div class="p-4 border-b border-gray-200 bg-white flex items-center justify-between">
    <div class="flex items-center gap-3">
      <div class="w-10 h-10 bg-primary-100 rounded-lg flex items-center justify-center">
        <MessageSquare class="w-5 h-5 text-primary-600" />
      </div>
      <div>
        <h1 class="text-lg font-semibold text-gray-900">Chat with Invoices</h1>
        <p class="text-sm text-gray-500">Ask questions about your invoice data</p>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <!-- Mode Toggle -->
      <button
        onclick={toggleMode}
        class="flex items-center gap-2 px-3 py-1.5 text-sm rounded-lg transition-colors {chatMode === 'citation-only' 
          ? 'bg-amber-100 text-amber-700 hover:bg-amber-200' 
          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}"
        title={chatMode === 'citation-only' 
          ? 'Citation-Only Mode: AI only makes claims it can cite from sources' 
          : 'General Mode: AI can provide broader assistance'}
      >
        {#if chatMode === 'citation-only'}
          <Shield class="w-4 h-4" />
          <span>Strict</span>
        {:else}
          <Sparkles class="w-4 h-4" />
          <span>General</span>
        {/if}
      </button>
      
      {#if messages.length > 0}
        <Button variant="ghost" size="sm" onclick={handleClear}>
          {#snippet children()}
            <Trash2 class="w-4 h-4 mr-2" />
            Clear
          {/snippet}
        </Button>
      {/if}
    </div>
  </div>

  <!-- Messages -->
  <div 
    bind:this={messagesContainer}
    class="flex-1 overflow-y-auto p-4 space-y-4"
  >
    {#if loadingHistory}
      <div class="h-full flex flex-col items-center justify-center text-center">
        <div class="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4 animate-pulse">
          <Bot class="w-8 h-8 text-gray-400" />
        </div>
        <p class="text-gray-500">Loading chat history...</p>
      </div>
    {:else if messages.length === 0}
      <div class="h-full flex flex-col items-center justify-center text-center">
        <div class="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mb-4">
          <Bot class="w-8 h-8 text-gray-400" />
        </div>
        <h2 class="text-lg font-medium text-gray-900 mb-2">Start a conversation</h2>
        <p class="text-gray-500 max-w-md mb-6">
          Ask questions about your invoices. I can help you find specific invoices, 
          analyze spending patterns, and answer questions about your data.
        </p>
        <div class="flex flex-wrap gap-2 justify-center">
          {#each [
            'What invoices do I have from last month?',
            'Show me the highest invoice amounts',
            'Which suppliers have I paid the most?',
          ] as suggestion}
            <button
              onclick={() => { input = suggestion; }}
              class="px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg hover:bg-gray-50 text-gray-700"
            >
              {suggestion}
            </button>
          {/each}
        </div>
      </div>
    {:else}
      {#each messages as message}
        <div class="flex gap-3 {message.role === 'user' ? 'flex-row-reverse' : ''}">
          <div class="flex-shrink-0">
            {#if message.role === 'user'}
              <div class="w-8 h-8 bg-primary-600 rounded-full flex items-center justify-center">
                <User class="w-4 h-4 text-white" />
              </div>
            {:else}
              <div class="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
                <Bot class="w-4 h-4 text-gray-600" />
              </div>
            {/if}
          </div>
          <div class="flex-1 max-w-[80%] {message.role === 'user' ? 'text-right' : ''}">
            <div 
              class="inline-block p-3 rounded-2xl {message.role === 'user' 
                ? 'bg-primary-600 text-white rounded-br-md' 
                : 'bg-white border border-gray-200 text-gray-900 rounded-bl-md'}"
            >
              {#if message.role === 'assistant'}
                <MarkdownText 
                  text={message.content} 
                  sources={message.sources || []} 
                  sourceIndexMap={lastSourceIndexMap}
                />
              {:else}
                <p class="whitespace-pre-wrap">{message.content}</p>
              {/if}
            </div>
            
            {#if message.sources && message.sources.length > 0}
              <div class="mt-2 {message.role === 'user' ? 'text-right' : 'text-left'}">
                <p class="text-xs text-gray-500 mb-1">Sources:</p>
                <div class="flex flex-wrap gap-1 {message.role === 'user' ? 'justify-end' : 'justify-start'}">
                  {#each message.sources.slice(0, 5) as source}
                    <a 
                      href="/invoices/{source.invoiceId}"
                      class="inline-flex items-center gap-1 px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded text-gray-700"
                    >
                      <FileText class="w-3 h-3" />
                      {formatSourceLabel(source)}
                    </a>
                  {/each}
                  {#if message.sources.length > 5}
                    <span class="px-2 py-1 text-xs text-gray-500">
                      +{message.sources.length - 5} more
                    </span>
                  {/if}
                </div>
              </div>
            {/if}
          </div>
        </div>
      {/each}
      
      {#if loading}
        <div class="flex gap-3">
          <div class="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
            <Bot class="w-4 h-4 text-gray-600" />
          </div>
          <div class="bg-white border border-gray-200 rounded-2xl rounded-bl-md p-3">
            <div class="flex gap-1">
              <div class="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 0ms"></div>
              <div class="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 150ms"></div>
              <div class="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 300ms"></div>
            </div>
          </div>
        </div>
      {/if}
    {/if}
  </div>

  <!-- Input -->
  <div class="p-4 border-t border-gray-200 bg-white">
    <form onsubmit={(e) => { e.preventDefault(); send(); }} class="flex gap-2">
      <input
        type="text"
        bind:value={input}
        onkeydown={handleKeydown}
        placeholder="Ask about your invoices..."
        disabled={loading}
        class="flex-1 px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-50"
      />
      <Button type="submit" disabled={loading || !input.trim()}>
        {#snippet children()}
          <Send class="w-5 h-5" />
        {/snippet}
      </Button>
    </form>
    <p class="text-xs text-gray-500 mt-2 text-center">
      Responses are based on your uploaded invoices. Always verify important information.
    </p>
  </div>
</div>
