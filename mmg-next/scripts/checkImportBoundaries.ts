import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';

export type LayerId =
  | 'contracts'
  | 'evidence'
  | 'numerics/primitives'
  | 'numerics/solvers'
  | 'numerics/root'
  | 'topology'
  | 'geometry';

export interface BoundaryViolation {
  readonly file: string;
  readonly layer: LayerId;
  readonly specifier: string;
  readonly rule: string;
  readonly message: string;
}

export interface BoundaryCheckReport {
  readonly ok: boolean;
  readonly filesScanned: number;
  readonly importsChecked: number;
  readonly layerEdges: readonly string[];
  readonly cycles: readonly string[][];
  readonly violations: readonly BoundaryViolation[];
}

const ALLOWED_EXTERNAL_BY_LAYER: Readonly<Record<LayerId, ReadonlySet<string>>> = {
  contracts: new Set(['node:crypto']),
  evidence: new Set(['@mmg-next/contracts']),
  'numerics/primitives': new Set(['@mmg-next/contracts']),
  'numerics/solvers': new Set(['@mmg-next/contracts', '@mmg-next/evidence']),
  'numerics/root': new Set(['@mmg-next/contracts', '@mmg-next/evidence']),
  topology: new Set(['node:crypto', '@mmg-next/contracts', '@mmg-next/evidence']),
  geometry: new Set([
    'node:crypto',
    '@mmg-next/contracts',
    '@mmg-next/evidence',
    '@mmg-next/numerics',
    '@mmg-next/numerics/primitives',
    '@mmg-next/numerics/solvers',
  ]),
};

const ALLOWED_TEST_BUILTINS = new Set([
  'node:test',
  'node:assert',
  'node:assert/strict',
  'node:crypto',
  'node:fs',
  'node:path',
  'node:url',
]);

const FORBIDDEN_PACKAGES = new Set([
  'react',
  'react-dom',
  'three',
  'vite',
  'mobius-geometry-stand',
  '@mmg-next/core',
  '@mmg-next/intersection',
  '@mmg-next/verification',
]);

const LAYER_GRAPH_ALLOWED: Readonly<Record<LayerId, ReadonlySet<LayerId>>> = {
  contracts: new Set([]),
  evidence: new Set(['contracts']),
  'numerics/primitives': new Set(['contracts']),
  'numerics/solvers': new Set(['contracts', 'evidence', 'numerics/primitives']),
  'numerics/root': new Set(['contracts', 'evidence', 'numerics/primitives', 'numerics/solvers']),
  topology: new Set(['contracts', 'evidence']),
  geometry: new Set([
    'contracts',
    'evidence',
    'numerics/primitives',
    'numerics/solvers',
    'numerics/root',
  ]),
};

function collectTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'dist' || entry.name === 'node_modules') continue;
      results.push(...collectTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
      results.push(full);
    }
  }
  return results.sort();
}

export function classifyLayer(repoRoot: string, filePath: string): LayerId | null {
  const rel = path.relative(repoRoot, filePath).split(path.sep).join('/');
  if (rel.startsWith('packages/contracts/src/')) return 'contracts';
  if (rel.startsWith('packages/evidence/src/')) return 'evidence';
  if (rel.startsWith('packages/numerics/src/primitives/')) return 'numerics/primitives';
  if (rel.startsWith('packages/numerics/src/solvers/')) return 'numerics/solvers';
  if (rel.startsWith('packages/numerics/src/')) return 'numerics/root';
  if (rel.startsWith('packages/topology/src/')) return 'topology';
  if (rel.startsWith('packages/geometry/src/')) return 'geometry';
  return null;
}

