import { createElement, lazy, useRef, type ComponentType } from "react";

/**
 * `React.lazy` with a `preload()` that really spares the wait: once the module is downloaded, the view is rendered directly
 * instead of going through a Suspense boundary. A boundary that suspends is revealed with a throttle of about 300 ms in React,
 * even when the module is already in memory, which made a view opened after the idle preload appear late.
 */
export function lazyPreloaded<P extends object>(load: () => Promise<{ default: ComponentType<P> }>) {
  let ready: ComponentType<P> | null = null;
  const remember = (module: { default: ComponentType<P> }) => { ready = module.default; return module; };
  const Lazy = lazy(() => load().then(remember));
  function View(props: P) {
    // Chosen once per mount: switching between the two types later would remount the view and lose its state.
    const Chosen = useRef<ComponentType<P>>(ready ?? (Lazy as unknown as ComponentType<P>)).current;
    return createElement(Chosen, props);
  }
  View.preload = () => load().then(remember);
  return View;
}
