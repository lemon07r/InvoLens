<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { getInvoice, reprocessInvoice, archiveInvoice, deleteInvoicePermanently, type Invoice } from '$lib/api/client';
  import { formatCurrency, formatDate, formatDateTime } from '$lib/utils';
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import { ArrowLeft, RefreshCw, Trash2, Archive, Building2, Calendar, FileText, DollarSign } from 'lucide-svelte';

  let invoice = $state<Invoice | null>(null);
  let loading = $state(true);
  let reprocessing = $state(false);
  let error = $state<string | null>(null);

  $effect(() => {
    const id = $page.params.id;
    if (id) {
      loadInvoice(id);
    }
  });

  async function loadInvoice(id: string) {
    loading = true;
    error = null;
    const res = await getInvoice(id);
    if (res.success && res.data) {
      invoice = res.data;
    } else {
      error = res.error?.message || 'Failed to load invoice';
    }
    loading = false;
  }

  async function handleReprocess() {
    if (!invoice) return;
    reprocessing = true;
    const res = await reprocessInvoice(invoice.id);
    if (res.success && res.data) {
      invoice = res.data;
    }
    reprocessing = false;
  }

  async function handleArchive() {
    if (!invoice) return;
    if (!confirm(`Archive "${invoice.filename}"? The invoice will be hidden but can be restored.`)) return;
    
    const res = await archiveInvoice(invoice.id);
    if (res.success) {
      goto('/invoices');
    }
  }

  async function handlePermanentDelete() {
    if (!invoice) return;
    if (!confirm(`PERMANENTLY DELETE "${invoice.filename}"?\n\nThis will remove:\n- Invoice record\n- Extracted data\n- Search embeddings\n- Document record\n\nThis action CANNOT be undone!`)) return;
    
    const res = await deleteInvoicePermanently(invoice.id);
    if (res.success) {
      goto('/invoices');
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
  <!-- Header -->
  <div class="mb-6">
    <a href="/invoices" class="inline-flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4">
      <ArrowLeft class="w-4 h-4" />
      Back to Invoices
    </a>
  </div>

  {#if loading}
    <div class="text-center py-12 text-gray-500">Loading invoice...</div>
  {:else if error}
    <div class="text-center py-12">
      <p class="text-red-600 mb-4">{error}</p>
      <a href="/invoices">
        <Button variant="outline">
          {#snippet children()}Back to Invoices{/snippet}
        </Button>
      </a>
    </div>
  {:else if invoice}
    {@const inv = invoice}
    <!-- Invoice Header -->
    <div class="bg-white rounded-xl border border-gray-200 p-6 mb-6">
      <div class="flex items-start justify-between mb-4">
        <div>
          <div class="flex items-center gap-3 mb-2">
            <h1 class="text-2xl font-bold text-gray-900">
              {inv.extracted_data?.invoiceNumber || inv.invoice_number || 'Invoice'}
            </h1>
            <Badge variant={getStatusBadgeVariant(inv.status)}>
              {#snippet children()}{inv.status}{/snippet}
            </Badge>
          </div>
          <p class="text-gray-600">{inv.filename}</p>
        </div>
        <div class="flex gap-2">
          <Button variant="outline" onclick={handleReprocess} loading={reprocessing}>
            {#snippet children()}
              <RefreshCw class="w-4 h-4 mr-2" />
              Reprocess
            {/snippet}
          </Button>
          <Button variant="outline" onclick={handleArchive}>
            {#snippet children()}
              <Archive class="w-4 h-4 mr-2" />
              Archive
            {/snippet}
          </Button>
          <Button variant="danger" onclick={handlePermanentDelete}>
            {#snippet children()}
              <Trash2 class="w-4 h-4 mr-2" />
              Delete
            {/snippet}
          </Button>
        </div>
      </div>

      {#if inv.summary}
        <div class="p-4 bg-gray-50 rounded-lg">
          <p class="text-sm text-gray-700">{inv.summary}</p>
        </div>
      {/if}
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Main Info -->
      <div class="lg:col-span-2 space-y-6">
        <!-- Supplier & Buyer -->
        <div class="bg-white rounded-xl border border-gray-200 p-6">
          <h2 class="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Building2 class="w-5 h-5" />
            Parties
          </h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 class="text-sm font-medium text-gray-500 mb-2">Supplier</h3>
              {#if inv.extracted_data?.supplier}
                <p class="font-medium text-gray-900">{inv.extracted_data.supplier.name}</p>
                {#if inv.extracted_data.supplier.address}
                  <p class="text-sm text-gray-600 mt-1 whitespace-pre-line">{inv.extracted_data.supplier.address}</p>
                {/if}
                {#if inv.extracted_data.supplier.email}
                  <p class="text-sm text-gray-600">{inv.extracted_data.supplier.email}</p>
                {/if}
                {#if inv.extracted_data.supplier.phone}
                  <p class="text-sm text-gray-600">{inv.extracted_data.supplier.phone}</p>
                {/if}
                {#if inv.extracted_data.supplier.taxId}
                  <p class="text-sm text-gray-600">Tax ID: {inv.extracted_data.supplier.taxId}</p>
                {/if}
              {:else}
                <p class="text-gray-500">-</p>
              {/if}
            </div>
            <div>
              <h3 class="text-sm font-medium text-gray-500 mb-2">Buyer</h3>
              {#if inv.extracted_data?.buyer}
                {#if inv.extracted_data.buyer.name}
                  <p class="font-medium text-gray-900">{inv.extracted_data.buyer.name}</p>
                {/if}
                {#if inv.extracted_data.buyer.address}
                  <p class="text-sm text-gray-600 mt-1 whitespace-pre-line">{inv.extracted_data.buyer.address}</p>
                {/if}
                {#if inv.extracted_data.buyer.email}
                  <p class="text-sm text-gray-600">{inv.extracted_data.buyer.email}</p>
                {/if}
                {#if inv.extracted_data.buyer.taxId}
                  <p class="text-sm text-gray-600">Tax ID: {inv.extracted_data.buyer.taxId}</p>
                {/if}
              {:else}
                <p class="text-gray-500">-</p>
              {/if}
            </div>
          </div>
        </div>

        <!-- Line Items -->
        {#if inv.extracted_data?.lineItems && inv.extracted_data.lineItems.length > 0}
          <div class="bg-white rounded-xl border border-gray-200 p-6">
            <h2 class="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <FileText class="w-5 h-5" />
              Line Items ({inv.extracted_data.lineItems.length})
            </h2>
            <div class="overflow-x-auto">
              <table class="w-full">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                    <th class="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Qty</th>
                    <th class="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Unit Price</th>
                    <th class="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Total</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200">
                  {#each inv.extracted_data.lineItems as item}
                    <tr>
                      <td class="px-4 py-2 text-sm text-gray-900">{item.description}</td>
                      <td class="px-4 py-2 text-sm text-gray-600 text-right">{item.quantity ?? '-'}</td>
                      <td class="px-4 py-2 text-sm text-gray-600 text-right">
                        {item.unitPrice != null ? formatCurrency(item.unitPrice, inv.extracted_data?.currency) : '-'}
                      </td>
                      <td class="px-4 py-2 text-sm font-medium text-gray-900 text-right">
                        {formatCurrency(item.total, inv.extracted_data?.currency)}
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </div>
        {/if}

        <!-- Notes -->
        {#if inv.extracted_data?.notes}
          <div class="bg-white rounded-xl border border-gray-200 p-6">
            <h2 class="text-lg font-semibold text-gray-900 mb-4">Notes</h2>
            <p class="text-gray-700 whitespace-pre-line">{inv.extracted_data.notes}</p>
          </div>
        {/if}
      </div>

      <!-- Sidebar -->
      <div class="space-y-6">
        <!-- Dates -->
        <div class="bg-white rounded-xl border border-gray-200 p-6">
          <h2 class="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <Calendar class="w-5 h-5" />
            Dates
          </h2>
          <dl class="space-y-3">
            <div>
              <dt class="text-sm text-gray-500">Invoice Date</dt>
              <dd class="font-medium text-gray-900">{formatDate(inv.invoice_date)}</dd>
            </div>
            <div>
              <dt class="text-sm text-gray-500">Due Date</dt>
              <dd class="font-medium text-gray-900">{formatDate(inv.due_date)}</dd>
            </div>
            <div>
              <dt class="text-sm text-gray-500">Uploaded</dt>
              <dd class="font-medium text-gray-900">{formatDateTime(inv.created_at)}</dd>
            </div>
          </dl>
        </div>

        <!-- Amounts -->
        <div class="bg-white rounded-xl border border-gray-200 p-6">
          <h2 class="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
            <DollarSign class="w-5 h-5" />
            Amounts
          </h2>
          <dl class="space-y-3">
            {#if inv.extracted_data?.subtotal != null}
              <div class="flex justify-between">
                <dt class="text-sm text-gray-500">Subtotal</dt>
                <dd class="font-medium text-gray-900">{formatCurrency(inv.extracted_data.subtotal, inv.currency)}</dd>
              </div>
            {/if}
            {#if inv.extracted_data?.discount}
              <div class="flex justify-between">
                <dt class="text-sm text-gray-500">Discount</dt>
                <dd class="font-medium text-red-600">-{formatCurrency(inv.extracted_data.discount, inv.currency)}</dd>
              </div>
            {/if}
            {#if inv.extracted_data?.shippingAmount}
              <div class="flex justify-between">
                <dt class="text-sm text-gray-500">Shipping</dt>
                <dd class="font-medium text-gray-900">{formatCurrency(inv.extracted_data.shippingAmount, inv.currency)}</dd>
              </div>
            {/if}
            {#if inv.extracted_data?.taxAmount != null}
              <div class="flex justify-between">
                <dt class="text-sm text-gray-500">
                  Tax {inv.extracted_data.taxRate ? `(${(inv.extracted_data.taxRate * 100).toFixed(0)}%)` : ''}
                </dt>
                <dd class="font-medium text-gray-900">{formatCurrency(inv.extracted_data.taxAmount, inv.currency)}</dd>
              </div>
            {/if}
            <div class="flex justify-between pt-3 border-t border-gray-200">
              <dt class="text-base font-semibold text-gray-900">Total</dt>
              <dd class="text-lg font-bold text-gray-900">{formatCurrency(inv.total_amount, inv.currency)}</dd>
            </div>
            {#if inv.extracted_data?.amountDue && inv.extracted_data.amountDue !== inv.extracted_data.total}
              <div class="flex justify-between">
                <dt class="text-sm text-gray-500">Amount Due</dt>
                <dd class="font-medium text-primary-600">{formatCurrency(inv.extracted_data.amountDue, inv.currency)}</dd>
              </div>
            {/if}
          </dl>
        </div>

        <!-- Payment Info -->
        {#if inv.extracted_data?.paymentTerms || inv.extracted_data?.paymentMethod || inv.extracted_data?.bankDetails}
          <div class="bg-white rounded-xl border border-gray-200 p-6">
            <h2 class="text-lg font-semibold text-gray-900 mb-4">Payment Info</h2>
            <dl class="space-y-3">
              {#if inv.extracted_data.paymentTerms}
                <div>
                  <dt class="text-sm text-gray-500">Terms</dt>
                  <dd class="font-medium text-gray-900">{inv.extracted_data.paymentTerms}</dd>
                </div>
              {/if}
              {#if inv.extracted_data.paymentMethod}
                <div>
                  <dt class="text-sm text-gray-500">Method</dt>
                  <dd class="font-medium text-gray-900">{inv.extracted_data.paymentMethod}</dd>
                </div>
              {/if}
              {#if inv.extracted_data.bankDetails}
                <div>
                  <dt class="text-sm text-gray-500">Bank Details</dt>
                  <dd class="text-sm text-gray-900 whitespace-pre-line">{inv.extracted_data.bankDetails}</dd>
                </div>
              {/if}
            </dl>
          </div>
        {/if}

        <!-- Metadata -->
        <div class="bg-white rounded-xl border border-gray-200 p-6">
          <h2 class="text-lg font-semibold text-gray-900 mb-4">Metadata</h2>
          <dl class="space-y-3 text-sm">
            <div>
              <dt class="text-gray-500">Invoice ID</dt>
              <dd class="font-mono text-gray-900 break-all">{inv.id}</dd>
            </div>
            {#if inv.extracted_data?.purchaseOrderNumber}
              <div>
                <dt class="text-gray-500">PO Number</dt>
                <dd class="font-medium text-gray-900">{inv.extracted_data.purchaseOrderNumber}</dd>
              </div>
            {/if}
            {#if inv.confidence != null}
              <div>
                <dt class="text-gray-500">Confidence</dt>
                <dd class="font-medium text-gray-900">{(inv.confidence * 100).toFixed(0)}%</dd>
              </div>
            {/if}
          </dl>
        </div>
      </div>
    </div>
  {/if}
</div>
