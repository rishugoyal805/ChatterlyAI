"use client";

const MAX_PAGES = 60;
const MAX_CHARS_PER_PAGE = 4000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

/**
 * Extracts per-page text from a `.pdf`, `.txt`, or `.md` file completely inside
 * the browser so no server RAM or paid storage bucket is consumed.
 */
export async function extractStudyFilePages(file) {
  if (!file) {
    throw new Error("No file selected.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("File is larger than 5 MB limit.");
  }

  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith(".txt") || lowerName.endsWith(".md")) {
    const fullText = await file.text();
    const cleaned = fullText.replace(/\r\n/g, "\n").trim();
    if (!cleaned) {
      throw new Error("The selected note file appears to be empty.");
    }
    const pages = [];
    for (let i = 0; i < cleaned.length && pages.length < MAX_PAGES; i += 2500) {
      const slice = cleaned.slice(i, i + 2500).trim();
      if (slice) {
        pages.push({ pageNumber: pages.length + 1, text: slice.slice(0, MAX_CHARS_PER_PAGE) });
      }
    }
    return { fileName: file.name, pages };
  }

  if (!lowerName.endsWith(".pdf")) {
    throw new Error("Supported formats: .pdf, .txt, or .md");
  }

  const pdfjsLib = await import("pdfjs-dist");
  if (pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const totalPages = Math.min(pdf.numPages || 0, MAX_PAGES);
  const pages = [];

  for (let p = 1; p <= totalPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => (typeof item?.str === "string" ? item.str : ""))
      .filter(Boolean);
    const pageText = strings.join(" ").replace(/\s+/g, " ").trim().slice(0, MAX_CHARS_PER_PAGE);
    if (pageText) {
      pages.push({ pageNumber: p, text: pageText });
    }
  }

  if (pages.length === 0) {
    throw new Error("Could not extract selectable text from this PDF (it may be scanned/image-only).");
  }

  return { fileName: file.name, pages };
}
