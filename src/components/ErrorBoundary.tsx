import { Copy, RotateCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { L } from "../lib/hints/core";

type State = { error: Error | null; componentStack: string };

/** Safety net: without it, a rendering error unmounts the whole application (black screen with no explanation). Shows the detail so that it can be copied. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, componentStack: "" };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.setState({ componentStack: info.componentStack ?? "" });
    console.error("Erreur d'affichage :", error, info.componentStack);
  }

  private detail(): string {
    const { error, componentStack } = this.state;
    if (!error) return "";
    return [`${error.name}: ${error.message}`, error.stack ?? "", componentStack ? `Composants :${componentStack}` : "", navigator.userAgent].filter(Boolean).join("\n\n");
  }

  render() {
    if (!this.state.error) return this.props.children;
    const detail = this.detail();
    return (
      <div className="error-boundary" role="alert">
        <h1>{L("Une erreur est survenue", "Something went wrong")}</h1>
        <p>{L("L’affichage s’est arrêté. Tes données sont intactes. Recharge l’application ; si l’erreur revient, copie le détail ci-dessous.", "The display stopped. Your data is safe. Reload the app; if the error comes back, copy the details below.")}</p>
        <div className="error-boundary-actions">
          <button type="button" className="primary-button" onClick={() => window.location.reload()}><RotateCw size={16} aria-hidden="true" />{L("Recharger", "Reload")}</button>
          <button type="button" className="secondary-button" title={L("Copier le détail", "Copy the details")} onClick={() => { void navigator.clipboard?.writeText(detail).catch(() => undefined); }}><Copy size={16} aria-hidden="true" />{L("Copier", "Copy")}</button>
        </div>
        {/* In development, the detail is shown outright; in production (site, APK), it stays folded: « Copier » is enough to report it. */}
        {import.meta.env.DEV ? <pre>{detail}</pre> : (
          <details>
            <summary>{L("Détails techniques", "Technical details")}</summary>
            <pre>{detail}</pre>
          </details>
        )}
      </div>
    );
  }
}
