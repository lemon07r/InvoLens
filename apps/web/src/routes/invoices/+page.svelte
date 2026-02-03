<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { getInvoices, archiveInvoice, deleteInvoicePermanently, type Invoice } from '$lib/api/client';
  import { formatCurrency, formatDate } from '$lib/utils';
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import { FileText, Search, ChevronLeft, ChevronRight, Trash2, Archive, RefreshCw } from 'lucide-svelte';

  let invoices = $state<Invoice[]>([]);
  let loading = $state(true);
  let page = $state(1);
  let pageSize = $state(20);
  let total = $state(0);
  let totalPages = $state(0);
  let search = $state('');
  let statusFilter = $state('');

  async function loadInvoices() {
    loading = true;
    const res = await getInvoices({ page, pageSize, status: statusFilter || undefined, search: search || undefined });
    if (res.success && res.data) {
      invoices = res.data.items;
      total = res.data.total;
      totalPages = res.data.totalPages;
    }
    loading = false;
  }

  // Load data on initial mount
  onMount(() => {
    loadInvoices();
  });

  // Reload data on subsequent navigations to this page
  afterNavigate((navigation) => {
    // Skip if this is the initial navigation (onMount handles it)
    if (navigation.from) {
      loadInvoices();
    }
  });

  function handleSearch() {
    page = 1;
    loadInvoices();
  }

  function handleStatusChange(e: Event) {
    statusFilter = (e.target as HTMLSelectElement).value;
    page = 1;
    loadInvoices();
  }

  function prevPage() {
    if (page > 1) {
      page--;
      loadInvoices();
    }
  }

  function nextPage() {
    if (page < totalPages) {
      page++;
      loadInvoices();
    }
  }

  async function handleArchive(id: string, filename: string) {
    if (!confirm(`Archive "${filename}"? The invoice will be hidden but can be restored.`)) return;
    
    const res = await archiveInvoice(id);
    if (res.success) {
      loadInvoices();
    }
  }

  async function handlePermanentDelete(id: string, filename: string) {
    if (!confirm(`PERMANENTLY DELETE "${filename}"?\n\nThis will remove:\n- Invoice record\n- Extracted data\n- Search embeddings\n- Document record\n\nThis action CANNOT be undone!`)) return;
    
    const res = await deleteInvoicePermanently(id);
    if (res.success) {
      loadInvoices();
    }
  }

  function getStatusBadgeVariant(status: string): 'success' | 'warning' | 'error' | 'info' | 'default' {
    switch (status) {
      case 'validated': return 'success';
      case 'extracted': return 'info';
      case 'extracting': return 'warning';
      case 'failed': return 'error';
      default: return 'default';
    }
  }
</script>

<div class="p-6">
  <div class="mb-8 flex items-center justify-between">
    <div>
      <h1 class="text-2xl font-bold text-gray-900">Invoices</h1>
      <p class="text-gray-600 mt-1">Manage your uploaded invoices</p>
    </div>
    <a href="/upload">
      <Button>
        {#snippet children()}
          Upload New
        {/snippet}
      </Button>
    </a>
  </div>

  <!-- Filters -->
  <div class="mb-6 flex gap-4">
    <div class="flex-1 relative">
      <Search class="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
      <input
        type="text"
        placeholder="Search invoices..."
        bind:value={search}
        onkeydown={(e) => e.key === 'Enter' && handleSearch()}
        class="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
      />
    </div>
    <select
      value={statusFilter}
      onchange={handleStatusChange}
      class="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
    >
      <option value="">All Status</option>
      <option value="validated">Validated</option>
      <option value="extracted">Extracted</option>
      <option value="extracting">Extracting</option>
      <option value="failed">Failed</option>
      <option value="uploaded">Uploaded</option>
      <option value="archived">Archived</option>
    </select>
    <Button variant="outline" onclick={loadInvoices}>
      {#snippet children()}
        <RefreshCw class="w-4 h-4" />
      {/snippet}
    </Button>
  </div>

  <!-- Table -->
  <div class="bg-white rounded-xl border border-gray-200">
    {#if loading}
      <div class="p-8 text-center text-gray-500">Loading...</div>
    {:else if invoices.length === 0}
      <div class="p-8 text-center text-gray-500">
        <FileText class="w-12 h-12 mx-auto mb-4 text-gray-300" />
        <p>No invoices found</p>
      </div>
    {:else}
      <div class="overflow-x-auto">
        <table class="w-full">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Invoice</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Supplier</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Due Date</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200">
            {#each invoices as invoice}
              <tr class="hover:bg-gray-50">
                <td class="px-4 py-3">
                  <a href="/invoices/{invoice.id}" class="text-primary-600 hover:text-primary-700 font-medium">
                    {invoice.invoice_number || invoice.filename}
                  </a>
                  {#if invoice.invoice_number}
                    <p class="text-xs text-gray-500">{invoice.filename}</p>
                  {/if}
                </td>
                <td class="px-4 py-3 text-gray-600">{invoice.supplier_name || '-'}</td>
                <td class="px-4 py-3 font-medium">{formatCurrency(invoice.total_amount, invoice.currency)}</td>
                <td class="px-4 py-3 text-gray-600">{formatDate(invoice.invoice_date)}</td>
                <td class="px-4 py-3 text-gray-600">{formatDate(invoice.due_date)}</td>
                <td class="px-4 py-3">
                  <Badge variant={getStatusBadgeVariant(invoice.status)}>
                    {#snippet children()}{invoice.status}{/snippet}
                  </Badge>
                </td>
                <td class="px-4 py-3">
                  <div class="flex items-center gap-1">
                    <button
                      onclick={() => handleArchive(invoice.id, invoice.filename)}
                      class="p-1.5 text-gray-400 hover:text-yellow-600 rounded hover:bg-gray-100"
                      title="Archive (soft delete)"
                    >
                      <Archive class="w-4 h-4" />
                    </button>
                    <button
                      onclick={() => handlePermanentDelete(invoice.id, invoice.filename)}
                      class="p-1.5 text-gray-400 hover:text-red-600 rounded hover:bg-gray-100"
                      title="Delete permanently"
                    >
                      <Trash2 class="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div class="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
        <p class="text-sm text-gray-600">
          Showing {(page - 1) * pageSize + 1} to {Math.min(page * pageSize, total)} of {total} invoices
        </p>
        <div class="flex items-center gap-2">
          <Button variant="outline" size="sm" onclick={prevPage} disabled={page <= 1}>
            {#snippet children()}
              <ChevronLeft class="w-4 h-4" />
            {/snippet}
          </Button>
          <span class="text-sm text-gray-600">Page {page} of {totalPages}</span>
          <Button variant="outline" size="sm" onclick={nextPage} disabled={page >= totalPages}>
            {#snippet children()}
              <ChevronRight class="w-4 h-4" />
            {/snippet}
          </Button>
        </div>
      </div>
    {/if}
  </div>
</div>
