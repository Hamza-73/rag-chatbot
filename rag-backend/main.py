import logging
import os
import tempfile
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from rag_pipeline import DocumentError, LLMError, answer_question

logger = logging.getLogger(__name__)

ALLOWED_EXTENSIONS = {".pdf", ".doc", ".docx", ".md", ".markdown", ".txt"}
MAX_FILES = 8
MAX_FILE_SIZE = 20 * 1024 * 1024  # 20 MB per file
READ_CHUNK_SIZE = 1024 * 1024  # 1 MB

DEFAULT_ORIGINS = "http://localhost:3000,http://127.0.0.1:3000"

app = FastAPI(title="RAG Chat API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv("ALLOWED_ORIGINS", DEFAULT_ORIGINS).split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class Source(BaseModel):
    file: str
    page: int | None = None
    chunk: int | None = None
    score: float | None = None


class ChatResponse(BaseModel):
    answer: str
    sources: list[Source] = Field(default_factory=list)


@app.get("/")
async def root() -> dict[str, str]:
    return {"service": "RAG Chat API", "docs": "/docs"}


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/chat", response_model=ChatResponse)
async def chat(
    question: str = Form(..., min_length=1),
    files: list[UploadFile] = File(...),
) -> ChatResponse:
    """Receive documents and a question, then return a grounded answer."""
    question = question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    if len(files) > MAX_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"You can attach at most {MAX_FILES} files.",
        )

    with tempfile.TemporaryDirectory(prefix="rag-upload-") as tmp_dir:
        upload_dir = Path(tmp_dir)
        document_paths: list[Path] = []

        try:
            for index, upload in enumerate(files):
                # Strip any directory components from client-supplied names.
                raw_name = (upload.filename or "").replace("\\", "/")
                filename = Path(raw_name).name

                if not filename:
                    raise HTTPException(
                        status_code=400,
                        detail="Every file must have a name.",
                    )

                extension = Path(filename).suffix.lower()
                if extension not in ALLOWED_EXTENSIONS:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Unsupported file type: {filename}",
                    )

                # One directory per file keeps duplicate names from colliding.
                file_dir = upload_dir / f"{index:02d}"
                file_dir.mkdir()
                destination = file_dir / filename

                size = 0
                with destination.open("wb") as buffer:
                    while chunk := await upload.read(READ_CHUNK_SIZE):
                        size += len(chunk)
                        if size > MAX_FILE_SIZE:
                            raise HTTPException(
                                status_code=413,
                                detail=f"{filename} is larger than 20 MB.",
                            )
                        buffer.write(chunk)

                if size == 0:
                    raise HTTPException(
                        status_code=400,
                        detail=f"{filename} is empty.",
                    )

                document_paths.append(destination)
        finally:
            for upload in files:
                await upload.close()

        try:
            result = await run_in_threadpool(
                answer_question,
                document_paths,
                question,
            )
        except DocumentError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except LLMError as exc:
            logger.exception("Language model request failed")
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        except Exception as exc:
            logger.exception("RAG pipeline failed")
            raise HTTPException(
                status_code=500,
                detail="Failed to generate an answer.",
            ) from exc

        return ChatResponse.model_validate(result)
