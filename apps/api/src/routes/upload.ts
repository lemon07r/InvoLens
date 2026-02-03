import { Hono } from 'hono';
import { processInvoiceUpload } from '../services/invoice.service';
import { generateChunkEmbeddings } from '../services/rag.service';

const upload = new Hono();

// Configurable concurrency limit for parallel processing
const UPLOAD_CONCURRENCY_LIMIT = parseInt(process.env.UPLOAD_CONCURRENCY_LIMIT || '3', 10);

// Process files in batches with concurrency limit
async function processFilesWithConcurrency<T, R>(
  items: T[],
  processor: (item: T) => Promise<R>,
  concurrencyLimit: number
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  
  for (let i = 0; i < items.length; i += concurrencyLimit) {
    const batch = items.slice(i, i + concurrencyLimit);
    const batchResults = await Promise.allSettled(batch.map(processor));
    results.push(...batchResults);
  }
  
  return results;
}

// POST /api/upload - Upload PDF(s)
upload.post('/', async (c) => {
  try {
    const user = c.get('user');
    const formData = await c.req.formData();
    const files = formData.getAll('files') as File[];
    
    if (files.length === 0) {
      return c.json({ success: false, error: { code: 'NO_FILES', message: 'No files provided' } }, 400);
    }

    // Separate PDF and non-PDF files
    const pdfFiles: File[] = [];
    const nonPdfResults: Array<{ filename: string; success: boolean; error: string }> = [];
    
    for (const file of files) {
      if (file.name.toLowerCase().endsWith('.pdf')) {
        pdfFiles.push(file);
      } else {
        nonPdfResults.push({
          filename: file.name,
          success: false,
          error: 'Only PDF files are allowed',
        });
      }
    }

    // Process PDF files in parallel with concurrency limit
    const processedResults = await processFilesWithConcurrency(
      pdfFiles,
      async (file) => {
        const buffer = Buffer.from(await file.arrayBuffer());
        const result = await processInvoiceUpload(buffer, file.name, user.workspaceId);
        
        // Generate embeddings asynchronously (don't wait)
        generateChunkEmbeddings(result.invoiceId).catch(err => {
          console.error(`Failed to generate embeddings for ${result.invoiceId}:`, err);
        });

        return {
          filename: file.name,
          success: true,
          invoiceId: result.invoiceId,
          documentId: result.documentId,
          status: result.status,
          extractedData: result.extractedData,
          validation: result.validation,
        };
      },
      UPLOAD_CONCURRENCY_LIMIT
    );

    // Convert settled results to final format
    const results = [
      ...nonPdfResults,
      ...processedResults.map((settled, index) => {
        if (settled.status === 'fulfilled') {
          return settled.value;
        } else {
          return {
            filename: pdfFiles[index].name,
            success: false,
            error: settled.reason instanceof Error ? settled.reason.message : 'Upload failed',
          };
        }
      }),
    ];

    const allSuccess = results.every(r => r.success);
    const anySuccess = results.some(r => r.success);

    return c.json({
      success: anySuccess,
      data: {
        results,
        summary: {
          total: results.length,
          successful: results.filter(r => r.success).length,
          failed: results.filter(r => !r.success).length,
        },
      },
    }, allSuccess ? 200 : anySuccess ? 207 : 400);
  } catch (error) {
    console.error('Upload error:', error);
    return c.json({
      success: false,
      error: { code: 'UPLOAD_ERROR', message: 'Failed to process upload' },
    }, 500);
  }
});

export default upload;
