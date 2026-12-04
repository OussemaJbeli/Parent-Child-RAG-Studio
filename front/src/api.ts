// api.ts — Toute la communication avec le backend FastAPI est ici.

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000"

// ---------- Types (mêmes formes que les réponses de back/main.py) ----------
export interface Child {
  child_id: string
  text: string
}

export interface Parent {
  parent_id: string
  metadata: Record<string, string>
  content: string
  children: Child[]
}

export interface IndexResponse {
  parents: Parent[]
  total_parents: number
  total_children: number
}

export interface MatchedChild {
  child_id: string
  parent_id: string
  text: string
  score: number
}

export interface ParentContext {
  parent_id: string
  metadata: Record<string, string>
  content: string
}

export interface Sources {
  matched_children: MatchedChild[]
  parents: ParentContext[]
}

export interface Health {
  status: string
  indexed: boolean
  chat_model: string
}

// ---------- Helper : lit l'erreur renvoyée par FastAPI ----------
async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    const detail = body?.detail
    // HTTPException -> string, erreur de validation Pydantic -> liste
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail[0]?.msg
          : `Erreur HTTP ${res.status}`
    throw new Error(message)
  }
  return res.json() as Promise<T>
}

// ---------- Endpoints ----------
export async function getHealth(): Promise<Health> {
  const res = await fetch(`${API_URL}/api/health`)
  return handleResponse<Health>(res)
}

export async function getDefaultDocument(): Promise<string> {
  const res = await fetch(`${API_URL}/api/default-document`)
  const data = await handleResponse<{ markdown: string }>(res)
  return data.markdown
}

export async function indexDocument(markdown: string): Promise<IndexResponse> {
  const res = await fetch(`${API_URL}/api/index`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ markdown }),
  })
  return handleResponse<IndexResponse>(res)
}

export interface UploadResponse extends IndexResponse {
  filename: string
  markdown: string
}

// Upload d'un fichier (.pdf, .txt, .md) : le backend le convertit puis l'indexe
export async function uploadFile(file: File): Promise<UploadResponse> {
  const formData = new FormData()
  formData.append("file", file)
  // Pas de Content-Type ici : le navigateur ajoute "multipart/form-data" tout seul
  const res = await fetch(`${API_URL}/api/upload`, {
    method: "POST",
    body: formData,
  })
  return handleResponse<UploadResponse>(res)
}

// ---------- Chat en streaming (SSE) ----------
interface StreamHandlers {
  onSources: (sources: Sources) => void
  onToken: (text: string) => void
  onError: (message: string) => void
}

export async function streamChat(question: string, topK: number, handlers: StreamHandlers) {
  const res = await fetch(`${API_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, top_k: topK }),
  })

  // Si la recherche échoue (ex: pas d'index), le backend répond une erreur HTTP normale
  if (!res.ok || !res.body) {
    await handleResponse(res)
    return
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const events = buffer.split("\n\n")
    buffer = events.pop() || ""

    for (const event of events) {
      if (!event.startsWith("data: ")) continue
      const payload = event.slice(6)
      if (payload === "[DONE]") return

      const data = JSON.parse(payload)
      if (data.type === "sources") handlers.onSources(data)
      else if (data.type === "token") handlers.onToken(data.text)
      else if (data.type === "error") handlers.onError(data.message)
    }
  }
}
