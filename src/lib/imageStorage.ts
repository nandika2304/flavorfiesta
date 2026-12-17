import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, withDbRetry } from '../db/index.ts';
import { uploadedImages } from '../db/schema.ts';

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function detectMimeFromMagicBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export async function saveUploadedImage(params: {
  dataUrlOrBase64: string;
  userId?: number | null;
}) {
  const raw = params.dataUrlOrBase64.trim();
  if (!raw) {
    throw new Error('IMAGE_INVALID: Image data is required.');
  }

  let base64Payload = raw;
  const dataUrlMatch = raw.match(
    /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i
  );
  if (dataUrlMatch) {
    base64Payload = dataUrlMatch[2].replace(/\s+/g, '');
  } else if (raw.startsWith('data:')) {
    throw new Error(
      'IMAGE_INVALID: Only JPG, JPEG, PNG, and WEBP image formats are supported.'
    );
  }

  // Guard before decoding huge strings
  if (base64Payload.length > MAX_IMAGE_UPLOAD_BYTES * 1.45) {
    throw new Error(
      'IMAGE_TOO_LARGE: Image exceeds the 5 MB upload limit. Please crop or choose a smaller file.'
    );
  }

  const buffer = Buffer.from(base64Payload, 'base64');
  if (buffer.length === 0) {
    throw new Error('IMAGE_INVALID: Unable to decode image data.');
  }
  if (buffer.length > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error(
      'IMAGE_TOO_LARGE: Image exceeds the 5 MB upload limit. Please crop or choose a smaller file.'
    );
  }

  const detectedMime = detectMimeFromMagicBytes(buffer);
  if (!detectedMime || !ALLOWED_MIME_TYPES.has(detectedMime)) {
    throw new Error(
      'IMAGE_INVALID: Unsupported or corrupted image file. Please upload a valid JPG, PNG, or WEBP image.'
    );
  }

  const id = crypto.randomUUID();
  const normalizedBase64 = buffer.toString('base64');

  await withDbRetry(() =>
    db.insert(uploadedImages).values({
      id,
      userId: params.userId ?? null,
      mimeType: detectedMime,
      sizeBytes: buffer.length,
      dataBase64: normalizedBase64,
    })
  );

  return {
    id,
    url: `/api/uploads/${id}`,
    mimeType: detectedMime,
    sizeBytes: buffer.length,
  };
}

export async function getUploadedImageById(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return null;
  }

  const rows = await withDbRetry(() =>
    db
      .select()
      .from(uploadedImages)
      .where(eq(uploadedImages.id, id))
      .limit(1)
  );

  const row = rows[0];
  if (!row) return null;

  return {
    id: row.id,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    buffer: Buffer.from(row.dataBase64, 'base64'),
  };
}
