import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Project } from '../../types/project';
import { updateProjectOutreach, setProjectStatus } from '../../services/projectService';
import {
  buildMessage,
  getTemplate,
  saveTemplate,
  normalizePhone,
  isValidPhone,
  whatsappUrl,
  publicLink,
  DEFAULT_TEMPLATE,
} from '../../services/outreach';
import {
  Copy,
  Check,
  ExternalLink,
  X,
  Send,
  QrCode,
  Phone,
  Save,
} from 'lucide-react';

interface ShareModalProps {
  isOpen: boolean;
  project: Project | null;
  onClose: () => void;
  onOpenLive: (project: Project) => void;
  onUpdated?: (project: Project) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  project,
  onClose,
  onOpenLive,
  onUpdated,
}) => {
  const [linkCopied, setLinkCopied] = useState(false);
  const [msgCopied, setMsgCopied] = useState(false);
  const [phone, setPhone] = useState('');
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [templateSaved, setTemplateSaved] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [notice, setNotice] = useState('');

  // Reset the form whenever a different project is opened
  useEffect(() => {
    if (project) {
      setPhone(project.clientPhone || '');
      setTemplate(getTemplate());
      setNotice('');
      setTemplateSaved(false);
    }
  }, [project?.id]);

  if (!isOpen || !project) return null;

  const fullUrl = publicLink(project.slug);
  const message = buildMessage(template, { clientName: project.clientName, link: fullUrl });
  const digits = normalizePhone(phone);
  const phoneOk = isValidPhone(digits);

  const copy = (text: string, setFlag: (v: boolean) => void) => {
    navigator.clipboard.writeText(text);
    setFlag(true);
    setTimeout(() => setFlag(false), 2000);
  };

  // Save the phone (normalized) if it changed. Returns the up-to-date project.
  const persistPhone = async (): Promise<Project> => {
    const next = phoneOk ? digits : '';
    if (next === (project.clientPhone || '')) return project;
    await updateProjectOutreach(project.id, { clientPhone: next });
    const updated = { ...project, clientPhone: next };
    onUpdated?.(updated);
    return updated;
  };

  const handleSendWhatsApp = async () => {
    let current = project;
    try {
      current = await persistPhone();
      // Opening WhatsApp for a draft counts as "sent" so follow-up reminders start
      if ((current.outreachStatus ?? 'draft') === 'draft') {
        current = await setProjectStatus(current, 'sent');
        onUpdated?.(current);
        setNotice('Marked as Sent. You will see a follow-up reminder in 2 days.');
      }
    } catch (err) {
      console.error('Failed to update project before sending:', err);
    }
    window.open(whatsappUrl(phoneOk ? digits : '', message), '_blank');
  };

  const handleSaveTemplate = () => {
    saveTemplate(template);
    setTemplateSaved(true);
    setTimeout(() => setTemplateSaved(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto p-7 glass-panel rounded-2xl shadow-2xl border border-slate-700/60 text-slate-100">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-xl font-bold text-white mb-1">Send demo to client</h2>
        <p className="text-xs text-slate-400 mb-5">
          {project.clientName ? `For ${project.clientName}` : project.name}
        </p>

        {/* Link */}
        <div className="flex items-center gap-2 p-2.5 bg-slate-950/80 rounded-xl border border-slate-800 mb-4 font-mono text-xs text-slate-300">
          <span className="truncate text-left text-blue-400 flex-1">{fullUrl}</span>
          <button
            onClick={() => copy(fullUrl, setLinkCopied)}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-lg transition flex items-center gap-1 shrink-0"
          >
            {linkCopied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{linkCopied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {/* Phone */}
        <label className="block text-xs font-semibold text-slate-300 mb-1.5">Client WhatsApp number</label>
        <div className="relative mb-1">
          <Phone className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            onBlur={() => { persistPhone().catch(console.error); }}
            placeholder="0300 1234567"
            className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:border-blue-500"
          />
        </div>
        <p className="text-[11px] mb-4 text-slate-500">
          {phone
            ? phoneOk
              ? `WhatsApp will open chat with +${digits}`
              : 'Number looks incomplete'
            : 'Optional. Without it, WhatsApp asks you to pick a contact.'}
        </p>

        {/* Message */}
        <label className="block text-xs font-semibold text-slate-300 mb-1.5">
          Message <span className="text-slate-500 font-normal">({'{name}'} and {'{link}'} are filled automatically)</span>
        </label>
        <textarea
          value={template}
          onChange={(e) => setTemplate(e.target.value)}
          rows={5}
          className="w-full p-3 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-200 leading-relaxed focus:outline-none focus:border-blue-500"
        />
        <div className="mt-2 p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-slate-300 whitespace-pre-wrap">
          {message}
        </div>

        <button
          onClick={handleSaveTemplate}
          className="mt-2 text-[11px] text-slate-400 hover:text-white flex items-center gap-1"
        >
          {templateSaved ? <Check className="w-3 h-3 text-emerald-400" /> : <Save className="w-3 h-3" />}
          {templateSaved ? 'Saved as default message' : 'Save as my default message'}
        </button>

        {notice && <p className="mt-3 text-[11px] text-emerald-400">{notice}</p>}

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2 mt-5">
          <button
            onClick={handleSendWhatsApp}
            className="col-span-2 py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-sm font-semibold transition flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            Open WhatsApp
          </button>
          <button
            onClick={() => copy(message, setMsgCopied)}
            className="py-2 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5"
          >
            {msgCopied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
            {msgCopied ? 'Copied' : 'Copy message'}
          </button>
          <button
            onClick={() => onOpenLive(project)}
            className="py-2 px-3 bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-indigo-300 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Preview
          </button>
        </div>

        {/* QR (handy when meeting the client in person) */}
        <button
          onClick={() => setShowQr(!showQr)}
          className="mt-4 text-[11px] text-slate-400 hover:text-white flex items-center gap-1"
        >
          <QrCode className="w-3.5 h-3.5" />
          {showQr ? 'Hide QR code' : 'Show QR code'}
        </button>
        {showQr && (
          <div className="mt-3 bg-white p-3 rounded-2xl inline-block border-4 border-slate-800">
            <QRCodeSVG value={fullUrl} size={150} level="H" includeMargin={true} />
          </div>
        )}
      </div>
    </div>
  );
};
