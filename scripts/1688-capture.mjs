#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';

const imagePattern = /(?:https?:)?\/\/(?:cbu01|cbu02|cbu03|cbu04|img)\.alicdn\.com\/(?:img\/)?(?:ibank|bao\/uploaded)\/[^'"<>\s)\\]+/gi;

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.project) return help();

  const project = path.resolve(args.project);
  const sourceRoot = path.join(project, '02_source');
  const displayDir = path.join(sourceRoot, '01_display');
  const detailDir = path.join(sourceRoot, '02_detail');
  const logsDir = path.join(project, '07_logs');
  await mkdirs(displayDir, detailDir, logsDir, path.join(project, '01_input'));

  let resolved = await resolveOffer(args.url || '');
  let images = [];
  let method = 'direct';

  if (args.fromBrowser) {
    method = 'browser';
    images = await captureFromDebugBrowser({ port: Number(args.port || 9222), url: resolved.url || args.url || '' });
  } else {
    if (!resolved.url) throw new Error('Provide --url with a 1688 offer link or QR link.');
    await writeJson(path.join(project, '01_input', 'request-link.json'), resolved);
    images = await captureDirect(resolved.url);
  }

  if (images.length === 0 && args.browserFallback !== 'off') {
    const browser = await openDebugBrowser(resolved.url || args.url, project, Number(args.port || 9222));
    throw new Error(`1688 direct capture returned no product images. Browser opened at debug port ${browser.port}. Log in if needed, then rerun: node scripts/1688-capture.mjs --project "${project}" --from-browser --url "${resolved.url || args.url}"`);
  }

  images = dedupeAndClassify(images);
  if (images.length === 0) throw new Error('No 1688 product image candidates found.');

  const downloaded = [];
  let displayCount = 0;
  let detailCount = 0;
  for (const image of images) {
    const isDetail = image.kind === 'detail';
    const index = isDetail ? ++detailCount : ++displayCount;
    const ext = extensionFromUrl(image.sourceUrl);
    const name = `${String(index).padStart(2, '0')}_${isDetail ? 'detail' : 'display'}${ext}`;
    const file = path.join(isDetail ? detailDir : displayDir, name);
    try {
      await downloadImage(image.sourceUrl, file, resolved.url || args.url || '');
      downloaded.push({ ...image, file, status: 'downloaded', method });
    } catch (error) {
      downloaded.push({ ...image, file, status: 'failed', error: error.message, method });
    }
  }

  const manifest = {
    sourceUrl: args.url || '',
    resolvedUrl: resolved.url || '',
    offerId: resolved.offerId || offerIdFromUrl(resolved.url || args.url || ''),
    capturedAt: new Date().toISOString(),
    method,
    displayCount: downloaded.filter((item) => item.kind === 'display' && item.status === 'downloaded').length,
    detailCount: downloaded.filter((item) => item.kind === 'detail' && item.status === 'downloaded').length,
    images: downloaded,
  };
  await writeJson(path.join(sourceRoot, 'source-manifest.json'), manifest);
  console.log(`Captured ${manifest.displayCount} display images and ${manifest.detailCount} detail images.`);
  console.log(path.join(sourceRoot, 'source-manifest.json'));
}

async function resolveOffer(inputUrl) {
  if (!inputUrl) return {};
  const firstId = offerIdFromUrl(inputUrl);
  if (firstId) return { url: canonicalOfferUrl(firstId), offerId: firstId, inputUrl };
  const response = await fetch(inputUrl, { redirect: 'follow', headers: browserHeaders(inputUrl) });
  const finalUrl = response.url || inputUrl;
  const finalId = offerIdFromUrl(finalUrl);
  if (finalId) return { url: canonicalOfferUrl(finalId), offerId: finalId, inputUrl, finalUrl };
  const text = await response.text();
  const textId = offerIdFromUrl(text);
  if (textId) return { url: canonicalOfferUrl(textId), offerId: textId, inputUrl, finalUrl };
  return { url: finalUrl, inputUrl, finalUrl };
}

