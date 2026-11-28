import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Project } from '../../types/project';
import {
  Share2,
  Copy,
  Check,
  ExternalLink,
  X,
  Send,
  QrCode
} from 'lucide-react';

interface ShareModalProps {
  isOpen: boolean;
  project: Project | null;
  onClose: () => void;
  onOpenLive: (project: Project) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  project,
  onClose,
  onOpenLive,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !project) return null;

  const fullUrl = `${window.location.origin}/s/${project.slug}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(fullUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareWhatsApp = () => {
    const text = encodeURIComponent(`Check out the live client demo for "${project.name}": ${fullUrl}`);
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleShareTwitter = () => {
    const text = encodeURIComponent(`Live website demo for ${project.name}:`);
    window.open(`https://twitter.com/intent/tweet?text=${text}&url=${encodeURIComponent(fullUrl)}`, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-md p-8 glass-panel rounded-2xl shadow-2xl border border-slate-700/60 text-slate-100 text-center">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-600 shadow-lg shadow-emerald-500/20 mb-4">
          <QrCode className="w-6 h-6 text-white" />
        </div>

        <h2 className="text-xl font-bold text-white mb-1">Share Client Demo Link</h2>
        <p className="text-xs text-slate-400 mb-6">
          Scan QR code or send link to instant live preview
        </p>

        {/* QR Code Container */}
        <div className="bg-white p-4 rounded-2xl shadow-inner inline-block border-4 border-slate-800 mb-6">
          <QRCodeSVG
            value={fullUrl}
            size={160}
            level="H"
            includeMargin={true}
          />
        </div>

        {/* URL Box */}
        <div className="flex items-center gap-2 p-2.5 bg-slate-950/80 rounded-xl border border-slate-800 mb-6 font-mono text-xs text-slate-300">
          <span className="truncate text-left text-blue-400 flex-1">{fullUrl}</span>
          <button
            onClick={handleCopy}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg transition flex items-center gap-1 shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {/* Social Share & Open Buttons */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          <button
            onClick={handleShareWhatsApp}
            className="py-2 px-3 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            WhatsApp
          </button>
          <button
            onClick={handleShareTwitter}
            className="py-2 px-3 bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/30 text-sky-300 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" />
            Twitter / X
          </button>
          <button
            onClick={() => onOpenLive(project)}
            className="py-2 px-3 bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open
          </button>
        </div>
      </div>
    </div>
  );
};
