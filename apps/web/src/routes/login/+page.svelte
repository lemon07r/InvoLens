<script lang="ts">
  import { goto } from '$app/navigation';
  import { login, register } from '$lib/api/client';
  import { setUser } from '$lib/stores/auth.svelte';
  import { FileText } from 'lucide-svelte';

  let mode: 'login' | 'register' = $state('login');
  let email = $state('');
  let password = $state('');
  let name = $state('');
  let error = $state('');
  let loading = $state(false);

  async function handleSubmit(e: Event) {
    e.preventDefault();
    error = '';
    loading = true;

    try {
      const result = mode === 'login'
        ? await login(email, password)
        : await register(email, password, name || undefined);

      if (result.success && result.data) {
        setUser(result.data.user);
        goto('/');
      } else {
        error = result.error?.message || 'An error occurred';
      }
    } catch (err) {
      error = 'Network error. Please try again.';
    } finally {
      loading = false;
    }
  }

  function toggleMode() {
    mode = mode === 'login' ? 'register' : 'login';
    error = '';
  }
</script>

<svelte:head>
  <title>{mode === 'login' ? 'Login' : 'Register'} - InvoLens</title>
</svelte:head>

<div class="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
  <div class="max-w-md w-full space-y-8">
    <div class="text-center">
      <div class="flex justify-center">
        <div class="w-16 h-16 bg-primary-600 rounded-xl flex items-center justify-center">
          <FileText class="w-10 h-10 text-white" />
        </div>
      </div>
      <h2 class="mt-6 text-3xl font-bold text-gray-900">
        {mode === 'login' ? 'Sign in to InvoLens' : 'Create your account'}
      </h2>
      <p class="mt-2 text-sm text-gray-600">
        {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}
        <button
          type="button"
          onclick={toggleMode}
          class="font-medium text-primary-600 hover:text-primary-500 ml-1"
        >
          {mode === 'login' ? 'Register' : 'Sign in'}
        </button>
      </p>
    </div>

    <form class="mt-8 space-y-6" onsubmit={handleSubmit}>
      {#if error}
        <div class="rounded-md bg-red-50 p-4">
          <p class="text-sm text-red-700">{error}</p>
        </div>
      {/if}

      <div class="space-y-4">
        {#if mode === 'register'}
          <div>
            <label for="name" class="block text-sm font-medium text-gray-700">
              Name (optional)
            </label>
            <input
              id="name"
              type="text"
              bind:value={name}
              class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-primary-500 focus:border-primary-500"
              placeholder="Your name"
            />
          </div>
        {/if}

        <div>
          <label for="email" class="block text-sm font-medium text-gray-700">
            Email address
          </label>
          <input
            id="email"
            type="email"
            required
            bind:value={email}
            class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-primary-500 focus:border-primary-500"
            placeholder="you@example.com"
          />
        </div>

        <div>
          <label for="password" class="block text-sm font-medium text-gray-700">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            minlength={mode === 'register' ? 8 : undefined}
            bind:value={password}
            class="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-lg shadow-sm placeholder-gray-400 focus:outline-none focus:ring-primary-500 focus:border-primary-500"
            placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'}
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        class="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-lg shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {#if loading}
          <svg class="animate-spin -ml-1 mr-2 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          {mode === 'login' ? 'Signing in...' : 'Creating account...'}
        {:else}
          {mode === 'login' ? 'Sign in' : 'Create account'}
        {/if}
      </button>
    </form>
  </div>
</div>
