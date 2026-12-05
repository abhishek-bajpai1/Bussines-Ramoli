import crypto from 'crypto';
import path from 'path';
import { detectAllowedFileMagic, DetectedFileType } from './fileMagic';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png']);
const MIN_PDF_BYTES = 2 * 1024; // 2 KB minimum to reject empty/stub PDFs
const MIN_IMAGE_BYTES = 5 * 1024; // 5 KB minimum to reject blank/1px placeholder images
const MIN_IMAGE_WIDTH = 300;
const MIN_IMAGE_HEIGHT = 200;

export interface DocumentIntegrityResult {
  valid: boolean;
  reason?: string;
  detected?: DetectedFileType;
  sha256Hash?: string;
  dimensions?: { width: number; height: number };
}

function readPngDimensions(buffer: Buffer): { width: number; height: number } | null {
  // PNG IHDR chunk starts at byte 12 ("IHDR"), width at 16..19, height at 20..23
  if (buffer.length < 24) return null;
  if (buffer.toString('ascii', 12, 16) !== 'IHDR') return null;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  // Check for valid IEND chunk near the end
  if (!buffer.includes(Buffer.from('IEND', 'ascii'))) return null;
  return { width, height };
}

function readJpegDimensions(buffer: Buffer): { width: number; height: number } | null {
  // Must end with JPEG EOI marker (FF D9)
  let hasEoi = false;
  for (let i = buffer.length - 2; i >= Math.max(0, buffer.length - 16); i--) {
    if (buffer[i] === 0xff && buffer[i + 1] === 0xd9) {
      hasEoi = true;
      break;
    }
  }
  if (!hasEoi) return null;

  let offset = 2;
  while (offset + 9 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    // SOF0 (0xC0), SOF1 (0xC1), SOF2 (0xC2), SOF3 (0xC3)
    if (marker >= 0xc0 && marker <= 0xc3) {
      const height = buffer.readUInt16BE(offset + 5);
      const width = buffer.readUInt16BE(offset + 7);
      return { width, height };
    }
    // Skip standalone markers
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    const segmentLength = buffer.readUInt16BE(offset + 2);
    if (segmentLength < 2) break;
    offset += 2 + segmentLength;
  }
  return null;
}

/**
 * Deep anti-fake and anti-tamper document integrity verifier aligned with RBI KYC OVD norms:
 * - Verifies extension matches actual binary magic bytes (rejects renamed/spoofed files)
 * - Rejects suspiciously tiny/blank placeholder files
 * - For PDFs: verifies %PDF header, %%EOF trailer, page structure, and blocks embedded JS/actions
 * - For JPG/PNG: verifies structural integrity (EOI/IEND) and minimum legible scan resolution (300x200)
 * - Generates SHA-256 fingerprint for cross-category duplicate-file detection
 */
export function verifyDocumentIntegrity(
  buffer: Buffer,
  originalFilename: string
): DocumentIntegrityResult {
  const ext = path.extname(originalFilename || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return { valid: false, reason: 'Only PDF, JPG, and PNG documents are accepted.' };
  }

  const detected = detectAllowedFileMagic(buffer);
  if (!detected) {
    return {
      valid: false,
      reason: 'Document integrity check failed: file content does not match a genuine PDF, JPG, or PNG.',
    };
  }

  // Ensure file extension matches actual binary format (blocks e.g. renamed PNG saved as .pdf)
  const extMatches =
    (detected.extension === 'pdf' && ext === '.pdf') ||
    (detected.extension === 'jpg' && (ext === '.jpg' || ext === '.jpeg')) ||
    (detected.extension === 'png' && ext === '.png');

  if (!extMatches) {
    return {
      valid: false,
      reason: `File extension (${ext}) does not match actual file format (${detected.extension.toUpperCase()}). Please upload the original document.`,
    };
  }

  const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');

  if (detected.extension === 'pdf') {
    if (buffer.length < MIN_PDF_BYTES) {
      return {
        valid: false,
        reason: 'PDF document is too small or empty. Please upload a clear, complete KYC document.',
      };
    }

    const latinText = buffer.toString('latin1');
    if (!latinText.includes('%%EOF')) {
      return {
        valid: false,
        reason: 'PDF file appears corrupted or truncated (missing EOF marker). Please upload a valid PDF.',
      };
    }

    // Block malicious / active-content PDFs
    const forbiddenPdfTokens = ['/JavaScript', '/JS ', '/OpenAction', '/Launch', '/EmbeddedFile'];
    if (forbiddenPdfTokens.some((token) => latinText.includes(token))) {
      return {
        valid: false,
        reason: 'PDF rejected: active scripts or embedded executable actions are not permitted in KYC documents.',
      };
    }

    if (!latinText.includes('/Page')) {
      return {
        valid: false,
        reason: 'PDF contains no valid readable pages. Please upload a genuine document.',
      };
    }

    return { valid: true, detected, sha256Hash };
  }

  // Image checks (JPG / PNG)
  if (buffer.length < MIN_IMAGE_BYTES) {
    return {
      valid: false,
      reason: 'Image file is too small or blank. Please upload a clear, legible scan or photo of the original document.',
    };
  }

  const dims =
    detected.extension === 'png' ? readPngDimensions(buffer) : readJpegDimensions(buffer);

  if (!dims) {
    return {
      valid: false,
      reason: 'Image file appears corrupted or tampered. Please upload an unmodified JPG or PNG.',
    };
  }

  if (dims.width < MIN_IMAGE_WIDTH || dims.height < MIN_IMAGE_HEIGHT) {
    return {
      valid: false,
      reason: `Document image resolution (${dims.width}×${dims.height}px) is too low for RBI KYC legibility (minimum ${MIN_IMAGE_WIDTH}×${MIN_IMAGE_HEIGHT}px required).`,
    };
  }

  return { valid: true, detected, sha256Hash, dimensions: dims };
}
