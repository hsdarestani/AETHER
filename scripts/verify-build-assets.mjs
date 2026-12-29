import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';

const expectedSha256 = 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1';
const modelPath = 'dist/models/hand_landmarker.task';
const wasmPath = 'dist/wasm/vision_wasm_internal.wasm';
const model = await readFile(modelPath);
const modelHash = createHash('sha256').update(model).digest('hex');
if (modelHash !== expectedSha256) throw new Error(`Production model hash mismatch: ${modelHash}`);
const wasm = await stat(wasmPath);
if (wasm.size < 1000000) throw new Error(`Production WASM asset is unexpectedly small: ${wasm.size}`);
console.log(`Verified ${modelPath} (${model.length} bytes, ${modelHash})`);
console.log(`Verified ${wasmPath} (${wasm.size} bytes)`);
