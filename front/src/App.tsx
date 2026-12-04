import { useEffect, useMemo, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { AlertCircle, X } from "lucide-react"
import {
  getDefaultDocument,
  getHealth,
  indexDocument,
  streamChat,
  uploadFile,
  type Health,
  type IndexResponse,
  type Sources,
} from "./api"
import Background from "./components/Background"
import Header from "./components/Header"
import Pipeline from "./components/Pipeline"
import DocumentPanel from "./components/DocumentPanel"
import HierarchyView from "./components/HierarchyView"
import ChatPanel from "./components/ChatPanel"

// Questions d'exemple pour le document du prof (main_1.py)
const EXAMPLE_QUESTIONS = [
  "Quelle est la longueur minimale d'un mot de passe ?",
  "Comment se connecter au VPN depuis l'extérieur ?",
  "Que faire si un mot de passe est compromis ?",
]

export default function App() {
  const [health, setHealth] = useState<Health | null>(null)
  const [backendDown, setBackendDown] = useState(false)

  const [markdown, setMarkdown] = useState("")
  const [uploadedName, setUploadedName] = useState<string | null>(null)
  const [index, setIndex] = useState<IndexResponse | null>(null)
  const [indexing, setIndexing] = useState(false)

  const [answer, setAnswer] = useState("")
  const [sources, setSources] = useState<Sources | null>(null)
  const [streaming, setStreaming] = useState(false)

  const [error, setError] = useState<string | null>(null)

  const resetResults = () => {
    setError(null)
    setAnswer("")
    setSources(null)
  }

  const loadExample = async () => {
    try {
      setMarkdown(await getDefaultDocument())
      setUploadedName(null)
    } catch {
      setError("Impossible de joindre le backend sur " + (import.meta.env.VITE_API_URL ?? "http://localhost:8000"))
    }
  }

  // Au démarrage : vérifier le backend et charger le document du prof
  useEffect(() => {
    getHealth()
      .then((h) => {
        setHealth(h)
        setBackendDown(false)
      })
      .catch(() => setBackendDown(true))
    loadExample()
  }, [])

  const handleIndex = async () => {
    setIndexing(true)
    resetResults()
    try {
      setIndex(await indexDocument(markdown))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setIndexing(false)
    }
  }

  // Upload : le backend convertit le fichier en Markdown ET l'indexe directement
  const handleUpload = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      setError("Fichier trop volumineux (max 5 Mo).")
      return
    }
    setIndexing(true)
    resetResults()
    try {
      const data = await uploadFile(file)
      setMarkdown(data.markdown)
      setUploadedName(data.filename)
      setIndex(data)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setIndexing(false)
    }
  }

  const handleAsk = async (question: string, topK: number) => {
    setStreaming(true)
    resetResults()
    try {
      await streamChat(question, topK, {
        onSources: (s) => setSources(s),
        onToken: (text) => setAnswer((prev) => prev + text),
        onError: (message) => setError(message),
      })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setStreaming(false)
    }
  }

  // Pour surligner dans l'arbre les enfants trouvés et les parents envoyés au LLM
  const matchedScores = useMemo(
    () => new Map(sources?.matched_children.map((c) => [c.child_id, c.score]) ?? []),
    [sources],
  )
  const matchedParents = useMemo(
    () => new Set(sources?.parents.map((p) => p.parent_id) ?? []),
    [sources],
  )

  const step = answer ? 4 : sources ? 3 : index ? 2 : markdown ? 1 : 0

  return (
    <div className="relative min-h-screen px-4 py-8 md:px-8 md:py-10">
      <Background />

      <div className="mx-auto max-w-7xl space-y-6">
        <Header health={health} backendDown={backendDown} />
        <Pipeline active={step} />

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <DocumentPanel
              markdown={markdown}
              setMarkdown={setMarkdown}
              onIndex={handleIndex}
              onUpload={handleUpload}
              onLoadExample={loadExample}
              indexing={indexing}
              uploadedName={uploadedName}
              onClearUpload={loadExample}
            />
          </div>
          <div className="lg:col-span-7">
            <HierarchyView index={index} matchedScores={matchedScores} matchedParents={matchedParents} />
          </div>
        </div>

        <ChatPanel
          disabled={!index}
          streaming={streaming}
          answer={answer}
          sources={sources}
          suggestions={uploadedName ? [] : EXAMPLE_QUESTIONS}
          onAsk={handleAsk}
        />

        <p className="pb-4 text-center text-xs text-subtle">
          Projet RAG • Parent-Child Chunking + Small-to-Big Retrieval • FastAPI + LangChain + Gemini
        </p>
      </div>

      {/* Toast d'erreur */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            className="card fixed right-4 bottom-4 left-4 z-50 mx-auto flex max-w-lg items-start gap-3 rounded-xl border-l-4 border-l-violet-500 p-4 text-sm text-fg shadow-2xl"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <p className="flex-1 break-words">{error}</p>
            <button onClick={() => setError(null)} className="text-muted hover:text-fg">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
