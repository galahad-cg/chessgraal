import "../styles/views/lazy.css";
import "./ImportView.css";
import { ArrowRight, ClipboardPaste, FileText, Play, Plus, Square, Upload, Download } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { fetchChessComRange } from "../lib/chesscom";
import { fetchLichessRange } from "../lib/lichess";
import { loadSyncAccounts, rememberSyncAccount, type SyncSite } from "../lib/gameSync";
import { adoptDefaultPlayer, getOwnPlayer } from "../lib/defaultPlayer";
import { SAMPLE_PGN } from "../lib/samplePgn";
import { DAY_MS } from "../lib/numbers";
import { useI18n } from "../hooks/useI18n";
import { HeroCard } from "./HeroCard";
import { SegmentedControl } from "./SegmentedControl";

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
  onAddFetched: (pgn: string) => Promise<number>;
  /** Switches to the Games tab (offered as the next step once games were added). */
  onOpenLibrary: () => void;
  onAnalyze: () => void;
  onStopAnalysis: () => void;
};

function PgnFileButton({ label, title, onFile }: { label: string; title: string; onFile: (file: File | undefined) => void }) {
  return (
    <label className="ghost-button import-file" title={title}>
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
  /** The accounts of earlier imports: the screen opens on the latest site, each site on its own username. */
  const [accounts] = useState(loadSyncAccounts);
  const rememberedName = (wanted: SyncSite) => accounts.find((account) => account.site === wanted)?.username;
  const [site, setSite] = useState<SyncSite>(() => accounts.at(-1)?.site ?? "chesscom");
  const [chessComUser, setChessComUser] = useState(() => rememberedName("chesscom") ?? getOwnPlayer());
  const [dateFrom, setDateFrom] = useState(() => new Date(Date.now() - 29 * DAY_MS).toISOString().slice(0, 10));
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [lichessUser, setLichessUser] = useState(() => rememberedName("lichess") ?? "");
  /** Why the last fetch failed. It answers that request only: changing any of its terms clears it. */
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  /** Result of the last successful import (fetch or sample), shown with a button to go and see the games. */
  const [imported, setImported] = useState("");
  /** The PGN area is folded by default (most people import from a site); it opens by itself while a PGN is typed or analysed. */
  const [pasteOpen, setPasteOpen] = useState(false);
  const pasteForced = busy || pgn.trim() !== "";
  const pasteShown = pasteOpen || pasteForced;
  /** The period is the last 30 days until the person asks for other dates: “this month” is nearly empty on the 1st. */
  const [datesOpen, setDatesOpen] = useState(false);
  const userInput = useRef<HTMLInputElement>(null);

  /** After a successful import, the account is silently remembered for the library's “Récupérer” button (see useGameSync). */
  function rememberAccount(fetchedSite: SyncSite, username: string) {
    rememberSyncAccount(fetchedSite, username, dateTo);
  }

  const user = site === "chesscom" ? chessComUser : lichessUser;
  const setUser = site === "chesscom" ? setChessComUser : setLichessUser;

  async function fetchFromLichess() {
    setLoading(true);
    setStatus("");
    setImported("");
    try {
      const { pgn: fetched, games } = await fetchLichessRange(lichessUser, dateFrom, dateTo);
      const added = await onAddFetched(fetched);
      if (games > 0) adoptDefaultPlayer(lichessUser);
      rememberAccount("lichess", lichessUser);
      setImported(`${t("import.fetched", { games })}${t("import.fetchedLimit")}${t("import.fetchedAdded", { added })}${added < games ? t("import.fetchedRest") : ""}.`);
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : t("import.fetchFailed"));
    } finally {
      setLoading(false);
    }
  }

  async function fetchFromChessCom() {
    setLoading(true);
    setStatus("");
    setImported("");
    try {
      const { pgn: fetched, games, skipped } = await fetchChessComRange(chessComUser, dateFrom, dateTo);
      const added = await onAddFetched(fetched);
      if (games > 0) adoptDefaultPlayer(chessComUser);
      rememberAccount("chesscom", chessComUser);
      setImported(`${t("import.fetched", { games })}${skipped ? t("import.fetchedSkipped", { skipped }) : ""}${t("import.fetchedAdded", { added })}${added < games ? t("import.fetchedRest") : ""}.`);
    } catch (cause) {
      setStatus(cause instanceof Error ? cause.message : t("import.fetchFailed"));
    } finally {
      setLoading(false);
    }
  }

  async function addSample() {
    setImported(await onAddFetched(SAMPLE_PGN) > 0 ? t("import.sampleAdded") : t("import.sampleKnown"));
  }

  /** The button stays solid with an empty username: it leads to the field rather than looking broken. */
  function fetchGames(event: FormEvent) {
    event.preventDefault();
    if (!user.trim()) { userInput.current?.focus(); return; }
    void (site === "chesscom" ? fetchFromChessCom() : fetchFromLichess());
  }

  return (
    <section className="import-view">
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

      <div className="import-column">
        <HeroCard title={t("import.title")}>
          <form className="import-form" onSubmit={fetchGames} onChange={() => setStatus("")}>
            <SegmentedControl className="import-sites" label={t("import.site")} value={site} onChange={(next) => { setStatus(""); setSite(next); }} options={SITE_OPTIONS.map((option) => ({ ...option, disabled: busy || loading }))} />
            <input ref={userInput} type="text" className="import-user" aria-label={t("import.user")} placeholder={t("import.userPlaceholder", { site: SITE_OPTIONS.find((option) => option.value === site)!.label })} value={user} disabled={busy || loading} onChange={(event) => setUser(event.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
            <button type="submit" className="primary-button" disabled={busy || loading}>
              <Download size={16} aria-hidden="true" />{loading ? t("import.fetching") : t("import.fetch")}
            </button>
            {datesOpen && (
              <div className="import-dates">
                <label>
                  <span>{t("import.from")}</span>
                  <input type="date" value={dateFrom} max={dateTo || undefined} disabled={busy || loading} onChange={(event) => setDateFrom(event.target.value)} />
                </label>
                <label>
                  <span>{t("import.to")}</span>
                  <input type="date" value={dateTo} min={dateFrom || undefined} disabled={busy || loading} onChange={(event) => setDateTo(event.target.value)} />
                </label>
              </div>
            )}
            {status && <p role="status">{status}</p>}
          </form>
          {!datesOpen && <p className="import-period">{t("import.last30Days")}<button type="button" onClick={() => { setStatus(""); setDatesOpen(true); }}>{t("import.changeDates")}</button></p>}
        </HeroCard>

        <div className="import-others">
          <PgnFileButton label={t("import.file")} title={t("import.pgnFileTitle")} onFile={onImportFileToLibrary} />
          <button type="button" className="ghost-button" aria-expanded={pasteShown} disabled={pasteForced} onClick={() => setPasteOpen(!pasteShown)}>
            <ClipboardPaste size={16} aria-hidden="true" />{t("import.paste")}
          </button>
          <button type="button" className="ghost-button" title={t("import.loadSample")} disabled={busy} onClick={() => void addSample()}>
            <FileText size={16} aria-hidden="true" />{t("import.sampleShort")}
          </button>
        </div>

        {pasteShown && <section className="pgn-editor">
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
                <span title={progressLabel}>{progressTotal > 0 && `${t("fmt.percent", { value: Math.floor((progressDone / progressTotal) * 100) })} · `}{progressLabel || t("import.analyzing")}</span>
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
        </section>}
      </div>
    </section>
  );
}
