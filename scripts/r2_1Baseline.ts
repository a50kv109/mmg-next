import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const R2_1_SOURCE_COMMIT = '40499de4934811c47b5932f0359c73accb1dc2ad';
export const CLASSIC_REPO_URL = 'https://github.com/a50kv109/mobius-geometry-stand.git';

export const CACHE_DIR = path.resolve(process.cwd(), '.cache/classic-r2.1');

let isRepoInitialized = false;

function normalizeUrl(url: string): string {
  return url.trim().toLowerCase().replace(/\.git$/, '').replace(/\/$/, '');
}

export function ensureClassicRepo(): void {
  if (isRepoInitialized) {
    return;
  }

  const gitDir = path.join(CACHE_DIR, '.git');
  let needsClone = false;

  if (!fs.existsSync(CACHE_DIR) || !fs.existsSync(gitDir)) {
    needsClone = true;
  } else {
    // Check if valid git repo and remote URL matches
    try {
      const remoteUrl = execFileSync('git', ['-C', CACHE_DIR, 'remote', 'get-url', 'origin'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      if (normalizeUrl(remoteUrl) !== normalizeUrl(CLASSIC_REPO_URL)) {
        needsClone = true;
      }
    } catch {
      needsClone = true;
    }
  }

  if (needsClone) {
    if (fs.existsSync(CACHE_DIR)) {
      fs.rmSync(CACHE_DIR, { recursive: true, force: true });
    }
    // Do NOT pre-create CACHE_DIR with mkdirSync before git clone; let git create it.
    try {
      execFileSync('git', ['clone', '--filter=blob:none', CLASSIC_REPO_URL, CACHE_DIR], {
        stdio: 'inherit',
      });
    } catch {
      execFileSync('git', ['clone', CLASSIC_REPO_URL, CACHE_DIR], {
        stdio: 'inherit',
      });
    }
  }

  // Verify remote URL again after clone
  try {
    const remoteUrl = execFileSync('git', ['-C', CACHE_DIR, 'remote', 'get-url', 'origin'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    if (normalizeUrl(remoteUrl) !== normalizeUrl(CLASSIC_REPO_URL)) {
      throw new Error(`Classic repo remote mismatch: expected ${CLASSIC_REPO_URL}, got ${remoteUrl}`);
    }
  } catch (err) {
    throw new Error(`Failed to verify Classic repo remote URL at ${CACHE_DIR}: ${String(err)}`);
  }

  // Verify and fetch pinned commit if absent
  let commitPresent = false;
  try {
    execFileSync('git', ['-C', CACHE_DIR, 'cat-file', '-e', `${R2_1_SOURCE_COMMIT}^{commit}`], {
      stdio: 'ignore',
    });
    commitPresent = true;
  } catch {
    commitPresent = false;
  }

  if (!commitPresent) {
    try {
      execFileSync('git', ['-C', CACHE_DIR, 'fetch', 'origin', R2_1_SOURCE_COMMIT], {
        stdio: 'inherit',
      });
      execFileSync('git', ['-C', CACHE_DIR, 'cat-file', '-e', `${R2_1_SOURCE_COMMIT}^{commit}`], {
        stdio: 'ignore',
      });
    } catch (err) {
      // Fallback to full fetch if shallow fetch failed to find the commit
      execFileSync('git', ['-C', CACHE_DIR, 'fetch', 'origin', '--unshallow'], {
        stdio: 'inherit',
      });
      execFileSync('git', ['-C', CACHE_DIR, 'fetch', 'origin'], {
        stdio: 'inherit',
      });
    }
  }

  // Final check for commit presence
  try {
    execFileSync('git', ['-C', CACHE_DIR, 'cat-file', '-e', `${R2_1_SOURCE_COMMIT}^{commit}`], {
      stdio: 'ignore',
    });
  } catch (err) {
    throw new Error(`Pinned Classic commit ${R2_1_SOURCE_COMMIT} not found in repository at ${CACHE_DIR}`);
  }

  isRepoInitialized = true;
}

export function readHistoricalR2_1File(filePath: string): Buffer {
  ensureClassicRepo();
  return execFileSync(
    'git',
    ['-C', CACHE_DIR, 'show', `${R2_1_SOURCE_COMMIT}:${filePath}`],
    {
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 10 * 1024 * 1024,
    }
  );
}
