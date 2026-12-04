# main.py
# API FastAPI autour de main_1.py (Parent-Child chunking + Small-to-Big Retrieval).
# main_1.py n'est PAS modifié : on réutilise ses splitters, son parent_store,
# son child_index et sa fonction retrieve_parent_contexts.
# On ajoute ce qui manquait pour un vrai projet :
#   - la vraie recherche vectorielle (Google Embeddings) à la place de "simulated_hits"
#   - la génération de la réponse par Gemini en streaming SSE
#   - la clé API dans .env, CORS limité au frontend, validation des entrées, gestion des erreurs

import io
import os
import re
import json
import uuid
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, UploadFile, File
from pypdf import PdfReader
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from langchain_core.documents import Document
from langchain_core.vectorstores import InMemoryVectorStore
from langchain_core.messages import SystemMessage, HumanMessage
from langchain_google_genai import GoogleGenerativeAIEmbeddings, ChatGoogleGenerativeAI  # type: ignore
import uvicorn

# Le code du prof (le import exécute aussi sa démo -> on voit les prints au démarrage)
from main_1 import (
    markdown_document,
    parent_splitter,
    child_splitter,
    parent_store,
    child_index,
    retrieve_parent_contexts,
)

load_dotenv()  # Charge GOOGLE_API_KEY depuis le fichier .env

# ---------------------------------------------------------------------------
# 1. Configuration (tout vient du .env, rien en dur dans le code)
# ---------------------------------------------------------------------------
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")
if not GOOGLE_API_KEY:
    raise RuntimeError(
        "GOOGLE_API_KEY manquante. Copiez .env.example vers .env et ajoutez votre clé Gemini."
    )

EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "models/gemini-embedding-001")
CHAT_MODEL = os.getenv("CHAT_MODEL", "gemini-3.5-flash")
FRONTEND_ORIGINS = os.getenv("FRONTEND_ORIGINS", "http://localhost:5173").split(",")

