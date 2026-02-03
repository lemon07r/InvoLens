<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { getInvoice, reprocessInvoice, archiveInvoice, deleteInvoicePermanently, updateInvoice, requestAIEdit, type Invoice, type ExtractedInvoiceData } from '$lib/api/client';
  import { formatCurrency, formatDate, formatDateTime } from '$lib/utils';
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import InvoiceChat from '$lib/components/InvoiceChat.svelte';
  import { ArrowLeft, RefreshCw, Trash2, Archive, Building2, Calendar, FileText, DollarSign, Pencil, Save, X, Sparkles } from 'lucide-svelte';

  let invoice = $state<Invoice | null>(null);
  let loading = $state(true);
  let reprocessing = $state(false);
  let saving = $state(false);
  let aiEditing = $state(false);
  let error = $state<string | null>(null);
  let editMode = $state(false);
  let editData = $state<ExtractedInvoiceData | null>(null);
  let showAIPrompt = $state(false);
  let aiInstruction = $state('');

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
      resetEditData();
    } else {
      error = res.error?.message || 'Failed to load invoice';
    }
    loading = false;
  }

  function resetEditData() {
    if (invoice?.extracted_data) {
      editData = JSON.parse(JSON.stringify(invoice.extracted_data));
    } else {
      editData = {
        invoiceNumber: null,
        date: null,
        dueDate: null,
        supplier: { name: '' },
        lineItems: [],
        subtotal: null,
        taxAmount: null,
        total: 0,
        currency: 'USD',
      };
    }
  }

  function startEdit() {
    resetEditData();
    editMode = true;
  }

  function cancelEdit() {
    editMode = false;
    resetEditData();
  }

  async function saveChanges() {
    if (!invoice || !editData) return;
    saving = true;
    
    const res = await updateInvoice(invoice.id, { extractedData: editData });
    if (res.success && res.data) {
      invoice = res.data;
      editMode = false;
    } else {
      alert('Failed to save changes: ' + (res.error?.message || 'Unknown error'));
    }
    saving = false;
  }

  async function handleReprocess() {
    if (!invoice) return;
    reprocessing = true;
    const res = await reprocessInvoice(invoice.id);
    if (res.success && res.data) {
      invoice = res.data;
      resetEditData();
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

  function updateLineItem(index: number, field: string, value: string | number | null) {
    if (!editData) return;
    const items = [...editData.lineItems];
    items[index] = { ...items[index], [field]: value };
    editData = { ...editData, lineItems: items };
  }

  function addLineItem() {
    if (!editData) return;
    editData = {
      ...editData,
      lineItems: [...editData.lineItems, { description: '', quantity: 1, unitPrice: 0, total: 0 }]
    };
  }

  function removeLineItem(index: number) {
    if (!editData) return;
    const items = editData.lineItems.filter((_, i) => i !== index);
    editData = { ...editData, lineItems: items };
  }

  async function handleAIEdit() {
    if (!invoice || !editData || !aiInstruction.trim()) return;
    aiEditing = true;
    
    const res = await requestAIEdit(invoice.id, aiInstruction.trim(), editData as unknown as Record<string, unknown>);
    if (res.success && res.data?.suggestedData) {
      editData = res.data.suggestedData;
      showAIPrompt = false;
      aiInstruction = '';
    } else {
      alert('AI edit failed: ' + (res.error?.message || 'Unknown error'));
    }
    aiEditing = false;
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
            {#if editMode && editData}
              <input
                type="text"
                bind:value={editData.invoiceNumber}
                placeholder="Invoice Number"
                class="text-2xl font-bold text-gray-900 border border-gray-300 rounded px-2 py-1 focus:ring-2 focus:ring-primary-500"
              />
            {:else}
              <h1 class="text-2xl font-bold text-gray-900">
                {inv.extracted_data?.invoiceNumber || inv.invoice_number || 'Invoice'}
              </h1>
            {/if}
            <Badge variant={getStatusBadgeVariant(inv.status)}>
              {#snippet children()}{inv.status}{/snippet}
            </Badge>
            {#if editMode}
              <Badge variant="warning">
                {#snippet children()}Editing{/snippet}
              </Badge>
            {/if}
          </div>
          <p class="text-gray-600">{inv.filename}</p>
        </div>
        <div class="flex gap-2">
          {#if editMode}
            <Button variant="outline" onclick={() => showAIPrompt = true} disabled={saving || aiEditing}>
              {#snippet children()}
                <Sparkles class="w-4 h-4 mr-2" />
                AI Edit
              {/snippet}
            </Button>
            <Button variant="primary" onclick={saveChanges} loading={saving}>
              {#snippet children()}
                <Save class="w-4 h-4 mr-2" />
                Save
              {/snippet}
            </Button>
            <Button variant="outline" onclick={cancelEdit} disabled={saving}>
              {#snippet children()}
                <X class="w-4 h-4 mr-2" />
                Cancel
              {/snippet}
            </Button>
          {:else}
            <Button variant="outline" onclick={startEdit}>
              {#snippet children()}
                <Pencil class="w-4 h-4 mr-2" />
                Edit
              {/snippet}
            </Button>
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
          {/if}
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
              {#if editMode && editData}
                <div class="space-y-2">
                  <input type="text" bind:value={editData.supplier.name} placeholder="Name" class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500" />
                  <textarea bind:value={editData.supplier.address} placeholder="Address" rows="2" class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500"></textarea>
                  <input type="email" bind:value={editData.supplier.email} placeholder="Email" class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500" />
                  <input type="text" bind:value={editData.supplier.phone} placeholder="Phone" class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500" />
                  <input type="text" bind:value={editData.supplier.taxId} placeholder="Tax ID" class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500" />
                </div>
              {:else if inv.extracted_data?.supplier}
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
              {#if editMode && editData}
                <div class="space-y-2">
                  {#if !editData.buyer}
                    {(() => { editData.buyer = {}; return ''; })()}
                  {/if}
                  <input type="text" bind:value={editData.buyer.name} placeholder="Name" class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500" />
                  <textarea bind:value={editData.buyer.address} placeholder="Address" rows="2" class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500"></textarea>
                  <input type="email" bind:value={editData.buyer.email} placeholder="Email" class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500" />
                  <input type="text" bind:value={editData.buyer.taxId} placeholder="Tax ID" class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500" />
                </div>
              {:else if inv.extracted_data?.buyer}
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
        {#if editMode || (inv.extracted_data?.lineItems && inv.extracted_data.lineItems.length > 0)}
          <div class="bg-white rounded-xl border border-gray-200 p-6">
            <div class="flex items-center justify-between mb-4">
              <h2 class="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <FileText class="w-5 h-5" />
                Line Items ({editMode ? editData?.lineItems.length || 0 : inv.extracted_data?.lineItems?.length || 0})
              </h2>
              {#if editMode}
                <Button variant="outline" size="sm" onclick={addLineItem}>
                  {#snippet children()}+ Add Item{/snippet}
                </Button>
              {/if}
            </div>
            <div class="overflow-x-auto">
              <table class="w-full">
                <thead class="bg-gray-50">
                  <tr>
                    <th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                    <th class="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Qty</th>
                    <th class="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Unit Price</th>
                    <th class="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Total</th>
                    {#if editMode}<th class="px-4 py-2 w-10"></th>{/if}
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-200">
                  {#if editMode && editData}
                    {#each editData.lineItems as item, index}
                      <tr>
                        <td class="px-4 py-2">
                          <input type="text" value={item.description} onchange={(e) => updateLineItem(index, 'description', e.currentTarget.value)} class="w-full px-2 py-1 text-sm border border-gray-300 rounded" />
                        </td>
                        <td class="px-4 py-2">
                          <input type="number" value={item.quantity} onchange={(e) => updateLineItem(index, 'quantity', parseFloat(e.currentTarget.value) || null)} class="w-20 px-2 py-1 text-sm border border-gray-300 rounded text-right" />
                        </td>
                        <td class="px-4 py-2">
                          <input type="number" step="0.01" value={item.unitPrice} onchange={(e) => updateLineItem(index, 'unitPrice', parseFloat(e.currentTarget.value) || null)} class="w-24 px-2 py-1 text-sm border border-gray-300 rounded text-right" />
                        </td>
                        <td class="px-4 py-2">
                          <input type="number" step="0.01" value={item.total} onchange={(e) => updateLineItem(index, 'total', parseFloat(e.currentTarget.value) || 0)} class="w-24 px-2 py-1 text-sm border border-gray-300 rounded text-right" />
                        </td>
                        <td class="px-4 py-2">
                          <button onclick={() => removeLineItem(index)} class="text-red-500 hover:text-red-700 text-sm">✕</button>
                        </td>
                      </tr>
                    {/each}
                  {:else if inv.extracted_data?.lineItems}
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
                  {/if}
                </tbody>
              </table>
            </div>
          </div>
        {/if}

        <!-- Notes -->
        {#if editMode || inv.extracted_data?.notes}
          <div class="bg-white rounded-xl border border-gray-200 p-6">
            <h2 class="text-lg font-semibold text-gray-900 mb-4">Notes</h2>
            {#if editMode && editData}
              <textarea bind:value={editData.notes} placeholder="Add notes..." rows="4" class="w-full px-3 py-2 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500"></textarea>
            {:else}
              <p class="text-gray-700 whitespace-pre-line">{inv.extracted_data?.notes}</p>
            {/if}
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
              {#if editMode && editData}
                <input type="date" bind:value={editData.date} class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500" />
              {:else}
                <dd class="font-medium text-gray-900">{formatDate(inv.invoice_date)}</dd>
              {/if}
            </div>
            <div>
              <dt class="text-sm text-gray-500">Due Date</dt>
              {#if editMode && editData}
                <input type="date" bind:value={editData.dueDate} class="w-full px-2 py-1 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-primary-500" />
              {:else}
                <dd class="font-medium text-gray-900">{formatDate(inv.due_date)}</dd>
              {/if}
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
          {#if editMode && editData}
            <dl class="space-y-3">
              <div class="flex justify-between items-center">
                <dt class="text-sm text-gray-500">Currency</dt>
                <input type="text" bind:value={editData.currency} placeholder="USD" class="w-20 px-2 py-1 text-sm border border-gray-300 rounded text-right" />
              </div>
              <div class="flex justify-between items-center">
                <dt class="text-sm text-gray-500">Subtotal</dt>
                <input type="number" step="0.01" bind:value={editData.subtotal} class="w-28 px-2 py-1 text-sm border border-gray-300 rounded text-right" />
              </div>
              <div class="flex justify-between items-center">
                <dt class="text-sm text-gray-500">Discount</dt>
                <input type="number" step="0.01" bind:value={editData.discount} class="w-28 px-2 py-1 text-sm border border-gray-300 rounded text-right" />
              </div>
              <div class="flex justify-between items-center">
                <dt class="text-sm text-gray-500">Shipping</dt>
                <input type="number" step="0.01" bind:value={editData.shippingAmount} class="w-28 px-2 py-1 text-sm border border-gray-300 rounded text-right" />
              </div>
              <div class="flex justify-between items-center">
                <dt class="text-sm text-gray-500">Tax Rate (%)</dt>
                <input type="number" step="0.01" value={editData.taxRate ? editData.taxRate * 100 : ''} onchange={(e) => { if (editData) editData.taxRate = parseFloat(e.currentTarget.value) / 100 || undefined; }} class="w-20 px-2 py-1 text-sm border border-gray-300 rounded text-right" />
              </div>
              <div class="flex justify-between items-center">
                <dt class="text-sm text-gray-500">Tax Amount</dt>
                <input type="number" step="0.01" bind:value={editData.taxAmount} class="w-28 px-2 py-1 text-sm border border-gray-300 rounded text-right" />
              </div>
              <div class="flex justify-between items-center pt-3 border-t border-gray-200">
                <dt class="text-base font-semibold text-gray-900">Total</dt>
                <input type="number" step="0.01" bind:value={editData.total} class="w-28 px-2 py-1 text-sm border border-gray-300 rounded text-right font-bold" />
              </div>
              <div class="flex justify-between items-center">
                <dt class="text-sm text-gray-500">Amount Due</dt>
                <input type="number" step="0.01" bind:value={editData.amountDue} class="w-28 px-2 py-1 text-sm border border-gray-300 rounded text-right" />
              </div>
            </dl>
          {:else}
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
          {/if}
        </div>

        <!-- Payment Info -->
        {#if editMode || inv.extracted_data?.paymentTerms || inv.extracted_data?.paymentMethod || inv.extracted_data?.bankDetails}
          <div class="bg-white rounded-xl border border-gray-200 p-6">
            <h2 class="text-lg font-semibold text-gray-900 mb-4">Payment Info</h2>
            {#if editMode && editData}
              <dl class="space-y-3">
                <div>
                  <dt class="text-sm text-gray-500">Terms</dt>
                  <input type="text" bind:value={editData.paymentTerms} placeholder="e.g., Net 30" class="w-full px-2 py-1 text-sm border border-gray-300 rounded" />
                </div>
                <div>
                  <dt class="text-sm text-gray-500">Method</dt>
                  <input type="text" bind:value={editData.paymentMethod} placeholder="e.g., Bank Transfer" class="w-full px-2 py-1 text-sm border border-gray-300 rounded" />
                </div>
                <div>
                  <dt class="text-sm text-gray-500">Bank Details</dt>
                  <textarea bind:value={editData.bankDetails} placeholder="Bank account details..." rows="3" class="w-full px-2 py-1 text-sm border border-gray-300 rounded"></textarea>
                </div>
              </dl>
            {:else}
              <dl class="space-y-3">
                {#if inv.extracted_data?.paymentTerms}
                  <div>
                    <dt class="text-sm text-gray-500">Terms</dt>
                    <dd class="font-medium text-gray-900">{inv.extracted_data.paymentTerms}</dd>
                  </div>
                {/if}
                {#if inv.extracted_data?.paymentMethod}
                  <div>
                    <dt class="text-sm text-gray-500">Method</dt>
                    <dd class="font-medium text-gray-900">{inv.extracted_data.paymentMethod}</dd>
                  </div>
                {/if}
                {#if inv.extracted_data?.bankDetails}
                  <div>
                    <dt class="text-sm text-gray-500">Bank Details</dt>
                    <dd class="text-sm text-gray-900 whitespace-pre-line">{inv.extracted_data.bankDetails}</dd>
                  </div>
                {/if}
              </dl>
            {/if}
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

        <!-- Invoice Chat -->
        <InvoiceChat 
          invoiceId={inv.id} 
          invoiceNumber={inv.extracted_data?.invoiceNumber || inv.invoice_number || undefined} 
        />
      </div>
    </div>
  {/if}
</div>

<!-- AI Edit Modal -->
{#if showAIPrompt}
  <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-labelledby="ai-edit-title" onclick={() => showAIPrompt = false} onkeydown={(e) => e.key === 'Escape' && (showAIPrompt = false)}>
    <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4 shadow-xl" role="document" onclick={(e) => e.stopPropagation()}>
      <div class="flex items-center gap-3 mb-4">
        <div class="w-10 h-10 bg-primary-100 rounded-lg flex items-center justify-center">
          <Sparkles class="w-5 h-5 text-primary-600" />
        </div>
        <div>
          <h3 class="text-lg font-semibold text-gray-900">AI-Assisted Edit</h3>
          <p class="text-sm text-gray-500">Describe what changes you want the AI to make</p>
        </div>
      </div>
      
      <textarea
        bind:value={aiInstruction}
        placeholder="e.g., 'Fix the supplier name spelling', 'Recalculate the total based on line items', 'Convert all amounts to USD'..."
        rows="4"
        class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 mb-4"
        disabled={aiEditing}
      ></textarea>
      
      <div class="flex gap-2 justify-end">
        <Button variant="outline" onclick={() => { showAIPrompt = false; aiInstruction = ''; }} disabled={aiEditing}>
          {#snippet children()}Cancel{/snippet}
        </Button>
        <Button variant="primary" onclick={handleAIEdit} loading={aiEditing} disabled={!aiInstruction.trim()}>
          {#snippet children()}
            <Sparkles class="w-4 h-4 mr-2" />
            Apply AI Edit
          {/snippet}
        </Button>
      </div>
    </div>
  </div>
{/if}
