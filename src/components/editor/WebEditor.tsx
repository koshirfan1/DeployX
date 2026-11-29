import React, { useState, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import { Project, DeploymentFile } from '../../types/project';
import { updateProjectFiles } from '../../services/projectService';
import { uploadFilesToWorker, fetchProjectFilesFromWorker } from '../../services/storageService';
import {
  ArrowLeft,
  Save,
  Globe,
  Smartphone,
  Tablet,
  Monitor,
  FileCode,
  Plus,
  Trash2,
  CheckCircle,
  RefreshCw,
  ExternalLink
} from 'lucide-react';

interface WebEditorProps {
  project: Project;
  onBack: () => void;
  onOpenLive: (project: Project) => void;
}

export const WebEditor: React.FC<WebEditorProps> = ({ project, onBack, onOpenLive }) => {
  const [files, setFiles] = useState<DeploymentFile[]>(() => {
    if (project.files && project.files.length > 0) {
      return project.files;
    }
    return [
      {
        path: 'index.html',
        mimeType: 'text/html',
        content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${project.name}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="stylesheet" href="style.css">
</head>
<body class="bg-slate-950 text-white min-h-screen p-8 flex flex-col items-center justify-center">
  <h1 class="text-3xl font-extrabold text-blue-400 mb-2">${project.name}</h1>
  <p class="text-slate-400">Live Client Demo Preview</p>
  <script src="script.js"></script>
</body>
</html>`,
      },
      {
        path: 'style.css',
        mimeType: 'text/css',
        content: '/* Custom Styles */\nbody { font-family: system-ui; }',
      },
      {
        path: 'script.js',
        mimeType: 'text/javascript',
        content: '// Custom JavaScript\nconsole.log("Loaded DeployX live site");',
      },
    ];
  });

  const [loadingFiles, setLoadingFiles] = useState(false);
  const [activeFilePath, setActiveFilePath] = useState<string>('index.html');
  const [viewportMode, setViewportMode] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [showAddFile, setShowAddFile] = useState(false);
  const [iframeSrcDoc, setIframeSrcDoc] = useState('');

  // Fetch files from Storage on mount if available
  useEffect(() => {
    const loadStorageFiles = async () => {
      if (project.slug) {
        setLoadingFiles(true);
        const storageFiles = await fetchProjectFilesFromWorker(project.slug);
        if (storageFiles.length > 0) {
          setFiles(storageFiles);
          if (!storageFiles.some(f => f.path === activeFilePath)) {
            setActiveFilePath(storageFiles[0].path);
          }
        }
        setLoadingFiles(false);
      }
    };
    loadStorageFiles();
  }, [project.slug]);

  const activeFile = files.find(f => f.path === activeFilePath) || files[0];

  // Helper to construct self-contained HTML for live iframe preview
  useEffect(() => {
    const indexHtmlFile = files.find(f => f.path === 'index.html' || f.path.endsWith('.html')) || files[0];
    let htmlContent = indexHtmlFile?.content || '<html><body>No index.html found</body></html>';

    // Inject CSS files inline into iframe preview
    const cssFiles = files.filter(f => f.path.endsWith('.css'));
    cssFiles.forEach(css => {
      const styleTag = `<style>${css.content}</style>`;
      if (htmlContent.includes('</head>')) {
        htmlContent = htmlContent.replace('</head>', `${styleTag}</head>`);
      } else {
        htmlContent = styleTag + htmlContent;
      }
    });

    // Inject JS files inline into iframe preview
    const jsFiles = files.filter(f => f.path.endsWith('.js'));
    jsFiles.forEach(js => {
      const scriptTag = `<script>${js.content}</script>`;
      if (htmlContent.includes('</body>')) {
        htmlContent = htmlContent.replace('</body>', `${scriptTag}</body>`);
      } else {
        htmlContent = htmlContent + scriptTag;
      }
    });

    setIframeSrcDoc(htmlContent);
  }, [files]);

  const handleEditorChange = (value: string | undefined) => {
    if (value === undefined) return;
    setFiles(prev =>
      prev.map(f => (f.path === activeFilePath ? { ...f, content: value } : f))
    );
  };

  const handleSaveAndRepublish = async () => {
    setSaving(true);
    try {
      const uploadResult = await uploadFilesToWorker(project.slug, files);
      if (!uploadResult.success) {
        alert('Save failed: ' + uploadResult.errors.join(', '));
        return;
      }
      await updateProjectFiles(project.id, files, true);
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 2500);
    } catch (err) {
      console.error(err);
      alert('Save failed: ' + err);
    } finally {
      setSaving(false);
    }
  };

  const handleAddFile = () => {
    if (!newFileName) return;
    const cleanPath = newFileName.trim();
    if (files.some(f => f.path === cleanPath)) {
      alert('File with this name already exists.');
      return;
    }
    const ext = cleanPath.split('.').pop()?.toLowerCase() || '';
    let mimeType = 'text/plain';
    if (ext === 'html') mimeType = 'text/html';
    else if (ext === 'css') mimeType = 'text/css';
    else if (ext === 'js') mimeType = 'text/javascript';

    const newFile: DeploymentFile = {
      path: cleanPath,
      content: '',
      mimeType,
    };
    setFiles([...files, newFile]);
    setActiveFilePath(cleanPath);
    setNewFileName('');
    setShowAddFile(false);
  };

  const handleDeleteFile = (path: string) => {
    if (files.length <= 1) {
      alert('Project must have at least one file.');
      return;
    }
    if (confirm(`Delete "${path}"?`)) {
      const remaining = files.filter(f => f.path !== path);
      setFiles(remaining);
      if (activeFilePath === path) {
        setActiveFilePath(remaining[0].path);
      }
    }
  };

  const getLanguage = (path: string) => {
    const ext = path.split('.').pop()?.toLowerCase();
    if (ext === 'html') return 'html';
    if (ext === 'css') return 'css';
    if (ext === 'js') return 'javascript';
    if (ext === 'json') return 'json';
    return 'plaintext';
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#090d16] text-slate-100 overflow-hidden">
      {/* Editor Top Bar */}
      <header className="h-14 border-b border-slate-800 bg-slate-950 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-900 transition flex items-center gap-1.5 text-xs font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dashboard</span>
          </button>

          <div className="h-4 w-px bg-slate-800" />

          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-white">{project.name}</h2>
            <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 text-[10px] font-mono">
              /s/{project.slug}
            </span>
          </div>
        </div>

        {/* Viewport controls & Publish Button */}
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center bg-slate-900 p-1 rounded-lg border border-slate-800">
            <button
              onClick={() => setViewportMode('desktop')}
              className={`p-1.5 rounded text-xs transition ${viewportMode === 'desktop' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
              title="Desktop View"
            >
              <Monitor className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewportMode('tablet')}
              className={`p-1.5 rounded text-xs transition ${viewportMode === 'tablet' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
              title="Tablet View (768px)"
            >
              <Tablet className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewportMode('mobile')}
              className={`p-1.5 rounded text-xs transition ${viewportMode === 'mobile' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}
              title="Mobile View (375px)"
            >
              <Smartphone className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={() => onOpenLive(project)}
            className="p-2 text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs font-medium transition flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Open Fullscreen</span>
          </button>

          <button
            onClick={handleSaveAndRepublish}
            disabled={saving}
            className={`px-4 py-2 text-xs font-semibold rounded-xl text-white shadow-lg transition flex items-center gap-1.5 ${
              savedSuccess
                ? 'bg-emerald-600 hover:bg-emerald-500'
                : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 shadow-blue-600/30'
            }`}
          >
            {savedSuccess ? (
              <>
                <CheckCircle className="w-4 h-4" />
                <span>Republished!</span>
              </>
            ) : (
              <>
                {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{saving ? 'Publishing...' : 'Save & Republish'}</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Workspace: Split Code / Preview */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Pane: Code Editor */}
        <div className="w-1/2 flex flex-col border-r border-slate-800 bg-[#0d1322]">
          {/* File Tabs */}
          <div className="flex items-center justify-between bg-slate-950 border-b border-slate-800 px-2 overflow-x-auto">
            <div className="flex items-center space-x-1">
              {files.map((file) => (
                <div
                  key={file.path}
                  onClick={() => setActiveFilePath(file.path)}
                  className={`group flex items-center gap-2 px-3 py-2 text-xs font-mono cursor-pointer border-t-2 transition ${
                    activeFilePath === file.path
                      ? 'bg-[#0d1322] text-blue-400 border-blue-500 font-semibold'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  <FileCode className="w-3.5 h-3.5" />
                  <span>{file.path}</span>
                  {files.length > 1 && (
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteFile(file.path); }}
                      className="opacity-0 group-hover:opacity-100 hover:text-red-400 p-0.5 rounded transition"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Add File button */}
            <div className="relative">
              <button
                onClick={() => setShowAddFile(!showAddFile)}
                className="p-1.5 text-slate-400 hover:text-white rounded hover:bg-slate-900 transition"
                title="Add New File"
              >
                <Plus className="w-4 h-4" />
              </button>

              {showAddFile && (
                <div className="absolute right-0 top-8 z-30 p-3 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl w-56 space-y-2">
                  <span className="text-[11px] font-semibold text-slate-300">Create New File</span>
                  <input
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="e.g. style.css"
                    className="w-full px-2.5 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-white focus:outline-none focus:border-blue-500 font-mono"
                  />
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      onClick={() => setShowAddFile(false)}
                      className="px-2 py-1 text-[10px] text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleAddFile}
                      className="px-3 py-1 text-[10px] bg-blue-600 hover:bg-blue-500 text-white rounded font-semibold"
                    >
                      Add File
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Monaco Editor Container */}
          <div className="flex-1 relative">
            {loadingFiles ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                <RefreshCw className="w-4 h-4 animate-spin mr-2 text-blue-500" />
                Loading files from hosting...
              </div>
            ) : activeFile.encoding === 'base64' ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-6">
                Binary file ({activeFile.path}) - it cannot be edited here. Re-upload a ZIP to replace it.
              </div>
            ) : (
              <Editor
                height="100%"
                path={activeFile.path}
                defaultLanguage={getLanguage(activeFile.path)}
                language={getLanguage(activeFile.path)}
                theme="vs-dark"
                value={activeFile.content}
                onChange={handleEditorChange}
                options={{
                  fontSize: 13,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  smoothScrolling: true,
                  padding: { top: 12 },
                  fontFamily: 'Fira Code, Consolas, Monaco, monospace',
                  wordWrap: 'on',
                }}
              />
            )}
          </div>
        </div>

        {/* Right Pane: Live Iframe Preview */}
        <div className="w-1/2 bg-slate-950 flex flex-col items-center justify-center p-4 relative">
          <div className="w-full flex items-center justify-between pb-2 mb-2 border-b border-slate-900 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>Real-time Live Preview</span>
            </span>
            <span className="font-mono text-[11px] text-slate-500 uppercase">
              Mode: {viewportMode}
            </span>
          </div>

          <div
            className={`transition-all duration-300 bg-white rounded-xl shadow-2xl overflow-hidden border border-slate-800 h-full flex flex-col ${
              viewportMode === 'mobile'
                ? 'w-[375px] my-auto h-[667px]'
                : viewportMode === 'tablet'
                ? 'w-[768px] my-auto h-[90%]'
                : 'w-full h-full'
            }`}
          >
            <iframe
              title="Live Site Preview"
              srcDoc={iframeSrcDoc}
              className="w-full h-full border-none bg-white"
              sandbox="allow-scripts allow-modals allow-forms"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
