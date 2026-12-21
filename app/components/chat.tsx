"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { ChatComposer } from "./chat-composer";
import {
  MAX_FILES,
  MAX_FILE_SIZE,
  getFileType,
  isSupportedFile,
  type Attachment,
} from "./file-utils";
import { PaperclipIcon } from "./icons";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000"
).replace(/\/$/, "");

type Source = {
  file: string;
  page: number | null;
  chunk: number | null;
  score: number | null;
};

type UserMessage = {
  id: string;
  role: "user";
  text: string;
  files: File[];
};

type AssistantMessage = {
  id: string;
  role: "assistant";
  text: string;
  sources: Source[];
  isError?: boolean;
};

type ChatMessage = UserMessage | AssistantMessage;

class ApiError extends Error {}

function newId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeSources(value: unknown): Source[] {
  if (!Array.isArray(value)) return [];

  const sources: Source[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (typeof record.file !== "string") continue;

    sources.push({
      file: record.file,
      page: typeof record.page === "number" ? record.page : null,
      chunk: typeof record.chunk === "number" ? record.chunk : null,
      score: typeof record.score === "number" ? record.score : null,
    });
  }
  return sources;
}

function getErrorMessage(payload: unknown, status: number) {
  if (payload && typeof payload === "object" && "detail" in payload) {
    const detail = (payload as { detail: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail) && detail.length > 0) {
      const first = detail[0] as { msg?: unknown } | null;
      if (first && typeof first.msg === "string") return first.msg;
    }
  }

  if (status === 503) {
    return "The language model is unavailable. Make sure Ollama is running.";
  }
  if (status >= 500) {
    return "The server ran into a problem. Please try again.";
  }
  return `Request failed (${status}).`;
}

const markdownComponents: Components = {
  p: ({ children }) => (
    <p className="whitespace-pre-wrap leading-relaxed">{children}</p>
  ),
  ul: ({ children }) => (
    <ul className="list-disc space-y-1 pl-5 leading-relaxed">{children}</ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal space-y-1 pl-5 leading-relaxed">{children}</ol>
  ),
  li: ({ children }) => <li className="whitespace-pre-wrap">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold">{children}</strong>
  ),
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="underline decoration-line-strong underline-offset-2 hover:decoration-foreground"
    >
      {children}
    </a>
  ),
  code: ({ className, children }) => {
    if (className) {
      return (
        <code className={`font-mono text-[13px] ${className}`}>{children}</code>
      );
    }
    return (
      <code className="rounded bg-foreground/10 px-1 py-0.5 font-mono text-[0.85em]">
        {children}
      </code>
    );
  },
  pre: ({ children }) => (
    <pre className="overflow-x-auto rounded-xl border border-line bg-surface p-3 font-mono text-[13px] leading-relaxed">
      {children}
    </pre>
  ),
  h1: ({ children }) => (
    <h2 className="text-base font-semibold">{children}</h2>
  ),
  h2: ({ children }) => (
    <h2 className="text-base font-semibold">{children}</h2>
  ),
  h3: ({ children }) => (
    <h3 className="text-[15px] font-semibold">{children}</h3>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-line-strong pl-3 text-muted">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        {children}
      </table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-line px-2 py-1.5 font-medium">{children}</th>
  ),
  td: ({ children }) => (
    <td className="border-b border-line px-2 py-1.5 align-top">
      {children}
    </td>
  ),
};

function SentFileChip({ file }: { file: File }) {
  const type = getFileType(file.name);
  return (
    <li className="flex max-w-56 items-center gap-2 rounded-lg border border-line bg-surface px-2 py-1.5">
      <span
        className={`grid size-6 shrink-0 place-items-center rounded-md text-[8px] font-semibold tracking-wide ${type.className}`}
      >
        {type.label}
      </span>
      <span className="truncate text-xs font-medium">{file.name}</span>
    </li>
  );
}

