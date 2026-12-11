import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const COMPANION_ROOT = path.resolve(process.cwd(), 'companion');

function addDirectoryToZip(zip: JSZip, dirPath: string, zipFolder: JSZip, serverUrl: string) {
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.resolve(dirPath, entry.name);
    if (!fullPath.startsWith(COMPANION_ROOT + path.sep)) continue;

    if (entry.isDirectory()) {
      const sub = zipFolder.folder(entry.name);
      if (sub) addDirectoryToZip(zip, fullPath, sub, serverUrl);
    } else if (entry.isFile()) {
      let content = fs.readFileSync(fullPath, 'utf-8');
      if (entry.name === 'build.gradle.kts' && content.includes('https://localhost:3000')) {
        content = content.replace('https://localhost:3000', serverUrl);
      }
      zipFolder.file(entry.name, content);
    }
  }
}

export async function buildCompanionZip(
  target: 'windows' | 'android',
  serverUrl: string
): Promise<Buffer> {
  const targetDir = path.resolve(COMPANION_ROOT, target);
  if (!targetDir.startsWith(COMPANION_ROOT + path.sep) || !fs.existsSync(targetDir)) {
    throw new Error(`Companion bundle '${target}' not found.`);
  }

  const zip = new JSZip();
  const rootFolder = zip.folder(`aaiyra-${target}`);
  if (!rootFolder) {
    throw new Error('Failed to initialize ZIP archive.');
  }
  addDirectoryToZip(zip, targetDir, rootFolder, serverUrl.replace(/\/$/, ''));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
