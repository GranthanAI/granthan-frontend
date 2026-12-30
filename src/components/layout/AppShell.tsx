import { useEffect } from 'react'
import { Link, Outlet, useLocation, useParams } from 'react-router-dom'
import { useStopSpeechOnRoute } from '@/features/voice/VoiceControls'
import { Download, GitBranch, Menu as MenuIcon, Network, PanelLeftOpen, PanelRight, Share2 } from 'lucide-react'
import { Button, Logo } from '@/components/ui/primitives'
import { Toaster } from '@/components/ui/overlays'
import { ConversationDialogs, useDialogs } from '@/features/conversations/dialogs'
import { useConversation } from '@/features/conversations/hooks'
import { cn } from '@/lib/utils'
import { WindowLayer } from '@/components/windows/WindowLayer'
import { useWindowsStore } from '@/stores/windows.store'
import { useUiStore } from '@/stores/ui.store'
import { ContextPanel } from './ContextPanel'
import { PanelResizer } from './PanelResizer'
import { Sidebar } from './Sidebar'
import { BillingBanners } from '@/components/billing/BillingBanners'

export function AppShell() {
  useStopSpeechOnRoute()
  const { id } = useParams()
  const location = useLocation()
  const conv = useConversation(id)
  const { sidebarCollapsed, toggleSidebar, mobileSidebarOpen, setMobileSidebar, panelOpen, panelStack, panelWidth, openPanel, closePanel } =
    useUiStore()
  const openDialog = useDialogs((s) => s.open)
  const openWindow = useWindowsStore((s) => s.open)
  const retargetWindows = useWindowsStore((s) => s.retarget)

  // Hierarchy windows opened from the main view follow it when another conversation is selected.
  useEffect(() => {
    if (id) retargetWindows(id)
  }, [id, retargetWindows])

  // Close transient surfaces on navigation.
  useEffect(() => {
    setMobileSidebar(false)
  }, [location.pathname, setMobileSidebar])

  useEffect(() => {
    if (!mobileSidebarOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileSidebar(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [mobileSidebarOpen, setMobileSidebar])

  const conversation = id ? conv.data : undefined
  const title = !id ? 'New chat' : conv.isPending ? 'Loading…' : (conv.data?.title ?? 'Conversation')
  const isSettings = location.pathname.startsWith('/settings')

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-canvas text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-raised focus:px-3 focus:py-2">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      {!isSettings && <div
        className={cn(
          'hidden shrink-0 overflow-hidden border-r border-line transition-[width] duration-200 md:block',
          sidebarCollapsed ? 'w-0 border-r-0' : 'w-72',
        )}
      >
        <div className="h-full w-72">
          <Sidebar />
        </div>
      </div>}

      {/* Mobile drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileSidebar(false)} aria-hidden />
          <div role="dialog" aria-modal="true" aria-label="Conversation history" className="animate-in absolute inset-y-0 left-0 w-[min(20rem,88vw)] border-r border-line shadow-pop">
            <Sidebar showClose onNavigate={() => setMobileSidebar(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <BillingBanners />
          {!isSettings && <header className="flex h-14 shrink-0 items-center gap-1 px-2 sm:px-4">
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMobileSidebar(true)} aria-label="Open conversation history">
              <MenuIcon className="size-5" />
            </Button>
            {sidebarCollapsed && (
              <Button variant="ghost" size="icon" className="hidden md:inline-flex" onClick={toggleSidebar} aria-label="Expand sidebar">
                <PanelLeftOpen className="size-4" />
              </Button>
            )}
            {sidebarCollapsed && (
              <Link to="/" aria-label="GranthanAI home" className="hidden rounded-lg p-1 md:inline-flex">
                <Logo withName={false} />
              </Link>
            )}
            <h1 className="min-w-0 flex-1 truncate px-2 text-[0.9375rem] font-semibold">{title}</h1>
            {conversation && (
              <Button variant="ghost" size="sm" onClick={() => openWindow('hierarchy', conversation.conversation_id, { follow: true })} title="Show the branch graph of this conversation">
                <Network className="size-4" /> <span className="max-sm:hidden">Chat hierarchy</span>
              </Button>
            )}
            {conversation && (
              <Button variant="ghost" size="sm" onClick={() => openDialog({ kind: 'export', conversation })} title="Export this conversation or its whole hierarchy">
                <Download className="size-4" /> <span className="max-sm:hidden">Export</span>
              </Button>
            )}
            {conversation && !conversation.temporary && (
              <Button variant="secondary" size="sm" onClick={() => openDialog({ kind: 'share', conversation })} title="Share a read-only snapshot">
                <Share2 className="size-4" /> <span className="max-sm:hidden">Share</span>
              </Button>
            )}
            {conversation && !conversation.temporary && (
              <Button variant="ghost" size="sm" onClick={() => openDialog({ kind: 'branch', conversation })} title="Start a linked conversation">
                <GitBranch className="size-4" /> <span className="max-sm:hidden">Branch</span>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => (panelOpen ? closePanel() : openPanel())}
              aria-label={panelOpen ? 'Close context panel' : 'Open context panel'}
              aria-pressed={panelOpen}
            >
              <PanelRight className="size-4" />
            </Button>
          </header>}
          <main id="main" className="flex min-h-0 flex-1 flex-col" tabIndex={-1}>
            <Outlet />
          </main>
        </div>

        {panelOpen && !isSettings && (
          <>
            <div
              className="relative hidden shrink-0 border-l border-line xl:block"
              style={{ width: panelWidth ?? (panelStack ? 448 : 368) }}
            >
              <PanelResizer />
              <ContextPanel conversation={conversation} />
            </div>
            <div className="fixed inset-0 z-30 xl:hidden">
              <div className="absolute inset-0 bg-black/40" onClick={closePanel} aria-hidden />
              <div className="animate-in absolute inset-y-0 right-0 w-[min(24rem,92vw)] border-l border-line shadow-pop">
                <ContextPanel conversation={conversation} />
              </div>
            </div>
          </>
        )}
      </div>

      <WindowLayer />
      <ConversationDialogs />
      <Toaster />
    </div>
  )
}
