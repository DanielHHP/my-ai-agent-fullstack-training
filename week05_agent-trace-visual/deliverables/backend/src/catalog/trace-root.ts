import { homedir } from 'node:os';
import { isAbsolute, relative, resolve } from 'node:path';

export function resolveTraceRoot(
  configuredRoot = process.env.PI_TRACE_VISUAL_DIR
): string {
  const rawRoot = configuredRoot ?? resolve(homedir(), '.pi', 'agent', 'trace-visual');
  return resolve(rawRoot.replace(/^~(?=$|\/)/, homedir()));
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
