import React, { useState } from 'react';
import { Project, DeploymentFile } from '../../types/project';
import { extractZipFiles, uploadFilesToWorker } from '../../services/storageService';
import { updateProjectFiles } from '../../services/projectService';
import { UploadCloud, FileText, CheckCircle2, AlertCircle, FileArchive, X, ShieldAlert } from 'lucide-react';

interface UploadModalProps {
  isOpen: boolean;
  project: Project | null;
  onClose: () => void;
  onUploadSuccess: (updatedFiles: DeploymentFile[]) => void;
}

export const UploadModal: React.FC<UploadModalProps> = ({
  isOpen,
  project,
  onClose,
  onUploadSuccess,
}) => {
  const [extractedFiles, setExtractedFiles] = useState<DeploymentFile[]>([]);
  const [ignoredFiles, setIgnoredFiles] = useState<string[]>([]);
  const [hasIndexHtml, setHasIndexHtml] = useState(false);
  const [fileName, setFileName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);

  if (!isOpen || !project) return null;

  const handleFileChange = async (file: File) => {
    if (!file.name.endsWith('.zip')) {
      setError('Please upload a valid .zip archive file.');
      return;
    }

    setError('');
    setLoading(true);
    setFileName(file.name);

    try {
      const result = await extractZipFiles(file);
      setExtractedFiles(result.files);
      setHasIndexHtml(result.hasIndexHtml);
      setIgnoredFiles(result.ignoredFiles);

      if (!result.hasIndexHtml) {
        setError('Warning: ZIP file does not contain an index.html file in its root.');
      }
    } catch (err: any) {
      setError('Error parsing ZIP file: ' + (err.message || 'Corrupted file format'));
    } finally {
      setLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handlePublish = async () => {
    if (extractedFiles.length === 0) return;

    setLoading(true);
    try {
      const uploadResult = await uploadFilesToWorker(project.slug, extractedFiles);
      if (!uploadResult.success) {
        setError('Failed to upload files: ' + uploadResult.errors.join(', '));
        return;
      }
      await updateProjectFiles(project.id, extractedFiles, true);
      onUploadSuccess(extractedFiles);
      onClose();
    } catch (err: any) {
      setError('Failed to publish uploaded files: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-xl p-8 glass-panel rounded-2xl shadow-2xl border border-slate-700/60 text-slate-100">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <UploadCloud className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">Upload Website ZIP</h2>
            <p className="text-xs text-slate-400">
              Deploying to <span className="text-blue-400 font-mono">/s/{project.slug}</span>
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Dropzone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all ${
            isDragOver
              ? 'border-blue-500 bg-blue-500/10'
              : 'border-slate-700 bg-slate-900/50 hover:border-slate-600 hover:bg-slate-900/80'
          }`}
        >
          <input
            type="file"
            accept=".zip"
            id="zip-input"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFileChange(e.target.files[0])}
          />
          <label htmlFor="zip-input" className="cursor-pointer flex flex-col items-center">
            <FileArchive className="w-12 h-12 text-indigo-400 mb-3 animate-bounce" />
            <span className="text-sm font-semibold text-slate-200">
              {fileName ? fileName : 'Click to browse or drag & drop website.zip'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Supports HTML, CSS, JS, Images, Fonts (Max 10MB)
            </span>
          </label>
        </div>

        {/* Ignored Executable Security Warning */}
        {ignoredFiles.length > 0 && (
          <div className="mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Security Filter Active:</p>
              <p className="text-[11px] text-amber-300/80 mt-0.5">
                Filtered out executable/server files ({ignoredFiles.join(', ')}). Only static web assets are published.
              </p>
            </div>
          </div>
        )}

        {/* File preview tree */}
        {extractedFiles.length > 0 && (
          <div className="mt-5 space-y-3">
            <div className="flex justify-between items-center text-xs text-slate-400">
              <span>Extracted Web Files ({extractedFiles.length})</span>
              {hasIndexHtml && (
                <span className="text-emerald-400 flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> index.html detected
                </span>
              )}
            </div>

            <div className="max-h-40 overflow-y-auto p-3 bg-slate-950/80 rounded-xl border border-slate-800 space-y-1 font-mono text-xs text-slate-300">
              {extractedFiles.map((f, i) => (
                <div key={i} className="flex justify-between items-center py-1 border-b border-slate-900 last:border-none">
                  <span className="flex items-center gap-2 truncate">
                    <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                    <span className="truncate">{f.path}</span>
                  </span>
                  <span className="text-[10px] text-slate-500 shrink-0 uppercase">{f.mimeType.split('/')[1]}</span>
                </div>
              ))}
            </div>

            <button
              onClick={handlePublish}
              disabled={loading || !hasIndexHtml}
              className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold rounded-xl text-sm shadow-lg shadow-emerald-600/20 transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {loading ? 'Deploying to Hosting...' : 'Publish Extracted Website Live'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
