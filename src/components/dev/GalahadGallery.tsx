import { useState, type CSSProperties } from "react";
import { CoachAvatarFor, type CoachMood, type CoachTone } from "../training/ExerciseFeedback";
import type { CoachStyle } from "../../lib/reviewSettings";

/** Viewing page (development only, `?galahad`): all of Galahad's animations, replayable, with the real components and the real CSS. */
type Entry = { id: string; title: string; when: string; what: string; tone: CoachTone; mood: CoachMood; life?: "won" | "mated" | "critical"; startled?: boolean; asleep?: boolean; think?: string };

const ENTRIES: Entry[] = [
  { id: "neutral", title: "Au repos", when: "Position sans réaction particulière.", what: "Œil qui regarde ailleurs et cligne à intervalles aléatoires ; anneau gradué qui tourne.", tone: "neutral", mood: "neutral" },
  { id: "happy", title: "Content", when: "Un bon coup (ou une faute de l'adversaire).", what: "Petit sourire (le même que sur le mat donné) ; la tête ne bouge pas.", tone: "success", mood: "happy" },
  { id: "knight", title: "Meilleur coup au cavalier", when: "Le meilleur coup est joué avec un cavalier.", what: "Clin d’œil, grand sourire, une ruade et un reflet clair qui balaie le cavalier.", tone: "success", mood: "knight" },
  { id: "doubtful", title: "Sceptique", when: "Imprécision.", what: "Œil plissé et incliné ; il baisse un peu la tête et serre l’œil comme pour jauger le coup, puis se redresse.", tone: "warning", mood: "doubtful" },
  { id: "angry", title: "Agacé", when: "Erreur.", what: "Sourcil froncé ; un petit mouvement de tête sec, deux fois (un “tss”), l’œil qui se serre.", tone: "warning", mood: "angry" },
  { id: "furious", title: "Furieux", when: "Gaffe.", what: "Œil furieux et recul de la tête, halo rouge, petites volutes de fumée qui sortent du museau.", tone: "danger", mood: "furious" },
  { id: "thinking", title: "Réfléchit", when: "Pendant qu'il écrit ou analyse.", what: "L’œil ne bouge pas ; trois points de taille croissante s’allument l’un après l’autre au-dessus de la tête, comme une bulle de pensée ; les trois points de saisie s’animent dans la bulle.", tone: "neutral", mood: "thinking" },
  { id: "think-orbit", title: "Réfléchit Q : poisson sur l’anneau", when: "Prototype.", what: "L’œil ne bouge pas ; un tout petit poisson nage le long de l’anneau gravé (clin d’œil au logo de Stockfish).", tone: "neutral", mood: "thinking", think: "fx-orbit" },
  { id: "think-pass", title: "Réfléchit R : poisson de passage", when: "Prototype.", what: "L’œil ne bouge pas ; un poisson traverse le bas du médaillon puis disparaît.", tone: "neutral", mood: "thinking", think: "fx-pass" },
  { id: "think-bubbles", title: "Réfléchit S : bulles", when: "Prototype.", what: "L’œil ne bouge pas ; trois bulles montent l’une après l’autre sur le côté, sans poisson.", tone: "neutral", mood: "thinking", think: "fx-bubbles" },
  { id: "think-pet", title: "Réfléchit T : poisson et bulles", when: "Prototype.", what: "L’œil ne bouge pas ; un petit poisson reste en bas à droite, agite la queue et souffle des bulles.", tone: "neutral", mood: "thinking", think: "fx-pet" },
  { id: "hint", title: "Indice", when: "Il donne un indice.", what: "Iris ambré, pupille un peu plus grande.", tone: "neutral", mood: "hint" },
  { id: "sleeping", title: "Endormi", when: "Après plusieurs clics sur son avatar.", what: "Tête qui s'affaisse, œil fermé, “z Z Z” qui montent.", tone: "neutral", mood: "sleeping", asleep: true },
  { id: "startled", title: "Réveil en sursaut", when: "Tu joues un coup pendant qu'il dort.", what: "La tête se redresse d'un coup, l'œil grand ouvert.", tone: "neutral", mood: "neutral", startled: true },
  { id: "won", title: "Mat donné", when: "Tu mats l'adversaire.", what: "La couronne tombe sur la tête, puis la même célébration que le meilleur coup au cavalier (clin d’œil, ruade, grand sourire), avec le reflet sur le corps et sur la couronne en même temps.", tone: "success", mood: "happy", life: "won" },
  { id: "mated", title: "Mat subi", when: "Tu te fais mater.", what: "Œil en croix, gris, le cavalier tombe.", tone: "danger", mood: "neutral", life: "mated" },
  { id: "critical", title: "Position critique", when: "Ta probabilité de gain est très basse.", what: "Couleurs ternies.", tone: "warning", mood: "neutral", life: "critical" },
];

