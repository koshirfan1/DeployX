import JSZip from 'jszip';
import { DeploymentFile } from '../types/project';
import { auth, isFirebaseConfigured } from '../lib/firebase';

const WORKER_URL = import.meta.env.VITE_WORKER_URL || '';

const FORBIDDEN_EXTENSIONS = [
  '.php', '.exe', '.sh', '.bat', '.cmd', '.py', '.pl', '.cgi',
  '.env', '.config', '.htaccess', '.rb', '.jar'
];

export const isAllowedFile = (filename: string): boolean => {
  const lower = filename.toLowerCase();
  return !FORBIDDEN_EXTENSIONS.some(ext => lower.endsWith(ext));
};

export const getMimeType = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'html': case 'htm': return 'text/html';
    case 'css': return 'text/css';
    case 'js': return 'text/javascript';
    case 'json': return 'application/json';
    case 'svg': return 'image/svg+xml';
    case 'png': return 'image/png';
    case 'jpg': case 'jpeg': return 'image/jpeg';
    case 'gif': return 'image/gif';
    case 'webp': return 'image/webp';
    case 'woff': return 'font/woff';
    case 'woff2': return 'font/woff2';
    case 'ttf': return 'font/ttf';
    case 'otf': return 'font/otf';
    case 'ico': return 'image/x-icon';
    case 'md': case 'txt': return 'text/plain';
    default: return 'application/octet-stream';
  }
};

const TEXT_EXTENSIONS = ['html', 'htm', 'css', 'js', 'mjs', 'json', 'svg', 'txt', 'md', 'xml', 'csv', 'map', 'webmanifest'];

export const isTextFile = (filename: string): boolean => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return TEXT_EXTENSIONS.includes(ext);
};

export const extractZipFiles = async (
  file: File
): Promise<{ files: DeploymentFile[]; hasIndexHtml: boolean; ignoredFiles: string[] }> => {
  const zip = new JSZip();
  const zipContent = await zip.loadAsync(file);

  const ignoredFiles: string[] = [];

  // Keep real files only (skip folders, hidden files and macOS junk)
  const entries = Object.keys(zipContent.files).filter((relativePath) => {
    const entry = zipContent.files[relativePath];
    if (entry.dir) return false;
    const segments = relativePath.split('/');
    if (segments[0] === '__MACOSX') return false;
    if (segments.some((seg) => seg.startsWith('.'))) return false;
    return true;
  });

  // If the whole zip is wrapped in one top-level folder, strip just that folder.
  // (Previously the first path segment was always stripped, which broke "css/style.css".)
  const firstSegments = new Set(entries.map((e) => e.split('/')[0]));
  const stripRoot =
    firstSegments.size === 1 && entries.every((e) => e.includes('/'));

  const extractedFiles: DeploymentFile[] = [];
  let hasIndexHtml = false;

  for (const relativePath of entries) {
    const zipEntry = zipContent.files[relativePath];
    const fileName = relativePath.split('/').pop() || relativePath;

    if (!isAllowedFile(fileName)) {
      ignoredFiles.push(fileName);
      continue;
    }

    const cleanPath = stripRoot ? relativePath.split('/').slice(1).join('/') : relativePath;
    if (!cleanPath) continue;

    const mimeType = getMimeType(fileName);
    let content: string;
    let encoding: 'utf8' | 'base64';
    let size: number;

    if (isTextFile(fileName)) {
      content = await zipEntry.async('string');
      encoding = 'utf8';
      size = new Blob([content]).size;
    } else {
      // Binary (images, fonts...): keep as base64 so bytes are not corrupted
      content = await zipEntry.async('base64');
      encoding = 'base64';
      size = Math.floor((content.length * 3) / 4);
    }

    if (cleanPath === 'index.html') {
      hasIndexHtml = true;
    }

    extractedFiles.push({ path: cleanPath, content, mimeType, size, encoding });
  }

  return { files: extractedFiles, hasIndexHtml, ignoredFiles };
};

export const uploadFilesToWorker = async (
  slug: string,
  files: DeploymentFile[]
): Promise<{ success: boolean; uploaded: string[]; errors: string[] }> => {
  if (!WORKER_URL) {
    return {
      success: true,
      uploaded: files.map(f => `demo-r2-url/${slug}/${f.path}`),
      errors: [],
    };
  }

  try {
    // The Worker only accepts uploads from the logged-in site owner (Firebase ID token)
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (isFirebaseConfigured) {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        return {
          success: false,
          uploaded: [],
          errors: ['Please log in with your real account (not demo mode) to publish.'],
        };
      }
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${WORKER_URL}/upload/${slug}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        files: files.map(f => ({
          path: f.path,
          content: f.content,
          mimeType: f.mimeType,
          encoding: f.encoding || 'utf8',
        })),
      }),
    });

    const result = await response.json().catch(() => ({} as any));
    const errors: string[] = result.errors ?? [];
    if (!response.ok && result.error) errors.push(result.error);
    return {
      success: response.ok && (result.success ?? false),
      uploaded: result.uploaded ?? [],
      errors,
    };
  } catch (err: any) {
    console.error('Error uploading files to Worker:', err);
    return {
      success: false,
      uploaded: [],
      errors: [err.message || 'Unknown upload error'],
    };
  }
};

export const fetchProjectFilesFromWorker = async (
  slug: string
): Promise<DeploymentFile[]> => {
  if (!WORKER_URL) {
    return [];
  }

  try {
    const response = await fetch(`${WORKER_URL}/s/${slug}/index.html`);
    if (!response.ok) {
      return [];
    }

    const content = await response.text();
    return [
      {
        path: 'index.html',
        content,
        mimeType: 'text/html',
        size: content.length,
      },
    ];
  } catch (err) {
    console.error('Error fetching project files from Worker:', err);
    return [];
  }
};

export const getPublicUrl = (slug: string): string => {
  if (!WORKER_URL) {
    return `${window.location.origin}/s/${slug}`;
  }
  // Trailing slash so relative asset paths (css/js/images) resolve inside /s/{slug}/
  return `${WORKER_URL}/s/${slug}/`;
};

export const downloadProjectAsZip = async (
  projectName: string,
  files: DeploymentFile[]
): Promise<void> => {
  const zip = new JSZip();

  files.forEach(f => {
    if (f.encoding === 'base64') {
      zip.file(f.path, f.content, { base64: true });
    } else {
      zip.file(f.path, f.content);
    }
  });

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectName.toLowerCase().replace(/\s+/g, '-')}-demo.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};