export function extractImportSpecifiers(filePath: string, sourceText: string): string[] {
  const sf = ts.createSourceFile(filePath, sourceText, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  const specifiers: string[] = [];

  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      specifiers.push(node.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.arguments.length >= 1 &&
      ((node.expression.kind === ts.SyntaxKind.ImportKeyword) ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    ) {
      const firstArg = node.arguments[0];
      if (firstArg && ts.isStringLiteral(firstArg)) {
        specifiers.push(firstArg.text);
      }
    }
    ts.forEachChild(node, visit);
  }

  visit(sf);
  return specifiers;
}

function detectCycles(adjacency: Map<LayerId, Set<LayerId>>): string[][] {
  const cycles: string[][] = [];
  const state = new Map<LayerId, 0 | 1 | 2>();
  const stack: LayerId[] = [];

  function dfs(node: LayerId): void {
    state.set(node, 1);
    stack.push(node);
    const neighbors = adjacency.get(node);
    if (neighbors) {
      for (const next of neighbors) {
        const nextState = state.get(next) ?? 0;
        if (nextState === 1) {
          const idx = stack.indexOf(next);
          cycles.push([...stack.slice(idx), next]);
        } else if (nextState === 0) {
          dfs(next);
        }
      }
    }
    stack.pop();
    state.set(node, 2);
  }

  for (const node of adjacency.keys()) {
    if ((state.get(node) ?? 0) === 0) {
      dfs(node);
    }
  }
  return cycles;
}

export function checkImportBoundaries(repoRoot: string): BoundaryCheckReport {
  const packagesDir = path.join(repoRoot, 'packages');
  const files = collectTsFiles(packagesDir);
  const violations: BoundaryViolation[] = [];
  const adjacency = new Map<LayerId, Set<LayerId>>();
  const edgeSet = new Set<string>();
  let importsChecked = 0;

  const allLayers: LayerId[] = [
    'contracts',
    'evidence',
    'numerics/primitives',
    'numerics/solvers',
    'numerics/root',
    'topology',
    'geometry',
  ];
  for (const l of allLayers) {
    adjacency.set(l, new Set());
  }

  for (const file of files) {
    const layer = classifyLayer(repoRoot, file);
    if (!layer) continue;

    const relFile = path.relative(repoRoot, file).split(path.sep).join('/');
    const isTest = relFile.endsWith('.test.ts');
    const sourceText = fs.readFileSync(file, 'utf8');
    const specifiers = extractImportSpecifiers(file, sourceText);

    for (const spec of specifiers) {
      importsChecked += 1;

      if (spec.startsWith('.')) {
        const resolvedBase = path.resolve(path.dirname(file), spec);
        const relResolved = path.relative(repoRoot, resolvedBase).split(path.sep).join('/');

        // Prevent escaping mmg-next repo root (e.g. reaching into MMG Classic)
        if (relResolved.startsWith('..') || path.isAbsolute(relResolved)) {
          violations.push({
            file: relFile,
            layer,
            specifier: spec,
            rule: 'NO_REPO_ESCAPE',
            message: `Relative import "${spec}" escapes mmg-next repository root`,
          });
          continue;
        }

        // Prevent relative cross-package jumps (must go through package name)
        const srcPkg = relFile.split('/')[1];
        const dstPkg = relResolved.startsWith('packages/') ? relResolved.split('/')[1] : null;
        if (!dstPkg || dstPkg !== srcPkg) {
          violations.push({
            file: relFile,
            layer,
            specifier: spec,
            rule: 'NO_RELATIVE_CROSS_PACKAGE',
            message: `Relative import "${spec}" crosses package boundary (from "${srcPkg ?? 'unknown'}" to "${relResolved}")`,
          });
          continue;
        }

        // Check internal sublayer boundary inside numerics
        const targetLayer = classifyLayer(repoRoot, resolvedBase.endsWith('.js')
          ? resolvedBase.slice(0, -3) + '.ts'
          : resolvedBase + '.ts');

        if (targetLayer && targetLayer !== layer) {
          adjacency.get(layer)?.add(targetLayer);
          edgeSet.add(`${layer} -> ${targetLayer}`);
          if (!LAYER_GRAPH_ALLOWED[layer].has(targetLayer)) {
            violations.push({
              file: relFile,
              layer,
              specifier: spec,
              rule: 'LAYER_BOUNDARY_VIOLATION',
              message: `Layer "${layer}" is forbidden from importing "${targetLayer}" via "${spec}"`,
            });
          }
        }
        continue;
      }

      // External / workspace specifier
      const basePkg = spec.startsWith('@')
        ? spec.split('/').slice(0, 2).join('/')
        : spec.split('/')[0] ?? spec;

      if (FORBIDDEN_PACKAGES.has(basePkg) || spec.includes('mobius-geometry-stand')) {
        violations.push({
          file: relFile,
          layer,
          specifier: spec,
          rule: 'FORBIDDEN_DEPENDENCY',
          message: `Package "${spec}" is strictly forbidden in R1.1 headless mathematical core`,
        });
        continue;
      }

      // Map @mmg-next/* imports to layer edges
      let targetLayer: LayerId | null = null;
      if (spec === '@mmg-next/contracts') targetLayer = 'contracts';
      else if (spec === '@mmg-next/evidence') targetLayer = 'evidence';
      else if (spec === '@mmg-next/numerics/primitives') targetLayer = 'numerics/primitives';
      else if (spec === '@mmg-next/numerics/solvers') targetLayer = 'numerics/solvers';
      else if (spec === '@mmg-next/numerics') targetLayer = 'numerics/root';
      else if (spec === '@mmg-next/topology') targetLayer = 'topology';
      else if (spec === '@mmg-next/geometry') targetLayer = 'geometry';

      if (targetLayer) {
        adjacency.get(layer)?.add(targetLayer);
        edgeSet.add(`${layer} -> ${targetLayer}`);
      }

      // Allow standard node:* test builtins inside *.test.ts only
      if (isTest && ALLOWED_TEST_BUILTINS.has(spec)) {
        continue;
      }

      if (!ALLOWED_EXTERNAL_BY_LAYER[layer].has(spec)) {
        violations.push({
          file: relFile,
          layer,
          specifier: spec,
          rule: 'DISALLOWED_PACKAGE_IMPORT',
          message: `Layer "${layer}" is not allowed to import "${spec}"`,
        });
      }
    }
  }

  const cycles = detectCycles(adjacency);
  for (const cycle of cycles) {
    violations.push({
      file: '<graph>',
      layer: 'contracts',
      specifier: cycle.join(' -> '),
      rule: 'DEPENDENCY_CYCLE',
      message: `Dependency cycle detected: ${cycle.join(' -> ')}`,
    });
  }

  return {
    ok: violations.length === 0,
    filesScanned: files.length,
    importsChecked,
    layerEdges: [...edgeSet].sort(),
    cycles,
    violations,
  };
}

const isMain =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const report = checkImportBoundaries(repoRoot);
  if (!report.ok) {
    console.error(`Import boundary check FAILED (${report.violations.length} violation(s)):`);
    for (const v of report.violations) {
      console.error(`  [${v.rule}] ${v.file} (${v.layer}) -> "${v.specifier}": ${v.message}`);
    }
    process.exit(1);
  }
  console.log(
    `Import boundary check PASSED: ${report.filesScanned} files scanned, ${report.importsChecked} imports checked, 0 violations, 0 cycles.`
  );
  if (report.layerEdges.length > 0) {
    console.log(`  Verified DAG edges: ${report.layerEdges.join(', ')}`);
  }
}
