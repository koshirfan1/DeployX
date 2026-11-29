import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getUserProjects, deleteProject, setProjectStatus } from '../../services/projectService';
import { getPipelineState } from '../../services/outreach';

import { Project, OutreachStatus } from '../../types/project';
import { ProjectCard } from './ProjectCard';
import {
  Rocket,
  Plus,
  Search,
  Globe,
  Layers,
  Zap,
  RefreshCw
} from 'lucide-react';

interface DashboardProps {
  onOpenCreate: () => void;
  onEditProject: (project: Project) => void;
  onUploadProject: (project: Project) => void;
  onShareProject: (project: Project) => void;
  onOpenLive: (project: Project) => void;
  refreshKey?: number; // bump to silently re-fetch (e.g. after the share modal changes a project)
}

type Filter = 'all' | 'draft' | 'sent' | 'followup' | 'replied' | 'won' | 'lost';

const matchesFilter = (p: Project, f: Filter): boolean => {
  if (f === 'all') return true;
  const st = getPipelineState(p);
  if (f === 'sent') return st === 'sent' || st === 'opened';
  return st === f;
};

export const Dashboard: React.FC<DashboardProps> = ({
  onOpenCreate,
  onEditProject,
  onUploadProject,
  onShareProject,
  onOpenLive,
  refreshKey = 0,
}) => {
  const { user } = useAuth();
  const [filter, setFilter] = useState<Filter>('all');
  const [projects, setProjects] = useState<Project[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchProjects = async (silent = false) => {
    if (!user) return;
    if (!silent) setLoading(true);
    try {
      const data = await getUserProjects(user.uid);
      setProjects(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProjects();
  }, [user]);

  useEffect(() => {
    if (refreshKey > 0) fetchProjects(true);
  }, [refreshKey]);

  const handleStatusChange = async (project: Project, status: OutreachStatus) => {
    const updated = await setProjectStatus(project, status);
    setProjects(prev => prev.map(p => (p.id === project.id ? updated : p)));
  };

  const handleDelete = async (project: Project) => {
    if (confirm(`Are you sure you want to delete "${project.name}"? This action cannot be undone.`)) {
      await deleteProject(project.id);
      setProjects(prev => prev.filter(p => p.id !== project.id));
    }
  };

  const filteredProjects = projects
    .filter(p => matchesFilter(p, filter))
    .filter(p =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.slug.toLowerCase().includes(search.toLowerCase()) ||
      (p.clientName && p.clientName.toLowerCase().includes(search.toLowerCase()))
    );

  const filterChips: { key: Filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'followup', label: 'Follow-up due' },
    { key: 'draft', label: 'Draft' },
    { key: 'sent', label: 'Sent' },
    { key: 'replied', label: 'Replied' },
    { key: 'won', label: 'Won' },
    { key: 'lost', label: 'Not interested' },
  ];
  const countFor = (f: Filter) => projects.filter(p => matchesFilter(p, f)).length;
  const totalViews = projects.reduce((acc, p) => acc + (p.viewsCount || 0), 0);

  const totalPublished = projects.filter(p => p.isPublished).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Banner / Hero Stats */}
      <div className="relative overflow-hidden glass-panel rounded-3xl p-6 sm:p-8 border border-slate-800">
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Instant Client Demos & Hosting
            </h1>
            <p className="text-sm text-slate-400 max-w-xl">
              Upload ZIP or edit code live in Monaco. Share live preview URLs with clients instantly.
            </p>
          </div>

          <button
            onClick={onOpenCreate}
            className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold rounded-2xl shadow-xl shadow-blue-600/25 transition transform active:scale-95 shrink-0"
          >
            <Plus className="w-5 h-5" />
            <span>Create New Project</span>
          </button>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-8 pt-6 border-t border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-white">{projects.length}</div>
              <div className="text-xs text-slate-400">Total Projects</div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-white">{totalPublished}</div>
              <div className="text-xs text-slate-400">Live Published</div>
            </div>
          </div>

          <div className="flex items-center gap-3 col-span-2 sm:col-span-1">
            <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xl font-bold text-white">{totalViews}</div>
              <div className="text-xs text-slate-400">Total Demo Views</div>
            </div>
          </div>
        </div>
      </div>

      {/* Pipeline filter chips */}
      <div className="flex flex-wrap gap-2">
        {filterChips.map(({ key, label }) => {
          const count = countFor(key);
          const active = filter === key;
          const urgent = key === 'followup' && count > 0;
          return (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                active
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : urgent
                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-300 hover:bg-amber-500/20'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              {label} <span className="opacity-70">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Search & Actions Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects or clients..."
            className="w-full pl-10 pr-4 py-2 bg-slate-900/90 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <button
          onClick={() => fetchProjects()}
          title="Refresh Projects"
          className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Projects Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 rounded-2xl bg-slate-900/50 border border-slate-800 animate-pulse" />
          ))}
        </div>
      ) : filteredProjects.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onEdit={onEditProject}
              onUpload={onUploadProject}
              onShare={onShareProject}
              onDelete={handleDelete}
              onOpenLive={onOpenLive}
              onStatusChange={handleStatusChange}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-16 glass-panel rounded-3xl border border-slate-800 space-y-4">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-slate-900 text-slate-500 border border-slate-800">
            <Rocket className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-white">No Projects Found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {search ? 'No projects match your search query.' : 'Create your first website demo or upload a ZIP file.'}
          </p>
          <button
            onClick={onOpenCreate}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl text-xs shadow-lg shadow-blue-600/30 transition"
          >
            Create First Project
          </button>
        </div>
      )}
    </div>
  );
};
