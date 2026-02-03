<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { 
    sendChatMessage, 
    getChatHistory, 
    getChatSessions, 
    getChatSession,
    deleteChatSession,
    updateChatSession,
    type ChatMessage, 
    type ChatSource, 
    type ChatMode,
    type ChatSession 
  } from '$lib/api/client';
  import Button from '$lib/components/ui/Button.svelte';
  import MarkdownText from '$lib/components/MarkdownText.svelte';
  import { Send, Trash2, MessageSquare, FileText, Bot, User, Shield, Sparkles, Plus, PanelLeftClose, PanelLeft, Pencil, Check, X } from 'lucide-svelte';

  let messages = $state<ChatMessage[]>([]);
  let sessions = $state<ChatSession[]>([]);
  let currentSessionId = $state<string | undefined>(undefined);
  let input = $state('');
  let loading = $state(false);
  let loadingSessions = $state(true);
  let loadingHistory = $state(false);
  let messagesContainer: HTMLDivElement;
  let chatMode = $state<ChatMode>('general');
  let lastSourceIndexMap = $state<Record<number, { invoiceId: string; invoiceNumber?: string }>>({});
  let sidebarOpen = $state(true);
  let editingSessionId = $state<string | null>(null);
  let editingTitle = $state('');

  onMount(async () => {
    await loadSessions();
  });

  async function loadSessions() {
    loadingSessions = true;
    try {
      const res = await getChatSessions();
      if (res.success && res.data?.sessions) {
        sessions = res.data.sessions;
        // Auto-select the most recent session if available
        if (sessions.length > 0 && !currentSessionId) {
          await selectSession(sessions[0].id);
        }
      }
    } catch (error) {
      console.error('Failed to load chat sessions:', error);
    } finally {
      loadingSessions = false;
    }
  }

  async function selectSession(sessionId: string) {
    if (currentSessionId === sessionId) return;
    
    currentSessionId = sessionId;
    loadingHistory = true;
    messages = [];
    
    try {
      const res = await getChatSession(sessionId);
      if (res.success && res.data?.messages) {
        messages = res.data.messages;
        await scrollToBottom();
      }
    } catch (error) {
      console.error('Failed to load session messages:', error);
    } finally {
      loadingHistory = false;
    }
  }

  async function startNewChat() {
    currentSessionId = undefined;
    messages = [];
    lastSourceIndexMap = {};
  }

  async function handleDeleteSession(sessionId: string, e: Event) {
    e.stopPropagation();
    if (!confirm('Delete this conversation? This cannot be undone.')) return;
    
    try {
      await deleteChatSession(sessionId);
      sessions = sessions.filter(s => s.id !== sessionId);
      
      // If we deleted the current session, start a new chat
      if (currentSessionId === sessionId) {
        if (sessions.length > 0) {
          await selectSession(sessions[0].id);
        } else {
          await startNewChat();
        }
      }
    } catch (error) {
      console.error('Failed to delete session:', error);
    }
  }

  function startEditingSession(sessionId: string, currentTitle: string | null, e: Event) {
    e.stopPropagation();
    editingSessionId = sessionId;
    editingTitle = currentTitle || '';
  }

  async function saveSessionTitle(sessionId: string, e: Event) {
    e.stopPropagation();
    if (!editingTitle.trim()) {
      editingSessionId = null;
      return;
    }
    
    try {
      const res = await updateChatSession(sessionId, editingTitle.trim());
      if (res.success && res.data?.session) {
        sessions = sessions.map(s => s.id === sessionId ? res.data!.session : s);
      }
    } catch (error) {
      console.error('Failed to update session title:', error);
    } finally {
      editingSessionId = null;
      editingTitle = '';
    }
  }

  function cancelEditingSession(e: Event) {
    e.stopPropagation();
    editingSessionId = null;
    editingTitle = '';
  }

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
      const res = await sendChatMessage(currentInput, history, undefined, { 
        mode: chatMode,
        sessionId: currentSessionId,
      });
      
      if (res.success && res.data) {
        // Store source index map for citation linking
        lastSourceIndexMap = res.data.sourceIndexMap || {};
        
        // If this was a new chat, update the session ID and refresh sessions list
        if (!currentSessionId && res.data.sessionId) {
          currentSessionId = res.data.sessionId;
          await loadSessions();
        }
        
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

  function formatSessionDate(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
      return 'Today';
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return `${diffDays} days ago`;
    } else {
      return date.toLocaleDateString();
    }
  }

  function getSessionTitle(session: ChatSession): string {
    return session.title || 'New conversation';
  }
