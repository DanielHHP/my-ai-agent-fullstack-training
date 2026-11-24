import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

/**
 * Pi extension entry point.
 *
 * The event-to-TraceBuilder implementation belongs to TASK-001. This scaffold
 * intentionally registers no business behavior so Pi remains unaffected until
 * the implementation has passed its tests.
 */
export default function traceVisualExtension(pi: ExtensionAPI): void {
  void pi;

  if (process.env.PI_TRACE_VISUAL_DISABLED === '1') {
    return;
  }
}