function Card({ entry, style, white, run }: { entry: Entry; style: CoachStyle; white: boolean; run: number }) {
  const [own, setOwn] = useState(0);
  const robot = style !== "merlin";
  return (
    <div className="gg-card">
      <div className={`coach-message ${entry.asleep ? "asleep" : entry.tone}`} data-mood={entry.mood} data-style={style} data-robot={robot ? "" : undefined} style={{ "--coach-size": "96px", animation: "none" } as CSSProperties}>
        <span key={`${run}-${own}`} className="coach-avatar" data-mood={entry.mood} data-style={style} data-robot={robot ? "" : undefined} data-white={white && style === "cyber" ? "" : undefined} data-think={entry.think} data-startled={entry.startled ? "" : undefined}data-winning={entry.life === "won" ? "" : undefined} data-life={entry.life}>
          <CoachAvatarFor style={style} white={white} />
          {entry.asleep && <span className="coach-zzz"><i>z</i><i>Z</i><i>Z</i></span>}
          {entry.mood === "thinking" && !entry.think && <span className="coach-think"><i /><i /><i /></span>}
          {entry.think?.startsWith("fx-") && <span className="coach-fx" aria-hidden="true"><svg className="coach-fish" viewBox="0 0 16 8"><path d="M1 4C4 .5 9 .5 11.5 4C9 7.5 4 7.5 1 4ZM11 4L15.5 .8V7.2Z" /></svg><i /><i /><i /></span>}
        </span>
      </div>
      <div className="gg-text">
        <strong>{entry.title}</strong>
        <span className="gg-when">{entry.when}</span>
        <span>{entry.what}</span>
        <button type="button" onClick={() => setOwn((n) => n + 1)}>↻ Rejouer</button>
      </div>
    </div>
  );
}

export default function GalahadGallery() {
  const [style, setStyle] = useState<CoachStyle>("cyber");
  const [white, setWhite] = useState(false);
  const [run, setRun] = useState(0);
  return (
    <main className="gg-page">
      <style>{`
        .gg-page { position: fixed; inset: 0; overflow-y: auto; max-width: 980px; margin: 0 auto; padding: 24px 16px 48px; color: var(--c-text, #e6edf3); font: 14px/1.4 system-ui, sans-serif; }
        .gg-page h1 { margin: 0 0 4px; font-size: 22px; }
        .gg-bar { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 20px; }
        .gg-page button { padding: 6px 12px; border-radius: 8px; border: 1px solid rgb(128 128 128 / .45); background: rgb(128 128 128 / .15); color: inherit; font: inherit; cursor: pointer; }
        .gg-page button[aria-pressed="true"] { background: var(--c-acc, #4aa3ff); color: #0d1417; border-color: transparent; }
        .gg-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
        .gg-card { display: flex; gap: 14px; align-items: center; padding: 14px; border-radius: 12px; border: 1px solid rgb(128 128 128 / .3); background: rgb(128 128 128 / .08); }
        .gg-text { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; font-size: 13px; }
        .gg-text strong { font-size: 15px; }
        .gg-when { opacity: .7; font-style: italic; }
      `}</style>
      <h1>Animations de Galahad</h1>
      <div>Page de consultation (développement) : les vrais avatars et le vrai CSS. “Rejouer” relance l'animation d'une carte.</div>
      <div className="gg-bar">
        <button type="button" aria-pressed={style === "cyber"} onClick={() => setStyle("cyber")}>Cavalier</button>
        <button type="button" aria-pressed={style === "merlin"} onClick={() => setStyle("merlin")}>Œil (merlin)</button>
        <button type="button" aria-pressed={!white} onClick={() => setWhite(false)}>Noirs</button>
        <button type="button" aria-pressed={white} onClick={() => setWhite(true)}>Blancs</button>
        <button type="button" onClick={() => setRun((n) => n + 1)}>↻ Tout rejouer</button>
      </div>
      <div className="gg-grid">{ENTRIES.map((entry) => <Card key={entry.id} entry={entry} style={style} white={white} run={run} />)}</div>
    </main>
  );
}
