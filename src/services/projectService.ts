import {
  db,
  isFirebaseConfigured
} from '../lib/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  increment
} from 'firebase/firestore';
import { Project, CreateProjectInput, DeploymentFile, OutreachStatus } from '../types/project';

// Local storage fallback key for Demo Mode
const LOCAL_STORAGE_KEY = 'deployx_demo_projects';

const getLocalProjects = (): Project[] => {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

const saveLocalProjects = (projects: Project[]) => {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(projects));
  } catch (err) {
    console.error('Failed to save to localStorage:', err);
  }
};

export const checkSlugAvailability = async (slug: string): Promise<boolean> => {
  if (!slug || slug.trim() === '') return false;
  const cleanSlug = slug.toLowerCase().trim();

  if (!isFirebaseConfigured || !db) {
    const local = getLocalProjects();
    return !local.some(p => p.slug === cleanSlug);
  }

  try {
    const slugRef = doc(db, 'slugs', cleanSlug);
    const snap = await getDoc(slugRef);
    return !snap.exists();
  } catch (err) {
    console.error('Error checking slug availability:', err);
    return true;
  }
};

export const createProject = async (input: CreateProjectInput): Promise<Project> => {
  const cleanSlug = input.slug.toLowerCase().trim();
  const projectId = 'proj_' + Math.random().toString(36).substring(2, 11);
  const now = Date.now();

  const newProject: Project = {
    id: projectId,
    name: input.name,
    slug: cleanSlug,
    clientName: input.clientName || '',
    outreachStatus: 'draft',
    ownerId: input.ownerId,
    isPublished: true,
    fileCount: 1,
    r2Path: cleanSlug,
    viewsCount: 0,
    createdAt: now,
    updatedAt: now,
    files: [
      {
        path: 'index.html',
        mimeType: 'text/html',
        content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${input.name}</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-white min-h-screen p-8 flex flex-col items-center justify-center">
  <div class="text-center space-y-4">
    <h1 class="text-4xl font-extrabold text-blue-400">${input.name}</h1>
    <p class="text-slate-400">Live Client Demo preview hosted on DeployX</p>
  </div>
</body>
</html>`,
      },
    ],
  };

  if (!isFirebaseConfigured || !db) {
    const local = getLocalProjects();
    local.unshift(newProject);
    saveLocalProjects(local);
    return newProject;
  }

  // Create atomic slug lock & Project metadata in Firestore (WITHOUT bulky file strings)
  const slugRef = doc(db, 'slugs', cleanSlug);
  await setDoc(slugRef, {
    projectId,
    ownerId: input.ownerId,
    createdAt: now,
  });

  const projectRef = doc(db, 'projects', projectId);
  // Store metadata only in Firestore
  const { files, ...firestoreMetaData } = newProject;
  await setDoc(projectRef, firestoreMetaData);

  return newProject;
};

export const getUserProjects = async (userId: string): Promise<Project[]> => {
  if (!isFirebaseConfigured || !db) {
    const local = getLocalProjects();
    return local.filter(p => p.ownerId === userId);
  }

  try {
    const projectsRef = collection(db, 'projects');
    const q = query(projectsRef, where('ownerId', '==', userId), orderBy('updatedAt', 'desc'));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => doc.data() as Project);
  } catch (err) {
    console.error('Error fetching user projects:', err);
    return [];
  }
};

export const getProjectBySlug = async (slug: string): Promise<Project | null> => {
  const cleanSlug = slug.toLowerCase().trim();

  if (!isFirebaseConfigured || !db) {
    const local = getLocalProjects();
    return local.find(p => p.slug === cleanSlug) || null;
  }

  try {
    // slugs/{slug} -> projectId -> projects/{projectId} (single-doc reads, public-safe)
    const slugSnap = await getDoc(doc(db, 'slugs', cleanSlug));
    if (!slugSnap.exists()) return null;
    const projectSnap = await getDoc(doc(db, 'projects', slugSnap.data().projectId));
    if (!projectSnap.exists()) return null;
    return projectSnap.data() as Project;
  } catch (err) {
    console.error('Error fetching project by slug:', err);
    return null;
  }
};

export const updateProjectFiles = async (
  projectId: string,
  files: DeploymentFile[],
  isPublished: boolean = true
): Promise<void> => {
  const now = Date.now();

  if (!isFirebaseConfigured || !db) {
    const local = getLocalProjects();
    const idx = local.findIndex(p => p.id === projectId);
    if (idx !== -1) {
      local[idx].files = files;
      local[idx].fileCount = files.length;
      local[idx].isPublished = isPublished;
      local[idx].updatedAt = now;
      saveLocalProjects(local);
    }
    return;
  }

  const projectRef = doc(db, 'projects', projectId);
  // Update lean metadata in Firestore
  await updateDoc(projectRef, {
    fileCount: files.length,
    isPublished,
    updatedAt: now,
  });
};

export type OutreachPatch = Partial<Pick<Project, 'clientPhone' | 'outreachStatus' | 'sentAt'>>;

/** Update pipeline fields (status / phone / sentAt) without touching updatedAt. */
export const updateProjectOutreach = async (projectId: string, patch: OutreachPatch): Promise<void> => {
  const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  if (Object.keys(clean).length === 0) return;

  if (!isFirebaseConfigured || !db) {
    const local = getLocalProjects();
    const idx = local.findIndex(p => p.id === projectId);
    if (idx !== -1) {
      local[idx] = { ...local[idx], ...clean };
      saveLocalProjects(local);
    }
    return;
  }

  await updateDoc(doc(db, 'projects', projectId), clean);
};

/** Change status; stamps sentAt when a demo is marked as sent. */
export const setProjectStatus = async (project: Project, status: OutreachStatus): Promise<Project> => {
  const patch: OutreachPatch = { outreachStatus: status };
  if (status === 'sent' && project.outreachStatus !== 'sent') patch.sentAt = Date.now();
  await updateProjectOutreach(project.id, patch);
  return { ...project, ...patch };
};

export const incrementProjectViews = async (slug: string): Promise<void> => {
  if (!slug) return;
  const cleanSlug = slug.toLowerCase().trim();
  const now = Date.now();

  if (!isFirebaseConfigured || !db) {
    const local = getLocalProjects();
    const proj = local.find(p => p.slug === cleanSlug);
    if (proj) {
      proj.viewsCount = (proj.viewsCount || 0) + 1;
      proj.lastVisitedAt = now;
      saveLocalProjects(local);
    }
    return;
  }

  try {
    const proj = await getProjectBySlug(cleanSlug);
    if (proj) {
      const projectRef = doc(db, 'projects', proj.id);
      await updateDoc(projectRef, {
        viewsCount: increment(1),
        lastVisitedAt: now,
      });
    }
  } catch (err) {
    console.error('Error incrementing project views:', err);
  }
};

export const deleteProject = async (projectId: string): Promise<void> => {
  if (!isFirebaseConfigured || !db) {
    const local = getLocalProjects();
    const updated = local.filter(p => p.id !== projectId);
    saveLocalProjects(updated);
    return;
  }

  const projectRef = doc(db, 'projects', projectId);
  const snap = await getDoc(projectRef);
  if (snap.exists()) {
    const data = snap.data() as Project;
    await deleteDoc(projectRef);
    if (data.slug) {
      const slugRef = doc(db, 'slugs', data.slug);
      await deleteDoc(slugRef);
    }
  }
};
