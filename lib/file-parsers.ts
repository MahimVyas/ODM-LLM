// lib/file-parsers.ts
// Extract plain text from a wide range of uploaded study files.
import JSZip from "jszip";

const TEXT_EXTENSIONS = [
  ".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".log",
  ".xml", ".html", ".htm", ".yaml", ".yml", ".ini", ".srt", ".py", ".js", ".ts",
];

const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"];

function ext(name: string) {
  return "." + (name.split(".").pop() || "").toLowerCase();
}

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");
}

function xmlToText(xml: string): string {
  const spaced = xml
    .replace(/<\/(?:w:p|a:p|text:p|w:tr|w:tc|text:h)>/g, "\n")
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<a:br\/>/g, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(spaced)
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extractPdf(file: File): Promise<string> {
  // 📄 pdf.js is heavy, so load it only when a PDF is actually opened.
  const pdfjs: any = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  let out = "";
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    out += content.items.map((item: any) => item.str ?? "").join(" ") + "\n";
  }
  await doc.destroy();
  return out.trim();
}

async function extractDocx(file: File): Promise<string> {
  const mammoth: any = (await import("mammoth")).default ?? (await import("mammoth"));
  const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return (result?.value || "").trim();
}

async function extractPptx(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slideNames = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => {
      const na = Number(a.match(/(\d+)/)?.[1] || 0);
      const nb = Number(b.match(/(\d+)/)?.[1] || 0);
      return na - nb;
    });
  const slides: string[] = [];
  for (const name of slideNames) {
    const xml = await zip.file(name)!.async("string");
    const texts = [...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) =>
      decodeEntities(m[1]),
    );
    if (texts.length) slides.push(texts.join(" "));
  }
  return slides.map((s, i) => `Slide ${i + 1}: ${s}`).join("\n\n");
}

async function extractXlsx(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const shared = zip.file("xl/sharedStrings.xml")
    ? [...(await zip.file("xl/sharedStrings.xml")!.async("string")).matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(
        (m) => decodeEntities(m[1]),
      )
    : [];
  const sheets = Object.keys(zip.files).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  const rows: string[] = [];
  for (const name of sheets) {
    const xml = await zip.file(name)!.async("string");
    for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [...row[1].matchAll(/<c[^>]*?(?:t="(\w+)")?[^>]*>([\s\S]*?)<\/c>/g)].map((m) => {
        const type = m[1];
        const v = m[2].match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
        if (type === "s") return shared[Number(v)] ?? "";
        const inline = m[2].match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1];
        return inline ? decodeEntities(inline) : v;
      });
      const line = cells.filter(Boolean).join(" | ");
      if (line.trim()) rows.push(line);
    }
  }
  return rows.join("\n");
}

async function extractOdt(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const entry = zip.file("content.xml");
  return entry ? xmlToText(await entry.async("string")) : "";
}

async function extractEpub(file: File): Promise<string> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const htmlFiles = Object.keys(zip.files)
    .filter((n) => /\.(x?html|htm)$/i.test(n))
    .sort();
  let out = "";
  for (const name of htmlFiles) {
    out += xmlToText(await zip.file(name)!.async("string")) + "\n\n";
  }
  return out.trim();
}

async function extractZipGeneric(file: File): Promise<string> {
  // Fallback for unknown zip-based Office/OpenDocument formats.
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  let out = "";
  for (const name of Object.keys(zip.files)) {
    if (/\.(xml|txt|md|csv|json)$/i.test(name)) {
      out += xmlToText(await zip.file(name)!.async("string")) + "\n";
    }
  }
  return out.trim();
}

function extractRtf(text: string): string {
  return text
    .replace(/\\'[0-9a-f]{2}/gi, " ")
    .replace(/\\[a-z]+-?\d* ?/gi, " ")
    .replace(/[{}]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function extractBinaryStrings(buffer: ArrayBuffer): string {
  // Best-effort text recovery for legacy .doc/.ppt binaries.
  const bytes = new Uint8Array(buffer);
  let out = "";
  let run = "";
  for (const byte of bytes) {
    if (byte >= 32 && byte <= 126) run += String.fromCharCode(byte);
    else {
      if (run.length >= 4) out += run + " ";
      run = "";
    }
  }
  if (run.length >= 4) out += run;
  return out.replace(/\s+/g, " ").trim();
}

export interface ExtractOptions {
  /** Optional OCR/caption handler for images. */
  ocrImage?: (file: File) => Promise<string>;
}

/**
 * Extract text from an uploaded file. Returns an empty string when the type is
 * unsupported or contains no readable text.
 */
export async function extractTextFromFile(
  file: File,
  options: ExtractOptions = {},
): Promise<string> {
  const e = ext(file.name);

  if (TEXT_EXTENSIONS.includes(e) || file.type.startsWith("text/")) {
    return (await file.text()).trim();
  }

  if (e === ".pdf") return await extractPdf(file);
  if (e === ".docx") return await extractDocx(file);
  if (e === ".pptx") return await extractPptx(file);
  if (e === ".xlsx") return await extractXlsx(file);
  if (e === ".odt" || e === ".ods" || e === ".odp") return await extractOdt(file);
  if (e === ".epub") return await extractEpub(file);
  if (e === ".rtf") return extractRtf(await file.text());
  if (e === ".doc" || e === ".ppt" || e === ".xls") return extractBinaryStrings(await file.arrayBuffer());

  if (IMAGE_EXTENSIONS.includes(e) || file.type.startsWith("image/")) {
    if (!options.ocrImage) return "";
    const text = await options.ocrImage(file);
    return text.trim();
  }

  if (e === ".zip") {
    return await extractZipGeneric(file);
  }

  // Unknown type: try text, then generic zip.
  try {
    const text = await file.text();
    if (text.trim() && !text.includes("\u0000")) return text.trim();
  } catch {
    /* ignore */
  }
  try {
    return await extractZipGeneric(file);
  } catch {
    return "";
  }
}

export function isImageFile(file: File): boolean {
  return IMAGE_EXTENSIONS.includes(ext(file.name)) || file.type.startsWith("image/");
}
