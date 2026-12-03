import { useEffect, useState } from "react";
import { CoachAvatarBadge, CoachAvatarFor } from "../training/ExerciseFeedback";

/** Prototype page (development only, `?bulles`): several possible designs for Galahad's bubble, with the real avatar, in both themes. */
const VARIANTS = [
  { id: "bd", title: "1 · BD classique", note: "Phylactère de bande dessinée : fond crème, texte encre, contour épais et ombre portée franche. Le plus lisible, dans les deux thèmes." },
  { id: "bdnuit", title: "2 · BD de nuit", note: "Même idée, mais à la couleur de l’avatar : acier sombre, contour crème comme son anneau, ombre portée ambre." },
  { id: "plaque", title: "3 · Plaque chanfreinée", note: "Panneau de robot aux angles coupés, filet ambre fin, ergot ambre qui montre l’avatar." },
  { id: "cartouche", title: "4 · Cartouche de chevalier", note: "Cuir sombre (parchemin en thème clair), double filet doré, losanges aux extrémités : le côté chevalier." },
  { id: "terminal", title: "5 · Terminal", note: "Fenêtre d’instrument : barre de titre « Galahad » avec voyant ambre, curseur qui clignote, liaison ambre vers l’avatar." },
  { id: "pensee", title: "6 · Bulle ronde et petits ronds", note: "Forme arrondie et deux petits ronds qui rapetissent jusqu’à l’avatar, comme une bulle de pensée de BD." },
] as const;

/** Reliefs: the bubble takes up the avatar's badge (engraved board, bevelled rim light at the top left and dark at the bottom right, cream graduations, amber halo, thickness of the knight). */
const RELIEF = [
  { id: "grave", title: "A · Plateau gravé", note: "Le plateau de l’avatar tel quel : fond d’acier dégradé, liseré biseauté (lumière en haut à gauche), fine ligne de graduations crème à l’intérieur, halo ambre." },
  { id: "cadran", title: "B · Cadran serti", note: "Un large cadre de métal biseauté, graduations crème posées sur le cadre, et le texte dans un creux sombre comme un cadran." },
  { id: "halo", title: "C · Relief doux et halo", note: "Sans graduations : fond bombé (reflet en haut, ombre en bas), fin liseré ambre et halo ambre comme celui de l’avatar. Le plus discret." },
  { id: "extru", title: "D · Épaisseur du cavalier", note: "Liseré biseauté et graduations, plus l’épaisseur : la plaque est extrudée en couches de plus en plus sombres, comme le cavalier." },
] as const;

function Sample({ id }: { id: string }) {
  return (
    <div className={`bp ${id === "grave" || id === "cadran" || id === "halo" || id === "extru" ? "bp-rel" : ""} bp-${id}`}>
      {id === "terminal" && <div className="bp-head"><i />Galahad</div>}
      <div className="bp-body">
        <div className="bp-t">Capture un pion : menace sa tour f1.</div>
        <div className="bp-t"><span className="gloss-term gloss-chip">Pièce piégée</span> possible.</div>
        <div className="bp-s">Meilleur coup : Fa6, en 2 coups, tu gagnes 9 points de matériel. Menace sa tour f1.{id === "terminal" && <b className="bp-caret" />}</div>
      </div>
    </div>
  );
}

