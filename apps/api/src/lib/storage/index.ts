import { mkdir, writeFile, readFile, unlink, stat } from 'fs/promises';
import { join, dirname } from 'path';
import { createHash } from 'crypto';

interface StorageConfig {
  type: 'local' | 's3';
  basePath: string;
}

interface StoredFile {
  path: string;
  sha256: string;
  sizeBytes: number;
}

function getConfig(): StorageConfig {
  return {
    type: (process.env.STORAGE_TYPE as 'local' | 's3') || 'local',
    basePath: process.env.STORAGE_PATH || './uploads',
  };
}

export async function storeFile(
  buffer: Buffer,
  filename: string,
  workspaceId: string
): Promise<StoredFile> {
  const config = getConfig();
  
  // Calculate SHA256 hash
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  
  // Create path: uploads/{workspaceId}/{sha256}/{filename}
  const relativePath = join(workspaceId, sha256.substring(0, 2), sha256.substring(2, 4), `${sha256}-${filename}`);
  const fullPath = join(config.basePath, relativePath);
  
  // Ensure directory exists
  await mkdir(dirname(fullPath), { recursive: true });
  
  // Write file
  await writeFile(fullPath, buffer);
  
  return {
    path: relativePath,
    sha256,
    sizeBytes: buffer.length,
  };
}

export async function getFile(storagePath: string): Promise<Buffer> {
  const config = getConfig();
  const fullPath = join(config.basePath, storagePath);
  return readFile(fullPath);
}

export async function deleteFile(storagePath: string): Promise<void> {
  const config = getConfig();
  const fullPath = join(config.basePath, storagePath);
  try {
    await unlink(fullPath);
  } catch (error) {
    // Ignore if file doesn't exist
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
}

export async function fileExists(storagePath: string): Promise<boolean> {
  const config = getConfig();
  const fullPath = join(config.basePath, storagePath);
  try {
    await stat(fullPath);
    return true;
  } catch {
    return false;
  }
}

export function calculateSha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

// Validate PDF file
export function validatePDF(buffer: Buffer): { valid: boolean; error?: string } {
  // Check magic bytes for PDF
  const header = buffer.slice(0, 5).toString('ascii');
  if (header !== '%PDF-') {
    return { valid: false, error: 'Invalid PDF: missing PDF header' };
  }
  
  // Check file size (max 25MB by default)
  const maxSize = parseInt(process.env.MAX_UPLOAD_SIZE_MB || '25') * 1024 * 1024;
  if (buffer.length > maxSize) {
    return { valid: false, error: `File too large: max ${maxSize / 1024 / 1024}MB` };
  }
  
  return { valid: true };
}