function SourceList({ sources }: { sources: Source[] }) {
  const unique = new Map<string, Source>();
  for (const source of sources) {
    const key = `${source.file}::${source.page ?? ""}`;
    if (!unique.has(key)) unique.set(key, source);
  }

  if (unique.size === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 text-[11px] font-medium text-muted">Sources</span>
      {Array.from(unique.values()).map((source) => {
        const type = getFileType(source.file);
        return (
          <span
            key={`${source.file}-${source.page ?? ""}`}
            title={
              source.score !== null
                ? `Relevance ${Math.round(source.score * 100)}%`
                : undefined
            }
            className="inline-flex max-w-64 items-center gap-2 rounded-md border border-line bg-surface px-2 py-1 text-[11px] text-muted"
          >
            <span
              className={`grid size-5 shrink-0 place-items-center rounded text-[7px] font-semibold tracking-wide ${type.className}`}
            >
              {type.label}
            </span>
            <span className="truncate">{source.file}</span>
            {source.page !== null && (
              <span className="shrink-0">· p. {source.page}</span>
            )}
          </span>
        );
      })}
    </div>
  );
}

function AssistantAvatar() {
  return (
    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
      <PaperclipIcon className="size-3.5" />
    </span>
  );
}

function UserMessageView({ message }: { message: UserMessage }) {
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="max-w-[88%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-[15px] leading-relaxed text-accent-foreground sm:max-w-[80%]">
        {message.text}
      </div>
      {message.files.length > 0 && (
        <ul className="flex max-w-full flex-wrap justify-end gap-1.5">
          {message.files.map((file, index) => (
            <SentFileChip key={`${file.name}-${index}`} file={file} />
          ))}
        </ul>
      )}
    </div>
  );
}

function AssistantMessageView({
  message,
  onRetry,
}: {
  message: AssistantMessage;
  onRetry: (id: string) => void;
}) {
  return (
    <div className="flex gap-3">
      <AssistantAvatar />
      <div className="min-w-0 flex-1 space-y-2.5 pt-0.5">
        {message.isError ? (
          <>
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-rose-600 dark:text-rose-400">
              {message.text}
            </p>
            <button
              type="button"
              onClick={() => onRetry(message.id)}
              className="text-[13px] font-medium underline decoration-line-strong underline-offset-4 transition hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20"
            >
              Try again
            </button>
          </>
        ) : (
          <>
            <div className="min-w-0 text-[15px] leading-relaxed [&>*+*]:mt-3">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={markdownComponents}
              >
                {message.text}
              </ReactMarkdown>
            </div>
            <SourceList sources={message.sources} />
          </>
        )}
      </div>
    </div>
  );
}

function LoadingMessage() {
  return (
    <div className="flex gap-3" role="status" aria-live="polite">
      <AssistantAvatar />
      <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-[13px] text-muted">
        <span className="flex items-center gap-1" aria-hidden="true">
          <span className="size-1.5 animate-[dot-pulse_1.2s_ease-in-out_infinite] rounded-full bg-muted motion-reduce:animate-none" />
          <span className="size-1.5 animate-[dot-pulse_1.2s_ease-in-out_infinite] rounded-full bg-muted [animation-delay:150ms] motion-reduce:animate-none" />
          <span className="size-1.5 animate-[dot-pulse_1.2s_ease-in-out_infinite] rounded-full bg-muted [animation-delay:300ms] motion-reduce:animate-none" />
        </span>
        <span>Searching your documents…</span>
      </div>
    </div>
  );
}

