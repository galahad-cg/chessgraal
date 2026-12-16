import { RotateCw } from "lucide-react";
import { Component, useState, type ErrorInfo, type ReactNode } from "react";
import { useSettings } from "../hooks/useSettings";
import { L } from "../lib/hints/core";
import { CoachAvatarBadge } from "./training/ExerciseFeedback";

type State = { error: Error | null; componentStack: string };

/** Set when this screen reloads the app: met again in the same tab, the error has come back, and reloading is not enough. */
const RELOADED_KEY = "chessgraal-error-reloaded-v1";

function reloadedAlready(): boolean {
  try { return sessionStorage.getItem(RELOADED_KEY) !== null; } catch { return false; }
}

function reload() {
  try { sessionStorage.setItem(RELOADED_KEY, "1"); } catch { /* storage refused: the screen just stays in its first form */ }
  window.location.reload();
}

/** Galahad on the first-launch card, one way out: reload. The error itself is only shown to the developer. */
function ErrorScreen({ detail }: { detail: string }) {
  const { coachStyle } = useSettings();
  const [again] = useState(reloadedAlready);
  return (
    <main className="error-boundary">
      <div className="error-boundary-card" role="alert">
        <CoachAvatarBadge style={coachStyle} size={96} />
        <h1>{L("L’affichage s’est arrêté", "The display stopped")}</h1>
        <p>{again
          ? L("L’erreur est revenue. Ferme puis relance l’application. Tes données sont intactes.", "The error came back. Close the app, then open it again. Your data is safe.")
          : L("Tes données sont intactes. Recharge l’application pour reprendre.", "Your data is safe. Reload the app to carry on.")}</p>
        <button type="button" className="primary-button" onClick={reload}><RotateCw size={18} aria-hidden="true" />{L("Recharger", "Reload")}</button>
        {import.meta.env.DEV && <pre>{detail}</pre>}
      </div>
    </main>
  );
}

/** Safety net: without it, a rendering error unmounts the whole application (black screen with no explanation). */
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
    return <ErrorScreen detail={this.detail()} />;
  }
}
