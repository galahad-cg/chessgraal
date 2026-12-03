import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { getDefaultPlayer } from "./defaultPlayer";
import { L } from "./hints/core";
import { activeStreak, dayKey } from "./dailyGoal";
import { loadReviewSettings } from "./reviewSettings";
import { readSessions } from "../components/training/trainingSessions";

const REMINDER_ID = 4101;
/** Days scheduled in advance: the text depends on the streak, which changes with each session (rescheduled at each launch and each session). */
const REMINDER_DAYS = 7;

/** Current weak point (Diagnostic title), memorised so that the notification can name it. */
const WEAKNESS_KEY = "chessgraal-reminder-weakness-v1";

function storedWeakness(): string | null {
  try { return localStorage.getItem(WEAKNESS_KEY) || null; } catch { return null; }
}

/** Memorises the Diagnostic's weak point no. 1; reschedules the reminders if it changes. */
export function rememberReminderWeakness(title: string | null): void {
  if ((title || null) === storedWeakness()) return;
  try {
    if (title) localStorage.setItem(WEAKNESS_KEY, title); else localStorage.removeItem(WEAKNESS_KEY);
  } catch { return; }
  resyncTrainingReminder();
}

/**
 * Notification body, drawn from a battery of variants: `seed` (the day number) changes from one to the next.
 * With a streak to extend, the text names it; otherwise it alternates between a weak point to work on and simple invitations.
 */
export function reminderBody(player: string, streak = 0, weakness: string | null = null, seed = 0): string {
  return reminderMessage(player, streak, weakness, seed).body;
}

/** Like `reminderBody`, and says whether the text names the weak point: tapping the notification then launches a session targeted on it. */
export function reminderMessage(player: string, streak = 0, weakness: string | null = null, seed = 0): { body: string; targeted: boolean } {
  const name = player.trim();
  const days = (n: number) => L(`${n} jour${n > 1 ? "s" : ""}`, `${n} day${n > 1 ? "s" : ""}`);
  const weak = weakness ? weakness.charAt(0).toLowerCase() + weakness.slice(1) : "";
  const plain = (text: string) => ({ text, targeted: false });
  const aimed = (text: string) => ({ text, targeted: true });
  const pool = streak > 0
    ? [
      plain(L(`${days(streak)} de série active : une séance aujourd'hui pour la prolonger à ${days(streak + 1)} !`, `${days(streak)} streak going: train today to make it ${days(streak + 1)}!`)),
      plain(L(`Ta série de ${days(streak)} t'attend : dix positions suffisent pour ne pas la rompre.`, `Your ${days(streak)} streak is waiting: ten positions are enough to keep it alive.`)),
      plain(L(`Ne romps pas ta série de ${days(streak)} ! Quelques minutes avec Galahad suffisent.`, `Don't break your ${days(streak)} streak! A few minutes with Galahad is all it takes.`)),
      ...(weak ? [aimed(L(`${days(streak)} de série ! Aujourd'hui, travaille ton point faible (${weak}) pour la prolonger.`, `${days(streak)} streak! Today, work on your weak spot (${weak}) to extend it.`))] : []),
    ]
    : [
      plain(L("Galahad t'attend : une séance aujourd'hui pour lancer ta série !", "Galahad is waiting: train today to start your streak!")),
      plain(L("Quelques minutes d'échecs avec Galahad ? Dix positions et c'est fait.", "A few minutes of chess with Galahad? Ten positions and you're done.")),
      plain(L("Ton prochain exercice est prêt : viens le jouer.", "Your next exercise is ready: come and play it.")),
      ...(weak ? [
        aimed(L(`Ton point faible du moment : ${weak}. Une séance ciblée avec Galahad ?`, `Your weak spot right now: ${weak}. A focused session with Galahad?`)),
        aimed(L(`Aujourd'hui, travaille ${weak} : Galahad a préparé tes positions.`, `Today, work on ${weak}: Galahad has your positions ready.`)),
        aimed(L(`Un peu d'entraînement sur ${weak} ? C'est là que tu progresseras le plus vite.`, `A little practice on ${weak}? That's where you'll improve fastest.`)),
      ] : []),
    ];
  const { text, targeted } = pool[Math.abs(seed) % pool.length];
  // After « Nickname, » the sentence continues in lowercase, except before the proper name « Galahad ».
  return { body: name ? `${name}, ${/^(Galahad|\d)/.test(text) ? text : text.charAt(0).toLowerCase() + text.slice(1)}` : text, targeted };
}

