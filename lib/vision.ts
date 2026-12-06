export interface VisionTaskMeta {
  id: string;
  label: string;
  hint: string;
}

// Tasks supported by the local vision worker.
export const VISION_TASKS: VisionTaskMeta[] = [
  { id: "classification", label: "Classification", hint: "Identify the main object" },
  { id: "captioning", label: "Captioning", hint: "Describe the image in a sentence" },
  { id: "ocr", label: "OCR", hint: "Extract text from the image" },
  { id: "detection", label: "Object detection", hint: "Locate multiple objects" },
  { id: "embeddings", label: "Embeddings", hint: "CLIP feature vector" },
  { id: "zeroshot", label: "Zero-shot", hint: "Classify against custom labels" },
  { id: "segmentation", label: "Segmentation", hint: "Label image regions" },
  { id: "depth", label: "Depth", hint: "Estimate a depth map" },
];

export const DEFAULT_VISION_TASKS = ["classification", "captioning", "ocr"];

// Model IDs used by each vision task (kept in sync with the vision worker).
// Used to selectively clear downloaded vision weights from the browser cache.
export const VISION_MODELS: Record<string, string[]> = {
  classification: ["Xenova/resnet-50"],
  captioning: ["Xenova/vit-gpt2-image-captioning", "Xenova/blip-image-captioning-base"],
  ocr: ["Xenova/trocr-small-printed", "Xenova/trocr-base-printed"],
  detection: ["Xenova/detr-resnet-50"],
  embeddings: ["Xenova/clip-vit-base-patch32"],
  zeroshot: ["Xenova/clip-vit-base-patch32"],
  segmentation: ["Xenova/segformer-b0-finetuned-ade-512-512"],
  depth: ["Xenova/dpt-hybrid-midas"],
};
