export interface DeploymentFile {
  path: string;       // e.g. "index.html" or "css/style.css"
  content: string;    // text content or base64 data
  mimeType: string;   // e.g. "text/html"
  size?: number;
  encoding?: 'utf8' | 'base64'; // base64 for binary files (images, fonts)
}

export interface Project {
  id: string;
  name: string;
  slug: string;
  clientName?: string;
  ownerId: string;
  isPublished: boolean;
  fileCount: number;
  r2Path: string;       // e.g. "my-project-slug" (files stored at {slug}/{filename} in R2)
  viewsCount: number;
  lastVisitedAt?: number;
  createdAt: number;
  updatedAt: number;
  files?: DeploymentFile[]; // Optional in-memory cache for Monaco Editor
}

export interface CreateProjectInput {
  name: string;
  slug: string;
  clientName?: string;
  ownerId: string;
}
