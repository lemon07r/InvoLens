<script lang="ts">
  import '../app.css';
  import { page } from '$app/stores';
  import { FileText, Upload, MessageSquare, Download, LayoutDashboard } from 'lucide-svelte';

  let { children } = $props();

  const navItems = [
    { href: '/', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/upload', label: 'Upload', icon: Upload },
    { href: '/invoices', label: 'Invoices', icon: FileText },
    { href: '/chat', label: 'Chat', icon: MessageSquare },
    { href: '/export', label: 'Export', icon: Download },
  ];

  function isActive(href: string, pathname: string): boolean {
    if (href === '/') return pathname === '/';
    return pathname.startsWith(href);
  }
</script>

<svelte:head>
  <title>InvoLens - Invoice Management</title>
</svelte:head>

<div class="min-h-screen flex">
  <!-- Sidebar -->
  <aside class="w-64 bg-white border-r border-gray-200 flex flex-col">
    <div class="p-4 border-b border-gray-200">
      <a href="/" class="flex items-center gap-2">
        <div class="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
          <FileText class="w-5 h-5 text-white" />
        </div>
        <span class="text-xl font-bold text-gray-900">InvoLens</span>
      </a>
    </div>

    <nav class="flex-1 p-4">
      <ul class="space-y-1">
        {#each navItems as item}
          {@const active = isActive(item.href, $page.url.pathname)}
          <li>
            <a
              href={item.href}
              class="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors {active
                ? 'bg-primary-50 text-primary-700'
                : 'text-gray-700 hover:bg-gray-100'}"
            >
              <item.icon class="w-5 h-5" />
              {item.label}
            </a>
          </li>
        {/each}
      </ul>
    </nav>

    <div class="p-4 border-t border-gray-200">
      <p class="text-xs text-gray-500">InvoLens v0.0.1</p>
    </div>
  </aside>

  <!-- Main content -->
  <main class="flex-1 overflow-auto">
    {@render children()}
  </main>
</div>
