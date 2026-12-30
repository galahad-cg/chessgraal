import type { CSSProperties, ReactNode, Ref } from "react";
import { Undo2 } from "lucide-react";
import { MoveStripBar, lineStripItems } from "../MoveStrip";
import LineNavBar from "../review/LineNavBar";
import { useFirstStepCue } from "../../hooks/useFirstStepCue";
import StepButton from "../StepButton";
import { L } from "../../lib/hints/core";
import { ANSWER_KEYS, type LineStep } from "../../lib/hints";
import { ARROW_COLORS } from "./OpponentChoices";
import type { HintLevel } from "../../lib/adaptive";
import { ActionIcon } from "./ExerciseFeedback";
import HintButton from "./HintButton";
import ExerciseSteps from "./ExerciseSteps";
import type { WrongAttempt } from "./exerciseTypes";

/** Recommended line or refutation browsed half-move by half-move (`index` null = no reading in progress). */
export type LineWalk = {
  steps: LineStep[];
  index: number | null;
  /** First readable half-move: -1 (starting position) or 0 if the player has just played it. */
  floor: number;
  startFen: string;
  show: (index: number) => void;
  exit: () => void;
  previous: () => void;
  next: () => void;
};

/** Browsing of moves already played in “Continuer la partie” mode. */
export type ExploreNav = {
  view: number;
  length: number;
  go: (index: number) => void;
  previous: () => void;
  next: () => void;
};

