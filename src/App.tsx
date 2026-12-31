import { useEffect, useState } from 'react'
// Vercel Deploy Trigger v7
import { useBoard } from './hooks/useBoard'
import { Navbar } from './components/board/Navbar'
import { BoardView } from './components/board/BoardView'
import { Auth } from './components/auth/Auth'
import { supabase, getDbUserIdForTasks } from './lib/supabase'
import { Sidebar } from './components/board/Sidebar'
import { Toaster } from 'sonner'
import { useBoardStore } from './lib/store'
import { X } from 'lucide-react'

function App() {
  const [session, setSession] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const { isMobileSidebarOpen, setMobileSidebarOpen, setCurrentUserId } = useBoardStore()

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setCurrentUserId(session?.user?.id ?? null)
      if (session?.user) {
        getDbUserIdForTasks(session.user.id, session.user.email)
      }
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      setCurrentUserId(session?.user?.id ?? null)
      if (session?.user) {
        getDbUserIdForTasks(session.user.id, session.user.email)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  // Once authenticated, start fetching board data
  useBoard()

  if (loading) {
    return (
      <div className="h-screen w-screen bg-[#141413] flex items-center justify-center text-[#A6A69E] text-sm gap-2">
        <span className="w-2 h-2 rounded-full bg-[#D97706]" />
        <span>Loading...</span>
      </div>
    )
  }

  if (!session) {
    return <Auth />
  }

  return (
    <div className="flex h-screen w-screen text-[#EDEDEA] font-['Inter'] overflow-hidden bg-[#141413]">
      <Toaster theme="dark" position="top-right" />

      {/* Masaüstü sidebar — sadece md ve üzeri ekranlarda */}
      <div className="hidden md:block h-full">
        <Sidebar />
      </div>

      {/* Mobil sidebar drawer — sadece md altı ekranlarda */}
      {/* Karartma overlay */}
      <div
        className={`md:hidden fixed inset-0 z-40 bg-black/60 transition-opacity duration-200 ${
          isMobileSidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setMobileSidebarOpen(false)}
      />
      {/* Kayar panel */}
      <div
        className={`md:hidden fixed inset-y-0 left-0 z-50 w-[260px] transition-transform duration-200 ease-in-out bg-[#181816] border-r border-[#2B2B27] ${
          isMobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Kapatma butonu */}
        <button
          onClick={() => setMobileSidebarOpen(false)}
          className="absolute top-3.5 right-3 p-1.5 rounded hover:bg-[#232320] text-[#A6A69E] hover:text-[#EDEDEA] cursor-pointer z-10"
          aria-label="Menüyü kapat"
        >
          <X size={18} />
        </button>
        <Sidebar isMobile />
      </div>

      <div className="flex-1 flex flex-col overflow-hidden min-w-0 relative bg-[#141413]">
        <Navbar />
        <main className="flex-1 overflow-auto bg-[#141413]">
          <BoardView />
        </main>
      </div>
    </div>
  )
}

export default App

