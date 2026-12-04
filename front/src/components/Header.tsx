import { useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Moon, Sun } from "lucide-react"
import type { Health } from "../api"
import Logo from "./Logo"

interface Props {
  health: Health | null
  backendDown: boolean
}

type Theme = "light" | "dark"

export default function Header({ health, backendDown }: Props) {
  const online = !!health && !backendDown
  // Le thème initial est déjà posé par le script dans index.html
  const [theme, setTheme] = useState<Theme>(
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  )

  const toggleTheme = () => {
    const next: Theme = theme === "dark" ? "light" : "dark"
    setTheme(next)
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem("theme", next)
    } catch {
      // stockage bloqué : le thème marche quand même pour cette session
    }
  }

  return (
    <motion.header
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between"
    >
      <div className="flex items-center gap-4">
        <motion.div whileHover={{ rotate: -6, scale: 1.05 }} className="shrink-0 drop-shadow-lg">
          <Logo size={46} />
        </motion.div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-fg md:text-[26px]">
            Parent-Child RAG <span className="text-accent">Studio</span>
          </h1>
          <p className="text-sm text-muted">Chercher avec les petits chunks, répondre avec les grandes sections.</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="card flex w-fit items-center gap-3 rounded-full px-4 py-2 text-sm">
          <span className="relative flex h-2 w-2">
            {online && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-500 opacity-60" />
            )}
            <span className={`relative inline-flex h-2 w-2 rounded-full ${online ? "bg-violet-500" : "bg-subtle"}`} />
          </span>
          <span className="text-fg">{online ? "Backend connecté" : "Backend hors ligne"}</span>
          {online && (
            <span className="hidden rounded-md bg-soft px-2 py-0.5 font-mono text-xs text-muted sm:inline">
              {health.chat_model}
            </span>
          )}
        </div>

        {/* Bouton clair / sombre */}
        <button
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Passer en mode clair" : "Passer en mode sombre"}
          className="card flex h-10 w-10 items-center justify-center overflow-hidden rounded-full text-muted transition-colors hover:text-accent"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={theme}
              initial={{ y: -16, opacity: 0, rotate: -90 }}
              animate={{ y: 0, opacity: 1, rotate: 0 }}
              exit={{ y: 16, opacity: 0, rotate: 90 }}
              transition={{ duration: 0.2 }}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
    </motion.header>
  )
}
