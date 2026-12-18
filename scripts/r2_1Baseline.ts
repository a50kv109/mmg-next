import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const R2_1_SOURCE_COMMIT = '40499de4934811c47b5932f0359c73accb1dc2ad';
export const CLASSIC_REPO_URL = 'https://github.com/a50kv109/mobius-geometry-stand.git';

const CACHE_DIR = path.resolve(process.cwd(), '.cache/classic-r2.1');

function ensureClassicRepo(): void {
  const gitDir = path.join(CACHE_DIR, '.git');
  if (!fs.existsSync(gitDir)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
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
  try {
    execFileSync('git', ['-C', CACHE_DIR, 'cat-file', '-e', `${R2_1_SOURCE_COMMIT}^{commit}`], {
      stdio: 'ignore',
    });
  } catch {
    execFileSync('git', ['-C', CACHE_DIR, 'fetch', 'origin', R2_1_SOURCE_COMMIT], {
      stdio: 'inherit',
    });
  }
}

export function readHistoricalR2_1File(filePath: string): Buffer {
  ensureClassicRepo();
  return execFileSync(
    'git',
    ['-C', CACHE_DIR, 'show', `${R2_1_SOURCE_COMMIT}:${filePath}`],
    {
      stdio: ['ignore', 'pipe', 'inherit'],
      maxBuffer: 10 * 1024 * 1024,
    }
  );
}
