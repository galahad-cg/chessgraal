import { Check, Copy, RotateCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { L } from "../lib/hints/core";

type State = { error: Error | null; componentStack: string; copy: "idle" | "done" | "failed" };

/** Safety net: without it, a rendering error unmounts the whole application (black screen with no explanation). The detail can be copied, to be reported. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, componentStack: "", copy: "idle" };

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

  private async copyDetail() {
    try {
      await navigator.clipboard.writeText(this.detail());
      this.setState({ copy: "done" });
    } catch {
      this.setState({ copy: "failed" });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const { copy } = this.state;
    return (
      <div className="error-boundary" role="alert">
        <h1>{L("Une erreur est survenue", "Something went wrong")}</h1>
        <p>{L("L’affichage s’est arrêté. Tes données sont intactes. Recharge l’application. Si l’erreur revient, copie le détail pour la signaler.", "The display stopped. Your data is safe. Reload the app. If the error comes back, copy the details to report it.")}</p>
        <div className="error-boundary-actions">
          <button type="button" className="primary-button" onClick={() => window.location.reload()}><RotateCw size={16} aria-hidden="true" />{L("Recharger", "Reload")}</button>
          <button type="button" className="tertiary-button" onClick={() => { void this.copyDetail(); }}>
            {copy === "done" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {copy === "done" ? L("Détail copié", "Details copied") : L("Copier le détail", "Copy the details")}
          </button>
        </div>
        {/* In production (site, APK) the detail stays out of sight: it shows only if it could not be copied, so that it can be selected by hand. */}
        {(import.meta.env.DEV || copy === "failed") && <pre>{this.detail()}</pre>}
      </div>
    );
  }
}
