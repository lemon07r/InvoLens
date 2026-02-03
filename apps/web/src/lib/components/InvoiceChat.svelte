<script lang="ts">
  import { tick } from 'svelte';
  import { sendChatMessage, type ChatMessage, type ChatMode } from '$lib/api/client';
  import Button from '$lib/components/ui/Button.svelte';
  import MarkdownText from '$lib/components/MarkdownText.svelte';
  import { Send, MessageSquare, Bot, User, ChevronDown, ChevronUp, Shield, Sparkles } from 'lucide-svelte';

  interface Props {
    invoiceId: string;
    invoiceNumber?: string;
  }

  let { invoiceId, invoiceNumber }: Props = $props();

  let messages = $state<ChatMessage[]>([]);
  let input = $state('');
  let loading = $state(false);
  let expanded = $state(false);
  let chatMode = $state<ChatMode>('general');
  let messagesContainer: HTMLDivElement;
  let lastSourceIndexMap = $state<Record<number, { invoiceId: string; invoiceNumber?: string }>>({}); 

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
    
    // Auto-expand when sending first message
    if (!expanded) expanded = true;
    
    await scrollToBottom();
    
    try {
      const history = messages.slice(0, -1).map(m => ({ role: m.role, content: m.content }));
      const res = await sendChatMessage(currentInput, history, invoiceId, { mode: chatMode });
      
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

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  const suggestions = [
    'Summarize this invoice',
    'What are the line items?',
    'When is this due?',
  ];

  function toggleMode() {
    chatMode = chatMode === 'general' ? 'citation-only' : 'general';
  }
</script>

<div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
  <!-- Header -->
  <div class="p-4 flex items-center justify-between border-b border-gray-100">
    <button
      onclick={() => expanded = !expanded}
      class="flex items-center gap-2 hover:opacity-80 transition-opacity"
    >
      <MessageSquare class="w-5 h-5 text-primary-600" />
      <h2 class="text-lg font-semibold text-gray-900">Chat about this Invoice</h2>
      {#if expanded}
        <ChevronUp class="w-5 h-5 text-gray-400" />
      {:else}
        <ChevronDown class="w-5 h-5 text-gray-400" />
      {/if}
    </button>
    
    <!-- Mode Toggle -->
    <button
      onclick={toggleMode}
      class="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg transition-colors {chatMode === 'citation-only' 
        ? 'bg-amber-100 text-amber-700 hover:bg-amber-200' 
        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}"
      title={chatMode === 'citation-only' 
        ? 'Citation-Only Mode: AI only makes claims it can cite from sources' 
        : 'General Mode: AI can provide broader assistance'}
    >
      {#if chatMode === 'citation-only'}
        <Shield class="w-3.5 h-3.5" />
        <span>Strict</span>
      {:else}
        <Sparkles class="w-3.5 h-3.5" />
        <span>General</span>
      {/if}
    </button>
  </div>

  {#if expanded}
    <!-- Messages -->
    <div 
      bind:this={messagesContainer}
      class="h-64 overflow-y-auto p-4 space-y-3 border-t border-gray-100 bg-gray-50"
    >
      {#if messages.length === 0}
        <div class="h-full flex flex-col items-center justify-center text-center">
          <Bot class="w-8 h-8 text-gray-300 mb-2" />
          <p class="text-sm text-gray-500 mb-3">
            Ask questions about {invoiceNumber ? `Invoice #${invoiceNumber}` : 'this invoice'}
          </p>
          <div class="flex flex-wrap gap-1 justify-center">
            {#each suggestions as suggestion}
              <button
                onclick={() => { input = suggestion; }}
                class="px-2 py-1 text-xs bg-white border border-gray-200 rounded hover:bg-gray-100 text-gray-600"
              >
                {suggestion}
              </button>
            {/each}
          </div>
        </div>
      {:else}
        {#each messages as message}
          <div class="flex gap-2 {message.role === 'user' ? 'flex-row-reverse' : ''}">
            <div class="flex-shrink-0">
              {#if message.role === 'user'}
                <div class="w-6 h-6 bg-primary-600 rounded-full flex items-center justify-center">
                  <User class="w-3 h-3 text-white" />
                </div>
              {:else}
                <div class="w-6 h-6 bg-gray-200 rounded-full flex items-center justify-center">
                  <Bot class="w-3 h-3 text-gray-600" />
                </div>
              {/if}
            </div>
            <div class="flex-1 max-w-[85%]">
              <div 
                class="inline-block p-2 rounded-lg text-sm {message.role === 'user' 
                  ? 'bg-primary-600 text-white' 
                  : 'bg-white border border-gray-200 text-gray-900'}"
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
            </div>
          </div>
        {/each}
        
        {#if loading}
          <div class="flex gap-2">
            <div class="w-6 h-6 bg-gray-200 rounded-full flex items-center justify-center">
              <Bot class="w-3 h-3 text-gray-600" />
            </div>
            <div class="bg-white border border-gray-200 rounded-lg p-2">
              <div class="flex gap-1">
                <div class="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 0ms"></div>
                <div class="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 150ms"></div>
                <div class="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style="animation-delay: 300ms"></div>
              </div>
            </div>
          </div>
        {/if}
      {/if}
    </div>

    <!-- Input -->
    <div class="p-3 border-t border-gray-200">
      <form onsubmit={(e) => { e.preventDefault(); send(); }} class="flex gap-2">
        <input
          type="text"
          bind:value={input}
          onkeydown={handleKeydown}
          placeholder="Ask about this invoice..."
          disabled={loading}
          class="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 disabled:bg-gray-50"
        />
        <Button type="submit" size="sm" disabled={loading || !input.trim()}>
          {#snippet children()}
            <Send class="w-4 h-4" />
          {/snippet}
        </Button>
      </form>
    </div>
  {/if}
</div>
