import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkImportBoundaries } from './checkImportBoundaries.js';

function createTempRepo(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mmg-next-boundary-test-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return dir;
}

test('real mmg-next repository passes import boundary check with 0 violations', () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const report = checkImportBoundaries(repoRoot);
  assert.equal(report.ok, true, JSON.stringify(report.violations, null, 2));
  assert.equal(report.cycles.length, 0);
  assert.ok(report.filesScanned >= 3);
});

test('detects forbidden @mmg-next/evidence import inside numerics/primitives (AUD-11)', () => {
  const dir = createTempRepo({
    'packages/numerics/src/primitives/bad.ts': `import { combineEvidence } from '@mmg-next/evidence';\nexport const x = combineEvidence;\n`,
  });
  try {
    const report = checkImportBoundaries(dir);
    assert.equal(report.ok, false);
    assert.ok(report.violations.some((v) => v.layer === 'numerics/primitives' && v.specifier === '@mmg-next/evidence'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('detects forbidden relative import from numerics/primitives to numerics/solvers', () => {
  const dir = createTempRepo({
    'packages/numerics/src/primitives/bad.ts': `import { adapt } from '../solvers/intervalAdapter.js';\nexport const y = adapt;\n`,
  });
  try {
    const report = checkImportBoundaries(dir);
    assert.equal(report.ok, false);
    assert.ok(report.violations.some((v) => v.rule === 'LAYER_BOUNDARY_VIOLATION'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('detects forbidden contracts -> evidence reverse dependency and cycle', () => {
  const dir = createTempRepo({
    'packages/contracts/src/bad.ts': `import { x } from '@mmg-next/evidence';\nexport const a = x;\n`,
    'packages/evidence/src/ok.ts': `import { a } from '@mmg-next/contracts';\nexport const x = a;\n`,
  });
  try {
    const report = checkImportBoundaries(dir);
    assert.equal(report.ok, false);
    assert.ok(report.violations.some((v) => v.rule === 'DISALLOWED_PACKAGE_IMPORT'));
    assert.ok(report.violations.some((v) => v.rule === 'DEPENDENCY_CYCLE'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('detects forbidden UI/Three.js and MMG Classic repo-escape imports', () => {
  const dir = createTempRepo({
    'packages/evidence/src/uiLeak.ts': `import * as THREE from 'three';\nexport const t = THREE;\n`,
    'packages/contracts/src/classicLeak.ts': `import { evaluateMobiusPosition } from '../../../../src/math/mobius.js';\nexport const m = evaluateMobiusPosition;\n`,
  });
  try {
    const report = checkImportBoundaries(dir);
    assert.equal(report.ok, false);
    assert.ok(report.violations.some((v) => v.rule === 'FORBIDDEN_DEPENDENCY' && v.specifier === 'three'));
    assert.ok(report.violations.some((v) => v.rule === 'NO_REPO_ESCAPE'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ignores commented-out import strings (AST-based parsing)', () => {
  const dir = createTempRepo({
    'packages/numerics/src/primitives/clean.ts': `// import { bad } from '@mmg-next/evidence';\nexport const msg = "import 'three'";\n`,
  });
  try {
    const report = checkImportBoundaries(dir);
    assert.equal(report.ok, true);
    assert.equal(report.importsChecked, 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('enforces @mmg-next/topology isolation from UI, numerics, and reverse contracts/evidence imports', () => {
  const dir = createTempRepo({
    'packages/contracts/src/badTopo.ts': `import { analyzeCellComplex2D } from '@mmg-next/topology';\nexport const x = analyzeCellComplex2D;\n`,
    'packages/topology/src/badNum.ts': `import { intervalAdd } from '@mmg-next/numerics';\nexport const y = intervalAdd;\n`,
    'packages/topology/src/ok.ts': `import { CONTRACT_VERSION } from '@mmg-next/contracts';\nimport { createEvidenceRecord } from '@mmg-next/evidence';\nexport const ok = [CONTRACT_VERSION, createEvidenceRecord];\n`,
  });
  try {
    const report = checkImportBoundaries(dir);
    assert.equal(report.ok, false);
    assert.ok(report.violations.some((v) => v.layer === 'contracts' && v.specifier === '@mmg-next/topology'));
    assert.ok(report.violations.some((v) => v.layer === 'topology' && v.specifier === '@mmg-next/numerics'));
    assert.ok(report.violations.some((v) => v.rule === 'DEPENDENCY_CYCLE'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('enforces @mmg-next/geometry isolation from UI, topology, and reverse imports', () => {
  const dir = createTempRepo({
    'packages/contracts/src/badGeom.ts': `import { analyzeMapRegularity } from '@mmg-next/geometry';\nexport const x = analyzeMapRegularity;\n`,
    'packages/geometry/src/badTopo.ts': `import { analyzeCellComplex2D } from '@mmg-next/topology';\nexport const y = analyzeCellComplex2D;\n`,
    'packages/geometry/src/ok.ts': `import { CONTRACT_VERSION } from '@mmg-next/contracts';\nimport { createEvidenceRecord } from '@mmg-next/evidence';\nimport { sinCertified } from '@mmg-next/numerics';\nexport const ok = [CONTRACT_VERSION, createEvidenceRecord, sinCertified];\n`,
  });
  try {
    const report = checkImportBoundaries(dir);
    assert.equal(report.ok, false);
    assert.ok(report.violations.some((v) => v.layer === 'contracts' && v.specifier === '@mmg-next/geometry'));
    assert.ok(report.violations.some((v) => v.layer === 'geometry' && v.specifier === '@mmg-next/topology'));
    assert.ok(report.violations.some((v) => v.rule === 'DEPENDENCY_CYCLE'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


