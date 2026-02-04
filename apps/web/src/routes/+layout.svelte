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
  <meta name="description" content="AI-powered invoice management and analysis" />
</svelte:head>

<!-- Skip to main content link for keyboard users -->
<a 
  href="#main-content" 
  class="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-primary-600 focus:text-white focus:rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
>
  Skip to main content
</a>

{#if $page.url.pathname === '/login'}
  <!-- Login page has its own layout -->
  {@render children()}
{:else if auth.loading && !auth.initialized}
  <!-- Loading state -->
  <div class="min-h-screen flex items-center justify-center bg-gray-50" role="status" aria-live="polite">
    <div class="text-center">
      <div class="w-16 h-16 bg-primary-600 rounded-xl flex items-center justify-center mx-auto mb-4" aria-hidden="true">
        <FileText class="w-10 h-10 text-white" />
      </div>
      <p class="text-gray-600">Loading...</p>
    </div>
  </div>
{:else if !auth.isAuthenticated}
  <!-- Not authenticated, will redirect -->
  <div class="min-h-screen flex items-center justify-center bg-gray-50" role="status" aria-live="polite">
    <p class="text-gray-600">Redirecting to login...</p>
  </div>
{:else}
  <!-- Authenticated layout -->
  <div class="min-h-screen flex">
    <!-- Sidebar navigation -->
    <aside class="w-64 bg-white border-r border-gray-200 flex flex-col" role="complementary" aria-label="Main sidebar">
      <div class="p-4 border-b border-gray-200">
        <a href="/" class="flex items-center gap-2" aria-label="InvoLens - Go to Dashboard">
          <div class="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center" aria-hidden="true">
            <FileText class="w-5 h-5 text-white" />
          </div>
          <span class="text-xl font-bold text-gray-900">InvoLens</span>
        </a>
      </div>

      <nav class="flex-1 p-4" aria-label="Main navigation">
        <ul class="space-y-1" role="list">
          {#each navItems as item}
            {@const active = isActive(item.href, $page.url.pathname)}
            <li>
              <a
                href={item.href}
                class="flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-1 {active
                  ? 'bg-primary-50 text-primary-700'
                  : 'text-gray-700 hover:bg-gray-100'}"
                aria-current={active ? 'page' : undefined}
              >
                <item.icon class="w-5 h-5" aria-hidden="true" />
                {item.label}
              </a>
            </li>
          {/each}
        </ul>
      </nav>

      <div class="p-4 border-t border-gray-200 space-y-3">
        <!-- User info -->
        <div class="flex items-center gap-2 text-sm" role="region" aria-label="User information">
          <div class="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center" aria-hidden="true">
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
          type="button"
          class="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-1"
          aria-label="Sign out of your account"
        >
          <LogOut class="w-4 h-4" aria-hidden="true" />
          Sign out
        </button>

        <p class="text-xs text-gray-500">InvoLens v0.0.1</p>
      </div>
    </aside>

    <!-- Main content -->
    <main id="main-content" class="flex-1 overflow-auto" role="main" aria-label="Main content">
      {@render children()}
    </main>
  </div>
{/if}
