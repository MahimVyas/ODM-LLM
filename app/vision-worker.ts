// app/vision-worker.ts
// 🧠 Multi-task vision worker with lazy loading and low-end optimizations.
import { pipeline, env, RawImage } from "@huggingface/transformers";

env.allowLocalModels = false;
env.useBrowserCache = true;

type TaskName =
  | "classification"
  | "captioning"
  | "ocr"
  | "detection"
  | "embeddings"
  | "zeroshot"
  | "segmentation"
  | "depth";

interface TaskConfig {
  task: string;
  // Tried in order until one loads. Some seq2seq ONNX exports fail session
  // creation, so we keep alternates and fall back gracefully.
  models: string[];
  // Force a precision for models whose quantized export is broken.
  dtype?: "fp32" | "q8" | "fp16";
}

// Small, quantized-friendly models. Every task is loaded lazily and only when
// requested, so low-end devices never pay for what they don't use.
const MODELS: Record<TaskName, TaskConfig> = {
  classification: { task: "image-classification", models: ["Xenova/resnet-50"] },
  captioning: {
    task: "image-to-text",
    models: ["Xenova/vit-gpt2-image-captioning", "Xenova/blip-image-captioning-base"],
    dtype: "fp32",
  },
  ocr: {
    task: "image-to-text",
    models: ["Xenova/trocr-small-printed", "Xenova/trocr-base-printed"],
    dtype: "fp32",
  },
  detection: { task: "object-detection", models: ["Xenova/detr-resnet-50"] },
  embeddings: { task: "image-feature-extraction", models: ["Xenova/clip-vit-base-patch32"] },
  zeroshot: { task: "zero-shot-image-classification", models: ["Xenova/clip-vit-base-patch32"] },
  segmentation: {
    task: "image-segmentation",
    models: ["Xenova/segformer-b0-finetuned-ade-512-512"],
  },
  depth: { task: "depth-estimation", models: ["Xenova/dpt-hybrid-midas"] },
};

const pipelines = new Map<TaskName, any>();
let cachedDevice: "webgpu" | "wasm" | null = null;

const post = (data: any) => (self as any).postMessage(data);

/** Detect the best available backend once and remember it. */
async function pickDevice(): Promise<"webgpu" | "wasm"> {
  if (cachedDevice) return cachedDevice;
  let device: "webgpu" | "wasm" = "wasm";
  try {
    const nav: any = (self as any).navigator;
    if (nav?.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) device = "webgpu";
    }
  } catch {
    device = "wasm";
  }
  cachedDevice = device;
  return device;
}

function getPipeline(name: TaskName): Promise<any> {
  const existing = pipelines.get(name);
  if (existing) return Promise.resolve(existing);

  const config = MODELS[name];
  return (async () => {
    const device = await pickDevice();
    // Low-end optimization: 8-bit on CPU/WASM, fp16 on GPU (unless a task
    // forces full precision because its quantized export is broken).
    const dtype = config.dtype ?? (device === "webgpu" ? "fp16" : "q8");

    let lastError: any = null;
    for (const model of config.models) {
      try {
        post({ status: "loading", task: name, message: `Loading ${name}…` });
        const instance = await pipeline(config.task as any, model, {
          dtype,
          device,
          progress_callback: (info: any) => {
            if (info.status === "progress" && typeof info.progress === "number") {
              post({
                status: "loading",
                task: name,
                message: `Downloading ${name}: ${Math.round(info.progress)}%`,
              });
            } else if (info.status === "ready") {
              post({ status: "loading", task: name, message: `Compiling ${name}…` });
            }
          },
        });
        pipelines.set(name, instance);
        return instance;
      } catch (err: any) {
        lastError = err;
        post({
          status: "loading",
          task: name,
          message: `${name} model failed, trying fallback…`,
        });
      }
    }
    throw lastError ?? new Error(`No usable model for ${name}`);
  })();
}

