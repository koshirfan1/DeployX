const functions = require("firebase-functions");
const admin = require("firebase-admin");
const path = require("path");

if (!admin.apps.length) {
  admin.initializeApp();
}

const getMimeType = (filePath) => {
  const ext = filePath.split('.').pop().toLowerCase();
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
    case 'ico': return 'image/x-icon';
    case 'woff': return 'font/woff';
    case 'woff2': return 'font/woff2';
    default: return 'text/plain';
  }
};

exports.siteProxy = functions.https.onRequest(async (req, res) => {
  try {
    // Extract slug and file path
    const rawPath = req.path.replace(/^\/s\//, '').replace(/^\/p\//, '');
    const parts = rawPath.split('/').filter(Boolean);

    if (parts.length === 0) {
      return res.status(404).send('404 - Invalid Site Request');
    }

    const slug = parts[0];
    let fileSubPath = parts.slice(1).join('/');

    if (!fileSubPath) {
      fileSubPath = 'index.html';
    }

    // Path sanitization to prevent directory traversal attacks (../)
    const sanitizedSubPath = path.normalize(fileSubPath).replace(/^(\.\.[\/\\])+/, '');

    const bucket = admin.storage().bucket();
    const storageFile = bucket.file(`published/${slug}/${sanitizedSubPath}`);

    const [exists] = await storageFile.exists();

    // Increment analytics view count atomically on main index hit
    if (sanitizedSubPath === 'index.html' || sanitizedSubPath === '') {
      try {
        const db = admin.firestore();
        const snapshot = await db.collection('projects').where('slug', '==', slug).get();
        if (!snapshot.empty) {
          const docRef = snapshot.docs[0].ref;
          await docRef.update({
            viewsCount: admin.firestore.FieldValue.increment(1),
            lastVisitedAt: Date.now()
          });
        }
      } catch (err) {
        console.error('Error incrementing view count:', err);
      }
    }

    if (!exists) {
      // Fallback to index.html for SPA routing if requested subfile not found
      const fallbackFile = bucket.file(`published/${slug}/index.html`);
      const [fallbackExists] = await fallbackFile.exists();
      if (fallbackExists) {
        res.setHeader('Content-Type', 'text/html');
        res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline' 'unsafe-eval' https: data: blob:; object-src 'none';");
        return fallbackFile.createReadStream().pipe(res);
      }
      return res.status(404).send(`404 - File "${sanitizedSubPath}" not found for demo site "${slug}"`);
    }

    const mimeType = getMimeType(sanitizedSubPath);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline' 'unsafe-eval' https: data: blob:; object-src 'none';");

    storageFile.createReadStream().pipe(res);
  } catch (err) {
    console.error('Error proxying site request:', err);
    res.status(500).send('Internal Server Error serving demo site');
  }
});
