/**
 * Demo photos: converts the prototype photos of /src/image to WebP in
 * storage/uploads/seed. Files that already exist are kept.
 *
 *   npm run seed:images     → images only, no database needed (run at build time
 *                             on hosts whose disk is wiped at every restart)
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { env } from '../config/env.js';

const SRC = env.paths.legacyImages;
const OUT = path.join(env.paths.uploads, 'seed');

const IMG = {
  hero: 'PHOTO-2025-07-06-07-29-31.jpg',
  bag: 'PHOTO-2025-07-06-07-37-23.jpg',
  blazerIvory: 'PHOTO-2025-10-05-11-27-47.jpg',
  dressBow: 'PHOTO-2025-10-05-11-29-44.jpg',
  dressSatin: 'PHOTO-2025-10-05-11-32-09.jpg',
  blouse: 'PHOTO-2025-10-05-11-35-24.jpg',
  suitCamel: 'PHOTO-2025-10-05-12-02-06.jpg',
  makeup: 'accessoires-de-maquillage-vue-de-dessus-avec-espace-copie.jpg',
  silver: 'femme-afro-americaine-souriante-positive-et-animee-en-robe-elegante-brillante-argentee-s-amusant-a-faire-la-fete-bday.jpg',
  red: 'jeune-femme-intriguee-aux-cheveux-boucles-portant-une-elegante-robe-rouge-et-rouge-a-levres-se-ronger-les-ongles-et.jpg',
  jewelry: '2204_w015_n001_801a_p30_801.jpg',
};

/** Converts (and optionally crops, with relative coordinates) a prototype photo to WebP. */
async function image(name, file, { crop, width = 900, background } = {}) {
  const target = path.join(OUT, `${name}.webp`);
  const url = `/uploads/seed/${name}.webp`;
  if (fs.existsSync(target)) return url;
  const source = path.join(SRC, file);
  if (!fs.existsSync(source)) return null;
  let pipeline = sharp(source).rotate();
  if (crop) {
    const meta = await sharp(source).metadata();
    const [x0, y0, x1, y1] = crop;
    pipeline = pipeline.extract({
      left: Math.round(meta.width * x0),
      top: Math.round(meta.height * y0),
      width: Math.round(meta.width * (x1 - x0)),
      height: Math.round(meta.height * (y1 - y0)),
    });
  }
  if (background) pipeline = pipeline.flatten({ background });
  await pipeline.resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toFile(target);
  return url;
}

export async function prepareSeedImages() {
  fs.mkdirSync(OUT, { recursive: true });
  return {
    blazerIvory: await image('blazer-ivoire', IMG.blazerIvory),
    dressBow: await image('robe-emeraude', IMG.dressBow),
    dressSatin: await image('robe-satin-vert', IMG.dressSatin),
    blouse: await image('blouse-creme', IMG.blouse),
    suitCamel: await image('tailleur-camel', IMG.suitCamel),
    silver: await image('robe-argent', IMG.silver, { crop: [0.06, 0, 0.46, 1] }),
    red: await image('robe-rouge', IMG.red, { crop: [0.08, 0, 0.42, 1] }),
    lipstick: await image('rouge-a-levres', IMG.makeup, { crop: [0.3, 0.28, 0.54, 0.88] }),
    polish: await image('vernis', IMG.makeup, { crop: [0.16, 0.03, 0.5, 0.5] }),
    blush: await image('poudre-perles', IMG.makeup, { crop: [0.06, 0.36, 0.34, 1] }),
    makeupSet: await image('coffret-maquillage', IMG.makeup, { crop: [0, 0, 0.6, 1] }),
    necklace: await image('collier-rubis', IMG.jewelry, { crop: [0.02, 0.15, 0.28, 0.97], background: '#ffffff' }),
    pendant: await image('pendentif', IMG.jewelry, { crop: [0.4, 0.02, 0.6, 0.5], background: '#ffffff' }),
    rings: await image('bagues', IMG.jewelry, { crop: [0.39, 0.5, 0.83, 0.92], background: '#ffffff' }),
    watch: await image('montre', IMG.jewelry, { crop: [0.7, 0.33, 1, 0.7], background: '#ffffff' }),
    jewelrySet: await image('bijoux', IMG.jewelry, { background: '#ffffff' }),
    bag: await image('sac-meshop', IMG.bag),
    heroMain: await image('hero-shopping', IMG.hero, { width: 1600 }),
    heroSilver: await image('hero-soiree', IMG.silver, { width: 1600 }),
    heroRed: await image('hero-rouge', IMG.red, { width: 1600 }),
    heroMakeup: await image('hero-beaute', IMG.makeup, { width: 1600 }),
  };
}

// CLI: `npm run seed:images`
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const images = Object.values(await prepareSeedImages());
  const missing = images.filter((url) => !url).length;
  console.log(`[seed] ${images.length - missing}/${images.length} images ready.`);
  if (missing) process.exit(1);
}
