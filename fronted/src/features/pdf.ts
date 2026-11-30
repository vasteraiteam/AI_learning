import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

type PdfInput = string | ArrayBuffer;

export async function openPdf(input: PdfInput, signal: AbortSignal) {
  const pdfjs = await import("pdfjs-dist");
  signal.throwIfAborted();
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const loading = pdfjs.getDocument({
    ...(typeof input === "string" ? { url: input } : { data: input }),
    isEvalSupported: false,
  });
  const stop = () => { void loading.destroy().catch(() => undefined); };
  signal.addEventListener("abort", stop, { once: true });
  try {
    const document = await loading.promise;
    signal.throwIfAborted();
    return document;
  } catch (error) {
    stop();
    throw error;
  }
}

export async function countPdfPages(blob: Blob, signal: AbortSignal) {
  const operation = new AbortController();
  const stop = () => operation.abort(signal.reason);
  signal.throwIfAborted();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const document = await openPdf(await blob.arrayBuffer(), operation.signal);
    return document.numPages;
  } finally {
    operation.abort();
    signal.removeEventListener("abort", stop);
  }
}

export type { PDFDocumentLoadingTask, PDFDocumentProxy };