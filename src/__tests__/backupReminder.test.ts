import { BACKUP_REMINDER_KEY, daysSinceBackup, forgetBackupReminder, isBackupReminderDue, loadReminderState, markBackupDone, snoozeBackupReminder } from "../lib/backupReminder";
import { PERSIST_ASKED_KEY, askPersistentStorageOnce, requestPersistentStorage } from "../lib/persistentStorage";

const day = (n: number) => new Date(Date.UTC(2026, 0, 1) + n * 86_400_000);

beforeEach(() => localStorage.clear());

describe("rappel de sauvegarde", () => {
  it("ne rappelle rien sans données", () => {
    expect(isBackupReminderDue(false, day(100))).toBe(false);
    expect(localStorage.getItem(BACKUP_REMINDER_KEY)).toBeNull();
  });

  it("démarre le décompte à la première vue de données non sauvegardées", () => {
    expect(isBackupReminderDue(true, day(0))).toBe(false);
    expect(isBackupReminderDue(true, day(29))).toBe(false);
    expect(isBackupReminderDue(true, day(30))).toBe(true);
  });

  it("repart de zéro après une sauvegarde", () => {
    isBackupReminderDue(true, day(0));
    markBackupDone(day(40));
    expect(isBackupReminderDue(true, day(69))).toBe(false);
    expect(isBackupReminderDue(true, day(70))).toBe(true);
    expect(daysSinceBackup(loadReminderState(), day(45))).toBe(5);
  });

  it("“Plus tard” repousse le rappel de 7 jours", () => {
    isBackupReminderDue(true, day(0));
    snoozeBackupReminder(day(31));
    expect(isBackupReminderDue(true, day(37))).toBe(false);
    expect(isBackupReminderDue(true, day(38))).toBe(true);
  });

  it("ignore un état illisible", () => {
    localStorage.setItem(BACKUP_REMINDER_KEY, "{pas du json");
    expect(loadReminderState()).toEqual({});
    localStorage.setItem(BACKUP_REMINDER_KEY, JSON.stringify({ lastBackupAt: "n'importe quoi", since: 3 }));
    expect(loadReminderState()).toEqual({});
  });

  it("l'oubli de l'état (réinitialisation des données) relance le décompte", () => {
    isBackupReminderDue(true, day(0));
    forgetBackupReminder();
    expect(isBackupReminderDue(true, day(60))).toBe(false);
  });
});

describe("stockage persistant", () => {
  const withStorage = (storage: unknown) => Object.defineProperty(navigator, "storage", { value: storage, configurable: true });
  afterEach(() => withStorage(undefined));

  it("ne redemande pas quand le stockage est déjà persistant", async () => {
    const persist = vi.fn();
    withStorage({ persisted: async () => true, persist });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it("demande la persistance sinon", async () => {
    withStorage({ persisted: async () => false, persist: async () => true });
    expect(await requestPersistentStorage()).toBe(true);
  });

  it("ne pose la question qu'une fois, et prévient seulement si le navigateur va la poser", async () => {
    localStorage.removeItem(PERSIST_ASKED_KEY);
    const persist = vi.fn(async () => false);
    withStorage({ persisted: async () => false, persist });
    const explain = vi.fn();
    expect(await askPersistentStorageOnce(explain)).toBe(false);
    expect(explain).toHaveBeenCalledOnce();
    expect(await askPersistentStorageOnce(explain)).toBeNull();
    expect(persist).toHaveBeenCalledOnce();
    localStorage.removeItem(PERSIST_ASKED_KEY);
    withStorage({ persisted: async () => true, persist });
    expect(await askPersistentStorageOnce(explain)).toBe(true);
    expect(explain).toHaveBeenCalledOnce();
    localStorage.removeItem(PERSIST_ASKED_KEY);
  });

  it("renvoie null sans API ou en cas d'erreur", async () => {
    withStorage(undefined);
    expect(await requestPersistentStorage()).toBeNull();
    withStorage({ persisted: async () => { throw new Error("refusé"); }, persist: async () => true });
    expect(await requestPersistentStorage()).toBeNull();
  });
});
