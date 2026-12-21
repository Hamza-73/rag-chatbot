"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { formatFileSize, getExtension, getFileType } from "./file-utils";
import { DownloadIcon, XIcon } from "./icons";
import { MarkdownContent } from "./markdown";

const TEXT_EXTENSIONS = new Set(["txt"]);
const MARKDOWN_EXTENSIONS = new Set(["md", "markdown"]);
const DOCX_EXTENSIONS = new Set(["docx"]);

type PreviewStatus = "loading" | "ready" | "error" | "unsupported";

type DocumentPreviewProps = {
  file: File;
  onClose: () => void;
};

export function DocumentPreview({ file, onClose }: DocumentPreviewProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const docxContainerRef = useRef<HTMLDivElement>(null);

  const [status, setStatus] = useState<PreviewStatus>("loading");
  const [text, setText] = useState("");
  const [message, setMessage] = useState("");
  const [fileUrl, setFileUrl] = useState<string | null>(null);

  const extension = getExtension(file.name);
  const type = getFileType(file.name);
  const isPdf = extension === "pdf";
  const isText = TEXT_EXTENSIONS.has(extension);
  const isMarkdown = MARKDOWN_EXTENSIONS.has(extension);
  const isDocx = DOCX_EXTENSIONS.has(extension);
  const isLegacyDoc = extension === "doc";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) dialog.showModal();
    closeButtonRef.current?.focus();

    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const objectUrl = URL.createObjectURL(file);

    async function loadPreview() {
      setStatus("loading");
      setText("");
      setMessage("");
      setFileUrl(objectUrl);

      if (docxContainerRef.current) {
        docxContainerRef.current.replaceChildren();
      }

      try {
        if (isPdf) {
          setStatus("ready");
          return;
        }

        if (isText || isMarkdown) {
          const content = await file.text();
          if (cancelled) return;
          setText(content);
          setStatus("ready");
          return;
        }

        if (isDocx) {
          const buffer = await file.arrayBuffer();
          if (cancelled) return;

          const { renderAsync } = await import("docx-preview");
          if (cancelled || !docxContainerRef.current) return;

          await renderAsync(buffer, docxContainerRef.current, undefined, {
            className: "docx",
            inWrapper: true,
            ignoreWidth: true,
            ignoreHeight: true,
            breakPages: false,
            renderHeaders: false,
            renderFooters: false,
            useBase64URL: true,
          });

          if (cancelled) return;

          // Only allow safe link protocols in rendered Word documents.
          docxContainerRef.current
            .querySelectorAll<HTMLAnchorElement>("a[href]")
            .forEach((anchor) => {
              const href = anchor.getAttribute("href") ?? "";
              if (!/^(https?:|mailto:|tel:)/i.test(href)) {
                anchor.removeAttribute("href");
                return;
              }
              anchor.target = "_blank";
              anchor.rel = "noreferrer noopener";
            });

          setStatus("ready");
          return;
        }

        if (isLegacyDoc) {
          setStatus("unsupported");
          setMessage(
            "Legacy .doc files can't be previewed in the browser. Download the file to open it in Word or LibreOffice.",
          );
          return;
        }

        setStatus("unsupported");
        setMessage("This file type can't be previewed in the browser.");
      } catch (error) {
        if (cancelled) return;
        console.error("Failed to render document preview", error);
        setStatus("error");
        setMessage(
          "This document couldn't be previewed. It may be corrupted or password-protected.",
        );
      }
    }

    void loadPreview();

    return () => {
      cancelled = true;
      URL.revokeObjectURL(objectUrl);
    };
  }, [file, isDocx, isLegacyDoc, isMarkdown, isPdf, isText]);

  function handleDialogClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) onClose();
  }

  const showLoadingOverlay = status === "loading";
  const showMessageOverlay = status === "error" || status === "unsupported";
  const showFile = status === "ready";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="document-preview-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleDialogClick}
      className="document-preview m-auto h-[92dvh] w-[92vw] max-w-4xl flex-col overflow-hidden rounded-2xl border border-line bg-surface p-0 text-foreground shadow-2xl open:flex sm:h-[85vh] sm:w-[88vw]"
    >
      <div className="flex shrink-0 items-center gap-3 border-b border-line px-3 py-3 sm:px-4">
        <span
          aria-hidden="true"
          className={`grid size-9 shrink-0 place-items-center rounded-lg text-[10px] font-semibold tracking-wide ${type.className}`}
        >
          {type.label}
        </span>

        <div className="min-w-0 flex-1">
          <h2
            id="document-preview-title"
            className="truncate text-sm font-medium"
            title={file.name}
          >
            {file.name}
          </h2>
          <p className="text-[11px] leading-tight text-muted">
            {formatFileSize(file.size)}
            {extension ? ` · ${extension.toUpperCase()}` : ""}
          </p>
        </div>

        <a
          href={fileUrl ?? undefined}
          download={file.name}
          aria-label={`Download ${file.name}`}
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line px-2.5 text-xs font-medium text-muted transition hover:border-line-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20 sm:px-3 ${
            fileUrl ? "" : "pointer-events-none opacity-40"
          }`}
        >
          <DownloadIcon className="size-4" />
          <span className="hidden sm:inline">Download</span>
        </a>

        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-foreground/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20"
        >
          <XIcon className="size-4" />
        </button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden bg-foreground/5">
        {isDocx && (
          <div
            className={`h-full overflow-auto overscroll-contain ${
              status === "ready" ? "" : "invisible"
            }`}
          >
            <div
              ref={docxContainerRef}
              className="docx-preview-host mx-auto w-full max-w-4xl px-2 py-4 sm:px-6 sm:py-6"
            />
          </div>
        )}

        {showFile && isPdf && fileUrl && (
          <iframe
            src={fileUrl}
            title={`Preview of ${file.name}`}
            className="h-full w-full border-0 bg-white"
          />
        )}

        {showFile && (isText || isMarkdown) && (
          <div className="h-full overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-3xl px-5 py-6 sm:px-8 sm:py-8">
              {isMarkdown ? (
                <MarkdownContent className="text-[14px] [&_h2]:text-xl [&_h3]:text-lg">
                  {text}
                </MarkdownContent>
              ) : (
                <pre className="whitespace-pre-wrap break-words font-sans text-[14px] leading-7 text-foreground">
                  {text}
                </pre>
              )}
            </div>
          </div>
        )}

        {showLoadingOverlay && (
          <div
            role="status"
            className="absolute inset-0 grid place-items-center bg-surface/80 p-8 backdrop-blur-[1px]"
          >
            <span className="flex items-center gap-2.5 text-sm text-muted">
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-2 border-line-strong border-t-foreground motion-reduce:animate-none"
              />
              Loading preview…
            </span>
          </div>
        )}

        {showMessageOverlay && (
          <div className="absolute inset-0 grid place-items-center overflow-y-auto bg-background p-8">
            <div className="max-w-sm text-center">
              <p className="text-sm leading-relaxed text-muted">{message}</p>
              {fileUrl && (
                <a
                  href={fileUrl}
                  download={file.name}
                  className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-medium text-accent-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/30"
                >
                  <DownloadIcon className="size-4" />
                  Download file
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
