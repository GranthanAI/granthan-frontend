import { Calendar, Code, FileText, Mail, MessageSquare, Plug, StickyNote, type LucideIcon } from 'lucide-react'

/** Simple built-in glyphs keyed by the catalog `icon`; unknown keys get a neutral plug. No third-party logos. */
const GLYPHS: Record<string, LucideIcon> = {
  calendar: Calendar, mail: Mail, email: Mail, document: FileText, docs: FileText, notes: StickyNote, note: StickyNote,
  chat: MessageSquare, message: MessageSquare, code: Code, repo: Code,
}
export function AppGlyph({ icon, className = 'size-5' }: { icon: string; className?: string }) {
  const Icon = GLYPHS[icon?.toLowerCase()] ?? Plug
  return <Icon className={className} aria-hidden />
}