export function Chat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const inFlightRef = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);

  const hasConversation = messages.length > 0;

  useEffect(() => {
    if (messages.length === 0) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    endRef.current?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, isLoading]);

  function addFiles(incoming: File[]) {
    if (inFlightRef.current || incoming.length === 0) return;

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

      next.push({ id: newId(), file });
    }

    setAttachments(next);
    setErrors(nextErrors);
  }

  function removeAttachment(id: string) {
    if (inFlightRef.current) return;
    setAttachments((current) =>
      current.filter((attachment) => attachment.id !== id),
    );
  }

  async function sendQuestion(
    question: string,
    files: File[],
    appendUserMessage: boolean,
  ) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    if (appendUserMessage) {
      setMessages((current) => [
        ...current,
        { id: newId(), role: "user", text: question, files },
      ]);
    }
    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append("question", question);
      for (const file of files) {
        formData.append("files", file, file.name);
      }

      const response = await fetch(`${API_URL}/api/chat`, {
        method: "POST",
        body: formData,
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!response.ok) {
        throw new ApiError(getErrorMessage(payload, response.status));
      }

      const answer =
        payload &&
        typeof payload === "object" &&
        "answer" in payload &&
        typeof (payload as { answer: unknown }).answer === "string"
          ? (payload as { answer: string }).answer
          : "";

      if (!answer) {
        throw new ApiError("The server returned an empty answer.");
      }

      const sources =
        payload && typeof payload === "object" && "sources" in payload
          ? normalizeSources((payload as { sources: unknown }).sources)
          : [];

      setMessages((current) => [
        ...current,
        { id: newId(), role: "assistant", text: answer, sources },
      ]);
    } catch (error) {
      let errorText: string;
      if (error instanceof ApiError) {
        errorText = error.message;
      } else if (error instanceof TypeError) {
        errorText = `Couldn't reach the backend at ${API_URL}. Make sure the FastAPI server is running.`;
      } else {
        errorText = "Something went wrong while getting an answer. Please try again.";
      }

      setMessages((current) => [
        ...current,
        {
          id: newId(),
          role: "assistant",
          text: errorText,
          sources: [],
          isError: true,
        },
      ]);
    } finally {
      inFlightRef.current = false;
      setIsLoading(false);
    }
  }

  function handleComposerSubmit() {
    if (inFlightRef.current) return;

    const question = message.trim();
    const validationErrors: string[] = [];

    if (!question) {
      validationErrors.push("Type a question about your files.");
    }
    if (attachments.length === 0) {
      validationErrors.push("Attach at least one file to ask a question.");
    }
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors([]);
    setMessage("");
    void sendQuestion(
      question,
      attachments.map((attachment) => attachment.file),
      true,
    );
  }

  function handleMessageChange(value: string) {
    setMessage(value);
    if (errors.length > 0) setErrors([]);
  }

  function handleRetry(errorId: string) {
    if (inFlightRef.current) return;

    const errorIndex = messages.findIndex((item) => item.id === errorId);
    if (errorIndex === -1) return;

    let previousQuestion: UserMessage | undefined;
    for (let index = errorIndex - 1; index >= 0; index -= 1) {
      const candidate = messages[index];
      if (candidate.role === "user") {
        previousQuestion = candidate;
        break;
      }
    }
    if (!previousQuestion) return;

    setMessages((current) =>
      current.filter((item) => item.id !== errorId),
    );
    void sendQuestion(
      previousQuestion.text,
      previousQuestion.files,
      false,
    );
  }

  function handleNewChat() {
    if (inFlightRef.current) return;
    setMessages([]);
    setMessage("");
    setAttachments([]);
    setErrors([]);
  }

  const composer = (
    <ChatComposer
      value={message}
      onChange={handleMessageChange}
      attachments={attachments}
      onAddFiles={addFiles}
      onRemoveAttachment={removeAttachment}
      errors={errors}
      isSubmitting={isLoading}
      onSubmit={handleComposerSubmit}
    />
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 items-center justify-between px-5 py-5 sm:px-8">
        <div className="flex items-center gap-2.5">
          <span className="grid size-7 place-items-center rounded-lg bg-accent text-accent-foreground">
            <PaperclipIcon className="size-3.5" />
          </span>
          <span className="text-[15px] font-medium tracking-tight">
            RAG Chat
          </span>
        </div>

        {hasConversation && (
          <button
            type="button"
            onClick={handleNewChat}
            disabled={isLoading}
            className="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-muted transition hover:border-line-strong hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/20"
          >
            New chat
          </button>
        )}
      </header>

      <main className="flex min-h-0 flex-1 flex-col">
        {hasConversation ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <div className="mx-auto w-full max-w-2xl space-y-8 px-4 py-6 sm:px-6">
                {messages.map((item) =>
                  item.role === "user" ? (
                    <UserMessageView key={item.id} message={item} />
                  ) : (
                    <AssistantMessageView
                      key={item.id}
                      message={item}
                      onRetry={handleRetry}
                    />
                  ),
                )}
                {isLoading && <LoadingMessage />}
                <div ref={endRef} />
              </div>
            </div>

            <div className="shrink-0 px-4 pb-4 pt-2 sm:px-6 sm:pb-6">
              <div className="mx-auto w-full max-w-2xl">{composer}</div>
            </div>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-4 pb-16 sm:px-6">
            <div className="w-full max-w-2xl">
              <h1 className="text-balance text-center text-[26px] font-medium tracking-tight sm:text-[32px]">
                Chat with your documents
              </h1>
              <p className="mx-auto mt-3 max-w-md text-pretty text-center text-[15px] leading-relaxed text-muted">
                Upload PDFs, Word documents, Markdown, or text files and ask
                questions about them.
              </p>

              <div className="mt-9">{composer}</div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