/** Exercise action bar: hints, “Réessayer”, next, or navigation in a line / in the game in progress. */
export default function ExerciseActions({
  containerRef,
  mobile,
  touch,
  line,
  exploring,
  explore,
  checking,
  asksQuestion,
  hintLevel,
  hintWait = 0,
  showSolution,
  wrong,
  finished,
  solved,
  inMateSequence,
  autoAdvance,
  finishesSession = false,
  onHint,
  onRestart,
  onUndoWrong,
  onRetryQuiz = null,
  onConclude,
  onContinue,
  quizOpen = false,
  onClose,
  onNextSameTheme,
  modeAction = null,
  answers = [],
  answersLabel,
  candidatesOpen = false,
  step = null,
  withArrows = true,
}: {
  containerRef: Ref<HTMLDivElement>;
  mobile: boolean;
  touch: boolean;
  line: LineWalk | null;
  exploring: boolean;
  explore: ExploreNav;
  checking: boolean;
  asksQuestion: boolean;
  hintLevel: HintLevel;
  /** Seconds of thinking left before the next hint (0 = available). */
  hintWait?: number;
  showSolution: boolean;
  wrong: WrongAttempt | null;
  finished: boolean;
  solved: boolean;
  inMateSequence: boolean;
  autoAdvance: boolean;
  /** Last exercise of the session (e.g. problem of the day): the main button ends the session instead of moving on to the next exercise. */
  finishesSession?: boolean;
  /** Next hint (threat, motif), then the solution on the third press. */
  onHint: () => void;
  onRestart: () => void;
  onUndoWrong: () => void;
  /** Wrong answer to “Which tactical theme?”: “Try again” asks the question again (without the answer already refused). */
  onRetryQuiz?: (() => void) | null;
  onConclude: () => void;
  /** Absent for an endgame (already played out to its end) and once the game is over on the board. */
  onContinue?: () => void;
  /** A Galahad question is open: its C key answers, it must not also continue the game. */
  quizOpen?: boolean;
  onClose: () => void;
  onNextSameTheme?: () => void;
  /** Action specific to the current mode (“Valider”, “Voir la suite”…): it is placed here, with the other buttons, not in Galahad's bubble. */
  modeAction?: { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean } | null;
  /** Answers to Galahad's question; `key` is also their keyboard shortcut. */
  answers?: { key: string; /** Shown in place of the key (“?” for the answer the board does not show); the key stays the shortcut. */ keyLabel?: string; label: string; onClick: () => void; /** Written in full, without a letter (tactical theme, arrows turned off); otherwise a letter alone. */ text?: boolean; /** Hover or focus of the button: the board highlights what it designates. */ onHover?: (on: boolean) => void }[];
  /** “Tes échecs et tes prises ?” in progress: neither hint (it would close the question) nor retry, the buttons are removed. */
  candidatesOpen?: boolean;
  /** Question asked by Galahad when the answers are written in full: accessible name of the button group. */
  answersLabel?: string;
  /** Step in progress of the “answer, then draw arrows” sequence (null = no cue). */
  step?: 1 | 2 | 3 | null;
  /** The cue has an arrows step (false: two steps, the last one being “Play the move”). */
  withArrows?: boolean;
}) {
  const lineIndex = line?.index ?? null;
  // Question open: neither hint (it would give the answer) nor retry, “Suivant” or “Continuer”; the answers take their place.
  const answering = answers.length > 0;
  const textAnswers = answers.some((answer) => answer.text);
  const answerButton = (answer: (typeof answers)[number]) => (
    <button key={answer.key} type="button" className="secondary-button answer-choice" style={(answer.onHover ? { "--col": ARROW_COLORS[ANSWER_KEYS.indexOf(answer.key)] } : undefined) as CSSProperties | undefined} data-arrow-answer={answer.text ? undefined : "true"} aria-keyshortcuts={answer.key} aria-label={answer.keyLabel ? L("Autre réponse", "Other answer") : undefined} onClick={answer.onClick} onMouseEnter={() => answer.onHover?.(true)} onMouseLeave={() => answer.onHover?.(false)} onFocus={() => answer.onHover?.(true)} onBlur={() => answer.onHover?.(false)}>
      {/* The letter sits on a dot of the answer's colour (that of its arrow). */}
      {answer.text ? <span className="answer-text">{answer.label}</span> : <span className="answer-key">{answer.keyLabel ?? answer.key}</span>}
    </button>
  );
  // “Suivant” (or “Terminer”) is shown: it is the only main action of the screen, “Réessayer” steps back to secondary.
  const nextShown = (finished || solved) && autoAdvance && !answering && !quizOpen;
  const retryIsMain = !nextShown && !modeAction;
  const cueNext = useFirstStepCue(lineIndex !== null, line !== null && lineIndex !== null && lineIndex <= line.floor);
  return (
    <div className={`exercise-actions${(finished || solved) && !exploring ? " is-finished" : ""}`} ref={containerRef}>
      {line && lineIndex !== null && mobile ? (
        /* Mobile: the line is read in the same move strip as everywhere else, with ↩ to return to the exercise. */
        <MoveStripBar
          label={L("Coups de la ligne", "Line moves")}
          items={lineStripItems(line.steps.slice(line.floor + 1).map((step) => step.san), {
            startNumber: Number((line.floor >= 0 ? line.steps[line.floor].fen : line.startFen).split(" ")[5]) || 1,
            blackFirst: (line.floor >= 0 ? line.steps[line.floor].fen : line.startFen).split(" ")[1] === "b",
            view: lineIndex - line.floor,
            onSelect: (view) => line.show(line.floor + view),
          })}
          previous={{ disabled: lineIndex <= line.floor, onStep: line.previous, repeat: line.previous }}
          next={{ disabled: lineIndex >= line.steps.length - 1, onStep: line.next, repeat: line.next, cue: cueNext }}
        />
      ) : line && lineIndex !== null ? (
        <LineNavBar
          onPrevious={line.previous}
          onNext={line.next}
          canPrevious={lineIndex > line.floor}
          canNext={lineIndex < line.steps.length - 1}
          cueNext={cueNext}
          counter={`${lineIndex - line.floor}/${line.steps.length - 1 - line.floor}`}
        />
      ) : exploring ? (
        <>
          <button type="button" className="secondary-button exercise-return" title={L("Revenir à l’exercice (R)", "Return to the exercise (R)")} aria-label={L("Revenir à l’exercice", "Return to the exercise")} aria-keyshortcuts="R" onClick={onRestart} disabled={checking}>
            <Undo2 size={20} aria-hidden="true" />
          </button>
          <StepButton direction="previous" onStep={() => explore.go(explore.view - 1)} repeat={explore.previous} disabled={checking || explore.view <= 0} />
          <StepButton direction="next" onStep={() => explore.go(explore.view + 1)} repeat={explore.next} disabled={checking || explore.view >= explore.length - 1} />
          {/* Outside the statistics, but the session continues: Next / Finish stays there once the free game has begun. */}
          {autoAdvance && (
            <button type="button" className="primary-button" title={finishesSession ? L("Terminer et voir le bilan (Entrée)", "Finish and see the summary (Enter)") : L("Exercice suivant (Entrée)", "Next exercise (Enter)")} aria-keyshortcuts="Enter" onClick={onClose} disabled={checking}>
              <ActionIcon name="next" />
              {finishesSession ? L("Terminer", "Finish") : L("Suivant", "Next")}
            </button>
          )}
        </>
      ) : (
        <>
          {step && <ExerciseSteps step={step} touch={touch} withArrows={withArrows} />}
          {/* Right thumb: the buttons run from the least to the most important, in every workshop: carrying on outside the statistics (tertiary), “Try again” (secondary), then the way forward (primary). */}
          {finished && !exploring && !answering && !quizOpen && onContinue && (
            <button type="button" className="tertiary-button" disabled={lineIndex !== null} title={L("Poursuivre la partie contre Stockfish, hors statistiques (C)", "Carry on playing against Stockfish, outside the statistics (C)")} aria-keyshortcuts="C" onClick={onContinue}>
              <ActionIcon name="play" />
              {L("Continuer", "Carry on")}
            </button>
          )}
          {/* Not next to “Réessayer” of the theme question: two buttons with the same icon would look like one choice. */}
          {finished && !exploring && !answering && !quizOpen && !onRetryQuiz && (
            <button type="button" className="secondary-button" title={L("Rejouer la position depuis le début, hors statistiques (R)", "Play the position again from the start, outside the statistics (R)")} aria-keyshortcuts="R" onClick={onRestart}>
              <ActionIcon name="retry" />
              {L("Rejouer", "Play again")}
            </button>
          )}
          {/* As long as a preliminary question is asked (opponent, checks and captures: a hint would close it): neither hint (it would give the answer) nor retry, they would be useless: they are removed.
              Hints 1 (turn), 2 (motif) and 3 (piece); the 4th gives the answer, like the old “Solution” button. */}
          {!asksQuestion && !candidatesOpen && !answering && <>
          <HintButton
            given={showSolution ? 3 : Math.max(hintLevel - 1, 0)}
            total={3}
            solution={hintLevel >= 3}
            title={hintWait > 0 && !showSolution ? L(`Réfléchis encore ${hintWait} s : un coup faux débloque l’indice tout de suite`, `Think a little longer (${hintWait} s): a wrong move unlocks the hint at once`) : hintLevel >= 3 ? L("Indice 3/3 : afficher la solution (I)", "Hint 3/3: show the solution (I)") : L(`Indice suivant : ${hintLevel === 0 ? "motif" : "pièce"} (I)`, `Next hint: ${hintLevel === 0 ? "motif" : "piece"} (I)`)}
            onClick={onHint}
            disabled={asksQuestion || checking || finished || showSolution || hintWait > 0}
            suffix={hintWait > 0 && !showSolution ? <span className="hint-wait" aria-hidden="true">{` · ${hintWait}`}</span> : undefined}
          />

          {/* Undoes the refused move; a finished exercise is started over with “Rejouer” above. */}
          {(wrong || onRetryQuiz) && <button
            type="button"
            className={retryIsMain ? "primary-button" : "secondary-button"}
            title={onRetryQuiz && !wrong ? L("Répondre de nouveau à la question", "Answer the question again") : L("Annuler ce coup et rejouer la position (R)", "Undo this move and replay the position (R)")}
            aria-keyshortcuts={wrong ? "R" : undefined}
            onClick={wrong ? onUndoWrong : onRetryQuiz!}
            disabled={asksQuestion || checking}
            autoFocus={retryIsMain}
          >
            <ActionIcon name="retry" />
            {L("Réessayer", "Try again")}
          </button>}
          </>}

          {/* As long as a question is asked, neither “Suivant” nor “Continuer”: they would skip it. */}
          {textAnswers ? (
            <div className="exercise-answers" role="group" aria-label={answersLabel}>
              {answers.map(answerButton)}
            </div>
          ) : answers.map(answerButton)}

          {inMateSequence && !finished && (
            <button type="button" className="secondary-button" title={L("Conclure la séquence (C)", "Finish the sequence (C)")} aria-keyshortcuts="C" onClick={onConclude}>
              <ActionIcon name="done" />
              {L("Conclure", "Finish")}
            </button>
          )}
          {(finished || solved) && onNextSameTheme && !answering && !quizOpen && (
            <button type="button" className="secondary-button" title={L("Exercice suivant du même thème (T)", "Next exercise on the same theme (T)")} aria-keyshortcuts="T" onClick={onNextSameTheme}>
              <ActionIcon name="theme" />
              {L("Même thème", "Same theme")}
            </button>
          )}
          {nextShown && (
            <button type="button" className="primary-button" title={finishesSession ? L("Terminer et voir le bilan (Entrée)", "Finish and see the summary (Enter)") : L("Exercice suivant (Entrée)", "Next exercise (Enter)")} aria-keyshortcuts="Enter" onClick={onClose} autoFocus>
              <ActionIcon name="next" />
              {finishesSession ? L("Terminer", "Finish") : L("Suivant", "Next")}
            </button>
          )}
          {modeAction && (
            <button type="button" className="primary-button mode-action" onClick={modeAction.onClick} disabled={modeAction.disabled}>
              {modeAction.icon}
              {modeAction.label}
            </button>
          )}
        </>
      )}
    </div>
  );
}