function canonicalOfferUrl(offerId) {
  return `https://detail.1688.com/offer/${offerId}.html`;
}

function offerIdFromUrl(text) {
  const value = String(text || '');
  return value.match(/offer\/(\d+)\.html/i)?.[1] || value.match(/[?&]offerId=(\d+)/i)?.[1] || '';
}

async function captureDirect(offerUrl) {
  const pages = [offerUrl];
  const id = offerIdFromUrl(offerUrl);
  if (id) pages.push(`https://m.1688.com/offer/${id}.html`);

  const all = [];
  for (const page of pages) {
    try {
      const html = await fetchText(page);
      const detailUrls = extractDetailUrls(html);
      const pageImages = extractImages(html).map((sourceUrl) => ({ sourceUrl, kind: 'candidate' }));
      all.push(...pageImages);
      for (const detailUrl of detailUrls.slice(0, 3)) {
        try {
          const detailHtml = await fetchText(detailUrl.startsWith('//') ? `https:${detailUrl}` : detailUrl);
          all.push(...extractImages(detailHtml).map((sourceUrl) => ({ sourceUrl, kind: 'detail' })));
        } catch {
          // Continue with other detail URLs.
        }
      }
      if (all.length > 0) break;
    } catch {
      // Try the next page shape.
    }
  }
  return all;
}

function extractDetailUrls(html) {
  const normalized = String(html || '').replaceAll('\\/', '/').replace(/&amp;/g, '&');
  const urls = [];
  for (const match of normalized.matchAll(/(?:https?:)?\/\/[^"'<>\s]+(?:desc|detail)[^"'<>\s]+/gi)) {
    const url = match[0];
    if (/1688|alicdn|taobao|tmail|tmall/i.test(url) && !urls.includes(url)) urls.push(url);
  }
  return urls;
}

function extractImages(html) {
  const normalized = String(html || '').replaceAll('\\/', '/').replace(/&amp;/g, '&');
  const urls = [];
  for (const match of normalized.matchAll(imagePattern)) {
    const url = normalizeImageUrl(match[0]);
    if (url && !urls.includes(url)) urls.push(url);
  }
  return urls;
}

function dedupeAndClassify(images) {
  const seen = new Set();
  const result = [];
  for (const image of images) {
    const sourceUrl = normalizeImageUrl(image.sourceUrl || image.url);
    if (!sourceUrl || seen.has(sourceUrl) || !/\.(jpg|jpeg|png|webp)(?:$|\?)/i.test(sourceUrl)) continue;
    seen.add(sourceUrl);
    result.push({ sourceUrl, kind: image.kind === 'detail' ? 'detail' : image.kind === 'display' ? 'display' : 'candidate' });
  }
  const hasDetail = result.some((item) => item.kind === 'detail');
  for (const [index, item] of result.entries()) {
    if (item.kind === 'candidate') item.kind = hasDetail ? 'display' : index < 6 ? 'display' : 'detail';
  }
  return result;
}

function normalizeImageUrl(url) {
  let normalized = String(url || '').trim();
  if (!normalized) return '';
  if (normalized.startsWith('//')) normalized = `https:${normalized}`;
  normalized = normalized.replace(/&amp;/g, '&').replaceAll('\\/', '/');
  normalized = normalized.replace(/(\.(?:jpg|jpeg|png|webp))_(?:\d+x\d+|search|summ)\.(?:jpg|jpeg|png|webp)$/i, '$1');
  normalized = normalized.replace(/\.(?:\d+x\d+|search|summ)\.jpg$/i, '.jpg');
  normalized = normalized.replace(/_(?:\d+x\d+)\.jpg$/i, '.jpg');
  return normalized;
}

async function fetchText(url) {
  const response = await fetch(url, { redirect: 'follow', headers: browserHeaders(url) });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  const text = await response.text();
  if (/验证|captcha|anti|robot|滑块|login/i.test(text.slice(0, 3000))) {
    throw new Error(`1688 returned an anti-bot page for ${url}`);
  }
  return text;
}

async function downloadImage(url, file, referer) {
  const response = await fetch(url, { redirect: 'follow', headers: browserHeaders(referer || url) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 1024) throw new Error('Downloaded image is too small.');
  await fs.writeFile(file, buffer);
}

function browserHeaders(referer) {
  return {
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
    'accept': 'text/html,image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
    'accept-language': 'zh-CN,zh;q=0.9,en;q=0.8',
    'referer': referer || 'https://detail.1688.com/',
  };
}

async function openDebugBrowser(url, project, port) {
  const browserPath = await findBrowser();
  if (!browserPath) throw new Error('Chrome or Edge was not found for browser fallback.');
  const profile = path.join(project, '07_logs', 'browser-profile');
  await fs.mkdir(profile, { recursive: true });
  spawn(browserPath, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', url], {
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  }).unref();
  return { port, profile };
}

async function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // Try next candidate.
    }
  }
  return '';
}

