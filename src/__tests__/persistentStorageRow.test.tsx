import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PersistentStorageRow from "../components/PersistentStorageRow";

const withStorage = (storage: unknown) => Object.defineProperty(navigator, "storage", { value: storage, configurable: true });
const protectButton = () => screen.queryByRole("button", { name: /Activer|Enable/ });

describe("PersistentStorageRow", () => {
  afterEach(() => { withStorage(undefined); vi.restoreAllMocks(); });

  it("ne montre rien quand le navigateur ne sait pas répondre", async () => {
    withStorage(undefined);
    const { container } = render(<PersistentStorageRow />);
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });

  it("indique que le stockage est protégé, sans bouton", async () => {
    withStorage({ persisted: async () => true, persist: vi.fn() });
    render(<PersistentStorageRow />);
    await screen.findByText(/n’efface pas|does not clear/);
    expect(protectButton()).toBeNull();
  });

  it("propose de protéger, puis donne les étapes si le navigateur refuse", async () => {
    const persist = vi.fn(async () => false);
    withStorage({ persisted: async () => false, persist });
    render(<PersistentStorageRow />);
    fireEvent.click(await screen.findByRole("button", { name: /Activer|Enable/ }));
    await waitFor(() => expect(screen.getByRole("note")).toHaveTextContent(/installés|installed/));
    expect(screen.getByRole("note")).not.toHaveTextContent(/Ctrl\+I/);
    expect(persist).toHaveBeenCalledOnce();
    expect(screen.getByRole("note")).not.toHaveTextContent(/Toujours refusé|Still refused/);
    fireEvent.click(protectButton()!);
    await waitFor(() => expect(screen.getByRole("note")).toHaveTextContent(/Toujours refusé|Still refused/));
  });

  it("donne les étapes de Firefox seulement sous Firefox", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Windows NT 10.0; rv:130.0) Gecko/20100101 Firefox/130.0");
    withStorage({ persisted: async () => false, persist: async () => false });
    render(<PersistentStorageRow />);
    fireEvent.click(await screen.findByRole("button", { name: /Activer|Enable/ }));
    await waitFor(() => expect(screen.getByRole("note")).toHaveTextContent(/Ctrl\+I/));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("passe à protégé quand le navigateur accepte", async () => {
    withStorage({ persisted: async () => false, persist: async () => true });
    render(<PersistentStorageRow />);
    fireEvent.click(await screen.findByRole("button", { name: /Activer|Enable/ }));
    await screen.findByText(/n’efface pas|does not clear/);
    expect(protectButton()).toBeNull();
  });
});
