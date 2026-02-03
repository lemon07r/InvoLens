import { uploadSingleInvoice, type UploadResult } from '$lib/api/client';

export interface FileWithStatus {
  id: string;
  file: File;
  status: 'pending' | 'uploading' | 'completed' | 'failed';
  result?: UploadResult;
  error?: string;
}

// Shared upload state using Svelte 5 runes pattern
let filesWithStatus = $state<FileWithStatus[]>([]);
let uploading = $state(false);

// Generate unique ID for each file
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

export function getUploadState() {
  return {
    get filesWithStatus() { return filesWithStatus; },
    get uploading() { return uploading; },
    get pendingFiles() { return filesWithStatus.filter(f => f.status === 'pending'); },
    get processedFiles() { return filesWithStatus.filter(f => f.status === 'completed' || f.status === 'failed'); },
    get currentUploadingFile() { return filesWithStatus.find(f => f.status === 'uploading'); },
    get pendingCount() { return filesWithStatus.filter(f => f.status === 'pending').length; },
    get uploadingCount() { return filesWithStatus.filter(f => f.status === 'uploading').length; },
    get completedCount() { return filesWithStatus.filter(f => f.status === 'completed').length; },
    get failedCount() { return filesWithStatus.filter(f => f.status === 'failed').length; },
  };
}

export function addFiles(newFiles: File[]) {
  // Filter by MIME type or file extension (some browsers don't set MIME type correctly)
  const pdfs = newFiles.filter(f => 
    f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
  );
  const newFilesWithStatus: FileWithStatus[] = pdfs.map(file => ({
    id: generateId(),
    file,
    status: 'pending',
  }));
  filesWithStatus = [...filesWithStatus, ...newFilesWithStatus];
}

export function removeFile(id: string) {
  const fileToRemove = filesWithStatus.find(f => f.id === id);
  // Only allow removing pending files
  if (fileToRemove?.status === 'pending') {
    filesWithStatus = filesWithStatus.filter(f => f.id !== id);
  }
}

export function clearCompleted() {
  filesWithStatus = filesWithStatus.filter(f => f.status === 'pending' || f.status === 'uploading');
}

export function clearAll() {
  if (!uploading) {
    filesWithStatus = [];
  }
}

// Helper to update a file's status and trigger reactivity
function updateFileStatus(id: string, updates: Partial<FileWithStatus>) {
  filesWithStatus = filesWithStatus.map(f => 
    f.id === id ? { ...f, ...updates } : f
  );
}

export async function startUpload() {
  const pendingFiles = filesWithStatus.filter(f => f.status === 'pending');
  if (pendingFiles.length === 0) return;
  
  uploading = true;
  
  // Process files one by one
  for (const fileWithStatus of pendingFiles) {
    // Update status to uploading (reassign array to trigger reactivity)
    updateFileStatus(fileWithStatus.id, { status: 'uploading' });
    
    try {
      const res = await uploadSingleInvoice(fileWithStatus.file);
      if (res.success && res.data && res.data.results.length > 0) {
        const result = res.data.results[0];
        updateFileStatus(fileWithStatus.id, {
          status: 'completed',
          result,
        });
      } else {
        updateFileStatus(fileWithStatus.id, {
          status: 'failed',
          error: res.error?.message || 'Upload failed',
        });
      }
    } catch (error) {
      updateFileStatus(fileWithStatus.id, {
        status: 'failed',
        error: error instanceof Error ? error.message : 'Upload failed',
      });
    }
  }
  
  uploading = false;
}
