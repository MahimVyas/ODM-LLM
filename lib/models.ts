import { prebuiltAppConfig } from "@mlc-ai/web-llm";

export interface ModelInfo {
  id: string;
  name: string;
  params: string;
  size: string;
  provider: string;
  description: string;
  // 📊 Detailed per-model metadata (shown in Model Insight)
  architecture: string;
  quantization: string;
  contextWindow: number;
  license: string;
  speed: string;
  memory: string;
  bestFor: string;
  capabilities: string[];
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
    architecture: "Llama-style decoder-only transformer",
    quantization: "q4f16 (4-bit weights, fp16 activations)",
    contextWindow: 4096,
    license: "Apache 2.0",
    speed: "Very fast",
    memory: "Very low",
    bestFor: "Quick answers, autocomplete-style tasks and low-power devices.",
    capabilities: ["Text chat", "Instruction following", "Summarizing"],
  },
  {
    id: "Llama-3.2-1B-Instruct-q4f16_1-MLC",
    name: "Llama 3.2 (1B)",
    params: "1.2B",
    size: "~800 MB",
    provider: "Meta",
    description: "Best for everyday tasks, basic chat, and extreme speed.",
    architecture: "Llama 3.2 decoder-only transformer",
    quantization: "q4f16 (4-bit weights, fp16 activations)",
    contextWindow: 4096,
    license: "Llama 3.2 Community License",
    speed: "Fast",
    memory: "Low",
    bestFor: "Everyday chat, drafting and general Q&A with low latency.",
    capabilities: ["Text chat", "Instruction following", "Reasoning", "Summarizing"],
  },
  {
    id: "SmolLM2-1.7B-Instruct-q4f16_1-MLC",
    name: "SmolLM2 (1.7B)",
    params: "1.7B",
    size: "~1.0 GB",
    provider: "HuggingFace TB",
    description:
      "Great balance of speed and capability for coding and general tasks.",
    architecture: "Llama-style decoder-only transformer",
    quantization: "q4f16 (4-bit weights, fp16 activations)",
    contextWindow: 4096,
    license: "Apache 2.0",
    speed: "Balanced",
    memory: "Moderate",
    bestFor: "Coding help, multi-turn chat and general reasoning.",
    capabilities: ["Text chat", "Coding", "Reasoning", "Instruction following"],
  },
  {
    id: "Phi-3.5-mini-instruct-q4f16_1-MLC",
    name: "Phi-3.5 Mini",
    params: "3.8B",
    size: "~2.0 GB",
    provider: "Microsoft",
    description:
      "Excellent for reasoning, math, and logical problem solving.",
    architecture: "Phi-3.5 decoder-only transformer",
    quantization: "q4f16 (4-bit weights, fp16 activations)",
    contextWindow: 4096,
    license: "MIT",
    speed: "Moderate",
    memory: "Higher",
    bestFor: "Math, logic, structured reasoning and more complex prompts.",
    capabilities: ["Text chat", "Math", "Reasoning", "Coding", "Instruction following"],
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
