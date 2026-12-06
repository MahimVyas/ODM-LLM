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
