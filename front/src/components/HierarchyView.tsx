import { useState, type ReactNode } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Boxes, ChevronRight, GitBranch, Layers, Send } from "lucide-react"
import type { IndexResponse, Parent } from "../api"

interface Props {
  index: IndexResponse | null
  matchedScores: Map<string, number> // child_id -> score (dans l'ordre du classement)
  matchedParents: Set<string> // parent_id envoyés au LLM
}

// Enlève le "[Domaine > Section] " ajouté par main_1.py pour l'affichage
const stripBreadcrumb = (text: string) => text.replace(/^\[[^\]]*\]\s*/, "")

export default function HierarchyView({ index, matchedScores, matchedParents }: Props) {
  const ranking = [...matchedScores.keys()] // position = rang dans la recherche

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.2 }}
      className="card flex h-full flex-col rounded-2xl p-6"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitBranch className="h-5 w-5 text-accent" />
          <h2 className="text-lg font-semibold text-fg">Arbre Parent → Enfants</h2>
        </div>
        {index && (
          <div className="flex gap-2 text-xs">
            <Stat icon={<Layers className="h-3.5 w-3.5" />} label="parents" value={index.total_parents} />
            <Stat icon={<Boxes className="h-3.5 w-3.5" />} label="enfants" value={index.total_children} />
          </div>
        )}
      </div>

      {/* Légende : explique ce que représente chaque élément */}
      <div className="mb-4 flex flex-wrap gap-x-5 gap-y-2 rounded-xl bg-soft px-4 py-2.5 text-xs text-muted">
        <span className="flex items-center gap-2">
          <span className="flex h-4 w-6 items-center justify-center rounded bg-violet-600 text-[9px] font-bold text-white">P</span>
          Parent = section complète (envoyée au LLM)
        </span>
        <span className="flex items-center gap-2">
          <span className="flex h-4 w-6 items-center justify-center rounded border border-line font-mono text-[9px] text-muted">E</span>
          Enfant = petit chunk (vectorisé)
        </span>
        <span className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-sm bg-violet-500/30 ring-1 ring-violet-500" />
          Trouvé par la recherche
        </span>
      </div>

      <div className="max-h-[540px] flex-1 space-y-3 overflow-y-auto pr-1">
        {!index && <EmptyState />}

        <AnimatePresence mode="popLayout">
          {index?.parents.map((parent, pi) => (
            <ParentCard
              key={parent.parent_id}
              parent={parent}
              position={pi}
              isSent={matchedParents.has(parent.parent_id)}
              matchedScores={matchedScores}
              ranking={ranking}
            />
          ))}
        </AnimatePresence>
      </div>
    </motion.section>
  )
}

interface ParentCardProps {
  parent: Parent
  position: number
  isSent: boolean
  matchedScores: Map<string, number>
  ranking: string[]
}

function ParentCard({ parent, position, isSent, matchedScores, ranking }: ParentCardProps) {
  const [open, setOpen] = useState(false)

  const headers = Object.values(parent.metadata)
  const title = headers[headers.length - 1] ?? "Sans titre"
  const domain = headers.length > 1 ? headers[0] : null
  const hits = parent.children.filter((c) => matchedScores.has(c.child_id)).length

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ delay: Math.min(position * 0.06, 0.6), duration: 0.35 }}
      className={`rounded-xl border p-4 transition-colors duration-500 ${
        isSent ? "border-violet-500 bg-violet-500/[0.06]" : "border-line bg-bg/50"
      }`}
    >
      {/* ---------- PARENT ---------- */}
      <div className="flex items-start gap-3">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-colors duration-500 ${
            isSent ? "bg-violet-600 text-white shadow-md shadow-violet-600/30" : "bg-violet-500/15 text-accent"
          }`}
        >
          P{position + 1}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-fg">{title}</h3>
            <AnimatePresence>
              {isSent && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="flex items-center gap-1 rounded-md bg-violet-600 px-2 py-0.5 text-[11px] font-semibold text-white"
                >
                  <Send className="h-3 w-3" />
                  envoyé au LLM
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <p className="mt-0.5 text-xs text-subtle">
            {domain && <>{domain} · </>}
            {parent.children.length} enfants · {parent.content.length} car.
            {hits > 0 && <span className="font-medium text-accent"> · {hits} trouvé(s)</span>}
          </p>

          <button
            onClick={() => setOpen((v) => !v)}
            className="mt-2 flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-accent"
          >
            <ChevronRight className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-90" : ""}`} />
            {open ? "Masquer" : "Voir"} le texte complet du parent
          </button>
          <AnimatePresence>
            {open && (
              <motion.pre
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-2 overflow-hidden rounded-lg border-l-2 border-violet-500/60 bg-soft px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap text-muted"
              >
                {parent.content}
              </motion.pre>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* ---------- ENFANTS (arbre) ---------- */}
      <div className="mt-3 ml-4">
        {parent.children.map((child, ci) => {
          const score = matchedScores.get(child.child_id)
          const hit = score !== undefined
          const last = ci === parent.children.length - 1
          const text = stripBreadcrumb(child.text)

          return (
            <div key={child.child_id} className="relative py-1 pl-7">
              {/* Lignes de l'arbre : verticale + coude horizontal */}
              <span className={`absolute top-0 left-0 w-px bg-line ${last ? "h-1/2" : "h-full"}`} />
              <span
                className={`absolute top-1/2 left-0 h-px w-5 transition-colors duration-500 ${
                  hit ? "bg-violet-500" : "bg-line"
                }`}
              />

              <div
                className={`flex items-start gap-3 rounded-lg border px-3 py-2 text-[13px] leading-snug transition-colors duration-500 ${
                  hit
                    ? "border-violet-500/60 bg-violet-500/10 text-fg"
                    : "border-transparent bg-soft text-muted"
                }`}
              >
                <span
                  className={`mt-px shrink-0 rounded px-1.5 font-mono text-[10px] leading-4 ${
                    hit ? "bg-violet-600 text-white" : "border border-line text-subtle"
                  }`}
                >
                  E{position + 1}.{ci + 1}
                </span>
                <span className="flex-1">{text}</span>
                {hit ? (
                  <motion.span
                    initial={{ opacity: 0, x: 6 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="shrink-0 text-right font-mono text-[11px] leading-4"
                  >
                    <span className="block font-semibold text-accent">#{ranking.indexOf(child.child_id) + 1}</span>
                    <span className="text-muted">{score.toFixed(3)}</span>
                  </motion.span>
                ) : (
                  <span className="shrink-0 font-mono text-[10px] leading-4 text-subtle">{text.length} car.</span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </motion.div>
  )
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <motion.span
      key={value}
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-1.5 rounded-md bg-soft px-2.5 py-1 text-muted"
    >
      {icon}
      <b className="text-fg">{value}</b> {label}
    </motion.span>
  )
}

function EmptyState() {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-4 text-center text-muted">
      <motion.div
        animate={{ scale: [1, 1.06, 1] }}
        transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
        className="flex h-16 w-16 items-center justify-center rounded-2xl border border-dashed border-violet-500/40"
      >
        <GitBranch className="h-7 w-7 text-accent" />
      </motion.div>
      <p className="max-w-xs text-sm">
        Indexez un document ou chargez un fichier pour voir les sections <b className="text-fg">parents</b> et leurs
        petits chunks <b className="text-fg">enfants</b>.
      </p>
    </div>
  )
}
