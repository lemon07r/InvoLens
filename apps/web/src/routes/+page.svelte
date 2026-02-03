<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { getInvoices, checkHealth } from '$lib/api/client';
  import { formatCurrency, formatDate, getStatusColor } from '$lib/utils';
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import { FileText, Upload, TrendingUp, AlertCircle, CheckCircle, Clock } from 'lucide-svelte';

  let loading = $state(true);
  let stats = $state({
    total: 0,
    validated: 0,
    pending: 0,
    failed: 0,
    totalAmount: 0,
  });
  let recentInvoices = $state<any[]>([]);
  let healthStatus = $state<'healthy' | 'unhealthy' | 'checking'>('checking');

  async function loadDashboardData() {
    loading = true;
    
    // Check health
    const healthRes = await checkHealth();
    healthStatus = healthRes.success && healthRes.data?.status === 'healthy' ? 'healthy' : 'unhealthy';

    // Get invoices
    const res = await getInvoices({ pageSize: 5 });
    if (res.success && res.data) {
      recentInvoices = res.data.items;
      
      // Use status counts from API (counts all invoices, not just recent ones)
      if (res.data.statusCounts) {
        stats.total = res.data.statusCounts.total;
        stats.validated = res.data.statusCounts.validated;
        stats.pending = res.data.statusCounts.pending;
        stats.failed = res.data.statusCounts.failed;
      } else {
        // Fallback to total from pagination
        stats.total = res.data.total;
      }
      
      // Calculate total amount from recent invoices (this is still a sample)
      stats.totalAmount = recentInvoices.reduce((sum, i) => sum + (parseFloat(i.total_amount) || 0), 0);
    }
    loading = false;
  }

  // Load data on initial mount
  onMount(() => {
    loadDashboardData();
  });

  // Reload data on subsequent navigations to this page
  afterNavigate((navigation) => {
    // Skip if this is the initial navigation (onMount handles it)
    if (navigation.from) {
      loadDashboardData();
    }
  });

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
  <div class="mb-8">
    <h1 class="text-2xl font-bold text-gray-900">Dashboard</h1>
    <p class="text-gray-600 mt-1">Overview of your invoice management</p>
  </div>

  <!-- Health Status -->
  <div class="mb-6">
    {#if healthStatus === 'checking'}
      <div class="flex items-center gap-2 text-gray-500">
        <Clock class="w-4 h-4 animate-spin" />
        <span class="text-sm">Checking system status...</span>
      </div>
    {:else if healthStatus === 'healthy'}
      <div class="flex items-center gap-2 text-green-600">
        <CheckCircle class="w-4 h-4" />
        <span class="text-sm">All systems operational</span>
      </div>
    {:else}
      <div class="flex items-center gap-2 text-red-600">
        <AlertCircle class="w-4 h-4" />
        <span class="text-sm">System issues detected</span>
      </div>
    {/if}
  </div>

  <!-- Stats Cards -->
  <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
    <div class="bg-white rounded-xl border border-gray-200 p-6">
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm text-gray-600">Total Invoices</p>
          <p class="text-2xl font-bold text-gray-900 mt-1">{loading ? '-' : stats.total}</p>
        </div>
        <div class="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center">
          <FileText class="w-6 h-6 text-primary-600" />
        </div>
      </div>
    </div>

    <div class="bg-white rounded-xl border border-gray-200 p-6">
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm text-gray-600">Validated</p>
          <p class="text-2xl font-bold text-green-600 mt-1">{loading ? '-' : stats.validated}</p>
        </div>
        <div class="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
          <CheckCircle class="w-6 h-6 text-green-600" />
        </div>
      </div>
    </div>

    <div class="bg-white rounded-xl border border-gray-200 p-6">
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm text-gray-600">Pending</p>
          <p class="text-2xl font-bold text-yellow-600 mt-1">{loading ? '-' : stats.pending}</p>
        </div>
        <div class="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center">
          <Clock class="w-6 h-6 text-yellow-600" />
        </div>
      </div>
    </div>

    <div class="bg-white rounded-xl border border-gray-200 p-6">
      <div class="flex items-center justify-between">
        <div>
          <p class="text-sm text-gray-600">Total Amount</p>
          <p class="text-2xl font-bold text-gray-900 mt-1">{loading ? '-' : formatCurrency(stats.totalAmount, 'CAD')}</p>
        </div>
        <div class="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
          <TrendingUp class="w-6 h-6 text-blue-600" />
        </div>
      </div>
    </div>
  </div>

  <!-- Quick Actions -->
  <div class="mb-8">
    <h2 class="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h2>
    <div class="flex gap-4">
      <a href="/upload">
        <Button>
          {#snippet children()}
            <Upload class="w-4 h-4 mr-2" />
            Upload Invoices
          {/snippet}
        </Button>
      </a>
      <a href="/chat">
        <Button variant="outline">
          {#snippet children()}
            Ask about invoices
          {/snippet}
        </Button>
      </a>
    </div>
  </div>

  <!-- Recent Invoices -->
  <div class="bg-white rounded-xl border border-gray-200">
    <div class="p-4 border-b border-gray-200 flex items-center justify-between">
      <h2 class="text-lg font-semibold text-gray-900">Recent Invoices</h2>
      <a href="/invoices" class="text-sm text-primary-600 hover:text-primary-700">View all →</a>
    </div>
    
    {#if loading}
      <div class="p-8 text-center text-gray-500">Loading...</div>
    {:else if recentInvoices.length === 0}
      <div class="p-8 text-center text-gray-500">
        <FileText class="w-12 h-12 mx-auto mb-4 text-gray-300" />
        <p>No invoices yet</p>
        <a href="/upload" class="text-primary-600 hover:text-primary-700 text-sm">Upload your first invoice</a>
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
              <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200">
            {#each recentInvoices as invoice}
              <tr class="hover:bg-gray-50">
                <td class="px-4 py-3">
                  <a href="/invoices/{invoice.id}" class="text-primary-600 hover:text-primary-700 font-medium">
                    {invoice.invoice_number || invoice.filename}
                  </a>
                </td>
                <td class="px-4 py-3 text-gray-600">{invoice.supplier_name || '-'}</td>
                <td class="px-4 py-3 font-medium">{formatCurrency(invoice.total_amount, invoice.currency)}</td>
                <td class="px-4 py-3 text-gray-600">{formatDate(invoice.invoice_date)}</td>
                <td class="px-4 py-3">
                  <Badge variant={getStatusBadgeVariant(invoice.status)}>
                    {#snippet children()}{invoice.status}{/snippet}
                  </Badge>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </div>
</div>
