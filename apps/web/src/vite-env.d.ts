/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SEPOLIA_RPC_URL: string;
  readonly VITE_PIMLICO_API_KEY: string;
}

interface Window {
  ethereum?: {
    request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  };
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
