import { useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { FileText, Loader2, RotateCcw, Upload, X, Zap } from "lucide-react"

interface Props {
  markdown: string
  setMarkdown: (v: string) => void
  onIndex: () => void
  onUpload: (file: File) => void
  onLoadExample: () => void
  indexing: boolean
  uploadedName: string | null
  onClearUpload: () => void
}

const ACCEPTED = [".pdf", ".txt", ".md"]

export default function DocumentPanel({
  markdown,
  setMarkdown,
  onIndex,
  onUpload,
  onLoadExample,
  indexing,
  uploadedName,
  onClearUpload,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const handleFile = (file: File | undefined) => {
    if (file) onUpload(file)
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.15 }}
      className="card flex flex-col rounded-2xl p-6"
    >
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-accent" />
          <h2 className="text-lg font-semibold text-fg">Document source</h2>
        </div>
        <button
          onClick={onLoadExample}
          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-muted transition hover:bg-soft hover:text-fg"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Exemple
        </button>
      </div>

      {/* Zone d'upload (clic ou glisser-déposer) */}
      <div
        onClick={() => !indexing && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          if (!indexing) handleFile(e.dataTransfer.files[0])
        }}
        className={`mb-4 flex cursor-pointer items-center gap-3 rounded-xl border border-dashed px-4 py-3 transition-colors ${
          dragging ? "border-violet-500 bg-violet-500/10" : "border-line hover:border-violet-500/50 hover:bg-soft"
        }`}
      >
        <motion.div
          animate={{ y: dragging ? -3 : 0 }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-accent"
        >
          <Upload className="h-4 w-4" />
        </motion.div>
        <div className="min-w-0 flex-1 text-sm">
          <p className="text-fg">
            <span className="font-medium text-accent">Choisir un fichier</span> ou glisser-déposer
          </p>
          <p className="text-xs text-subtle">PDF, TXT ou MD — max 5 Mo</p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(",")}
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files?.[0])
            e.target.value = "" // permet de re-sélectionner le même fichier
          }}
        />
      </div>

      {/* Nom du fichier chargé */}
      <AnimatePresence>
        {uploadedName && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="mb-3 flex items-center gap-2 rounded-lg bg-violet-500/10 px-3 py-2 text-xs text-accent">
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-medium">{uploadedName}</span>
              <span className="text-muted">— converti en Markdown</span>
              <button onClick={onClearUpload} className="ml-auto text-muted hover:text-fg">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <textarea
        value={markdown}
        onChange={(e) => setMarkdown(e.target.value)}
        spellCheck={false}
        placeholder="# Titre&#10;## Section&#10;Votre texte..."
        className="h-72 w-full resize-none rounded-xl border border-line bg-bg p-4 font-mono text-[13px] leading-relaxed text-fg transition-colors placeholder:text-subtle focus:border-violet-500/60"
      />

      <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted">
        <span className="rounded-md bg-soft px-2.5 py-1"># → Domaine</span>
        <span className="rounded-md bg-soft px-2.5 py-1">## → Section</span>
        <span className="rounded-md bg-soft px-2.5 py-1">enfant : 120 car. / overlap 25</span>
      </div>

      <motion.button
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.98 }}
        onClick={onIndex}
        disabled={indexing || markdown.trim().length < 20}
        className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 font-semibold text-white shadow-lg shadow-violet-600/20 transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {indexing ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Découpage + embeddings...
          </>
        ) : (
          <>
            <Zap className="h-4 w-4" />
            Indexer le document
          </>
        )}
      </motion.button>
    </motion.section>
  )
}
