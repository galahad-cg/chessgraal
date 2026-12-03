import { sessionEnd } from "../components/training/trainingSessions";

const started = "2026-11-19T10:00:00Z";
const now = new Date("2026-11-19T10:05:00Z");

describe("sessionEnd", () => {
  it("une séance terminée s'arrête à la dernière réponse, pas au clic sur « Suivant »", () => {
    const answered = Date.parse("2026-11-19T10:00:20Z");
    const end = sessionEnd("completed", started, answered, now);
    expect(end.getTime()).toBe(answered);
    expect((end.getTime() - Date.parse(started)) / 1000).toBe(20);
  });
  it("sans réponse enregistrée, la séance s'arrête maintenant", () => {
    expect(sessionEnd("completed", started, null, now)).toBe(now);
  });
  it("une réponse antérieure au début (séance reprise) est ignorée", () => {
    expect(sessionEnd("completed", started, Date.parse("2026-11-19T09:59:00Z"), now)).toBe(now);
  });
  it("une séance abandonnée s'arrête maintenant", () => {
    expect(sessionEnd("abandoned", started, Date.parse("2026-11-19T10:00:20Z"), now)).toBe(now);
  });
});
