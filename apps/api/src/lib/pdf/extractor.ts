import { extractWithUnpdf, isScannedPDF } from './unpdf-extractor';
import { renderPdfToImages, type RenderResult } from './vision-renderer';

interface ExtractionResult {
  text: string;
  pagesText: string[];
  pageCount: number;
  tier: 1 | 2;
  method: 'unpdf' | 'vision';
  quality: {
    isGood: boolean;
    confidence: number;
    issues: string[];
  };
  reason?: string;
  /** Base64-encoded PNG images for vision AI (only present when method='vision') */
  visionImages?: string[];
  /** Render timing in ms (only present when method='vision') */
  visionRenderTimeMs?: number;
}

export async function extractPDF(buffer: Buffer): Promise<ExtractionResult> {
  // Tier 1: Extract with unpdf (PRIMARY for all text-based PDFs)
  const result = await extractWithUnpdf(buffer);
  
  // Check if this is a scanned/image PDF (no extractable text)
  const isScanned = isScannedPDF(result);
  
  if (!isScanned) {
    return {
      ...result,
      tier: 1,
      method: 'unpdf',
    };
  }
  
  // Tier 2: Vision extraction for scanned PDFs
  // Check if vision is enabled (defaults to true - no external service needed)
  const visionEnabled = process.env.PDF_VISION_ENABLED !== 'false';
  if (!visionEnabled) {
    // Return what we have with a warning
    return {
      ...result,
      tier: 1,
      method: 'unpdf',
      reason: 'scanned_pdf_detected_vision_disabled',
    };
  }
  
  try {
    // Use built-in TypeScript vision renderer (no external service needed)
    const dpi = parseInt(process.env.PDF_VISION_DPI || '150', 10);
    const maxPages = process.env.PDF_VISION_MAX_PAGES 
      ? parseInt(process.env.PDF_VISION_MAX_PAGES, 10) 
      : undefined;
    
    const renderResult = await renderPdfToImages(buffer, { dpi, maxPages });
    
    console.log(`[PDF] Vision rendered ${renderResult.pageCount} pages in ${renderResult.renderTimeMs.toFixed(0)}ms`);
    
    return {
      text: result.text, // Keep whatever text we got from unpdf
      pagesText: result.pagesText,
      pageCount: result.pageCount,
      tier: 2,
      method: 'vision',
      quality: result.quality,
      reason: 'scanned_pdf_detected',
      visionImages: renderResult.images,
      visionRenderTimeMs: renderResult.renderTimeMs,
    };
  } catch (error) {
    console.error('[PDF] Vision rendering failed:', error);
    // Fallback to whatever unpdf extracted
    return {
      ...result,
      tier: 1,
      method: 'unpdf',
      reason: 'vision_fallback_failed',
    };
  }
}

export { extractWithUnpdf, isScannedPDF } from './unpdf-extractor';
export { renderPdfToImages, renderSinglePage, getPdfPageCount } from './vision-renderer';
export type { RenderResult, RenderOptions } from './vision-renderer';
