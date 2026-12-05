export interface DetectedFileType {
  extension: 'pdf' | 'jpg' | 'png';
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
}

/**
 * Inspects actual file magic bytes on the server to prevent extension/MIME spoofing.
 * Only PDF, JPEG, and PNG are allowed per PRD Section 4.8 & Section 6.
 */
export function detectAllowedFileMagic(buffer: Buffer): DetectedFileType | null {
  if (!buffer || buffer.length < 4) return null;

  // PDF: %PDF (25 50 44 46)
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46
  ) {
    return { extension: 'pdf', mimeType: 'application/pdf' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { extension: 'jpg', mimeType: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { extension: 'png', mimeType: 'image/png' };
  }

  return null;
}
