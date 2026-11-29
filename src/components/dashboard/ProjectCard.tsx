import React, { useState } from 'react';
import { Project, OutreachStatus } from '../../types/project';
import {
  STATUS_LABELS,
  STATUS_ORDER,
  getStatus,
  getPipelineState,
  getTemplate,
  buildMessage,
  publicLink,
  formatRelativeTime,
  PipelineState,
} from '../../services/outreach';
import {
  Globe,
  Code,
  UploadCloud,
  Share2,
  Trash2,
  ExternalLink,
  Check,
  Copy,
  User,
  Eye,
  Clock,
  MessageSquare,
  BellRing
} from 'lucide-react';

interface ProjectCardProps {
  project: Project;
  onEdit: (project: Project) => void;
  onUpload: (project: Project) => void;
  onShare: (project: Project) => void;
  onDelete: (project: Project) => void;
  onOpenLive: (project: Project) => void;
  onStatusChange: (project: Project, status: OutreachStatus) => void;
}

const STATE_STYLES: Record<PipelineState, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-slate-500/10 text-slate-300 border-slate-500/30' },
  sent: { label: 'Sent', cls: 'bg-blue-500/10 text-blue-300 border-blue-500/30' },
  opened: { label: 'Opened', cls: 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30' },
  followup: { label: 'Follow-up due', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/40' },
  replied: { label: 'Replied', cls: 'bg-violet-500/10 text-violet-300 border-violet-500/30' },
  won: { label: 'Won', cls: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' },
  lost: { label: 'Not interested', cls: 'bg-red-500/10 text-red-300 border-red-500/30' },
};

export const ProjectCard: React.FC<ProjectCardProps> = ({
  project,
  onEdit,
  onUpload,
  onShare,
  onDelete,
  onOpenLive,
  onStatusChange,
}) => {
  const [copied, setCopied] = useState(false);
  const [msgCopied, setMsgCopied] = useState(false);

  const fullUrl = publicLink(project.slug);
  const state = getPipelineState(project);
  const stateStyle = STATE_STYLES[state];

  const handleCopyMessage = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(buildMessage(getTemplate(), { clientName: project.clientName, link: fullUrl }));
    setMsgCopied(true);
    setTimeout(() => setMsgCopied(false), 2000);
  };

  const handleCopyLink = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(fullUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="group relative glass-card rounded-2xl p-5 border border-slate-800 hover:border-slate-700 transition duration-300 flex flex-col justify-between space-y-4">
      {/* Top Metadata */}
      <div>
        <div className="flex items-start justify-between gap-3 mb-2">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white group-hover:text-blue-400 transition">
              {project.name}
            </h3>
            {project.clientName && (
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <User className="w-3.5 h-3.5 text-slate-500" />
                <span>Client: <strong className="text-slate-300 font-medium">{project.clientName}</strong></span>
              </div>
            )}
          </div>

          <span
            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
              project.isPublished
                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
            }`}
          >
            {project.isPublished ? 'Live Demo' : 'Draft'}
          </span>
        </div>

        {/* Live Subpath Slug Box */}
        <div className="mt-3 p-2 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between font-mono text-xs">
          <span className="text-slate-400 truncate flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className="text-blue-400">/s/{project.slug}</span>
          </span>
          <button
            onClick={handleCopyLink}
            className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 transition"
            title="Copy Public Link"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Analytics Counter Row */}
      <div className="flex items-center justify-between pt-2 border-t border-slate-800/60 text-xs text-slate-400 font-mono">
        <span className="flex items-center gap-1 text-slate-300">
          <Eye className="w-3.5 h-3.5 text-blue-400" />
          <span>{project.viewsCount || 0} views</span>
        </span>
        <span className="flex items-center gap-1 text-slate-500 text-[11px]">
          <Clock className="w-3.5 h-3.5" />
          <span>Visits: {formatRelativeTime(project.lastVisitedAt)}</span>
        </span>
      </div>

      {/* Outreach pipeline */}
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/60">
        <span className={`px-2 py-1 rounded-full border text-[10px] font-semibold flex items-center gap-1 ${stateStyle.cls}`}>
          {state === 'followup' && <BellRing className="w-3 h-3" />}
          {stateStyle.label}
        </span>

        <div className="flex items-center gap-1.5">
          <select
            value={getStatus(project)}
            onChange={(e) => onStatusChange(project, e.target.value as OutreachStatus)}
            className="bg-slate-900 border border-slate-800 text-slate-300 text-[11px] rounded-lg px-2 py-1 focus:outline-none focus:border-blue-500"
            title="Update outreach status"
          >
            {STATUS_ORDER.map((st) => (
              <option key={st} value={st}>{STATUS_LABELS[st]}</option>
            ))}
          </select>

          <button
            onClick={handleCopyMessage}
            className="px-2 py-1 rounded-lg bg-emerald-600/10 text-emerald-300 hover:bg-emerald-600 hover:text-white transition text-[11px] font-medium flex items-center gap-1"
            title="Copy WhatsApp message with link"
          >
            {msgCopied ? <Check className="w-3 h-3" /> : <MessageSquare className="w-3 h-3" />}
            {msgCopied ? 'Copied' : 'Message'}
          </button>
        </div>
      </div>

      {/* Action Buttons Grid */}
      <div className="pt-2 border-t border-slate-800/80 grid grid-cols-5 gap-1.5">
        <button
          onClick={() => onEdit(project)}
          className="p-2 rounded-xl bg-blue-600/10 text-blue-400 hover:bg-blue-600 hover:text-white transition flex flex-col items-center justify-center gap-1 text-[10px] font-medium"
          title="Monaco Editor"
        >
          <Code className="w-4 h-4" />
          <span>Code</span>
        </button>

        <button
          onClick={() => onUpload(project)}
          className="p-2 rounded-xl bg-purple-600/10 text-purple-400 hover:bg-purple-600 hover:text-white transition flex flex-col items-center justify-center gap-1 text-[10px] font-medium"
          title="Upload ZIP"
        >
          <UploadCloud className="w-4 h-4" />
          <span>ZIP</span>
        </button>

        <button
          onClick={() => onShare(project)}
          className="p-2 rounded-xl bg-emerald-600/10 text-emerald-400 hover:bg-emerald-600 hover:text-white transition flex flex-col items-center justify-center gap-1 text-[10px] font-medium"
          title="Share & QR Code"
        >
          <Share2 className="w-4 h-4" />
          <span>Share</span>
        </button>

        <button
          onClick={() => onOpenLive(project)}
          className="p-2 rounded-xl bg-teal-600/10 text-teal-400 hover:bg-teal-600 hover:text-white transition flex flex-col items-center justify-center gap-1 text-[10px] font-medium"
          title="Preview Live Link"
        >
          <ExternalLink className="w-4 h-4" />
          <span>Live</span>
        </button>

        <button
          onClick={() => onDelete(project)}
          className="p-2 rounded-xl bg-red-500/10 text-red-400 hover:bg-red-600 hover:text-white transition flex flex-col items-center justify-center gap-1 text-[10px] font-medium"
          title="Delete Project"
        >
          <Trash2 className="w-4 h-4" />
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
};
