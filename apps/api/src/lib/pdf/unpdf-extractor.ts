import { extractText, getDocumentProxy } from 'unpdf';

interface QualityAssessment {
  isGood: boolean;
  confidence: number;
  issues: string[];
}

interface UnpdfResult {
  text: string;
  pagesText: string[];
  pageCount: number;
  quality: QualityAssessment;
}

export async function extractWithUnpdf(buffer: Buffer): Promise<UnpdfResult> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  
  const pagesText = Array.isArray(text) ? text : [text];
  const fullText = pagesText.join('\n\n');
  const quality = assessQuality(fullText);
  
  return {
    text: fullText,
    pagesText,
    pageCount: totalPages,
    quality,
  };
}

function assessQuality(text: string): QualityAssessment {
  const issues: string[] = [];
  
  // Check minimum text length
  const hasMinLength = text.length >= 100;
  if (!hasMinLength) issues.push('text_too_short');
  
  // Check for currency patterns (amounts like 123.45 or 1,234.56)
  const hasCurrency = /\d+[.,]\d{2}/.test(text);
  if (!hasCurrency) issues.push('no_currency_patterns');
  
  // Check for date patterns
  const hasDate = /\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}|\d{4}[\/\-\.]\d{1,2}[\/\-\.]\d{1,2}/.test(text);
  if (!hasDate) issues.push('no_date_patterns');
  
  // Check for invoice keywords
  const hasKeywords = /invoice|total|amount|due|date|qty|quantity|subtotal|tax|bill|receipt/i.test(text);
  if (!hasKeywords) issues.push('no_invoice_keywords');
  
  // Check for printable character ratio (detect garbled text)
  const printableChars = text.replace(/[^\x20-\x7E\n\r\t]/g, '').length;
  const printableRatio = text.length > 0 ? printableChars / text.length : 0;
  const hasGoodPrintableRatio = printableRatio > 0.85;
  if (!hasGoodPrintableRatio) issues.push('low_printable_ratio');
  
  // Calculate confidence score
  const confidence = [
    hasMinLength ? 0.25 : 0,
    hasCurrency ? 0.25 : 0,
    hasDate ? 0.15 : 0,
    hasKeywords ? 0.20 : 0,
    hasGoodPrintableRatio ? 0.15 : 0,
  ].reduce((a, b) => a + b, 0);
  
  // Determine if quality is good enough for AI extraction
  const isGood = hasMinLength && hasCurrency && (hasDate || hasKeywords) && hasGoodPrintableRatio;
  
  return { isGood, confidence, issues };
}

export function isScannedPDF(result: UnpdfResult): boolean {
  // A PDF is likely scanned if:
  // 1. Very little text extracted (< 50 chars)
  // 2. Text is too short
  // 3. Low confidence score
  return (
    result.text.length < 50 ||
    result.quality.issues.includes('text_too_short') ||
    result.quality.confidence < 0.3
  );
}
