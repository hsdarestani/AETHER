/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_HAND_MODEL_URL?: string;
  readonly VITE_MEDIAPIPE_WASM_BASE?: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }
