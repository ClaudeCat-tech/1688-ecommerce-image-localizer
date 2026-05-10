#!/usr/bin/env node
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.input || !args.logo || !args.output) return help();
  await applyLogo({
    input: path.resolve(args.input),
    logo: path.resolve(args.logo),
    output: path.resolve(args.output),
    position: args.position || 'top-left',
    scale: Number(args.scale || 0.13),
    opacity: Number(args.opacity || 0.94),
  });
  console.log(args.output);
}

export async function applyLogo({ input, logo, output, position = 'top-left', scale = 0.13, opacity = 0.94 }) {
  const sharp = await loadSharp();
  await fs.mkdir(path.dirname(output), { recursive: true });
  const meta = await sharp(input).metadata();
  const width = meta.width || 1080;
  const height = meta.height || width;
  const base = Math.min(width, height);
  const logoSize = Math.round(base * scale);
  const margin = Math.round(base * 0.035);
  const overlay = await sharp(logo).resize(logoSize, logoSize, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
  const overlayMeta = await sharp(overlay).metadata();
  const left = position.includes('right') ? width - margin - (overlayMeta.width || logoSize) : margin;
  const top = position.includes('bottom') ? height - margin - (overlayMeta.height || logoSize) : margin;
  await sharp(input).composite([{ input: overlay, left, top, opacity }]).png({ quality: 95 }).toFile(output);
}

async function loadSharp() {
  try {
    return (await import('sharp')).default;
  } catch {
    throw new Error('Logo compositing requires the optional dependency "sharp". Run "npm install" in the skill folder, then retry.');
  }
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg.startsWith('--')) {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
      args[key] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

function help() {
  console.log('Usage: node scripts/apply-logo.mjs --input image.png --logo logo.png --output final.png [--position top-left|top-right|bottom-left|bottom-right] [--scale 0.13]');
}