async function captureFromDebugBrowser({ port, url }) {
  const tabs = await fetch(`http://127.0.0.1:${port}/json`).then((response) => response.json());
  const tab = tabs.find((item) => item.url?.includes('1688.com') && item.webSocketDebuggerUrl) || tabs.find((item) => item.webSocketDebuggerUrl);
  if (!tab) throw new Error(`No debuggable browser tab found at port ${port}.`);
  const html = await evaluate(tab.webSocketDebuggerUrl, 'document.documentElement.outerHTML');
  const domUrls = await evaluate(tab.webSocketDebuggerUrl, `Array.from(document.images).flatMap((img) => [img.currentSrc, img.src, img.getAttribute('data-src'), img.getAttribute('data-lazy-src')]).filter(Boolean)`);
  const perfUrls = await evaluate(tab.webSocketDebuggerUrl, `performance.getEntriesByType('resource').map((entry) => entry.name).filter(Boolean)`);
  const urls = [...domUrls, ...perfUrls, ...extractImages(html)];
  return urls.map((sourceUrl) => ({ sourceUrl, kind: 'display', pageUrl: url }));
}

function evaluate(webSocketUrl, expression) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(webSocketUrl);
    const id = Math.floor(Math.random() * 1000000);
    const timeout = setTimeout(() => {
      ws.close();
      reject(new Error('Timed out while reading browser tab.'));
    }, 15000);
    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
    });
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id !== id) return;
      clearTimeout(timeout);
      ws.close();
      if (message.error) reject(new Error(message.error.message || 'Browser evaluation failed.'));
      else resolve(message.result?.result?.value ?? []);
    });
    ws.addEventListener('error', () => {
      clearTimeout(timeout);
      reject(new Error('Could not connect to debug browser.'));
    });
  });
}

function extensionFromUrl(url) {
  return `.${String(url).match(/\.(jpg|jpeg|png|webp)(?:$|\?)/i)?.[1]?.toLowerCase() || 'jpg'}`;
}

async function writeJson(file, value) {
  await fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function mkdirs(...dirs) {
  await Promise.all(dirs.map((dir) => fs.mkdir(dir, { recursive: true })));
}

function parseArgs(argv) {
  const args = { browserFallback: 'auto' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--from-browser') args.fromBrowser = true;
    else if (arg.startsWith('--')) {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, char) => char.toUpperCase());
      args[key] = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

function help() {
  console.log(`Usage:
node scripts/1688-capture.mjs --url "<1688 link>" --project "<project dir>" [--browser-fallback auto|off]
node scripts/1688-capture.mjs --project "<project dir>" --from-browser --url "<1688 link>" [--port 9222]`);
}
