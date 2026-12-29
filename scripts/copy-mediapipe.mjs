import { cp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const source = resolve('node_modules/@mediapipe/tasks-vision/wasm');
const target = resolve('public/wasm');
try {
  await mkdir(target, { recursive: true });
  await cp(source, target, { recursive: true, force: true });
  console.log('Copied MediaPipe WASM assets to public/wasm');
} catch (error) {
  console.warn('MediaPipe WASM copy skipped:', error.message);
}
