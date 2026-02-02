import { Hono } from 'hono';
import { processInvoiceUpload } from '../services/invoice.service';
import { generateChunkEmbeddings } from '../services/rag.service';

const upload = new Hono();

// POST /api/upload - Upload PDF(s)
upload.post('/', async (c) => {
  try {
    const formData = await c.req.formData();
    const files = formData.getAll('files') as File[];
    
    if (files.length === 0) {
      return c.json({ success: false, error: { code: 'NO_FILES', message: 'No files provided' } }, 400);
    }

    const results = [];
    
    for (const file of files) {
      if (!file.name.toLowerCase().endsWith('.pdf')) {
        results.push({
          filename: file.name,
          success: false,
          error: 'Only PDF files are allowed',
        });
        continue;
      }

      try {
        const buffer = Buffer.from(await file.arrayBuffer());
        const result = await processInvoiceUpload(buffer, file.name);
        
        // Generate embeddings asynchronously (don't wait)
        generateChunkEmbeddings(result.invoiceId).catch(err => {
          console.error(`Failed to generate embeddings for ${result.invoiceId}:`, err);
        });

        results.push({
          filename: file.name,
          success: true,
          invoiceId: result.invoiceId,
          documentId: result.documentId,
          status: result.status,
          extractedData: result.extractedData,
          validation: result.validation,
        });
      } catch (error) {
        results.push({
          filename: file.name,
          success: false,
          error: error instanceof Error ? error.message : 'Upload failed',
        });
      }
    }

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