export default function BubbleGallery() {
  const [light, setLight] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.appTheme = light ? "clair" : "sienne";
    root.dataset.appScheme = light ? "light" : "dark";
  }, [light]);
  return (
    <main className="bp-page">
      <style>{CSS}</style>
      <h1>Bulles de Galahad : prototypes</h1>
      <div>Page de consultation (développement). Les mêmes phrases, six dessins ; dis-moi le numéro qui te plaît, ou ce que tu prends à chacun.</div>
      <div className="bp-bar">
        <button type="button" aria-pressed={!light} onClick={() => setLight(false)}>Thème sombre</button>
        <button type="button" aria-pressed={light} onClick={() => setLight(true)}>Thème clair</button>
      </div>
      <section className="bp-card bp-real">
        <h2>Bulle réelle (vrai CSS de l’appli)</h2>
        <p>Thème sombre : BD de nuit ; thème clair : BD classique. Trois verdicts.</p>
        {(["success", "warning", "danger"] as const).map((tone) => (
          <div key={tone} className={`coach-message ${tone}`} data-mood="neutral" data-style="cyber" data-robot="" style={{ animation: "none", marginBottom: 14 }}>
            <span className="coach-avatar" data-mood="neutral" data-style="cyber" data-robot=""><CoachAvatarFor style="cyber" white={false} /></span>
            <span className="coach-tail" />
            <div className="coach-bubble">
              <strong className="coach-opening">{tone === "success" ? "Meilleur coup" : tone === "warning" ? "Imprécision" : "Gaffe"}</strong>
              <p className="coach-step-body">Capture un pion : menace sa tour f1. <span className="gloss-term gloss-chip">Pièce piégée</span> possible.</p>
              <div className="coach-engine">Meilleur coup : Fa6, en 2 coups, tu gagnes 9 points de matériel.</div>
            </div>
          </div>
        ))}
      </section>
      <h2 className="bp-h2">Relief : reprendre la pastille de l’avatar</h2>
      <div className="bp-grid">
        {RELIEF.map((v) => (
          <section key={v.id} className="bp-card">
            <h2>{v.title}</h2>
            <p>{v.note}</p>
            <div className="bp-row">
              <CoachAvatarBadge style="cyber" size={76} />
              <Sample id={v.id} />
            </div>
          </section>
        ))}
      </div>
      <h2 className="bp-h2">Prototypes précédents</h2>
      <div className="bp-grid">
        {VARIANTS.map((v) => (
          <section key={v.id} className="bp-card">
            <h2>{v.title}</h2>
            <p>{v.note}</p>
            <div className="bp-row">
              <CoachAvatarBadge style="cyber" size={76} />
              <Sample id={v.id} />
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}

const CSS = `
.bp-page { position: fixed; inset: 0; overflow-y: auto; padding: 24px 20px 56px; color: var(--c-text); background: var(--c-bg, #11110f); font: 14px/1.4 system-ui, sans-serif; }
.bp-page h1 { margin: 0 0 4px; font-size: 22px; }
.bp-bar { display: flex; gap: 8px; margin: 14px 0 22px; }
.bp-bar button { padding: 6px 12px; border-radius: 8px; border: 1px solid rgb(128 128 128 / .45); background: rgb(128 128 128 / .15); color: inherit; font: inherit; cursor: pointer; }
.bp-bar button[aria-pressed="true"] { background: var(--c-acc); color: #0d1417; border-color: transparent; }
.bp-real { max-width: 560px; margin-bottom: 18px; }
.bp-real .coach-message { --coach-size: 76px; }
.bp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(440px, 1fr)); gap: 18px; max-width: 1100px; }
.bp-card { padding: 16px; border-radius: 12px; border: 1px solid rgb(128 128 128 / .3); background: rgb(128 128 128 / .08); }
.bp-card h2 { margin: 0 0 2px; font-size: 16px; }
.bp-card p { margin: 0 0 14px; opacity: .75; font-size: 13px; }
.bp-row { display: flex; align-items: flex-end; gap: 22px; }
.bp { position: relative; flex: 1; min-width: 0; font-size: 13.5px; line-height: 1.5; color: var(--c-text); }
.bp-body { padding: 11px 15px 12px; }
.bp-t { font-weight: 700; }
.bp-s { margin-top: 6px; font-size: 12.5px; line-height: 1.45; }
.bp .gloss-chip { white-space: nowrap; }
.bp-caret { display: inline-block; width: 7px; height: 13px; margin-left: 3px; vertical-align: -2px; background: var(--c-acc); animation: bp-blink 1.1s steps(1) infinite; }
@keyframes bp-blink { 50% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .bp-caret { animation: none; } }

/* 1 · Classic comic */
.bp-bd { --ink: #17120d; --paper: #f7efdd; margin-left: 4px; border: 2.5px solid var(--ink); border-radius: 20px; background: var(--paper); box-shadow: 4px 5px 0 rgb(0 0 0 / .55); color: var(--ink); }
.bp-bd .bp-s { color: #4a3d2c; }
.bp-bd .gloss-term { color: #8a3a0c; background: rgb(138 58 12 / .12); box-shadow: inset 0 0 0 1px rgb(138 58 12 / .4); }
.bp-bd::before { content: ""; position: absolute; left: -23px; bottom: 9px; width: 24px; height: 24px; background: var(--ink); clip-path: polygon(100% 0, 0 100%, 100% 100%); }
.bp-bd::after { content: ""; position: absolute; left: -16px; bottom: 11.5px; width: 19px; height: 19px; background: var(--paper); clip-path: polygon(100% 0, 0 100%, 100% 100%); }
:root[data-app-scheme="light"] .bp-bd { box-shadow: 4px 5px 0 rgb(0 0 0 / .28); }

/* 2 · Night comic */
.bp-bdnuit { --edge: #e6d8bd; --paper: #1b222a; margin-left: 4px; border: 2px solid var(--edge); border-radius: 18px; background: var(--paper); box-shadow: 4px 4px 0 color-mix(in srgb, var(--c-acc) 85%, #000); }
.bp-bdnuit::before { content: ""; position: absolute; left: -22px; bottom: 9px; width: 24px; height: 24px; background: var(--edge); clip-path: polygon(100% 0, 0 100%, 100% 100%); }
.bp-bdnuit::after { content: ""; position: absolute; left: -16px; bottom: 11px; width: 19px; height: 19px; background: var(--paper); clip-path: polygon(100% 0, 0 100%, 100% 100%); }
.bp-bdnuit .bp-s { color: var(--c-text2); }
:root[data-app-scheme="light"] .bp-bdnuit { --edge: #2b1b00; --paper: #fff8ea; }
:root[data-app-scheme="light"] .bp-bdnuit .bp-t { color: #2b1b00; }

/* 3 · Bevelled plate */
.bp-plaque { --edge: color-mix(in srgb, var(--c-acc) 70%, transparent); --paper: #1b222a; padding: 1px 1px 1px 13px; background: var(--edge); clip-path: polygon(12px 0, calc(100% - 12px) 0, 100% 12px, 100% calc(100% - 12px), calc(100% - 12px) 100%, 12px 100%, 12px 84%, 0 76%, 12px 68%); }
.bp-plaque .bp-body { background: var(--paper); clip-path: polygon(0 0, calc(100% - 11px) 0, 100% 11px, 100% calc(100% - 11px), calc(100% - 11px) 100%, 0 100%); padding-right: 20px; }
.bp-plaque .bp-s { color: var(--c-text2); }
:root[data-app-scheme="light"] .bp-plaque { --edge: color-mix(in srgb, var(--c-acc) 80%, #fff 0%); --paper: #fbf4e8; }

/* 4 · Knight cartouche */
.bp-cartouche { --gold: #c9a24b; --leather: #2a2118; margin-left: 10px; border: 1px solid var(--gold); border-radius: 4px; background: var(--leather); box-shadow: inset 0 0 0 4px var(--leather), inset 0 0 0 5px color-mix(in srgb, var(--gold) 55%, transparent); color: #f1e6cf; }
.bp-cartouche .bp-body { padding: 14px 20px 15px; }
.bp-cartouche .bp-s { color: #cdbd9c; }
.bp-cartouche .gloss-term { color: #f0c866; background: rgb(240 200 102 / .14); box-shadow: inset 0 0 0 1px rgb(240 200 102 / .4); }
.bp-cartouche::before, .bp-cartouche::after { content: ""; position: absolute; top: calc(50% - 5px); width: 9px; height: 9px; background: var(--gold); transform: rotate(45deg); }
.bp-cartouche::before { left: -6px; }
.bp-cartouche::after { right: -6px; }
:root[data-app-scheme="light"] .bp-cartouche { --gold: #9a6b1c; --leather: #f6ead0; color: #3a2a12; }
:root[data-app-scheme="light"] .bp-cartouche .bp-s { color: #5e4a2a; }
:root[data-app-scheme="light"] .bp-cartouche .gloss-term { color: #7a3d08; background: rgb(122 61 8 / .1); box-shadow: inset 0 0 0 1px rgb(122 61 8 / .35); }

/* 5 · Terminal */
.bp-terminal { --edge: #33414f; --paper: #0e1318; margin-left: 16px; border: 1px solid var(--edge); border-radius: 6px; background: var(--paper); }
.bp-terminal::before { content: ""; position: absolute; left: -17px; top: 13px; width: 17px; height: 1px; background: var(--c-acc); }
.bp-head { display: flex; align-items: center; gap: 7px; padding: 6px 12px; border-bottom: 1px dashed var(--edge); font-size: 10.5px; font-weight: 700; letter-spacing: .16em; text-transform: uppercase; color: var(--c-acc); }
.bp-head i { width: 7px; height: 7px; border-radius: 50%; background: var(--c-acc); box-shadow: 0 0 6px var(--c-acc); }
.bp-terminal .bp-s { color: var(--c-text2); }
:root[data-app-scheme="light"] .bp-terminal { --edge: #b6c0ca; --paper: #f4f6f8; }
:root[data-app-scheme="light"] .bp-terminal .bp-head { color: #8a3a0c; }

/* Reliefs (A to D): shared variables; light theme = same design on warm paper. */
.bp-h2 { margin: 26px 0 12px; font-size: 18px; }
.bp-rel { --p1: #3a4553; --p2: #0e1318; --hi: #dbe3ea; --mid: #6b7580; --lo: #06080b; --ring: #e6d8bd; --tail: #151c23; --txt: var(--c-text); --txt2: var(--c-text2); --glow: color-mix(in srgb, var(--c-acc) 38%, transparent); margin-left: 6px; border-radius: 18px; color: var(--txt); }
.bp-rel .bp-body { position: relative; }
.bp-rel .bp-s { color: var(--txt2); }
:root[data-app-scheme="light"] .bp-rel { --p1: #fffaf0; --p2: #ead9b8; --hi: #ffffff; --mid: #b59a68; --lo: #6a4a1c; --ring: #6b5434; --tail: #f0e2c2; --txt: #2b1b00; --txt2: #5a4730; --glow: color-mix(in srgb, var(--c-acc) 22%, transparent); }
:root[data-app-scheme="light"] .bp-rel .gloss-term { color: #8a3a0c; background: rgb(138 58 12 / .12); box-shadow: inset 0 0 0 1px rgb(138 58 12 / .4); }
.bp-rel::before { content: ""; position: absolute; left: -22px; bottom: 9px; width: 24px; height: 24px; background: var(--mid); clip-path: polygon(100% 0, 0 100%, 100% 100%); }
.bp-rel::after { content: ""; position: absolute; left: -16px; bottom: 11px; width: 19px; height: 19px; background: var(--tail); clip-path: polygon(100% 0, 0 100%, 100% 100%); }

/* A · Engraved board */
.bp-grave { border: 2px solid transparent; background: radial-gradient(130% 150% at 30% 0%, var(--p1), var(--p2) 78%) padding-box, linear-gradient(135deg, var(--hi), var(--mid) 50%, var(--lo)) border-box; box-shadow: 0 0 0 1px rgb(0 0 0 / .75), 0 0 14px var(--glow), 0 6px 14px -5px rgb(0 0 0 / .55); }
.bp-grave .bp-body { padding: 13px 19px 14px; }
.bp-grave .bp-body::before { content: ""; position: absolute; inset: 4px; border: 1px dashed color-mix(in srgb, var(--ring) 60%, transparent); border-radius: 14px; pointer-events: none; }

/* B · Set dial */
.bp-cadran { padding: 6px; border-radius: 20px; background: linear-gradient(135deg, var(--hi), var(--mid) 50%, var(--lo)); box-shadow: 0 0 0 1px rgb(0 0 0 / .75), 0 0 14px var(--glow), 0 6px 14px -5px rgb(0 0 0 / .55); }
.bp-cadran .bp-body { padding: 10px 14px 11px; border-radius: 15px; background: radial-gradient(130% 150% at 30% 0%, var(--p1), var(--p2) 78%); box-shadow: inset 0 2px 6px rgb(0 0 0 / .65), inset 0 -1px 0 rgb(255 255 255 / .14); }
.bp-cadran .bp-body::before { content: ""; position: absolute; inset: -3.5px; border: 1px dashed var(--ring); border-radius: 18px; opacity: .8; pointer-events: none; }
.bp-cadran::after { display: none; }
:root[data-app-scheme="light"] .bp-cadran .bp-body { box-shadow: inset 0 2px 6px rgb(60 35 0 / .35), inset 0 -1px 0 rgb(255 255 255 / .6); }

/* C · Soft relief and halo */
.bp-halo { border: 1px solid color-mix(in srgb, var(--c-acc) 55%, transparent); background: radial-gradient(130% 150% at 30% 0%, var(--p1), var(--p2) 78%); box-shadow: 0 0 14px var(--glow), 0 6px 12px -4px rgb(0 0 0 / .5), inset 0 1px 0 rgb(255 255 255 / .25), inset 0 -3px 6px rgb(0 0 0 / .4); }
.bp-halo .bp-body { padding: 12px 17px 13px; }
.bp-halo::before { background: color-mix(in srgb, var(--c-acc) 55%, var(--tail)); }
:root[data-app-scheme="light"] .bp-halo { box-shadow: 0 0 12px var(--glow), 0 6px 12px -4px rgb(60 35 0 / .3), inset 0 1px 0 #fff, inset 0 -3px 6px rgb(106 74 28 / .28); }

/* D · Knight thickness */
.bp-extru { --x1: #1f272f; --x2: #181e25; --x3: #12171d; --x4: #0c1014; border: 2px solid transparent; margin-right: 6px; background: radial-gradient(130% 150% at 30% 0%, var(--p1), var(--p2) 78%) padding-box, linear-gradient(135deg, var(--hi), var(--mid) 50%, var(--lo)) border-box; box-shadow: 1px 1.5px 0 var(--x1), 2px 3px 0 var(--x2), 3px 4.5px 0 var(--x3), 4px 6px 0 var(--x4), 6px 9px 12px rgb(0 0 0 / .55); }
.bp-extru .bp-body { padding: 13px 19px 14px; }
.bp-extru .bp-body::before { content: ""; position: absolute; inset: 4px; border: 1px dashed color-mix(in srgb, var(--ring) 60%, transparent); border-radius: 14px; pointer-events: none; }
:root[data-app-scheme="light"] .bp-extru { --x1: #d9c79e; --x2: #c9b283; --x3: #b89e6c; --x4: #a68a58; box-shadow: 1px 1.5px 0 var(--x1), 2px 3px 0 var(--x2), 3px 4.5px 0 var(--x3), 4px 6px 0 var(--x4), 6px 9px 12px rgb(60 35 0 / .3); }

/* 6 · Round bubble and small circles */
.bp-pensee { --edge: color-mix(in srgb, var(--c-acc) 60%, #1b222a); --paper: #1b222a; margin-left: 24px; border: 1.5px solid var(--edge); border-radius: 28px; background: var(--paper); }
.bp-pensee .bp-body { padding: 13px 22px 14px; }
.bp-pensee .bp-s { color: var(--c-text2); }
.bp-pensee::before { content: ""; position: absolute; left: -15px; bottom: 6px; width: 11px; height: 11px; border-radius: 50%; border: 1.5px solid var(--edge); background: var(--paper); }
.bp-pensee::after { content: ""; position: absolute; left: -25px; bottom: -2px; width: 7px; height: 7px; border-radius: 50%; border: 1.5px solid var(--edge); background: var(--paper); }
:root[data-app-scheme="light"] .bp-pensee { --edge: color-mix(in srgb, var(--c-acc) 70%, #fff); --paper: #fbf4e8; }
`;
