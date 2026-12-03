import "../styles/views/lazy.css";
import { ArrowRight, ChevronDown, ClipboardPaste, FileText, Play, Plus, Square, Upload, Download } from "lucide-react";
import { useState } from "react";
import { fetchChessComRange } from "../lib/chesscom";
import { fetchLichessRange } from "../lib/lichess";
import { rememberSyncAccount, type SyncSite } from "../lib/gameSync";
import { adoptDefaultPlayer, getDefaultPlayer } from "../lib/defaultPlayer";
import { SAMPLE_PGN } from "../lib/samplePgn";
import { useI18n } from "../hooks/useI18n";
import SelectField from "./SelectField";

type ImportViewProps = {
  pgn: string;
  onPgnChange: (pgn: string) => void;
  busy: boolean;
  /** Analysis started from this screen (and not from the library). */
  analyzingPastedPgn: boolean;
  progressLabel: string;
  progressDone: number;
  progressTotal: number;
  error: string;
  onImportFileToLibrary: (file: File | undefined) => void;
  onAddToLibrary: () => void;
  /** Adds the retrieved games directly to the library (without going through the PGN area); returns the number of new games. */
  onAddFetched: (pgn: string) => number;
  /** Switches to the Games tab (offered as the next step once games were added). */
  onOpenLibrary: () => void;
  onAnalyze: () => void;
  onStopAnalysis: () => void;
};

