import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Bot, ChevronDown, Loader2, MessageSquareText, Send, Target } from "lucide-react"
import type { Sources } from "../api"

interface Props {
  disabled: boolean
  streaming: boolean
  answer: string
  sources: Sources | null
  suggestions: string[]
  onAsk: (question: string, topK: number) => void
}

// Mini rendu : **gras** -> <b>
function renderAnswer(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <b key={i} className="text-fg">
        {part.slice(2, -2)}
      </b>
    ) : (
      <span key={i}>{part}</span>
    ),
  )
}

export default function ChatPanel({ disabled, streaming, answer, sources, suggestions, onAsk }: Props) {
  const [question, setQuestion] = useState("")
  const [topK, setTopK] = useState(3)
  const [showContext, setShowContext] = useState(false)

  const submit = (q: string) => {
    if (!q.trim() || disabled || streaming) return
    setQuestion(q)
    onAsk(q.trim(), topK)
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.25 }}
      className="card rounded-2xl p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MessageSquareText className="h-5 w-5 text-accent" />
          <h2 className="text-lg font-semibold text-fg">Poser une question</h2>
        </div>
        {/* Choix du top_k */}
        <div className="flex items-center gap-2 text-xs text-muted">
          <Target className="h-3.5 w-3.5" />
          enfants (top_k)
          <div className="flex rounded-lg bg-bg p-1">
            {[1, 2, 3, 4, 5].map((k) => (
              <button key={k} onClick={() => setTopK(k)} className="relative h-7 w-7 rounded-md font-semibold">
                {topK === k && (
                  <motion.span
                    layoutId="topk-pill"
                    className="absolute inset-0 rounded-md bg-violet-600"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <span className={`relative ${topK === k ? "text-white" : "text-muted"}`}>{k}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Champ de saisie */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(question)
        }}
        className="flex items-center gap-2 rounded-xl border border-line bg-bg p-2 transition-colors focus-within:border-violet-500/60"
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={1000}
          disabled={disabled}
          placeholder={disabled ? "Indexez d'abord un document..." : "Posez votre question sur le document..."}
          className="flex-1 bg-transparent px-3 py-2 text-sm placeholder:text-subtle disabled:cursor-not-allowed"
        />
        <motion.button
          whileTap={{ scale: 0.92 }}
          type="submit"
          disabled={disabled || streaming || question.trim().length < 3}
          className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-600 text-white transition-colors hover:bg-violet-500 disabled:opacity-40"
        >
          {streaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </motion.button>
      </form>

      {/* Suggestions (seulement pour le document d'exemple) */}
      {!disabled && suggestions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {suggestions.map((s, i) => (
            <motion.button
              key={s}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              onClick={() => submit(s)}
              className="rounded-lg border border-line px-3 py-1.5 text-xs text-muted transition-colors hover:border-violet-500/50 hover:text-fg"
            >
              {s}
            </motion.button>
          ))}
        </div>
      )}

      {/* Réponse + sources */}
      <AnimatePresence>
        {(answer || streaming || sources) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-6 grid gap-4 overflow-hidden lg:grid-cols-5"
          >
            {/* Réponse Gemini */}
            <div className="rounded-xl border border-line bg-bg p-5 lg:col-span-3">
              <div className="mb-3 flex items-center gap-2 text-sm font-medium text-fg">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600">
                  <Bot className="h-4 w-4 text-white" />
                </div>
                Réponse de Gemini
              </div>
              {!answer && streaming ? (
                <div className="flex gap-1.5 py-2">
                  {[0, 1, 2].map((i) => (
                    <motion.span
                      key={i}
                      className="h-2 w-2 rounded-full bg-violet-400"
                      animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }}
                      transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.15 }}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-[15px] leading-relaxed whitespace-pre-wrap text-fg">
                  {renderAnswer(answer)}
                  {streaming && <span className="animate-blink ml-0.5 inline-block h-4 w-2 translate-y-0.5 bg-violet-400" />}
                </p>
              )}
            </div>

            {/* Enfants trouvés */}
            <div className="rounded-xl border border-line bg-bg p-5 lg:col-span-2">
              <p className="mb-3 text-sm font-medium text-fg">Enfants trouvés (Small)</p>
              <div className="space-y-2">
                {sources?.matched_children.map((c, i) => (
                  <motion.div
                    key={c.child_id}
                    initial={{ opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.08 }}
                    className="rounded-lg bg-soft p-3 text-xs"
                  >
                    <div className="mb-1.5 flex items-center gap-2">
                      <span className="font-mono text-accent">#{i + 1}</span>
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-soft">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(5, Math.min(100, c.score * 100))}%` }}
                          transition={{ duration: 0.7, delay: 0.15 + i * 0.08 }}
                          className="h-full rounded-full bg-violet-500"
                        />
                      </div>
                      <span className="font-mono text-muted">{c.score.toFixed(3)}</span>
                    </div>
                    <p className="line-clamp-2 text-muted">{c.text}</p>
                  </motion.div>
                ))}
              </div>

              {sources && (
                <button
                  onClick={() => setShowContext((v) => !v)}
                  className="mt-4 flex w-full items-center justify-between rounded-lg border border-violet-500/30 px-3 py-2 text-xs font-medium text-accent transition-colors hover:bg-violet-500/10"
                >
                  {sources.parents.length} parent(s) envoyé(s) au LLM (Big)
                  <ChevronDown className={`h-4 w-4 transition ${showContext ? "rotate-180" : ""}`} />
                </button>
              )}
            </div>

            {/* Contexte parent complet */}
            <AnimatePresence>
              {showContext && sources && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden lg:col-span-5"
                >
                  <div className="space-y-3 rounded-xl border border-line bg-bg p-5">
                    {sources.parents.map((p) => (
                      <pre
                        key={p.parent_id}
                        className="border-l-2 border-violet-500/50 pl-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-muted"
                      >
                        {p.content}
                      </pre>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  )
}
