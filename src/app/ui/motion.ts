/** Whether the player asked the system for less motion. False where there is no `matchMedia`. */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}
