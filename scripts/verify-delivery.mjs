#!/usr/bin/env node
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const imageExt = /\.(jpg|jpeg|png|webp)$/i;

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.project) return help();
  const project = path.resolve(args.project);
  const report = await verify(project);
  const reportPath = path.join(project, '05_delivery', 'verification-report.json');
  await fs.writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  if (args.zip) await zipDelivery(project);
  console.log(`Verification ${report.pass ? 'passed' : 'failed'}: ${reportPath}`);
  if (!report.pass) process.exitCode = 1;
}

async function verify(project) {
  const sourceDisplay = await countImages(path.join(project, '02_source', '01_display'));
  const sourceDetail = await countImages(path.join(project, '02_source', '02_detail'));
  const deliveryDisplay = await countImages(path.join(project, '05_delivery', '01_display'));
  const deliveryDetail = await countImages(path.join(project, '05_delivery', '02_detail'));
  const summaryExists = await exists(path.join(project, '05_delivery', 'delivery-summary.md'));
  const problems = [];
  if (sourceDisplay === 0) problems.push('No source display images found.');
  if (deliveryDisplay < sourceDisplay) problems.push(`Display output count mismatch: source ${sourceDisplay}, delivery ${deliveryDisplay}.`);
  if (deliveryDetail < sourceDetail) problems.push(`Detail output count mismatch: source ${sourceDetail}, delivery ${deliveryDetail}.`);
  if (!summaryExists) problems.push('Missing 05_delivery/delivery-summary.md.');
  return { pass: problems.length === 0, sourceDisplay, sourceDetail, deliveryDisplay, deliveryDetail, summaryExists, problems };
}

async function zipDelivery(project) {
  const archiveDir = path.join(project, '06_archive');
  await fs.mkdir(archiveDir, { recursive: true });
  const zip = path.join(archiveDir, `${path.basename(project)}_delivery.zip`);
  await fs.rm(zip, { force: true });
  const command = `Compress-Archive -Path '${path.join(project, '05_delivery', '*').replaceAll("'", "''")}' -DestinationPath '${zip.replaceAll("'", "''")}' -Force`;
  await run('powershell', ['-NoProfile', '-Command', command], project);
}

function run(command, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, stdio: 'ignore', windowsHide: true });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}`))));
  });
}

async function countImages(dir) {
  try {
    const files = await fs.readdir(dir);
    return files.filter((file) => imageExt.test(file)).length;
  } catch {
    return 0;
  }
}

async function exists(file) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--zip') args.zip = true;
    else if (arg.startsWith('--')) {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
      args[key] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

function help() {
  console.log('Usage: node scripts/verify-delivery.mjs --project "<project dir>" [--zip]');
}
