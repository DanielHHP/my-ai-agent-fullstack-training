import { homedir } from 'node:os';
import { lstatSync, realpathSync } from 'node:fs';
import { isAbsolute, parse, relative, resolve } from 'node:path';

export function resolveTraceRoot(
  configuredRoot = process.env.PI_TRACE_VISUAL_DIR
): string {
  const rawRoot = configuredRoot ?? resolve(homedir(), '.pi', 'agent', 'trace-visual');
  return resolve(rawRoot.replace(/^~(?=$|\/)/, homedir()));
}

export function assertSafeTraceRoot(root: string): string {
  let resolvedRoot = resolve(root);
  try {
    if (lstatSync(resolvedRoot).isSymbolicLink()) {
      throw new Error('UNSAFE_TRACE_ROOT');
    }
    resolvedRoot = realpathSync(resolvedRoot);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === 'UNSAFE_TRACE_ROOT'
    ) {
      throw error;
    }
    if (
      typeof error !== 'object' ||
      error === null ||
      !('code' in error) ||
      error.code !== 'ENOENT'
    ) {
      throw error;
    }
  }

  const home = resolve(homedir());
  const forbidden = new Set([
    parse(resolvedRoot).root,
    home,
    resolve(home, '.pi'),
    resolve(home, '.pi', 'agent')
  ]);

  if (forbidden.has(resolvedRoot)) {
    throw new Error('UNSAFE_TRACE_ROOT');
  }

  return resolvedRoot;
}

export function assertPathInsideRoot(root: string, candidate: string): string {
  const resolvedRoot = resolve(root);
  const resolvedCandidate = resolve(candidate);
  const relativePath = relative(resolvedRoot, resolvedCandidate);

  if (
    relativePath.startsWith('..') ||
    isAbsolute(relativePath) ||
    relativePath === ''
  ) {
    throw new Error('PATH_OUTSIDE_TRACE_ROOT');
  }

  return resolvedCandidate;
}
