import { lazy, Suspense, useEffect, useState } from 'react'
import { HashRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom'
import CommandPalette from './components/CommandPalette'
import { Cap } from './components/Logo'
import PortalLayout from './components/PortalLayout'
import ShareModal from './components/ShareModal'
import { soundSynth } from './lib/audio'
import { SignIn } from './components/AuthModal'
import { AuthProvider, useAuth } from './lib/auth'
import { PREVIEW } from './lib/gradenext'
import { applyTheme, getInitialTheme, loadSound, readSharedState, saveSound, Theme } from './lib/prefs'
import { startActivityTimer, useProgress } from './lib/progress'
import HomePage from './pages/HomePage'

const VisualiserPage = lazy(() => import('./pages/VisualiserPage'))
const LessonsPage = lazy(() => import('./pages/LessonsPage'))
const ExercisesPage = lazy(() => import('./pages/ExercisesPage'))
const ChallengePage = lazy(() => import('./pages/ChallengePage'))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const WorkbenchPage = lazy(() => import('./pages/WorkbenchPage'))
const WhiteboardPage = lazy(() => import('./pages/WhiteboardPage'))
const FilesPage = lazy(() => import('./pages/FilesPage'))
const LeaderboardPage = lazy(() => import('./pages/LeaderboardPage'))

// Preview pages run in a frame that does not keep #/routes, so they route in memory.
const Router = import.meta.env.MODE === 'preview' ? MemoryRouter : HashRouter
const isShared = readSharedState() !== null

// As on the live site, CodeNext opens after signing in with GradeNext.
function Gate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  if (PREVIEW || user) return <>{children}</>
  return loading ? <div className="cx-loading full"><Cap size={150} draw /></div> : <div className="cx-gate full"><SignIn /></div>
}

export default function App() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const [finder, setFinder] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [sound, setSound] = useState(loadSound)
  const { stats } = useProgress()

  useEffect(() => applyTheme(theme), [theme])
  useEffect(() => { soundSynth.setEnabled(sound); saveSound(sound) }, [sound])
  useEffect(startActivityTimer, [])
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setFinder((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
  const toggleSound = () => setSound((s) => !s)
  return (
    <AuthProvider>
      <Gate>
      <Router>
        <Suspense fallback={<div className="cx-loading"><Cap size={150} draw /></div>}>
          <Routes>
            <Route element={<PortalLayout theme={theme} onToggleTheme={toggleTheme} soundEnabled={sound} onToggleSound={toggleSound} onShare={() => setShareOpen(true)} />}>
              <Route index element={<HomePage />} />
              <Route path="visualiser" element={<VisualiserPage />} />
              <Route path="lessons" element={<LessonsPage />} />
              <Route path="exercises" element={<ExercisesPage />} />
              <Route path="exercises/:id" element={<ChallengePage />} />
              <Route path="workbench" element={<WorkbenchPage />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="whiteboard" element={<WhiteboardPage />} />
              <Route path="files" element={<FilesPage />} />
              <Route path="leaderboard" element={<LeaderboardPage />} />
              {/* A shared-code link (#s=…) opens the studio */}
              <Route path="*" element={isShared ? <VisualiserPage /> : <Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
        <CommandPalette isOpen={finder} onClose={() => setFinder(false)} onToggleSound={toggleSound} onToggleTheme={toggleTheme} />
        <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} streak={stats.streak} xp={stats.xp} solved={stats.solved} theme={theme} />
      </Router>
      </Gate>
    </AuthProvider>
  )
}
