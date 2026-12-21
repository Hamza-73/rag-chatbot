"use client";

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";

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

export function MarkdownContent({
  children,
  className = "",
}: {
  children: string;
  className?: string;
}) {
  return (
    <div
      className={`min-w-0 leading-relaxed [&>*+*]:mt-3 ${className}`.trim()}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
