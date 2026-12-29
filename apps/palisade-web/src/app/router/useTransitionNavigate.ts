import { useCallback } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate, type NavigateOptions, type To } from 'react-router-dom';

type ViewTransitionDocument = Document & {
  startViewTransition?: (updateCallback: () => void) => {
    finished: Promise<void>;
  };
};

function focusPrimaryHeading(): void {
  if (typeof document === 'undefined') {
    return;
  }
  const heading = document.querySelector<HTMLElement>('main h1[tabindex="-1"]');
  heading?.focus({ preventScroll: true });
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Wraps React Router's `useNavigate` with the Same-Document View Transitions API
 * (with graceful fallback and reduced-motion respect) so the shared PALISADE
 * crest and top-right theme toggle animate smoothly without layout snapping.
 */
export function useTransitionNavigate() {
  const navigate = useNavigate();

  return useCallback(
    (to: To, options?: NavigateOptions): void => {
      const doc =
        typeof document !== 'undefined' ? (document as ViewTransitionDocument) : null;
      if (!doc || typeof doc.startViewTransition !== 'function' || prefersReducedMotion()) {
        navigate(to, options);
        window.setTimeout(focusPrimaryHeading, 0);
        return;
      }

      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          navigate(to, options);
        });
      });
      void transition.finished.finally(focusPrimaryHeading);
    },
    [navigate]
  );
}
