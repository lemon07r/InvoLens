<script lang="ts">
  import type { ChatSource } from '$lib/api/client';

  interface Props {
    text: string;
    sources: ChatSource[];
    sourceIndexMap?: Record<number, { invoiceId: string; invoiceNumber?: string }>;
  }

  let { text, sources, sourceIndexMap }: Props = $props();

  // Parse text and replace [Source N] with clickable links
  interface TextPart {
    type: 'text' | 'citation';
    content: string;
    sourceIndex?: number;
    invoiceId?: string;
    invoiceNumber?: string;
  }

  function parseTextWithCitations(text: string): TextPart[] {
    const parts: TextPart[] = [];
    // Match [Source N] or [Source N, M] patterns
    const citationRegex = /\[Source\s+(\d+(?:\s*,\s*\d+)*)\]/gi;
    
    let lastIndex = 0;
    let match;
    
    while ((match = citationRegex.exec(text)) !== null) {
      // Add text before the citation
      if (match.index > lastIndex) {
        parts.push({
          type: 'text',
          content: text.slice(lastIndex, match.index),
        });
      }
      
      // Parse source numbers (could be "1" or "1, 2, 3")
      const sourceNumbers = match[1].split(/\s*,\s*/).map(n => parseInt(n.trim(), 10));
      
      for (let i = 0; i < sourceNumbers.length; i++) {
        const sourceIndex = sourceNumbers[i];
        const sourceInfo = sourceIndexMap?.[sourceIndex] || sources.find(s => s.sourceIndex === sourceIndex);
        
        if (i > 0) {
          parts.push({ type: 'text', content: ', ' });
        }
        
        parts.push({
          type: 'citation',
          content: `[${sourceIndex}]`,
          sourceIndex,
          invoiceId: sourceInfo?.invoiceId,
          invoiceNumber: sourceInfo?.invoiceNumber,
        });
      }
      
      lastIndex = match.index + match[0].length;
    }
    
    // Add remaining text
    if (lastIndex < text.length) {
      parts.push({
        type: 'text',
        content: text.slice(lastIndex),
      });
    }
    
    return parts;
  }

  const parsedParts = $derived(parseTextWithCitations(text));
</script>

<span class="citation-text">
  {#each parsedParts as part}
    {#if part.type === 'text'}
      {part.content}
    {:else if part.type === 'citation' && part.invoiceId}
      <a 
        href="/invoices/{part.invoiceId}"
        class="citation-link"
        title={part.invoiceNumber ? `Invoice #${part.invoiceNumber}` : `Source ${part.sourceIndex}`}
      >
        {part.content}
      </a>
    {:else}
      <span class="citation-unknown" title="Source not found">
        {part.content}
      </span>
    {/if}
  {/each}
</span>

<style>
  .citation-text {
    white-space: pre-wrap;
  }
  
  .citation-link {
    display: inline-flex;
    align-items: center;
    padding: 0 0.25rem;
    margin: 0 0.125rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--color-primary-600, #2563eb);
    background-color: var(--color-primary-50, #eff6ff);
    border-radius: 0.25rem;
    text-decoration: none;
    transition: all 0.15s ease;
    vertical-align: baseline;
  }
  
  .citation-link:hover {
    background-color: var(--color-primary-100, #dbeafe);
    color: var(--color-primary-700, #1d4ed8);
    text-decoration: underline;
  }
  
  .citation-unknown {
    display: inline-flex;
    align-items: center;
    padding: 0 0.25rem;
    margin: 0 0.125rem;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--color-gray-500, #6b7280);
    background-color: var(--color-gray-100, #f3f4f6);
    border-radius: 0.25rem;
    vertical-align: baseline;
  }
</style>
