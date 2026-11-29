import { useState, useEffect } from 'react';
import { useAuth } from './context/AuthContext';
import { Navbar } from './components/dashboard/Navbar';
import { Dashboard } from './components/dashboard/Dashboard';
import { CreateProjectModal } from './components/dashboard/CreateProjectModal';
import { UploadModal } from './components/dashboard/UploadModal';
import { AuthModal } from './components/auth/AuthModal';
import { WebEditor } from './components/editor/WebEditor';
import { ShareModal } from './components/preview/ShareModal';
import { LiveSiteViewer } from './components/preview/LiveSiteViewer';
import { Project } from './types/project';

export default function App() {
  const { user, loading } = useAuth();

  // Navigation state
  const [currentView, setCurrentView] = useState<'dashboard' | 'editor' | 'live_viewer'>('dashboard');
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [directSlug, setDirectSlug] = useState<string | null>(null);

  // Modal states
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0); // bumps Dashboard re-fetch after share-modal edits

  // Check URL pathname for direct public link /s/:slug or /p/:slug
  useEffect(() => {
    const path = window.location.pathname;
    const match = path.match(/^\/(s|p)\/([a-zA-Z0-9-]+)/);
    if (match && match[2]) {
      setDirectSlug(match[2]);
    }
  }, []);

  // Direct public site viewer route
  if (directSlug) {
    return (
      <LiveSiteViewer
        slug={directSlug}
        onBackToDashboard={() => {
          setDirectSlug(null);
          window.history.pushState({}, '', '/');
        }}
      />
    );
  }

  if (loading) {
    return (
      <div className="h-screen w-screen bg-[#090d16] flex items-center justify-center text-slate-100">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-slate-400 font-medium">Initializing DeployX...</p>
        </div>
      </div>
    );
  }

  // Fullscreen Monaco Editor View
  if (currentView === 'editor' && activeProject) {
    return (
      <WebEditor
        project={activeProject}
        onBack={() => setCurrentView('dashboard')}
        onOpenLive={(proj) => {
          setActiveProject(proj);
          setCurrentView('live_viewer');
        }}
      />
    );
  }

  // Fullscreen Live Viewer View
  if (currentView === 'live_viewer' && activeProject) {
    return (
      <LiveSiteViewer
        slug={activeProject.slug}
        onBackToDashboard={() => setCurrentView('dashboard')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col font-['Plus_Jakarta_Sans',sans-serif]">
      {/* Top Navigation */}
      <Navbar
        onOpenCreateModal={() => {
          if (!user) {
            setIsAuthOpen(true);
          } else {
            setIsCreateOpen(true);
          }
        }}
        onOpenAuthModal={() => setIsAuthOpen(true)}
      />

      {/* Main SaaS Content */}
      <main className="flex-1 pb-16">
        <Dashboard
          refreshKey={refreshKey}
          onOpenCreate={() => {
            if (!user) {
              setIsAuthOpen(true);
            } else {
              setIsCreateOpen(true);
            }
          }}
          onEditProject={(proj) => {
            setActiveProject(proj);
            setCurrentView('editor');
          }}
          onUploadProject={(proj) => {
            setActiveProject(proj);
            setIsUploadOpen(true);
          }}
          onShareProject={(proj) => {
            setActiveProject(proj);
            setIsShareOpen(true);
          }}
          onOpenLive={(proj) => {
            setActiveProject(proj);
            setCurrentView('live_viewer');
          }}
        />
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-6 text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>DeployX Instant HTML Hosting Platform © {new Date().getFullYear()}</span>
          <div className="flex items-center gap-4">
            <span className="hover:text-slate-400 cursor-pointer">Terms of Service</span>
            <span className="hover:text-slate-400 cursor-pointer">Privacy Policy</span>
            <span className="text-emerald-400 font-mono">Status: All Systems Operational</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
      />

      <CreateProjectModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onProjectCreated={(newProj) => {
          setActiveProject(newProj);
          setCurrentView('editor');
        }}
      />

      <UploadModal
        isOpen={isUploadOpen}
        project={activeProject}
        onClose={() => setIsUploadOpen(false)}
        onUploadSuccess={(updatedFiles) => {
          if (activeProject) {
            setActiveProject({ ...activeProject, files: updatedFiles, fileCount: updatedFiles.length });
          }
        }}
      />

      <ShareModal
        isOpen={isShareOpen}
        project={activeProject}
        onClose={() => setIsShareOpen(false)}
        onUpdated={(updated) => {
          setActiveProject(updated);
          setRefreshKey((k) => k + 1);
        }}
        onOpenLive={(proj) => {
          setIsShareOpen(false);
          setActiveProject(proj);
          setCurrentView('live_viewer');
        }}
      />
    </div>
  );
}
