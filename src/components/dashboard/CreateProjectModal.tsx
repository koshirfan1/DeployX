import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { createProject, checkSlugAvailability } from '../../services/projectService';
import { Project } from '../../types/project';
import { Rocket, Globe, User, Check, AlertCircle, X, Sparkles } from 'lucide-react';

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProjectCreated: (project: Project) => void;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  isOpen,
  onClose,
  onProjectCreated,
}) => {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [clientName, setClientName] = useState('');
  const [slugStatus, setSlugStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!name) {
      setSlug('');
      setSlugStatus('idle');
      return;
    }
    const autoSlug = name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9 -]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');

    setSlug(autoSlug);
  }, [name]);

  useEffect(() => {
    if (!slug) {
      setSlugStatus('idle');
      return;
    }

    const timer = setTimeout(async () => {
      setSlugStatus('checking');
      const isAvailable = await checkSlugAvailability(slug);
      setSlugStatus(isAvailable ? 'available' : 'taken');
    }, 400);

    return () => clearTimeout(timer);
  }, [slug]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (slugStatus === 'taken') {
      setError('Please choose a different slug as this one is taken.');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const newProj = await createProject({
        name,
        slug,
        clientName,
        ownerId: user.uid,
      });

      onProjectCreated(newProj);
      onClose();
      // Reset form
      setName('');
      setSlug('');
      setClientName('');
    } catch (err: any) {
      setError(err.message || 'Failed to create project.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-lg p-8 glass-panel rounded-2xl shadow-2xl border border-slate-700/60 text-slate-100">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Rocket className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Create New Live Project</h2>
            <p className="text-xs text-slate-400">Instantly generate a public demo URL</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Project Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Crypto Wallet Demo"
              className="w-full px-4 py-2.5 bg-slate-900/90 border border-slate-700 rounded-xl text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-slate-100"
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-semibold text-slate-300">
                URL Slug *
              </label>
              {slugStatus === 'checking' && <span className="text-[11px] text-slate-400">Checking...</span>}
              {slugStatus === 'available' && (
                <span className="text-[11px] text-emerald-400 flex items-center gap-1 font-semibold">
                  <Check className="w-3 h-3" /> Available
                </span>
              )}
              {slugStatus === 'taken' && (
                <span className="text-[11px] text-red-400 flex items-center gap-1 font-semibold">
                  <AlertCircle className="w-3 h-3" /> Already Taken
                </span>
              )}
            </div>

            <div className="relative">
              <Globe className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                placeholder="crypto-wallet"
                className={`w-full pl-10 pr-4 py-2.5 bg-slate-900/90 border rounded-xl text-sm font-mono focus:outline-none text-slate-100 ${
                  slugStatus === 'taken'
                    ? 'border-red-500 focus:border-red-500'
                    : slugStatus === 'available'
                    ? 'border-emerald-500/60 focus:border-emerald-500'
                    : 'border-slate-700 focus:border-blue-500'
                }`}
              />
            </div>

            <div className="mt-2 p-2 bg-slate-950/60 rounded-lg border border-slate-800 text-[11px] text-slate-400 flex items-center gap-1.5 font-mono">
              <span className="text-slate-500">Live URL preview:</span>
              <span className="text-blue-400 truncate">
                {window.location.host}/s/<strong className="text-white">{slug || 'your-slug'}</strong>
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Client Name <span className="text-slate-500 font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <User className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Web3 Ventures Inc."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-900/90 border border-slate-700 rounded-xl text-sm focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 text-slate-100"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading || slugStatus === 'taken' || !name || !slug}
              className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold rounded-xl text-sm shadow-lg shadow-blue-600/30 transition duration-200 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4 text-blue-200" />
              {loading ? 'Creating Project...' : 'Initialize & Open Monaco Editor'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
