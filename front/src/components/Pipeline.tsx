import { motion } from "motion/react"
import { FileText, GitBranch, Search, Sparkles } from "lucide-react"

const STEPS = [
  { icon: FileText, title: "Document", desc: "Markdown, PDF ou TXT" },
  { icon: GitBranch, title: "Parent / Enfant", desc: "Sections + petits chunks" },
  { icon: Search, title: "Recherche", desc: "Embeddings des enfants" },
  { icon: Sparkles, title: "Réponse", desc: "Parents → Gemini" },
]

// Étape active : 0 = rien, 1 = document prêt, 2 = indexé, 3 = recherche faite, 4 = réponse
export default function Pipeline({ active }: { active: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {STEPS.map((step, i) => {
        const done = active > i
        const Icon = step.icon
        return (
          <motion.div
            key={step.title}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 + i * 0.07 }}
            className={`card relative overflow-hidden rounded-2xl p-4 ${done ? "border-violet-500/40" : ""}`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors duration-500 ${
                  done ? "bg-violet-600 text-white" : "bg-soft text-subtle"
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <p className={`text-sm font-semibold ${done ? "text-fg" : "text-muted"}`}>
                  {i + 1}. {step.title}
                </p>
                <p className="text-xs text-subtle">{step.desc}</p>
              </div>
            </div>
            <motion.div
              initial={false}
              animate={{ scaleX: done ? 1 : 0 }}
              transition={{ duration: 0.5 }}
              className="absolute bottom-0 left-0 h-0.5 w-full origin-left bg-violet-500"
            />
          </motion.div>
        )
      })}
    </div>
  )
}
