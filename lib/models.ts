import { prebuiltAppConfig } from "@mlc-ai/web-llm";

export interface ModelInfo {
  id: string;
  name: string;
  params: string;
  size: string;
  provider: string;
  description: string;
}

// 🚀 UPDATED: Small, efficient on-device models (updated list)
export const AVAILABLE_MODELS: ModelInfo[] = [
  {
    id: "SmolLM2-360M-Instruct-q4f16_1-MLC",
    name: "SmolLM2 (360M)",
    params: "360M",
    size: "~200 MB",
    provider: "HuggingFace TB",
    description: "Tiny, ultra-fast model for simple tasks and quick responses.",
  },
  {
    id: "Llama-3.2-1B-Instruct-q4f16_1-MLC",
    name: "Llama 3.2 (1B)",
    params: "1.2B",
    size: "~800 MB",
    provider: "Meta",
    description: "Best for everyday tasks, basic chat, and extreme speed.",
  },
  {
    id: "SmolLM2-1.7B-Instruct-q4f16_1-MLC",
    name: "SmolLM2 (1.7B)",
    params: "1.7B",
    size: "~1.0 GB",
    provider: "HuggingFace TB",
    description:
      "Great balance of speed and capability for coding and general tasks.",
  },
  {
    id: "Phi-3.5-mini-instruct-q4f16_1-MLC",
    name: "Phi-3.5 Mini",
    params: "3.8B",
    size: "~2.0 GB",
    provider: "Microsoft",
    description:
      "Excellent for reasoning, math, and logical problem solving.",
  },
];

/**
 * App config used by the local WebLLM engine.
 * 🗄️ Uses the IndexedDB cache backend so downloaded model artifacts are
 * persisted there (more generous quota than the Cache API backend).
 */
export const ENGINE_APP_CONFIG = {
  ...prebuiltAppConfig,
  cacheBackend: "indexeddb" as const,
};
