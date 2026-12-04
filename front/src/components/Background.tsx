// Fond : une seule lueur violette discrète en haut de la page
export default function Background() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute -top-64 left-1/2 h-[500px] w-[900px] -translate-x-1/2 rounded-full bg-violet-600/10 blur-[140px]" />
    </div>
  )
}
