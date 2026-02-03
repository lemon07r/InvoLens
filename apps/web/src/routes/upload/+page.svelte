<script lang="ts">
  import { uploadSingleInvoice, type UploadResult } from '$lib/api/client';
  import { formatCurrency } from '$lib/utils';
  import Button from '$lib/components/ui/Button.svelte';
  import Badge from '$lib/components/ui/Badge.svelte';
  import { Upload, X, FileText, CheckCircle, AlertCircle, AlertTriangle, Loader2 } from 'lucide-svelte';

  interface FileWithStatus {
    file: File;
    status: 'pending' | 'uploading' | 'completed' | 'failed';
    result?: UploadResult;
    error?: string;
  }

  let filesWithStatus = $state<FileWithStatus[]>([]);
  let uploading = $state(false);
  let dragOver = $state(false);
  let fileInputElement = $state<HTMLInputElement | null>(null);

  // Computed: files that are pending (not yet processed)
  let pendingFiles = $derived(filesWithStatus.filter(f => f.status === 'pending'));
  // Computed: files that have been processed (completed or failed)
  let processedFiles = $derived(filesWithStatus.filter(f => f.status === 'completed' || f.status === 'failed'));
  // Computed: current file being uploaded
  let currentUploadingFile = $derived(filesWithStatus.find(f => f.status === 'uploading'));

  // Use $effect to attach native event listener for better compatibility with programmatic file setting
  $effect(() => {
    if (fileInputElement) {
      const handler = (e: Event) => {
        const input = e.target as HTMLInputElement;
        const selected = Array.from(input.files || []);
        addFiles(selected);
        input.value = '';
      };
      fileInputElement.addEventListener('change', handler);
      return () => fileInputElement?.removeEventListener('change', handler);
    }
  });

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    dragOver = false;
    const dropped = Array.from(e.dataTransfer?.files || []);
    addFiles(dropped);
  }

  function addFiles(newFiles: File[]) {
    // Filter by MIME type or file extension (some browsers don't set MIME type correctly)
    const pdfs = newFiles.filter(f => 
      f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    const newFilesWithStatus: FileWithStatus[] = pdfs.map(file => ({
      file,
      status: 'pending',
    }));
    filesWithStatus = [...filesWithStatus, ...newFilesWithStatus];
  }

  function removeFile(index: number) {
    const fileToRemove = filesWithStatus[index];
    // Only allow removing pending files
    if (fileToRemove.status === 'pending') {
      filesWithStatus = filesWithStatus.filter((_, i) => i !== index);
    }
  }

  function clearCompleted() {
    filesWithStatus = filesWithStatus.filter(f => f.status === 'pending' || f.status === 'uploading');
  }

  async function upload() {
    if (pendingFiles.length === 0) return;
    
    uploading = true;
    
    // Process files one by one
    for (let i = 0; i < filesWithStatus.length; i++) {
      const fileWithStatus = filesWithStatus[i];
      if (fileWithStatus.status !== 'pending') continue;
      
      // Update status to uploading
      filesWithStatus[i] = { ...fileWithStatus, status: 'uploading' };
      
      try {
        const res = await uploadSingleInvoice(fileWithStatus.file);
        if (res.success && res.data && res.data.results.length > 0) {
          const result = res.data.results[0];
          filesWithStatus[i] = {
            ...fileWithStatus,
            status: 'completed',
            result,
          };
        } else {
          filesWithStatus[i] = {
            ...fileWithStatus,
            status: 'failed',
            error: res.error?.message || 'Upload failed',
          };
        }
      } catch (error) {
        filesWithStatus[i] = {
          ...fileWithStatus,
          status: 'failed',
          error: error instanceof Error ? error.message : 'Upload failed',
        };
      }
    }
    
    uploading = false;
  }

  function formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function getResultIcon(status: string) {
    switch (status) {
      case 'success': return CheckCircle;
      case 'partial': return AlertTriangle;
      case 'failed': return AlertCircle;
      default: return FileText;
    }
  }

  function getResultColor(status: string): string {
    switch (status) {
      case 'success': return 'text-green-600';
      case 'partial': return 'text-yellow-600';
      case 'failed': return 'text-red-600';
      default: return 'text-gray-600';
    }
  }

  function getStatusBadgeVariant(status: string): 'success' | 'warning' | 'error' | 'info' | 'default' {
    switch (status) {
      case 'success': return 'success';
      case 'partial': return 'warning';
      case 'failed': return 'error';
      default: return 'default';
    }
  }
</script>

<div class="p-6">
  <div class="mb-8">
    <h1 class="text-2xl font-bold text-gray-900">Upload Invoices</h1>
    <p class="text-gray-600 mt-1">Upload PDF invoices for AI-powered extraction</p>
  </div>

  <!-- Dropzone -->
  <div
    class="border-2 border-dashed rounded-xl p-8 text-center transition-colors {dragOver
      ? 'border-primary-500 bg-primary-50'
      : 'border-gray-300 hover:border-gray-400'}"
    ondrop={handleDrop}
    ondragover={(e) => { e.preventDefault(); dragOver = true; }}
    ondragleave={() => { dragOver = false; }}
    role="button"
    tabindex="0"
  >
    <Upload class="w-12 h-12 mx-auto mb-4 text-gray-400" />
    <p class="text-lg font-medium text-gray-700 mb-2">Drop PDF invoices here</p>
    <p class="text-sm text-gray-500 mb-4">or click to browse</p>
    <input
      type="file"
      accept="application/pdf,.pdf"
      multiple
      class="hidden"
      id="file-input"
      bind:this={fileInputElement}
    />
    <label for="file-input">
      <Button variant="outline" type="button" onclick={() => document.getElementById('file-input')?.click()}>
        {#snippet children()}
          Select Files
        {/snippet}
      </Button>
    </label>
  </div>

  <!-- Upload Progress -->
  {#if currentUploadingFile}
    <div class="mt-6 bg-blue-50 border border-blue-200 rounded-xl p-4">
      <div class="flex items-center gap-3">
        <Loader2 class="w-5 h-5 text-blue-600 animate-spin" />
        <div class="flex-1">
          <p class="font-medium text-blue-900">Processing: {currentUploadingFile.file.name}</p>
          <p class="text-sm text-blue-700">
            {processedFiles.length} of {filesWithStatus.length} files completed
          </p>
        </div>
      </div>
      <!-- Progress bar -->
      <div class="mt-3 h-2 bg-blue-200 rounded-full overflow-hidden">
        <div 
          class="h-full bg-blue-600 transition-all duration-300"
          style="width: {((processedFiles.length) / filesWithStatus.length) * 100}%"
        ></div>
      </div>
    </div>
  {/if}

  <!-- Pending Files List -->
  {#if pendingFiles.length > 0 && !uploading}
    <div class="mt-6 bg-white rounded-xl border border-gray-200">
      <div class="p-4 border-b border-gray-200 flex items-center justify-between">
        <h2 class="font-semibold text-gray-900">Selected Files ({pendingFiles.length})</h2>
        <Button onclick={upload} loading={uploading} disabled={uploading}>
          {#snippet children()}
            <Upload class="w-4 h-4 mr-2" />
            Upload All
          {/snippet}
        </Button>
      </div>
      <ul class="divide-y divide-gray-200">
        {#each filesWithStatus as fileWithStatus, index}
          {#if fileWithStatus.status === 'pending'}
            <li class="p-4 flex items-center justify-between">
              <div class="flex items-center gap-3">
                <FileText class="w-8 h-8 text-red-500" />
                <div>
                  <p class="font-medium text-gray-900">{fileWithStatus.file.name}</p>
                  <p class="text-sm text-gray-500">{formatFileSize(fileWithStatus.file.size)}</p>
                </div>
              </div>
              <button
                onclick={() => removeFile(index)}
                class="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
                disabled={uploading}
              >
                <X class="w-5 h-5" />
              </button>
            </li>
          {/if}
        {/each}
      </ul>
    </div>
  {/if}

  <!-- Results -->
  {#if processedFiles.length > 0}
    <div class="mt-6 bg-white rounded-xl border border-gray-200">
      <div class="p-4 border-b border-gray-200 flex items-center justify-between">
        <h2 class="font-semibold text-gray-900">
          Upload Results ({processedFiles.filter(f => f.status === 'completed').length} successful, {processedFiles.filter(f => f.status === 'failed').length} failed)
        </h2>
        {#if !uploading}
          <Button variant="outline" onclick={clearCompleted}>
            {#snippet children()}
              Clear Results
            {/snippet}
          </Button>
        {/if}
      </div>
      <ul class="divide-y divide-gray-200">
        {#each processedFiles as fileWithStatus}
          {#if fileWithStatus.status === 'completed' && fileWithStatus.result}
            {@const result = fileWithStatus.result}
            {@const Icon = getResultIcon(result.status)}
            <li class="p-4">
              <div class="flex items-start gap-3">
                <Icon class="w-6 h-6 mt-0.5 {getResultColor(result.status)}" />
                <div class="flex-1">
                  <div class="flex items-center gap-2 mb-1">
                    <a href="/invoices/{result.invoiceId}" class="font-medium text-primary-600 hover:text-primary-700">
                      {result.filename}
                    </a>
                    <Badge variant={getStatusBadgeVariant(result.status)}>
                      {#snippet children()}{result.status}{/snippet}
                    </Badge>
                  </div>
                  
                  {#if result.extractedData}
                    <div class="text-sm text-gray-600 space-y-1">
                      {#if result.extractedData.invoiceNumber}
                        <p>Invoice #: <span class="font-medium">{result.extractedData.invoiceNumber}</span></p>
                      {/if}
                      {#if result.extractedData.supplier?.name}
                        <p>Supplier: <span class="font-medium">{result.extractedData.supplier.name}</span></p>
                      {/if}
                      <p>Total: <span class="font-medium">{formatCurrency(result.extractedData.total, result.extractedData.currency)}</span></p>
                    </div>
                  {/if}

                  {#if result.validation?.issues && result.validation.issues.length > 0}
                    <div class="mt-2 p-2 bg-yellow-50 rounded-lg">
                      <p class="text-sm font-medium text-yellow-800 mb-1">Validation Issues:</p>
                      <ul class="text-sm text-yellow-700 list-disc list-inside">
                        {#each result.validation.issues as issue}
                          <li>{issue.field}: {issue.issue}</li>
                        {/each}
                      </ul>
                    </div>
                  {/if}

                  {#if result.error}
                    <p class="mt-2 text-sm text-red-600">{result.error}</p>
                  {/if}
                </div>
              </div>
            </li>
          {:else if fileWithStatus.status === 'failed'}
            <li class="p-4">
              <div class="flex items-start gap-3">
                <AlertCircle class="w-6 h-6 mt-0.5 text-red-600" />
                <div class="flex-1">
                  <div class="flex items-center gap-2 mb-1">
                    <span class="font-medium text-gray-900">{fileWithStatus.file.name}</span>
                    <Badge variant="error">
                      {#snippet children()}failed{/snippet}
                    </Badge>
                  </div>
                  <p class="text-sm text-red-600">{fileWithStatus.error || 'Upload failed'}</p>
                </div>
              </div>
            </li>
          {/if}
        {/each}
      </ul>
    </div>
  {/if}
</div>
