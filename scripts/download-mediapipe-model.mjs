import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const modelUrl = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const expectedSha256 = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';
const outputPath = 'public/models/hand_landmarker.task';

async function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

await mkdir('public/models', { recursive: true });
let existing;
try { existing = await readFile(outputPath); } catch { existing = null; }
if (existing && await sha256(existing) === expectedSha256) {
  console.log(`MediaPipe Hand Landmarker already verified at ${outputPath}`);
  process.exit(0);
}

console.log(`Downloading pinned MediaPipe Hand Landmarker from ${modelUrl}`);
const response = await fetch(modelUrl);
if (!response.ok) throw new Error(`Model download failed with HTTP ${response.status}`);
const data = Buffer.from(await response.arrayBuffer());
const actualSha256 = await sha256(data);
if (actualSha256 !== expectedSha256) {
  throw new Error(`Model SHA-256 mismatch. Expected ${expectedSha256}, got ${actualSha256}`);
}
await writeFile(outputPath, data);
console.log(`Downloaded and verified ${data.length} bytes at ${outputPath}`);
