// Logo de l'app (même dessin que public/favicon.svg)
// Un parent (la section) relié à 3 enfants (les chunks) ; l'enfant plein = celui trouvé par la recherche
export default function Logo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="Logo Parent-Child RAG">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#logo-g)" />
      <rect x="17" y="11" width="30" height="13" rx="4" fill="#fff" />
      <path d="M22 17.5h14" stroke="#7c3aed" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M32 24v8M16 41v-5a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v5M32 32v9"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="47" r="5" fill="none" stroke="#fff" strokeWidth="3" />
      <circle cx="32" cy="47" r="6" fill="#fff" />
      <circle cx="48" cy="47" r="5" fill="none" stroke="#fff" strokeWidth="3" />
    </svg>
  )
}
