export const MAX_FILES = 8;
export const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB per file

export const SUPPORTED_EXTENSIONS = ["pdf", "doc", "docx", "md", "markdown", "txt"];

export const ACCEPT = [
  ".pdf",
  ".doc",
  ".docx",
  ".md",
  ".markdown",
  ".txt",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/markdown",
  "text/plain",
].join(",");

export const FILE_TYPE_STYLES: Record<
  string,
  { label: string; className: string }
> = {
  pdf: {
    label: "PDF",
    className: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  },
  doc: {
    label: "DOC",
    className: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  },
  docx: {
    label: "DOCX",
    className: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  },
  md: {
    label: "MD",
    className: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  markdown: {
    label: "MD",
    className: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  },
  txt: {
    label: "TXT",
    className: "bg-stone-500/10 text-stone-600 dark:text-stone-300",
  },
};

const FALLBACK_FILE_TYPE = {
  label: "FILE",
  className: "bg-foreground/10 text-muted",
};

export type Attachment = {
  id: string;
  file: File;
};

export function getExtension(name: string) {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

export function getFileType(name: string) {
  return FILE_TYPE_STYLES[getExtension(name)] ?? FALLBACK_FILE_TYPE;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kilobytes = bytes / 1024;
    return `${kilobytes < 10 ? kilobytes.toFixed(1) : Math.round(kilobytes)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isSupportedFile(file: File) {
  return SUPPORTED_EXTENSIONS.includes(getExtension(file.name));
}
