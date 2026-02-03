<script lang="ts">
  import { marked } from 'marked';
  import type { ChatSource } from '$lib/api/client';

  interface Props {
    text: string;
    sources?: ChatSource[];
    sourceIndexMap?: Record<number, { invoiceId: string; invoiceNumber?: string }>;
  }

  let { text, sources = [], sourceIndexMap }: Props = $props();

  // Configure marked for safe rendering
  marked.setOptions({
    breaks: true, // Convert \n to <br>
    gfm: true, // GitHub Flavored Markdown
  });

  // Process citations in the text before markdown rendering
  function processCitations(content: string): string {
    // Replace [Source N] patterns with HTML links
    const citationRegex = /\[Source\s+(\d+(?:\s*,\s*\d+)*)\]/gi;
    
    return content.replace(citationRegex, (match, nums) => {
      const sourceNumbers = nums.split(/\s*,\s*/).map((n: string) => parseInt(n.trim(), 10));
      
      return sourceNumbers.map((sourceIndex: number) => {
        const sourceInfo = sourceIndexMap?.[sourceIndex] || sources.find(s => s.sourceIndex === sourceIndex);
        
        if (sourceInfo?.invoiceId) {
          const title = sourceInfo.invoiceNumber 
            ? `Invoice #${sourceInfo.invoiceNumber}` 
            : `Source ${sourceIndex}`;
          return `<a href="/invoices/${sourceInfo.invoiceId}" class="citation-link" title="${title}">[${sourceIndex}]</a>`;
        }
        return `<span class="citation-unknown" title="Source not found">[${sourceIndex}]</span>`;
      }).join(', ');
    });
  }

  // Render markdown with citations
  const renderedHtml = $derived.by(() => {
    // First process citations, then render markdown
    const withCitations = processCitations(text);
    return marked.parse(withCitations) as string;
  });
</script>

<div class="markdown-content">
  {@html renderedHtml}
</div>

<style>
  .markdown-content {
    line-height: 1.6;
  }

  /* Headings */
  .markdown-content :global(h1),
  .markdown-content :global(h2),
  .markdown-content :global(h3),
  .markdown-content :global(h4),
  .markdown-content :global(h5),
  .markdown-content :global(h6) {
    margin-top: 1em;
    margin-bottom: 0.5em;
    font-weight: 600;
    line-height: 1.25;
  }

  .markdown-content :global(h1) { font-size: 1.5em; }
  .markdown-content :global(h2) { font-size: 1.25em; }
  .markdown-content :global(h3) { font-size: 1.125em; }

  /* Paragraphs */
  .markdown-content :global(p) {
    margin-top: 0.5em;
    margin-bottom: 0.5em;
  }

  .markdown-content :global(p:first-child) {
    margin-top: 0;
  }

  .markdown-content :global(p:last-child) {
    margin-bottom: 0;
  }

  /* Lists */
  .markdown-content :global(ul),
  .markdown-content :global(ol) {
    margin-top: 0.5em;
    margin-bottom: 0.5em;
    padding-left: 1.5em;
  }

  .markdown-content :global(li) {
    margin-top: 0.25em;
    margin-bottom: 0.25em;
  }

  .markdown-content :global(ul) {
    list-style-type: disc;
  }

  .markdown-content :global(ol) {
    list-style-type: decimal;
  }

  /* Code */
  .markdown-content :global(code) {
    padding: 0.125em 0.25em;
    font-size: 0.875em;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    background-color: var(--color-gray-100, #f3f4f6);
    border-radius: 0.25rem;
  }

  .markdown-content :global(pre) {
    margin-top: 0.5em;
    margin-bottom: 0.5em;
    padding: 0.75em 1em;
    overflow-x: auto;
    font-size: 0.875em;
    background-color: var(--color-gray-100, #f3f4f6);
    border-radius: 0.375rem;
  }

  .markdown-content :global(pre code) {
    padding: 0;
    background-color: transparent;
  }

  /* Blockquotes */
  .markdown-content :global(blockquote) {
    margin-top: 0.5em;
    margin-bottom: 0.5em;
    padding-left: 1em;
    border-left: 3px solid var(--color-gray-300, #d1d5db);
    color: var(--color-gray-600, #4b5563);
  }

  /* Tables */
  .markdown-content :global(table) {
    width: 100%;
    margin-top: 0.5em;
    margin-bottom: 0.5em;
    border-collapse: collapse;
    font-size: 0.875em;
  }

  .markdown-content :global(th),
  .markdown-content :global(td) {
    padding: 0.5em 0.75em;
    border: 1px solid var(--color-gray-200, #e5e7eb);
    text-align: left;
  }

  .markdown-content :global(th) {
    font-weight: 600;
    background-color: var(--color-gray-50, #f9fafb);
  }

  /* Links */
  .markdown-content :global(a) {
    color: var(--color-primary-600, #2563eb);
    text-decoration: none;
  }

  .markdown-content :global(a:hover) {
    text-decoration: underline;
  }

  /* Bold and italic */
  .markdown-content :global(strong) {
    font-weight: 600;
  }

  .markdown-content :global(em) {
    font-style: italic;
  }

  /* Horizontal rule */
  .markdown-content :global(hr) {
    margin-top: 1em;
    margin-bottom: 1em;
    border: 0;
    border-top: 1px solid var(--color-gray-200, #e5e7eb);
  }

  /* Citation links */
  .markdown-content :global(.citation-link) {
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

  .markdown-content :global(.citation-link:hover) {
    background-color: var(--color-primary-100, #dbeafe);
    color: var(--color-primary-700, #1d4ed8);
    text-decoration: underline;
  }

  .markdown-content :global(.citation-unknown) {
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
