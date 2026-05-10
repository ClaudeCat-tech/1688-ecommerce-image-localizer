#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { applyLogo } from './apply-logo.mjs';

const imageExt = /\.(jpg|jpeg|png|webp)$/i;

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.project) return help();

  const project = path.resolve(args.project);
  const market = args.market || 'Malaysia';
  const style = args.style || 'premium TikTok Shop product photography';
  const ratio = args.ratio || '1:1';
  const logo = args.logo ? path.resolve(args.logo) : '';
  const dryRun = Boolean(args.dryRun);
  const work = await collectWork(project);
  if (work.length === 0) throw new Error('No source images found under 02_source/01_display or 02_source/02_detail.');

  await fs.mkdir(path.join(project, '04_generated', '01_display'), { recursive: true });
  await fs.mkdir(path.join(project, '04_generated', '02_detail'), { recursive: true });
  await fs.mkdir(path.join(project, '05_delivery', '01_display'), { recursive: true });
  await fs.mkdir(path.join(project, '05_delivery', '02_detail'), { recursive: true });
  await fs.mkdir(path.join(project, '07_logs', 'prompts'), { recursive: true });

  const outputs = [];
  for (const item of work) {
    const generated = path.join(project, '04_generated', item.deliverySubdir, `${item.stem}_generated.png`);
    const final = path.join(project, '05_delivery', item.deliverySubdir, `${item.stem}_final.png`);
    const prompt = await buildPrompt({ project, source: item.file, output: generated, market, style, ratio, kind: item.kind });
    const promptPath = path.join(project, '07_logs', 'prompts', `${item.stem}_prompt.md`);
    const messagePath = path.join(project, '07_logs', 'prompts', `${item.stem}_codex-message.txt`);
    await fs.writeFile(promptPath, prompt, 'utf8');

    if (!dryRun) {
      await runCodexImage({ prompt, source: item.file, output: generated, messagePath, cwd: project });
      if (logo) await applyLogo({ input: generated, logo, output: final, position: args.logoPosition || 'top-left', scale: Number(args.logoScale || 0.13) });
      else await fs.copyFile(generated, final);
      const stat = await fs.stat(final);
      if (stat.size < 1024) throw new Error(`Output is too small: ${final}`);
    }

    outputs.push({ source: item.file, generated, final, promptPath });
    console.log(`${dryRun ? 'Prepared' : 'Generated'} ${final}`);
  }

  await writeSummary({ project, market, style, ratio, logo, outputs, dryRun });
}

async function collectWork(project) {
  const pairs = [
    { dir: path.join(project, '02_source', '01_display'), kind: 'display', deliverySubdir: '01_display' },
    { dir: path.join(project, '02_source', '02_detail'), kind: 'detail', deliverySubdir: '02_detail' },
  ];
  const work = [];
  for (const pair of pairs) {
    let files = [];
    try {
      files = await fs.readdir(pair.dir);
    } catch {
      continue;
    }
    files.filter((file) => imageExt.test(file)).sort().forEach((file) => {
      const full = path.join(pair.dir, file);
      work.push({ ...pair, file: full, stem: path.basename(file, path.extname(file)) });
    });
  }
  return work;
}

async function buildPrompt({ project, source, output, market, style, ratio, kind }) {
  const briefPath = path.join(project, '03_style_brief', 'style-brief.md');
  let brief = '';
  try {
    brief = await fs.readFile(briefPath, 'utf8');
  } catch {
    brief = 'No written style brief found. Use current market research if available; otherwise apply a clean premium marketplace style.';
  }
  return [
    'Use the attached image as the strict reference for product identity.',
    `Source kind: ${kind}`,
    `Target market: ${market}`,
    `Requested style: ${style}`,
    `Aspect ratio: ${ratio}`,
    '',
    'Market style brief:',
    brief,
    '',
    'Generate a localized TikTok/e-commerce product image.',
    'Preserve exact product identity: product category, silhouette, dimensions, materials, colors, pattern, count, attachments, and product-native labels.',
    'Do not invent a different model, variant, color, accessory, or text printed on the product.',
    'Make the product prominent; display images should fill roughly 70-85% of the canvas unless the source is a detail panel.',
    'Regenerate lighting, scene, crop, and presentation. Do not merely paste the original source image onto a new background.',
    'Remove supplier watermarks, 1688 marks, UI elements, unrelated Chinese promo overlays, and non-product branding.',
    'If the image contains sales copy or feature labels, translate/localize them naturally for the target market and keep text short and mobile-readable.',
    'Use clean, premium, conversion-focused composition suitable for TikTok Shop.',
    `Save the final generated PNG exactly to: ${output}`,
    'Final answer should only state the saved path.',
  ].join('\n');
}

function runCodexImage({ prompt, source, output, messagePath, cwd }) {
  return new Promise((resolve, reject) => {
    const child = spawn(codexExecutable(), ['exec', '--skip-git-repo-check', '--dangerously-bypass-approvals-and-sandbox', '-C', cwd, '--image', source, '-o', messagePath, '-'], {
      cwd,
      stdio: ['pipe', 'ignore', 'pipe'],
      shell: process.platform === 'win32',
      windowsHide: true,
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
    child.on('error', reject);
    child.on('close', async (code) => {
      if (code !== 0) return reject(new Error(stderr || `codex exited with ${code}`));
      try {
        await fs.stat(output);
        resolve();
      } catch {
        reject(new Error(`Codex finished but did not create expected image: ${output}`));
      }
    });
    child.stdin.end(prompt);
  });
}

async function writeSummary({ project, market, style, ratio, logo, outputs, dryRun }) {
  const lines = [
    '# Delivery Summary',
    '',
    `- Market: ${market}`,
    `- Style: ${style}`,
    `- Ratio: ${ratio}`,
    `- Logo: ${logo || 'none'}`,
    `- Mode: ${dryRun ? 'dry-run prompts only' : 'generated'}`,
    `- Output count: ${outputs.length}`,
    '',
    '## Files',
    ...outputs.map((item, index) => `${index + 1}. ${item.final}`),
    '',
  ];
  await fs.writeFile(path.join(project, '05_delivery', 'delivery-summary.md'), lines.join('\n'), 'utf8');
}

function codexExecutable() {
  return process.platform === 'win32' ? 'codex.cmd' : 'codex';
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--dry-run') args.dryRun = true;
    else if (arg.startsWith('--')) {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
      args[key] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

function help() {
  console.log('Usage: node scripts/run-image2-batch.mjs --project "<project dir>" --market "Malaysia" --style "premium" --ratio "1:1" [--logo logo.png] [--dry-run]');
}
