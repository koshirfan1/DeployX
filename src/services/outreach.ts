import { Project, OutreachStatus } from '../types/project';

export const STATUS_LABELS: Record<OutreachStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  replied: 'Replied',
  won: 'Won',
  lost: 'Not interested',
};

export const STATUS_ORDER: OutreachStatus[] = ['draft', 'sent', 'replied', 'won', 'lost'];

/** A "sent" demo with no reply after this long needs a follow-up. */
export const FOLLOW_UP_AFTER_MS = 2 * 24 * 60 * 60 * 1000;

export type PipelineState = OutreachStatus | 'opened' | 'followup';

export const getStatus = (p: Project): OutreachStatus => p.outreachStatus ?? 'draft';

/** Derived state: "opened" = sent and viewed; "followup" = sent 2+ days ago, no reply yet. */
export const getPipelineState = (p: Project): PipelineState => {
  const status = getStatus(p);
  if (status === 'sent') {
    if (p.sentAt && Date.now() - p.sentAt > FOLLOW_UP_AFTER_MS) return 'followup';
    if ((p.viewsCount || 0) > 0) return 'opened';
  }
  return status;
};

/** Pakistan-friendly: 0300-1234567 / +92 300 1234567 / 3001234567 -> 923001234567 */
export const normalizePhone = (raw: string): string => {
  let d = (raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '92' + d.slice(1);
  else if (d.length === 10 && d.startsWith('3')) d = '92' + d;
  return d;
};

export const isValidPhone = (digits: string): boolean => digits.length >= 11 && digits.length <= 15;

export const DEFAULT_TEMPLATE =
  'Assalam o Alaikum {name}!\n' +
  'Maine aap ke kaam ke liye ek sample website banayi hai: {link}\n' +
  'Ek nazar dekh lein. Pasand aaye to aap ka asli number, rates aur kaam ki tafseel laga dunga. ' +
  'Koi tabdeeli chahiye to bata dein.';

const TEMPLATE_KEY = 'deployx_whatsapp_template';

export const getTemplate = (): string => {
  try {
    return localStorage.getItem(TEMPLATE_KEY) || DEFAULT_TEMPLATE;
  } catch {
    return DEFAULT_TEMPLATE;
  }
};

export const saveTemplate = (template: string): void => {
  try {
    localStorage.setItem(TEMPLATE_KEY, template);
  } catch {
    /* ignore */
  }
};

export const buildMessage = (template: string, vars: { clientName?: string; link: string }): string =>
  template
    .replace(/\{name\}/g, vars.clientName?.trim() || '')
    .replace(/\{link\}/g, vars.link)
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([!,.])/g, '$1')
    .trim();

export const whatsappUrl = (phone: string | undefined, text: string): string => {
  const digits = normalizePhone(phone || '');
  const encoded = encodeURIComponent(text);
  return isValidPhone(digits)
    ? `https://wa.me/${digits}?text=${encoded}`
    : `https://api.whatsapp.com/send?text=${encoded}`;
};

export const publicLink = (slug: string): string => `${window.location.origin}/s/${slug}`;

export const formatRelativeTime = (timestamp?: number): string => {
  if (!timestamp) return 'Never';
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
};
