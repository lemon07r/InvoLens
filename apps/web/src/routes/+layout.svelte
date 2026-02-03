<script lang="ts">
  import '../app.css';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { FileText, Upload, MessageSquare, Download, LayoutDashboard, LogOut, User } from 'lucide-svelte';
  import { getAuthState, initAuth, logout } from '$lib/stores/auth.svelte';

  let { children } = $props();

  const auth = getAuthState();

  // Initialize auth on mount
  $effect(() => {
    if (!auth.initialized) {
      initAuth().then((user) => {
        // Redirect to login if not authenticated and not on login page
        if (!user && $page.url.pathname !== '/login') {
          goto('/login');
        }
      });
    }
  });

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

  async function handleLogout() {
    await logout();
    goto('/login');
  }

  // Check if current page is login
  $effect(() => {
    if (auth.initialized && auth.isAuthenticated && $page.url.pathname === '/login') {
      goto('/');
    }
  });
</script>

<svelte:head>
  <title>InvoLens - Invoice Management</title>
</svelte:head>

{#if $page.url.pathname === '/login'}
  <!-- Login page has its own layout -->
  {@render children()}
{:else if auth.loading && !auth.initialized}
  <!-- Loading state -->
  <div class="min-h-screen flex items-center justify-center bg-gray-50">
    <div class="text-center">
      <div class="w-16 h-16 bg-primary-600 rounded-xl flex items-center justify-center mx-auto mb-4">
        <FileText class="w-10 h-10 text-white" />
      </div>
      <p class="text-gray-600">Loading...</p>
    </div>
  </div>
{:else if !auth.isAuthenticated}
  <!-- Not authenticated, will redirect -->
  <div class="min-h-screen flex items-center justify-center bg-gray-50">
    <p class="text-gray-600">Redirecting to login...</p>
  </div>
{:else}
  <!-- Authenticated layout -->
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

      <div class="p-4 border-t border-gray-200 space-y-3">
        <!-- User info -->
        <div class="flex items-center gap-2 text-sm">
          <div class="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
            <User class="w-4 h-4 text-gray-600" />
          </div>
          <div class="flex-1 min-w-0">
            <p class="font-medium text-gray-900 truncate">
              {auth.user?.name || auth.user?.email || 'User'}
            </p>
            {#if auth.user?.name && auth.user?.email}
              <p class="text-xs text-gray-500 truncate">{auth.user.email}</p>
            {/if}
          </div>
        </div>

        <!-- Logout button -->
        <button
          onclick={handleLogout}
          class="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <LogOut class="w-4 h-4" />
          Sign out
        </button>

        <p class="text-xs text-gray-500">InvoLens v0.0.1</p>
      </div>
    </aside>

    <!-- Main content -->
    <main class="flex-1 overflow-auto">
      {@render children()}
    </main>
  </div>
{/if}
