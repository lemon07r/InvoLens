<script lang="ts">
  import { onMount } from 'svelte';
  import { getExportFields, exportInvoices, type ExportField } from '$lib/api/client';
  import Button from '$lib/components/ui/Button.svelte';
  import { Download, FileSpreadsheet, Check } from 'lucide-svelte';

  let fields = $state<ExportField[]>([]);
  let selectedFields = $state<Set<string>>(new Set());
  let loading = $state(true);
  let exporting = $state(false);
  let dateFrom = $state('');
  let dateTo = $state('');
  let statusFilter = $state('');
  let expandLineItems = $state(true);

  onMount(async () => {
    const res = await getExportFields();
    if (res.success && res.data) {
      fields = res.data.fields;
      // Select all fields by default
      selectedFields = new Set(fields.map(f => f.id));
    }
    loading = false;
  });

  function toggleField(fieldId: string) {
    const newSet = new Set(selectedFields);
    if (newSet.has(fieldId)) {
      newSet.delete(fieldId);
    } else {
      newSet.add(fieldId);
    }
    selectedFields = newSet;
  }

  function selectAll() {
    selectedFields = new Set(fields.map(f => f.id));
  }

  function selectNone() {
    selectedFields = new Set();
  }

  async function handleExport() {
    if (selectedFields.size === 0) return;
    
    exporting = true;
    
    try {
      const blob = await exportInvoices({
        fields: Array.from(selectedFields),
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        status: statusFilter || undefined,
        expandLineItems,
      });
      
      if (blob) {
        // Download the file
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `invoices-export-${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      console.error('Export failed:', error);
    } finally {
      exporting = false;
    }
  }
</script>

<div class="p-6">
  <div class="mb-8">
    <h1 class="text-2xl font-bold text-gray-900">Export Invoices</h1>
    <p class="text-gray-600 mt-1">Export your invoice data to CSV format</p>
  </div>

  <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
    <!-- Field Selection -->
    <div class="lg:col-span-2">
      <div class="bg-white rounded-xl border border-gray-200 p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-semibold text-gray-900">Select Fields</h2>
          <div class="flex gap-2">
            <button onclick={selectAll} class="text-sm text-primary-600 hover:text-primary-700">
              Select All
            </button>
            <span class="text-gray-300">|</span>
            <button onclick={selectNone} class="text-sm text-primary-600 hover:text-primary-700">
              Select None
            </button>
          </div>
        </div>

        {#if loading}
          <div class="py-8 text-center text-gray-500">Loading fields...</div>
        {:else}
          <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
            {#each fields as field}
              <button
                onclick={() => toggleField(field.id)}
                class="flex items-center gap-3 p-3 rounded-lg border transition-colors {selectedFields.has(field.id)
                  ? 'border-primary-500 bg-primary-50'
                  : 'border-gray-200 hover:border-gray-300'}"
              >
                <div class="w-5 h-5 rounded border flex items-center justify-center {selectedFields.has(field.id)
                  ? 'bg-primary-600 border-primary-600'
                  : 'border-gray-300'}">
                  {#if selectedFields.has(field.id)}
                    <Check class="w-3 h-3 text-white" />
                  {/if}
                </div>
                <span class="text-sm font-medium text-gray-700">{field.label}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    </div>

    <!-- Filters & Export -->
    <div class="space-y-6">
      <!-- Filters -->
      <div class="bg-white rounded-xl border border-gray-200 p-6">
        <h2 class="text-lg font-semibold text-gray-900 mb-4">Filters</h2>
        
        <div class="space-y-4">
          <div>
            <label for="dateFrom" class="block text-sm font-medium text-gray-700 mb-1">
              From Date
            </label>
            <input
              type="date"
              id="dateFrom"
              bind:value={dateFrom}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
          </div>

          <div>
            <label for="dateTo" class="block text-sm font-medium text-gray-700 mb-1">
              To Date
            </label>
            <input
              type="date"
              id="dateTo"
              bind:value={dateTo}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            />
          </div>

          <div>
            <label for="status" class="block text-sm font-medium text-gray-700 mb-1">
              Status
            </label>
            <select
              id="status"
              bind:value={statusFilter}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500"
            >
              <option value="">All Status</option>
              <option value="validated">Validated</option>
              <option value="extracted">Extracted</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>
      </div>

      <!-- Export Mode -->
      <div class="bg-white rounded-xl border border-gray-200 p-6">
        <h2 class="text-lg font-semibold text-gray-900 mb-4">Export Mode</h2>
        
        <div class="space-y-3">
          <button
            onclick={() => expandLineItems = true}
            class="w-full flex items-start gap-3 p-3 rounded-lg border transition-colors text-left {expandLineItems
              ? 'border-primary-500 bg-primary-50'
              : 'border-gray-200 hover:border-gray-300'}"
          >
            <div class="w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 {expandLineItems
              ? 'border-primary-600'
              : 'border-gray-300'}">
              {#if expandLineItems}
                <div class="w-2.5 h-2.5 rounded-full bg-primary-600"></div>
              {/if}
            </div>
            <div>
              <span class="text-sm font-medium text-gray-900">Combined Line Items</span>
              <p class="text-xs text-gray-500 mt-0.5">One row per line item from all invoices - ideal for detailed analysis</p>
            </div>
          </button>

          <button
            onclick={() => expandLineItems = false}
            class="w-full flex items-start gap-3 p-3 rounded-lg border transition-colors text-left {!expandLineItems
              ? 'border-primary-500 bg-primary-50'
              : 'border-gray-200 hover:border-gray-300'}"
          >
            <div class="w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 {!expandLineItems
              ? 'border-primary-600'
              : 'border-gray-300'}">
              {#if !expandLineItems}
                <div class="w-2.5 h-2.5 rounded-full bg-primary-600"></div>
              {/if}
            </div>
            <div>
              <span class="text-sm font-medium text-gray-900">Invoice Summary</span>
              <p class="text-xs text-gray-500 mt-0.5">One row per invoice - totals and metadata only</p>
            </div>
          </button>
        </div>
      </div>

      <!-- Export Button -->
      <div class="bg-white rounded-xl border border-gray-200 p-6">
        <div class="flex items-center gap-3 mb-4">
          <div class="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
            <FileSpreadsheet class="w-5 h-5 text-green-600" />
          </div>
          <div>
            <h2 class="font-semibold text-gray-900">CSV Export</h2>
            <p class="text-sm text-gray-500">{selectedFields.size} fields selected</p>
          </div>
        </div>

        <Button 
          onclick={handleExport} 
          loading={exporting} 
          disabled={selectedFields.size === 0 || exporting}
          class="w-full"
        >
          {#snippet children()}
            <Download class="w-4 h-4 mr-2" />
            {exporting ? 'Exporting...' : 'Download CSV'}
          {/snippet}
        </Button>

        {#if selectedFields.size === 0}
          <p class="text-sm text-red-500 mt-2 text-center">
            Please select at least one field
          </p>
        {/if}
      </div>

      <!-- Info -->
      <div class="bg-blue-50 rounded-xl p-4">
        <h3 class="font-medium text-blue-900 mb-2">Export Tips</h3>
        <ul class="text-sm text-blue-700 space-y-1">
          <li>• CSV files can be opened in Excel, Google Sheets, etc.</li>
          <li>• Date filters apply to invoice dates, not upload dates</li>
          <li>• Only validated and extracted invoices are included</li>
        </ul>
      </div>
    </div>
  </div>
</div>
