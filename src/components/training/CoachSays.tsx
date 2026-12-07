import { tr } from "../../i18n";
import { useSettings } from "../../hooks/useSettings";
import { CoachBubble, TypedText, type CoachMood, type CoachTone } from "./ExerciseFeedback";

/** An instruction or a piece of advice said by Galahad (coach bubble) instead of a text banner: for the workshops outside games (Traps). */
export default function CoachSays({ text, speech = text, tone = "neutral", mood = "hint", white = false }: { text: string; /** What is read aloud, when it is less than what is written. */ speech?: string; tone?: CoachTone; mood?: CoachMood; white?: boolean }) {
  const { coachStyle } = useSettings();
  return (
    <div className="coach-chat coach-says" role="log" aria-live="polite" aria-label={tr("position.coachLog")}>
      <CoachBubble avatarStyle={coachStyle} white={white} tone={tone} mood={mood} speech={speech}>
        <TypedText text={text} />
      </CoachBubble>
    </div>
  );
}