/** Downscale large images before inference to cut compute and memory. */
async function prepareImage(imageData: string, maxSize: number): Promise<RawImage> {
  const response = await fetch(imageData);
  const blob = await response.blob();
  let image = await RawImage.fromBlob(blob);
  const longest = Math.max(image.width, image.height);
  if (longest > maxSize) {
    const scale = maxSize / longest;
    image = await (image.resize(
      Math.max(1, Math.round(image.width * scale)),
      Math.max(1, Math.round(image.height * scale)),
    ) as any);
  }
  return image;
}

async function runTask(
  name: TaskName,
  image: RawImage,
  options: any,
): Promise<any> {
  const model = await getPipeline(name);
  post({ status: "analyzing", task: name, message: `Running ${name}…` });

  switch (name) {
    case "classification": {
      const out = await model(image, { topk: 5 });
      return (out as any[]).slice(0, 5).map((r) => ({
        label: r.label,
        score: Number(r.score?.toFixed?.(4) ?? r.score),
      }));
    }
    case "captioning":
    case "ocr": {
      const out = await model(image, {
        max_new_tokens: name === "ocr" ? 64 : 32,
      });
      const text = (out as any)?.[0]?.generated_text ?? "";
      return name === "ocr" ? text.slice(0, 2000) : text;
    }
    case "detection": {
      const out = await model(image, { threshold: 0.5, percentage: true });
      return (out as any[]).slice(0, 10).map((d) => ({
        label: d.label,
        score: Number(d.score?.toFixed?.(4) ?? d.score),
        box: d.box,
      }));
    }
    case "embeddings": {
      const out: any = await model(image);
      const data: number[] = out?.data ? Array.from(out.data as ArrayLike<number>) : [];
      const dims = out?.dims ?? [];
      // Don't ship the full vector to the UI; send a compact preview.
      return {
        dimensions: data.length,
        shape: dims,
        preview: data.slice(0, 8).map((v) => Number(v.toFixed(3))),
      };
    }
    case "zeroshot": {
      const labels =
        Array.isArray(options?.labels) && options.labels.length
          ? options.labels
          : ["a photo", "a diagram", "a screenshot", "a text document"];
      const out = await model(image, labels);
      return (out as any[]).slice(0, 5).map((r) => ({
        label: r.label,
        score: Number(r.score?.toFixed?.(4) ?? r.score),
      }));
    }
    case "segmentation": {
      const out = await model(image);
      return (out as any[]).slice(0, 5).map((s) => ({
        label: s.label,
        score: Number(s.score?.toFixed?.(4) ?? s.score),
      }));
    }
    case "depth": {
      const out: any = await model(image);
      return {
        width: out?.width,
        height: out?.height,
        note: "Depth map generated",
      };
    }
    default:
      return null;
  }
}

self.onmessage = async (event) => {
  const { type, imageData, tasks, options } = event.data ?? {};

  // 🧹 Free in-memory pipelines (keeps the downloaded cache intact)
  if (type === "unload") {
    for (const instance of pipelines.values()) {
      try {
        instance?.dispose?.();
      } catch {
        /* ignore */
      }
    }
    pipelines.clear();
    post({ status: "unloaded" });
    return;
  }

  if (type !== "analyze") return;

  const requested: TaskName[] = (
    Array.isArray(tasks) && tasks.length
      ? tasks
      : ["classification", "captioning"]
  ).filter((t: string) => t in MODELS);

  const results: Record<string, any> = {};

  try {
    const device = await pickDevice();
    // Low-end optimization: smaller input on the wasm backend.
    const maxSize = device === "webgpu" ? 512 : 384;
    const image = await prepareImage(imageData, maxSize);

    // Run sequentially to keep peak memory low on weak devices.
    for (const name of requested) {
      try {
        results[name] = await runTask(name, image, options);
      } catch (err: any) {
        results[name] = { error: err?.message || String(err) };
      }
    }

    const caption =
      (typeof results.captioning === "string" && results.captioning) ||
      results.classification?.[0]?.label ||
      "";

    post({ status: "complete", results, caption });
  } catch (error: any) {
    post({
      status: "error",
      message: `Failed to analyze image: ${error?.message || error}`,
    });
  }
};
