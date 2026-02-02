import { extractWithUnpdf, isScannedPDF } from './unpdf-extractor';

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
  // Check if vision service is available
  const visionUrl = process.env.PDF_VISION_URL;
  if (!visionUrl) {
    // Return what we have with a warning
    return {
      ...result,
      tier: 1,
      method: 'unpdf',
      reason: 'scanned_pdf_detected_no_vision_service',
    };
  }
  
  try {
    const images = await renderToImages(buffer, visionUrl);
    // For now, return the images info - actual vision extraction would happen in the service layer
    return {
      text: result.text, // Keep whatever text we got
      pagesText: result.pagesText,
      pageCount: result.pageCount,
      tier: 2,
      method: 'vision',
      quality: result.quality,
      reason: 'scanned_pdf_detected',
    };
  } catch (error) {
    console.error('Vision rendering failed:', error);
    // Fallback to whatever unpdf extracted
    return {
      ...result,
      tier: 1,
      method: 'unpdf',
      reason: 'vision_fallback_failed',
    };
  }
}

async function renderToImages(buffer: Buffer, visionUrl: string): Promise<string[]> {
  const response = await fetch(`${visionUrl}/render`, {
    method: 'POST',
    body: new Uint8Array(buffer),
    headers: { 'Content-Type': 'application/pdf' },
  });
  
  if (!response.ok) {
    throw new Error(`Vision service error: ${response.status}`);
  }
  
  const data = await response.json() as { images: string[] };
  return data.images; // base64 encoded PNGs
}

export { extractWithUnpdf, isScannedPDF } from './unpdf-extractor';
