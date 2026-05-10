#!/usr/bin/env node
import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { applyLogo } from './apply-logo.mjs';

const root = path.resolve('tmp-smoke');
const input = path.join(root, 'input.png');
const logo = path.join(root, 'logo.png');
const output = path.join(root, 'output.png');

await fs.rm(root, { recursive: true, force: true });
await fs.mkdir(root, { recursive: true });
await sharp({ create: { width: 512, height: 512, channels: 4, background: '#f6efe4ff' } }).png().toFile(input);
await sharp({ create: { width: 120, height: 60, channels: 4, background: '#1f776fff' } }).png().toFile(logo);
await applyLogo({ input, logo, output });
const stat = await fs.stat(output);
const meta = await sharp(output).metadata();
if (stat.size < 100 || meta.width !== 512 || meta.height !== 512) throw new Error('Smoke output is invalid.');
await fs.rm(root, { recursive: true, force: true });
console.log('smoke-test passed');