function PgnFileButton({ label, title, className, onFile }: { label: string; title: string; className: string; onFile: (file: File | undefined) => void }) {
  return (
    <label className={className} title={title}>
      <Upload size={16} aria-hidden="true" />{label}
      <input
        type="file"
        accept=".pgn,.txt,text/plain"
        onChange={(event) => {
          onFile(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
    </label>
  );
}

const SITE_OPTIONS = [{ value: "chesscom", label: "Chess.com" }, { value: "lichess", label: "Lichess" }] as const;

export default function ImportView({
  pgn,
  onPgnChange,
  busy,
  analyzingPastedPgn,
  progressLabel,
  progressDone,
  progressTotal,
  error,
  onImportFileToLibrary,
  onAddToLibrary,
  onAddFetched,
  onOpenLibrary,
  onAnalyze,
  onStopAnalysis,
}: ImportViewProps) {
  const { t } = useI18n();
  const [site, setSite] = useState<"chesscom" | "lichess">("chesscom");
  const [chessComUser, setChessComUser] = useState(getDefaultPlayer);
  const [dateFrom, setDateFrom] = useState(() => `${new Date().toISOString().slice(0, 7)}-01`);
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [chessComStatus, setChessComStatus] = useState("");
  const [chessComLoading, setChessComLoading] = useState(false);
  const [lichessUser, setLichessUser] = useState("");
  const [lichessStatus, setLichessStatus] = useState("");
  const [lichessLoading, setLichessLoading] = useState(false);
  /** Result of the last successful import (fetch or sample), shown with a button to go and see the games. */
  const [imported, setImported] = useState("");
  /** The PGN area is folded by default (most people import from a site); it opens by itself while a PGN is typed or analysed. */
  const [pasteOpen, setPasteOpen] = useState(false);
  const pasteForced = busy || pgn.trim() !== "";
  const pasteShown = pasteOpen || pasteForced;

  /** After a successful import, the account is silently remembered for the library's « Récupérer » button (see useGameSync). */
  function rememberAccount(fetchedSite: SyncSite, username: string) {
    rememberSyncAccount(fetchedSite, username, dateTo);
  }

  const user = site === "chesscom" ? chessComUser : lichessUser;
  const setUser = site === "chesscom" ? setChessComUser : setLichessUser;
  const loading = site === "chesscom" ? chessComLoading : lichessLoading;
  const status = site === "chesscom" ? chessComStatus : lichessStatus;

  async function fetchFromLichess() {
    setLichessLoading(true);
    setLichessStatus("");
    setImported("");
    try {
      const { pgn: fetched, games } = await fetchLichessRange(lichessUser, dateFrom, dateTo);
      const added = onAddFetched(fetched);
      if (games > 0) adoptDefaultPlayer(lichessUser);
      rememberAccount("lichess", lichessUser);
      setImported(`${t("import.fetched", { games })}${t("import.fetchedLimit")}${t("import.fetchedAdded", { added })}${added < games ? t("import.fetchedRest") : ""}.`);
    } catch (cause) {
      setLichessStatus(cause instanceof Error ? cause.message : t("import.fetchFailed"));
    } finally {
      setLichessLoading(false);
    }
  }

  async function fetchFromChessCom() {
    setChessComLoading(true);
    setChessComStatus("");
    setImported("");
    try {
      const { pgn: fetched, games, skipped } = await fetchChessComRange(chessComUser, dateFrom, dateTo);
      const added = onAddFetched(fetched);
      if (games > 0) adoptDefaultPlayer(chessComUser);
      rememberAccount("chesscom", chessComUser);
      setImported(`${t("import.fetched", { games })}${skipped ? t("import.fetchedSkipped", { skipped }) : ""}${t("import.fetchedAdded", { added })}${added < games ? t("import.fetchedRest") : ""}.`);
    } catch (cause) {
      setChessComStatus(cause instanceof Error ? cause.message : t("import.fetchFailed"));
    } finally {
      setChessComLoading(false);
    }
  }

  function addSample() {
    setImported(onAddFetched(SAMPLE_PGN) > 0 ? t("import.sampleAdded") : t("import.sampleKnown"));
  }

  function fetchGames() {
    void (site === "chesscom" ? fetchFromChessCom() : fetchFromLichess());
  }

  return (
    <section className="import-view">
      {/* The « Parties » tab already names the page: the title stays for screen readers, the bar only serves for going back. */}
      <h2 className="sr-only">{t("import.title")}</h2>
      {(progressLabel || error) && (
        <div className="import-toolbar">
          <p className={error ? "import-feedback is-error" : "import-feedback"} role={error ? "alert" : "status"}>
            {error || progressLabel}
          </p>
        </div>
      )}

      {imported && (
        <div className="import-done" role="status">
          <p>{imported}</p>
          <button type="button" className="primary-button" onClick={onOpenLibrary}>
            {t("import.seeGames")}<ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="import-grid">
        <aside className="import-sources">
          <section className="chesscom-fetch import-site">
            <h3>{t("import.fromSite")}</h3>
            <div className="site-fields">
            <label>
              <span>{t("import.site")}</span>
              <SelectField label={t("import.site")} value={site} disabled={busy || loading} onChange={setSite} options={SITE_OPTIONS} />
            </label>
            <label>
              <span>{t("import.user")}</span>
              <input type="text" value={user} disabled={busy || loading} onChange={(event) => setUser(event.target.value)} spellCheck={false} />
            </label>
            <div className="date-range">
              <label>
                <span>{t("import.from")}</span>
                <input type="date" value={dateFrom} max={dateTo || undefined} disabled={busy || loading} onChange={(event) => setDateFrom(event.target.value)} />
              </label>
              <label>
                <span>{t("import.to")}</span>
                <input type="date" value={dateTo} min={dateFrom || undefined} disabled={busy || loading} onChange={(event) => setDateTo(event.target.value)} />
              </label>
            </div>
            </div>
            <button type="button" className="primary-button" title={t("import.fetchTitle")} disabled={busy || loading || !user.trim()} onClick={fetchGames}>
              <Download size={16} aria-hidden="true" />{loading ? t("import.fetching") : t("import.fetch")}
            </button>
            {status && <p role="status">{status}</p>}
          </section>

          <section className="chesscom-fetch">
            <h3>{t("import.file")}</h3>
            <PgnFileButton label={t("import.pgnFile")} title={t("import.pgnFileTitle")} className="file-button secondary" onFile={onImportFileToLibrary} />
          </section>

          <section className="chesscom-fetch">
            <h3>{t("import.sampleTitle")}</h3>
            <button type="button" className="secondary-button" title={t("import.loadSample")} disabled={busy} onClick={addSample}>
              <FileText size={16} aria-hidden="true" />{t("import.sampleShort")}
            </button>
          </section>

        </aside>

        <section className="pgn-editor">
          <button type="button" className="pgn-toggle" aria-expanded={pasteShown} disabled={pasteForced} onClick={() => setPasteOpen(!pasteShown)}>
            <ClipboardPaste size={16} aria-hidden="true" />{t("import.paste")}<ChevronDown size={16} className="pgn-toggle-chevron" aria-hidden="true" />
          </button>
          {pasteShown && <>
          <textarea
            className="pgn-textarea"
            aria-label={t("import.pgnLabel")}
            value={pgn}
            disabled={busy}
            onChange={(event) => onPgnChange(event.target.value)}
            placeholder={`${t("import.pgnPlaceholder")}

[White "Alice"]
[Black "Bob"]

1. e4 e5 2. Nf3 Nc6 *`}
            spellCheck={false}
          />

          <div className="pgn-editor-footer">
            {busy && (
              <div className="import-progress" role="status" aria-live="polite">
                <span title={progressLabel}>{progressTotal > 0 && `${Math.floor((progressDone / progressTotal) * 100)} % · `}{progressLabel || t("import.analyzing")}</span>
                {progressTotal > 0 && <progress max={progressTotal} value={progressDone} aria-label={t("import.progress")} />}
              </div>
            )}
            {busy && (
              <button type="button" className="danger-button" title={t("import.stopTitle")} onClick={onStopAnalysis}>
                <Square size={16} aria-hidden="true" />{t("import.stop")}
              </button>
            )}
            <button type="button" className="secondary-button" title={t("import.addToLibraryTitle")} disabled={busy || !pgn.trim()} onClick={onAddToLibrary}>
              <Plus size={16} aria-hidden="true" />{t("import.addToLibrary")}
            </button>
            <button type="button" className="primary-button" title={t("import.analyzeTitle")} disabled={busy || !pgn.trim()} onClick={onAnalyze}>
              {analyzingPastedPgn ? <span className="button-spinner" aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
              {analyzingPastedPgn ? t("import.analyzingShort") : t("import.analyze")}
            </button>
          </div>
          </>}
        </section>
      </div>
    </section>
  );
}
