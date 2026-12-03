import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import LineNavBar from "../components/review/LineNavBar";

afterEach(cleanup);

describe("LineNavBar", () => {
  it("affiche ↩ ‹ n/total › et déclenche chaque action", () => {
    const onPrevious = vi.fn();
    const onNext = vi.fn();
    const onReturn = vi.fn();
    render(<LineNavBar onPrevious={onPrevious} onNext={onNext} canPrevious canNext returnLabel="Retour à la partie" onReturn={onReturn} counter="2/8" />);
    const back = screen.getByRole("button", { name: /Retour à la partie/ });
    expect(back.textContent).toBe("");
    expect(screen.getByText("2/8")).toBeTruthy();
    fireEvent.click(back);
    expect(onReturn).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText("Demi-coup précédent") as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByLabelText("Demi-coup suivant") as HTMLButtonElement).disabled).toBe(false);
  });

  it("désactive les flèches aux extrémités et accueille un contrôle supplémentaire", () => {
    const { container } = render(
      <LineNavBar onPrevious={() => {}} onNext={() => {}} canPrevious={false} canNext={false} returnLabel="Retour à l’exercice" onReturn={() => {}}>
        <button type="button">Menu</button>
      </LineNavBar>,
    );
    expect((screen.getByLabelText("Demi-coup précédent") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Demi-coup suivant") as HTMLButtonElement).disabled).toBe(true);
    expect(container.querySelector(".line-nav.has-extra")).not.toBeNull();
    expect(screen.getByText("Menu")).toBeTruthy();
  });
});
