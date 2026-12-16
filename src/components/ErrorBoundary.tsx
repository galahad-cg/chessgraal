import { RotateCw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { useSettings } from "../hooks/useSettings";
import { L } from "../lib/hints/core";
import { CoachAvatarBadge } from "./training/ExerciseFeedback";

type State = { error: Error | null; componentStack: string };

/** Galahad on the first-launch card, one way out: reload. The error itself is only shown to the developer. */
function ErrorScreen({ detail }: { detail: string }) {
  const { coachStyle } = useSettings();
  return (
    <main className="error-boundary">
      <div className="error-boundary-card" role="alert">
        <CoachAvatarBadge style={coachStyle} size={96} />
        <h1>{L("Un petit souci d’affichage", "A small display problem")}</h1>
        <p>{L("Essaie de recharger l’application, nous travaillons sur le sujet. Tes données sont intactes.", "Try reloading the app, we are working on it. Your data is safe.")}</p>
        <button type="button" className="primary-button" onClick={() => window.location.reload()}><RotateCw size={18} aria-hidden="true" />{L("Recharger", "Reload")}</button>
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
