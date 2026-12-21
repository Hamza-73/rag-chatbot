"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { ArrowUpIcon, PaperclipIcon, XIcon } from "./icons";

const MAX_FILES = 8;
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_TEXTAREA_HEIGHT = 200;

const SUPPORTED_EXTENSIONS = ["pdf", "doc", "docx", "md", "markdown", "txt"];

const ACCEPT = [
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

const FILE_TYPE_STYLES: Record<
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

type Attachment = {
  id: string;
  file: File;
};

function getExtension(name: string) {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    const kilobytes = bytes / 1024;
    return `${kilobytes < 10 ? kilobytes.toFixed(1) : Math.round(kilobytes)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isSupportedFile(file: File) {
  return SUPPORTED_EXTENSIONS.includes(getExtension(file.name));
}

export function ChatComposer() {
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragDepth = useRef(0);

  const canSend = message.trim().length > 0 || attachments.length > 0;

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "0px";
    textarea.style.height = `${Math.min(textarea.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
  }, [message]);

  function addFiles(incoming: File[]) {
    if (incoming.length === 0) return;

    const nextErrors: string[] = [];
    const next = [...attachments];

    for (const file of incoming) {
      if (!isSupportedFile(file)) {
        nextErrors.push(`“${file.name}” is not a supported file type.`);
        continue;
      }

      if (file.size > MAX_FILE_SIZE) {
        nextErrors.push(`“${file.name}” is larger than 20 MB.`);
        continue;
      }

      const isDuplicate = next.some(
        (attachment) =>
          attachment.file.name === file.name &&
          attachment.file.size === file.size &&
          attachment.file.lastModified === file.lastModified,
      );
      if (isDuplicate) continue;

      if (next.length >= MAX_FILES) {
        nextErrors.push(`You can attach up to ${MAX_FILES} files at a time.`);
        break;
      }

      next.push({ id: crypto.randomUUID(), file });
    }

    setAttachments(next);
    setErrors(nextErrors);
  }

  function removeAttachment(id: string) {
    setAttachments((current) =>
      current.filter((attachment) => attachment.id !== id),
    );
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    addFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend) return;

    // TODO: send the message and attachments to the FastAPI RAG endpoint.
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  function hasFiles(event: DragEvent<HTMLFormElement>) {
    return event.dataTransfer.types.includes("Files");
  }

  function handleDragEnter(event: DragEvent<HTMLFormElement>) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setIsDragging(true);
  }

  function handleDragOver(event: DragEvent<HTMLFormElement>) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }

  function handleDragLeave(event: DragEvent<HTMLFormElement>) {
    if (!hasFiles(event)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setIsDragging(false);
  }

  function handleDrop(event: DragEvent<HTMLFormElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);
    addFiles(Array.from(event.dataTransfer.files));
  }

  return (
    <form
      onSubmit={handleSubmit}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="relative"
    >
      <div className="rounded-[26px] border border-line bg-surface shadow-[0_1px_2px_rgba(28,25,23,0.04),0_12px_32px_-24px_rgba(28,25,23,0.35)] transition-colors focus-within:border-line-strong">
        {attachments.length > 0 && (
          <ul className="flex flex-wrap gap-2 px-3 pt-3">
            {attachments.map(({ id, file }) => {
              const type = FILE_TYPE_STYLES[getExtension(file.name)];

              return (
                <li
                  key={id}
                  className="flex max-w-60 items-center gap-2.5 rounded-xl border border-line bg-background/60 py-1.5 pl-2 pr-1.5"
                >
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-lg text-[9px] font-semibold tracking-wide ${type.className}`}
                  >
                    {type.label}
                  </span>
                  <span className="min-w-0 max-w-44">
                    <span className="block truncate text-[13px] font-medium leading-tight">
                      {file.name}
                    </span>
                    <span className="block text-[11px] leading-tight text-muted">
                      {formatFileSize(file.size)}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => removeAttachment(id)}
                    aria-label={`Remove ${file.name}`}
                    className="grid size-6 shrink-0 place-items-center rounded-md text-muted transition hover:bg-foreground/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <label htmlFor="composer-message" className="sr-only">
          Ask a question about your files
        </label>
        <textarea
          ref={textareaRef}
          id="composer-message"
          rows={1}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask a question about your files…"
          className={`block max-h-[200px] w-full resize-none bg-transparent px-4 text-[15px] leading-6 placeholder:text-muted/70 focus:outline-none ${
            attachments.length > 0 ? "pt-3" : "pt-4"
          }`}
        />

        <div className="flex items-center justify-between gap-3 px-2.5 pb-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach files"
              title="Attach files"
              className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-foreground/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20"
            >
              <PaperclipIcon className="size-4" />
            </button>
            <span className="hidden truncate text-xs text-muted sm:block">
              PDF, DOC, DOCX, MD, TXT
            </span>
          </div>

          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground transition enabled:hover:opacity-90 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/30 focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          >
            <ArrowUpIcon className="size-4" />
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPT}
        multiple
        onChange={handleFileChange}
        className="sr-only"
        tabIndex={-1}
      />

      {isDragging && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-[26px] border-2 border-dashed border-line-strong bg-background/85 backdrop-blur-[2px]">
          <span className="flex items-center gap-2 text-sm font-medium">
            <PaperclipIcon className="size-4 text-muted" />
            Drop files to attach
          </span>
        </div>
      )}

      <div
        aria-live="polite"
        className="mt-3 min-h-4 px-2 text-center text-xs text-muted"
      >
        {errors.length > 0 ? (
          <ul className="space-y-1">
            {errors.map((error) => (
              <li key={error} className="text-rose-600 dark:text-rose-400">
                {error}
              </li>
            ))}
          </ul>
        ) : (
          <p>
            Up to {MAX_FILES} files · {MAX_FILE_SIZE / (1024 * 1024)} MB each
          </p>
        )}
      </div>
    </form>
  );
}