# Limites pour l'upload (évite les gros fichiers et les coûts d'embeddings énormes)
ALLOWED_EXTENSIONS = {".pdf", ".txt", ".md"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 Mo
MAX_CHARS = 100_000  # Taille max du texte à indexer

app = FastAPI(title="Parent-Child RAG API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in FRONTEND_ORIGINS],  # Seulement le frontend, pas "*"
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

embeddings = GoogleGenerativeAIEmbeddings(model=EMBEDDING_MODEL)

# Le vector store qui remplace "simulated_hits" de main_1.py
vector_store: InMemoryVectorStore | None = None


# ---------------------------------------------------------------------------
# 2. Schémas de validation (limites pour éviter les abus / coûts API énormes)
# ---------------------------------------------------------------------------
class IndexRequest(BaseModel):
    markdown: str = Field(..., min_length=20, max_length=MAX_CHARS)

    @field_validator("markdown")
    @classmethod
    def must_have_headers(cls, v: str) -> str:
        if "#" not in v:
            raise ValueError("Le document doit contenir au moins un titre Markdown (#).")
        return v


class QuestionRequest(BaseModel):
    question: str = Field(..., min_length=3, max_length=1000)
    top_k: int = Field(default=3, ge=1, le=10)

    @field_validator("question", mode="before")
    @classmethod
    def clean_question(cls, v):
        return v.strip() if isinstance(v, str) else v


def format_sse(event_type: str, data: dict) -> str:
    """Formate un événement conforme au standard Server-Sent Events (SSE)."""
    payload = json.dumps({"type": event_type, **data}, ensure_ascii=False)
    return f"data: {payload}\n\n"


def extract_text(content) -> str:
    """Normalise le contenu d'un chunk LangChain (string ou liste de blocs)."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return "".join(b.get("text", "") if isinstance(b, dict) else str(b) for b in content)
    return ""


# ---------------------------------------------------------------------------
# 3. Conversion des fichiers uploadés en Markdown
#    Le parent_splitter de main_1.py découpe sur les titres # et ##,
#    donc un PDF ou un TXT sans titres doit recevoir des titres.
# ---------------------------------------------------------------------------
def text_to_markdown(text: str, title: str) -> str:
    """TXT/MD : si le texte a déjà des titres on le garde, sinon on regroupe les paragraphes en parties."""
    if re.search(r"^#{1,2} ", text, flags=re.MULTILINE):
        return text

    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
    sections: list[str] = []
    current = ""
    for p in paragraphs:
        if current and len(current) + len(p) > 1500:  # ~1500 caractères par parent
            sections.append(current)
            current = p
        else:
            current = f"{current}\n\n{p}" if current else p
    if current:
        sections.append(current)

    body = "\n\n".join(f"## Partie {i}\n{s}" for i, s in enumerate(sections, start=1))
    return f"# {title}\n{body}"


def pdf_to_markdown(data: bytes, title: str) -> str:
    """PDF : chaque page devient une section parent (## Page N)."""
    reader = PdfReader(io.BytesIO(data))
    pages = []
    for i, page in enumerate(reader.pages, start=1):
        text = (page.extract_text() or "").strip()
        if text:
            pages.append(f"## Page {i}\n{text}")
    if not pages:
        raise HTTPException(status_code=400, detail="Aucun texte trouvé dans le PDF (PDF scanné ?).")
    return f"# {title}\n" + "\n\n".join(pages)


# ---------------------------------------------------------------------------
# 4. Indexation : même logique que main_1.py mais pour n'importe quel document
# ---------------------------------------------------------------------------
async def build_index(markdown: str) -> None:
    global vector_store

    parent_docs = parent_splitter.split_text(markdown)
    if not parent_docs:
        raise HTTPException(status_code=400, detail="Aucune section trouvée dans le document.")

    # On vide les structures de main_1 (on garde les mêmes objets)
    parent_store.clear()
    child_index.clear()

    for p_doc in parent_docs:
        parent_id = str(uuid.uuid4())
        parent_store[parent_id] = {
            "content": p_doc.page_content,
            "metadata": p_doc.metadata,
        }
        breadcrumb = " > ".join(p_doc.metadata.values())
        for sub in child_splitter.split_text(p_doc.page_content):
            child_index.append({
                "child_id": str(uuid.uuid4()),
                "text_for_embedding": f"[{breadcrumb}] {sub}",
                "parent_id": parent_id,
                "metadata": p_doc.metadata,
            })

    # Seuls les ENFANTS sont vectorisés (petits = recherche précise)
    docs = [
        Document(
            page_content=c["text_for_embedding"],
            metadata={"child_id": c["child_id"], "parent_id": c["parent_id"]},
        )
        for c in child_index
    ]
    try:
        vector_store = await InMemoryVectorStore.afrom_documents(docs, embedding=embeddings)
    except Exception as e:
        vector_store = None
        raise HTTPException(status_code=502, detail=f"Erreur Google Embeddings : {e}")


def index_snapshot() -> dict:
    """Renvoie l'état de l'index pour que le frontend puisse dessiner l'arbre."""
    return {
        "parents": [
            {
                "parent_id": pid,
                "metadata": p["metadata"],
                "content": p["content"],
                "children": [
                    {"child_id": c["child_id"], "text": c["text_for_embedding"]}
                    for c in child_index
                    if c["parent_id"] == pid
                ],
            }
            for pid, p in parent_store.items()
        ],
        "total_parents": len(parent_store),
        "total_children": len(child_index),
    }


async def search_children(question: str, top_k: int) -> tuple[list[dict], list[dict]]:
    """Recherche les enfants les plus proches puis remonte aux parents (Small-to-Big)."""
    if vector_store is None:
        raise HTTPException(status_code=400, detail="Aucun document indexé. Appelez /api/index d'abord.")

    try:
        results = await vector_store.asimilarity_search_with_score(question, k=top_k)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Erreur recherche vectorielle : {e}")

    by_id = {c["child_id"]: c for c in child_index}
    matched_children = []
    for doc, score in results:
        child = by_id.get(doc.metadata["child_id"])
        if child:
            matched_children.append({**child, "score": round(float(score), 4)})

    # Fonction du prof : déduplique les parents
    contexts = retrieve_parent_contexts(matched_children)

    # On garde aussi les ids des parents (même ordre) pour le surlignage dans le frontend
    parent_ids = list(dict.fromkeys(c["parent_id"] for c in matched_children))
    parents = [
        {"parent_id": pid, "metadata": parent_store[pid]["metadata"], "content": ctx}
        for pid, ctx in zip(parent_ids, contexts)
    ]

    children_out = [
        {"child_id": c["child_id"], "parent_id": c["parent_id"], "text": c["text_for_embedding"], "score": c["score"]}
        for c in matched_children
    ]
    return children_out, parents


# ---------------------------------------------------------------------------
# 5. Endpoints
# ---------------------------------------------------------------------------
@app.get("/api/health")
def health():
    return {"status": "ok", "indexed": vector_store is not None, "chat_model": CHAT_MODEL}


@app.get("/api/default-document")
def default_document():
    """Le document d'exemple du prof (main_1.py)."""
    return {"markdown": markdown_document.strip()}


@app.get("/api/index")
def get_index():
    return index_snapshot()


@app.post("/api/index")
async def index_document(req: IndexRequest):
    await build_index(req.markdown)
    return index_snapshot()


@app.post("/api/upload")
async def upload_file(file: UploadFile = File(...)):
    """Reçoit un PDF / TXT / MD, le convertit en Markdown puis l'indexe."""
    filename = file.filename or "document"
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Format non supporté. Utilisez .pdf, .txt ou .md")

    data = await file.read(MAX_UPLOAD_BYTES + 1)  # On ne lit pas plus que la limite
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Fichier trop volumineux (max 5 Mo).")
    if not data:
        raise HTTPException(status_code=400, detail="Fichier vide.")

    # Titre propre à partir du nom du fichier (pas de # ni de retour à la ligne)
    title = re.sub(r"[#\r\n]+", " ", Path(filename).stem).strip() or "Document"

    if ext == ".pdf":
        if not data.startswith(b"%PDF"):  # Vérifie que c'est vraiment un PDF
            raise HTTPException(status_code=400, detail="Le fichier n'est pas un PDF valide.")
        try:
            markdown = pdf_to_markdown(data, title)
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(status_code=400, detail="Impossible de lire ce PDF.")
    else:
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            text = data.decode("latin-1")
        markdown = text_to_markdown(text, title)

    if len(markdown.strip()) < 20:
        raise HTTPException(status_code=400, detail="Le fichier ne contient pas assez de texte.")
    if len(markdown) > MAX_CHARS:
        raise HTTPException(status_code=413, detail=f"Texte trop long (max {MAX_CHARS} caractères).")

    await build_index(markdown)
    return {"filename": filename, "markdown": markdown, **index_snapshot()}


@app.post("/api/search")
async def search(req: QuestionRequest):
    children, parents = await search_children(req.question, req.top_k)
    return {"matched_children": children, "parents": parents}


SYSTEM_PROMPT = (
    "Tu es un assistant qui répond UNIQUEMENT à partir du contexte fourni. "
    "Si la réponse n'est pas dans le contexte, dis-le clairement. "
    "Réponds en français, de façon courte et claire."
)


@app.post("/api/chat")
async def chat(req: QuestionRequest):
    # La recherche se fait AVANT le stream pour pouvoir renvoyer une vraie erreur HTTP
    children, parents = await search_children(req.question, req.top_k)

    context_text = "\n\n---\n\n".join(p["content"] for p in parents)
    messages = [
        SystemMessage(content=SYSTEM_PROMPT),
        HumanMessage(content=f"Contexte :\n{context_text}\n\nQuestion : {req.question}"),
    ]
    llm = ChatGoogleGenerativeAI(model=CHAT_MODEL, temperature=0.2)

    async def event_generator():
        # 1) On envoie d'abord les sources (enfants trouvés + parents envoyés au LLM)
        yield format_sse("sources", {"matched_children": children, "parents": parents})
        # 2) Puis la réponse de Gemini morceau par morceau
        try:
            async for chunk in llm.astream(messages):
                text = extract_text(chunk.content)
                if text:
                    yield format_sse("token", {"text": text})
        except Exception as e:
            yield format_sse("error", {"message": str(e)})
        finally:
            yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


if __name__ == "__main__":
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
