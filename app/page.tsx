import { ChatComposer } from "./components/chat-composer";
import { PaperclipIcon } from "./components/icons";

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-2.5 px-5 py-5 sm:px-8">
        <span className="grid size-7 place-items-center rounded-lg bg-accent text-accent-foreground">
          <PaperclipIcon className="size-3.5" />
        </span>
        <span className="text-[15px] font-medium tracking-tight">RAG Chat</span>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 pb-28 sm:px-6">
        <div className="w-full max-w-2xl">
          <h1 className="text-balance text-center text-[26px] font-medium tracking-tight sm:text-[32px]">
            Chat with your documents
          </h1>
          <p className="mx-auto mt-3 max-w-md text-pretty text-center text-[15px] leading-relaxed text-muted">
            Upload PDFs, Word documents, Markdown, or text files and ask
            questions about them.
          </p>

          <div className="mt-9">
            <ChatComposer />
          </div>
        </div>
      </main>
    </div>
  );
}
