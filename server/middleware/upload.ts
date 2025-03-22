import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { config } from '../config/env';
import type { DisputeDTO, DisputeEvidenceDTO } from '../../shared/types';
import { AppError } from './errorHandler';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DISPUTE_EVIDENCE_PER_UPLOAD = 5;
export const MAX_DISPUTE_EVIDENCE_TOTAL = 10;

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export const IMAGE_ONLY_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const EVIDENCE_DIR = path.resolve(process.cwd(), 'uploads', 'disputes');
const SAFE_EVIDENCE_FILENAME_RE = /^[a-f0-9-]{16,64}\.(jpg|png|webp)$/;

export function matchesMagicBytes(buffer: Buffer, mime: string): boolean {
  if (buffer.length < 4) return false;
  switch (mime) {
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      );
    case 'image/webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case 'application/pdf':
      return buffer.subarray(0, 4).toString('ascii') === '%PDF';
    default:
      return false;
  }
}

export const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      cb(
        new AppError(
          'Unsupported file type. Allowed formats: JPEG, PNG, WebP, or PDF (max 5MB).',
          400
        )
      );
      return;
    }
    cb(null, true);
  },
});

/**
 * Image-only Multer middleware for dispute evidence attachments
 * (max 5 images per upload, max 5 MB each, JPEG/PNG/WebP only).
 */
export const disputeEvidenceUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: MAX_DISPUTE_EVIDENCE_PER_UPLOAD,
  },
  fileFilter: (_req, file, cb) => {
    if (!IMAGE_ONLY_MIMES.has(file.mimetype)) {
      cb(
        new AppError(
          'Dispute evidence must be an image file (JPEG, PNG, or WebP, max 5MB each).',
          400
        )
      );
      return;
    }
    cb(null, true);
  },
});

/**
 * Conditionally runs multipart parsing for routes that accept either JSON
 * or multipart/form-data (e.g., creating or responding to a dispute with photos).
 */
export function optionalDisputeEvidenceMultipart(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const ct = (req.headers['content-type'] || '').toLowerCase();
  if (!ct.includes('multipart/form-data')) {
    next();
    return;
  }

  disputeEvidenceUpload.array('evidence', MAX_DISPUTE_EVIDENCE_PER_UPLOAD)(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(new AppError('Each evidence photo must be 5MB or smaller.', 400));
          return;
        }
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
          next(
            new AppError(
              `You may attach at most ${MAX_DISPUTE_EVIDENCE_PER_UPLOAD} photos per submission under field "evidence".`,
              400
            )
          );
          return;
        }
        next(new AppError(err.message, 400));
        return;
      }
      next(err);
      return;
    }
    verifyUploadedFileSignatures(req, res, next);
  });
}

/**
 * Validates actual file magic bytes after Multer receives the buffer,
 * preventing spoofed MIME headers or executable uploads.
 */
export function verifyUploadedFileSignatures(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  const files: Express.Multer.File[] = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);

  for (const file of files) {
    if (!matchesMagicBytes(file.buffer, file.mimetype)) {
      next(
        new AppError(
          `File "${file.originalname}" failed binary signature verification for ${file.mimetype}.`,
          400
        )
      );
      return;
    }
  }
  next();
}

function extensionForImageMime(mime: string): 'jpg' | 'png' | 'webp' {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export function signEvidenceUrl(filename: string, ttlSeconds = 3600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = crypto
    .createHmac('sha256', config.jwtAccessSecret)
    .update(`${filename}:${exp}`)
    .digest('hex');
  return `/api/v1/disputes/evidence/${encodeURIComponent(filename)}?exp=${exp}&sig=${sig}`;
}

export function verifyEvidenceSignature(filename: string, expRaw: string, sigRaw: string): boolean {
  if (!SAFE_EVIDENCE_FILENAME_RE.test(filename)) return false;
  const exp = Number(expRaw);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = crypto
    .createHmac('sha256', config.jwtAccessSecret)
    .update(`${filename}:${exp}`)
    .digest('hex');
  const a = Buffer.from(sigRaw, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function resolveSafeEvidencePath(filename: string): string | null {
  if (!SAFE_EVIDENCE_FILENAME_RE.test(filename)) return null;
  const resolved = path.resolve(EVIDENCE_DIR, filename);
  if (!resolved.startsWith(`${EVIDENCE_DIR}${path.sep}`)) return null;
  return resolved;
}

export function mimeForEvidenceFilename(filename: string): 'image/jpeg' | 'image/png' | 'image/webp' {
  if (filename.endsWith('.png')) return 'image/png';
  if (filename.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

export async function persistDisputeEvidenceFiles(params: {
  files: Express.Multer.File[];
  uploadedById: string;
  uploadedByName: string;
  caption?: string;
}): Promise<DisputeEvidenceDTO[]> {
  if (!params.files.length) return [];
  await fs.mkdir(EVIDENCE_DIR, { recursive: true });

  const now = new Date().toISOString();
  const saved: DisputeEvidenceDTO[] = [];

  for (const file of params.files) {
    if (!IMAGE_ONLY_MIMES.has(file.mimetype) || !matchesMagicBytes(file.buffer, file.mimetype)) {
      throw new AppError(
        `File "${file.originalname}" is not a valid JPEG, PNG, or WebP image.`,
        400
      );
    }
    const id = `evd-${crypto.randomBytes(6).toString('hex')}`;
    const ext = extensionForImageMime(file.mimetype);
    const filename = `${crypto.randomUUID()}.${ext}`;
    const dest = path.resolve(EVIDENCE_DIR, filename);
    await fs.writeFile(dest, file.buffer, { mode: 0o640 });

    const safeOrigName = path
      .basename(file.originalname || `evidence.${ext}`)
      .replace(/[^\w.\- ()]/g, '_')
      .slice(0, 100);

    saved.push({
      id,
      filename,
      originalName: safeOrigName,
      mimeType: file.mimetype as 'image/jpeg' | 'image/png' | 'image/webp',
      sizeBytes: file.size,
      url: signEvidenceUrl(filename),
      caption: params.caption?.trim() ? params.caption.trim().slice(0, 200) : undefined,
      uploadedById: params.uploadedById,
      uploadedByName: params.uploadedByName,
      uploadedAt: now,
    });
  }

  return saved;
}

/**
 * Re-signs stored evidence filenames on outgoing DisputeDTOs so thumbnails
 * always receive fresh short-lived HMAC URLs without exposing raw file paths.
 */
export function attachSignedEvidenceUrls(dispute: DisputeDTO): DisputeDTO {
  const evidence = (dispute.evidence ?? []).map((item) => ({
    ...item,
    url: SAFE_EVIDENCE_FILENAME_RE.test(item.filename)
      ? signEvidenceUrl(item.filename)
      : item.url,
  }));
  return { ...dispute, evidence };
}
