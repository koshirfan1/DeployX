import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getProjectBySlug, incrementProjectViews } from '../../services/projectService';
import { getPublicUrl } from '../../services/storageService';
import { Project } from '../../types/project';
import { ArrowLeft, RefreshCw, ShieldCheck, AlertCircle } from 'lucide-react';

interface LiveSiteViewerProps {
  slug: string;
  onBackToDashboard?: () => void;
}

export const LiveSiteViewer: React.FC<LiveSiteViewerProps> = ({ slug, onBackToDashboard }) => {
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [siteUrl, setSiteUrl] = useState('');
  const { user, loading: authLoading } = useAuth();
  const viewCounted = useRef(false);

  const isOwner = !!user && !!project && user.uid === project.ownerId;

  useEffect(() => {
    const loadProject = async () => {
      setLoading(true);
      const data = await getProjectBySlug(slug);
      setProject(data);

      if (data) {
        setSiteUrl(getPublicUrl(data.slug));
      }
      setLoading(false);
    };

    viewCounted.current = false;
    loadProject();
  }, [slug]);

  // Count a view once, and only for real visitors (not the owner previewing their own demo)
  useEffect(() => {
    if (!project || authLoading || viewCounted.current) return;
    viewCounted.current = true;
    if (!isOwner) {
      incrementProjectViews(project.slug);
    }
  }, [project, authLoading, isOwner]);

  if (loading || authLoading) {
    return (
      <div className="h-screen w-screen bg-[#090d16] flex flex-col items-center justify-center text-slate-100">
        <RefreshCw className="w-8 h-8 text-blue-500 animate-spin mb-3" />
        <p className="text-sm font-semibold text-slate-400">Loading Live Site Demo...</p>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="h-screen w-screen bg-[#090d16] flex flex-col items-center justify-center p-6 text-slate-100 text-center">
        <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">404 - Demo Site Not Found</h1>
        <p className="text-xs text-slate-400 max-w-sm mb-6">
          The URL slug <code className="text-blue-400 font-mono">/s/{slug}</code> does not exist or has been removed.
        </p>
        {onBackToDashboard && (
          <button
            onClick={onBackToDashboard}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-xs transition"
          >
            Back to Dashboard
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 overflow-hidden">
      {/* Mini Host Header - only shown to the owner; clients see just the demo */}
      {isOwner && (
      <div className="h-11 bg-slate-950 border-b border-slate-800 px-4 flex items-center justify-between shrink-0 text-slate-300">
        <div className="flex items-center gap-3">
          {onBackToDashboard && (
            <button
              onClick={onBackToDashboard}
              className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-900 transition flex items-center gap-1 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-white">{project.name}</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-semibold flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Hosted on DeployX
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono text-slate-500">
          <span>URL: /s/{project.slug}</span>
        </div>
      </div>
      )}

      {/* Fullscreen Iframe served by Cloudflare Worker */}
      <iframe
        title={project.name}
        src={siteUrl}
        className="w-full flex-1 border-none bg-white"
        sandbox="allow-scripts allow-modals allow-forms same-origin"
      />
    </div>
  );
};
