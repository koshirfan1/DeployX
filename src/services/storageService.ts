import JSZip from 'jszip';
import { DeploymentFile } from '../types/project';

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
    default: return 'text/plain';
  }
};

export const extractZipFiles = async (
  file: File
): Promise<{ files: DeploymentFile[]; hasIndexHtml: boolean; ignoredFiles: string[] }> => {
  const zip = new JSZip();
  const zipContent = await zip.loadAsync(file);

  const extractedFiles: DeploymentFile[] = [];
  const ignoredFiles: string[] = [];
  let hasIndexHtml = false;

  for (const relativePath of Object.keys(zipContent.files)) {
    const zipEntry = zipContent.files[relativePath];
    if (zipEntry.dir) continue;

    const fileName = relativePath.split('/').pop() || relativePath;
    if (fileName.startsWith('.') || fileName.startsWith('__MACOSX')) continue;

    if (!isAllowedFile(fileName)) {
      ignoredFiles.push(fileName);
      continue;
    }

    const cleanPath = relativePath.replace(/^[^/]+\//, '');
    const content = await zipEntry.async('string');
    const mimeType = getMimeType(fileName);

    if (cleanPath === 'index.html' || cleanPath.endsWith('/index.html')) {
      hasIndexHtml = true;
    }

    extractedFiles.push({
      path: cleanPath || fileName,
      content,
      mimeType,
      size: content.length,
    });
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
    const response = await fetch(`${WORKER_URL}/upload/${slug}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        files: files.map(f => ({
          path: f.path,
          content: f.content,
          mimeType: f.mimeType,
        })),
      }),
    });

    const result = await response.json();
    return {
      success: result.success ?? false,
      uploaded: result.uploaded ?? [],
      errors: result.errors ?? [],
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
  return `${WORKER_URL}/s/${slug}`;
};

export const downloadProjectAsZip = async (
  projectName: string,
  files: DeploymentFile[]
): Promise<void> => {
  const zip = new JSZip();

  files.forEach(f => {
    zip.file(f.path, f.content);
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