</script>

<div class="flex h-[calc(100vh-2rem)]">
  <!-- Sidebar -->
  <div class="flex-shrink-0 {sidebarOpen ? 'w-72' : 'w-0'} transition-all duration-300 overflow-hidden border-r border-gray-200 bg-gray-50">
    <div class="w-72 h-full flex flex-col">
      <!-- Sidebar Header -->
      <div class="p-3 border-b border-gray-200">
        <button
          onclick={startNewChat}
          class="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
        >
          <Plus class="w-4 h-4" />
          New Chat
        </button>
      </div>
      
      <!-- Sessions List -->
      <div class="flex-1 overflow-y-auto p-2">
        {#if loadingSessions}
          <div class="flex items-center justify-center py-8">
            <div class="w-6 h-6 border-2 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
          </div>
        {:else if sessions.length === 0}
          <div class="text-center py-8 px-4">
            <MessageSquare class="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p class="text-sm text-gray-500">No conversations yet</p>
            <p class="text-xs text-gray-400 mt-1">Start a new chat to begin</p>
          </div>
        {:else}
          <div class="space-y-1">
            {#each sessions as session}
              <button
                onclick={() => selectSession(session.id)}
                class="w-full group relative flex flex-col items-start p-3 text-left rounded-lg transition-colors {currentSessionId === session.id 
                  ? 'bg-primary-50 border border-primary-200' 
                  : 'hover:bg-gray-100 border border-transparent'}"
              >
                {#if editingSessionId === session.id}
                  <div class="flex items-center gap-1 w-full" onclick={(e) => e.stopPropagation()}>
                    <input
                      type="text"
                      bind:value={editingTitle}
                      class="flex-1 px-2 py-1 text-sm border border-gray-300 rounded focus:ring-1 focus:ring-primary-500 focus:border-primary-500"
                      onkeydown={(e) => {
                        if (e.key === 'Enter') saveSessionTitle(session.id, e);
                        if (e.key === 'Escape') cancelEditingSession(e);
                      }}
                    />
                    <button
                      onclick={(e) => saveSessionTitle(session.id, e)}
                      class="p-1 text-green-600 hover:bg-green-50 rounded"
                    >
                      <Check class="w-4 h-4" />
                    </button>
                    <button
                      onclick={cancelEditingSession}
                      class="p-1 text-gray-400 hover:bg-gray-100 rounded"
                    >
                      <X class="w-4 h-4" />
                    </button>
                  </div>
                {:else}
                  <span class="text-sm font-medium text-gray-900 truncate w-full pr-16">
                    {getSessionTitle(session)}
                  </span>
                  <span class="text-xs text-gray-500 mt-0.5">
                    {formatSessionDate(session.updated_at)}
                  </span>
                  
                  <!-- Action buttons (visible on hover) -->
                  <div class="absolute right-2 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center gap-1">
                    <button
                      onclick={(e) => startEditingSession(session.id, session.title, e)}
                      class="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-200 rounded"
                      title="Rename"
                    >
                      <Pencil class="w-3.5 h-3.5" />
                    </button>
                    <button
                      onclick={(e) => handleDeleteSession(session.id, e)}
                      class="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded"
                      title="Delete"
                    >
                      <Trash2 class="w-3.5 h-3.5" />
                    </button>
                  </div>
                {/if}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>

  <!-- Main Chat Area -->
  <div class="flex-1 flex flex-col min-w-0">
    <!-- Header -->
    <div class="p-4 border-b border-gray-200 bg-white flex items-center justify-between">
      <div class="flex items-center gap-3">
        <!-- Sidebar Toggle -->
        <button
          onclick={() => sidebarOpen = !sidebarOpen}
          class="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
          title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
        >
          {#if sidebarOpen}
            <PanelLeftClose class="w-5 h-5" />
          {:else}
            <PanelLeft class="w-5 h-5" />
          {/if}
        </button>
        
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
          <p class="text-gray-500">Loading conversation...</p>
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
</div>