/** Reminder time « HH:MM » (value of a `type="time"` field) → hour and minute, or null if it is invalid. */
export function parseReminderTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

/** Local notifications exist only in the Android app: the browser cannot schedule any when it is closed. */
export const canRemindTraining = (): boolean => Capacitor.isNativePlatform();

/**
 * The next reminders, one per day: `at` is the date of each. The streak is announced only if it still holds at that moment:
 * the first reminder of the same day (streak in progress, no session yet) or the one of the day after a session already done today.
 * Already done today, or time already past: the day's reminder is skipped. The following ones no longer mention a streak (it would be broken).
 */
export function reminderPlan(time: { hour: number; minute: number }, trained: boolean, streak: number, now: Date = new Date()): { at: Date; streak: number }[] {
  const plan: { at: Date; streak: number }[] = [];
  for (let offset = 0; offset < REMINDER_DAYS; offset += 1) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, time.hour, time.minute, 0, 0);
    if (at.getTime() <= now.getTime() || (offset === 0 && trained)) continue;
    const firstUsable = plan.length === 0;
    const holds = firstUsable && streak > 0 && (offset === 0 || (offset === 1 && trained));
    plan.push({ at, streak: holds ? streak : 0 });
  }
  return plan;
}

/** Schedules (or, if `enabled` is false, cancels) the training reminders. False if Android refused the notifications. */
export async function syncTrainingReminder(enabled: boolean, time: string): Promise<boolean> {
  if (!canRemindTraining()) return !enabled;
  try {
    await LocalNotifications.cancel({ notifications: Array.from({ length: REMINDER_DAYS }, (_, index) => ({ id: REMINDER_ID + index })) });
    const at = parseReminderTime(time);
    if (!enabled || !at) return !enabled;
    let { display } = await LocalNotifications.checkPermissions();
    if (display !== "granted") ({ display } = await LocalNotifications.requestPermissions());
    if (display !== "granted") return false;
    const now = new Date();
    const sessions = readSessions();
    const today = dayKey(now);
    const trained = sessions.some((session) => session.status === "completed" && session.attempts > 0 && dayKey(new Date(session.startedAt)) === today);
    const player = getDefaultPlayer();
    const weakness = storedWeakness();
    const plan = reminderPlan(at, trained, activeStreak(sessions, now), now);
    await LocalNotifications.schedule({
      notifications: plan.map((entry, index) => {
        const { body, targeted } = reminderMessage(player, entry.streak, weakness, Math.floor(entry.at.getTime() / 86_400_000));
        // `extra`: a text that names the weak point opens, on tap, a session on it.
        return { id: REMINDER_ID + index, title: "Chessgraal", body, largeIcon: "ic_large_galahad", extra: { focus: targeted ? "weakness" : "any" }, schedule: { at: entry.at, allowWhileIdle: true } };
      }),
    });
    return true;
  } catch {
    return false;
  }
}

/** Reschedules the reminder with the saved settings (the nickname changed: the notification text follows). */
export function resyncTrainingReminder(): void {
  if (!canRemindTraining()) return;
  const { trainingReminder, trainingReminderTime } = loadReviewSettings();
  void syncTrainingReminder(trainingReminder, trainingReminderTime);
}

export type ReminderFocus = "weakness" | "any";

/** A tap on the training notification opens Training and starts a session: on the weak point if the text named it, otherwise on the whole queue. Returns the function that removes the listener. */
export function onTrainingReminderOpened(callback: (focus: ReminderFocus) => void): () => void {
  if (!canRemindTraining()) return () => {};
  const handle = LocalNotifications.addListener("localNotificationActionPerformed", (event) => {
    if (event.notification.id >= REMINDER_ID && event.notification.id < REMINDER_ID + REMINDER_DAYS) callback(event.notification.extra?.focus === "weakness" ? "weakness" : "any");
  });
  return () => { void handle.then((listener) => listener.remove()).catch(() => {}); };
}
