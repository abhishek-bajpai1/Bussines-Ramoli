import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { v2 as cloudinary } from 'cloudinary';
import { env, isCloudinaryConfigured } from '../config/env';

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

const LOCAL_VAULT_DIR = path.resolve(process.cwd(), '.local_vault');

export interface UploadedAssetResult {
  storageProvider: 'cloudinary' | 'local';
  cloudinaryAssetId?: string;
  cloudinaryPublicId: string;
  cloudinaryResourceType: 'image' | 'raw' | 'auto';
}

export async function uploadProtectedAsset(params: {
  buffer: Buffer;
  applicationReference: string;
  categoryCode: string;
  extension: 'pdf' | 'jpg' | 'png';
  mimeType: string;
}): Promise<UploadedAssetResult> {
  const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
  const folder = `${env.cloudinary.folder}/${params.applicationReference}/${params.categoryCode}`;

  if (isCloudinaryConfigured) {
    const resourceType: 'image' | 'raw' = params.extension === 'pdf' ? 'raw' : 'image';
    const publicId = `${folder}/${uniqueSuffix}`;

    const uploadResult = await new Promise<{ asset_id?: string; public_id: string; resource_type: string }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            public_id: publicId,
            resource_type: resourceType,
            type: 'authenticated',
            overwrite: false,
            format: params.extension,
          },
          (error, result) => {
            if (error || !result) {
              reject(error || new Error('Cloudinary upload failed'));
              return;
            }
            resolve({
              asset_id: result.asset_id,
              public_id: result.public_id,
              resource_type: result.resource_type,
            });
          }
        );
        stream.end(params.buffer);
      }
    );

    return {
      storageProvider: 'cloudinary',
      cloudinaryAssetId: uploadResult.asset_id,
      cloudinaryPublicId: uploadResult.public_id,
      cloudinaryResourceType: resourceType,
    };
  }

  // Graceful private local vault fallback for local development when Cloudinary keys are not set
  await fs.mkdir(LOCAL_VAULT_DIR, { recursive: true });
  const safeKey = `${params.applicationReference}_${params.categoryCode}_${uniqueSuffix}.${params.extension}`;
  const filePath = path.join(LOCAL_VAULT_DIR, safeKey);
  await fs.writeFile(filePath, params.buffer);

  return {
    storageProvider: 'local',
    cloudinaryPublicId: safeKey,
    cloudinaryResourceType: params.extension === 'pdf' ? 'raw' : 'image',
  };
}

export function generateSignedAssetAccessUrl(params: {
  storageProvider: 'cloudinary' | 'local';
  cloudinaryPublicId: string;
  cloudinaryResourceType: 'image' | 'raw' | 'auto';
  documentId: string;
  applicationId: string;
  apiBaseUrl: string;
  ttlSeconds?: number;
}): { url: string; expiresAt: string } {
  const ttl = params.ttlSeconds ?? 300; // 5 minutes
  const expiresEpoch = Math.floor(Date.now() / 1000) + ttl;
  const expiresAt = new Date(expiresEpoch * 1000).toISOString();

  if (params.storageProvider === 'cloudinary' && isCloudinaryConfigured) {
    const url = cloudinary.url(params.cloudinaryPublicId, {
      resource_type: params.cloudinaryResourceType === 'auto' ? 'image' : params.cloudinaryResourceType,
      type: 'authenticated',
      sign_url: true,
      secure: true,
      expires_at: expiresEpoch,
    });
    return { url, expiresAt };
  }

  const sig = signLocalVaultToken(params.documentId, expiresEpoch);
  const url = `${params.apiBaseUrl}/api/applications/${params.applicationId}/documents/${params.documentId}/raw?exp=${expiresEpoch}&sig=${sig}`;
  return { url, expiresAt };
}

export function signLocalVaultToken(documentId: string, exp: number): string {
  return crypto
    .createHmac('sha256', env.jwtSecret)
    .update(`${documentId}:${exp}`)
    .digest('hex');
}

export function verifyLocalVaultToken(documentId: string, exp: number, sig: string): boolean {
  if (!exp || Date.now() / 1000 > exp) return false;
  const expected = signLocalVaultToken(documentId, exp);
  const expectedBuf = Buffer.from(expected, 'hex');
  const incomingBuf = Buffer.from(sig || '', 'hex');
  return expectedBuf.length === incomingBuf.length && crypto.timingSafeEqual(expectedBuf, incomingBuf);
}

export async function readLocalVaultFile(publicId: string): Promise<Buffer> {
  const safeBase = path.basename(publicId);
  const fullPath = path.join(LOCAL_VAULT_DIR, safeBase);
  return fs.readFile(fullPath);
}

export async function deleteProtectedAsset(params: {
  storageProvider: 'cloudinary' | 'local';
  cloudinaryPublicId: string;
  cloudinaryResourceType: 'image' | 'raw' | 'auto';
}): Promise<void> {
  try {
    if (params.storageProvider === 'cloudinary' && isCloudinaryConfigured) {
      await cloudinary.uploader.destroy(params.cloudinaryPublicId, {
        resource_type: params.cloudinaryResourceType === 'auto' ? 'image' : params.cloudinaryResourceType,
        type: 'authenticated',
      });
      return;
    }

    const safeBase = path.basename(params.cloudinaryPublicId);
    await fs.unlink(path.join(LOCAL_VAULT_DIR, safeBase));
  } catch {
    // Ignore cleanup errors if already removed
  }
}
