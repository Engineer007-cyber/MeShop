import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';

const useCloudinary = Boolean(env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret);
if (useCloudinary) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

/**
 * Converts an image buffer to an optimized WebP (max 1400px wide) and stores it
 * on Cloudinary when configured, otherwise under storage/uploads (served at /uploads).
 * Returns the public URL.
 */
export async function storeImage(buffer, { folder = 'products', maxWidth = 1400 } = {}) {
  const webp = await sharp(buffer)
    .rotate()
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  if (useCloudinary) {
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: `meshop/${folder}`, format: 'webp', resource_type: 'image' }, (err, res) =>
          err ? reject(err) : resolve(res)
        )
        .end(webp);
    });
    return result.secure_url;
  }

  const dir = path.join(env.paths.uploads, folder);
  await fs.mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.webp`;
  await fs.writeFile(path.join(dir, name), webp);
  return `/uploads/${folder}/${name}`;
}
