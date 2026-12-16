import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { vi } from "vitest";

// Doubles for viggo-ui feedback (SweetAlert based) and window.confirm.
export const dialogs = {
  confirmViggo: vi.fn(async (_options: unknown) => true),
  alertViggo: vi.fn(async (_options: unknown) => undefined),
  promptViggo: vi.fn(async (_options: unknown): Promise<unknown> => null),
  showCopyableViggo: vi.fn(async (_options: unknown) => undefined),
  showViggoToast: vi.fn((..._args: unknown[]) => undefined),
};

/** Next confirmations (viggo-ui and window.confirm) answer this. */
export const answerConfirm = (accept: boolean) => {
  dialogs.confirmViggo.mockImplementation(async () => accept);
  vi.spyOn(window, "confirm").mockReturnValue(accept);
};

export const resetDialogs = () => {
  for (const mock of Object.values(dialogs)) mock.mockClear();
  dialogs.confirmViggo.mockImplementation(async () => true);
  dialogs.alertViggo.mockImplementation(async () => undefined);
  dialogs.promptViggo.mockImplementation(async () => null);
  dialogs.showCopyableViggo.mockImplementation(async () => undefined);
  dialogs.showViggoToast.mockImplementation(() => undefined);
};

/** Removes real SweetAlert popups: jsdom never ends their close animation, so the page would stay aria-hidden. */
export const removeSweetAlerts = () => {
  document.querySelectorAll(".swal2-container").forEach((node) => node.remove());
  for (const child of Array.from(document.body.children)) {
    const previous = child.getAttribute("data-previous-aria-hidden");
    child.removeAttribute("data-previous-aria-hidden");
    if (previous === null) child.removeAttribute("aria-hidden");
    else child.setAttribute("aria-hidden", previous);
  }
  document.body.classList.forEach((name) => {
    if (name.startsWith("swal2-")) document.body.classList.remove(name);
  });
};

/** Some viggo-ui modals confirm with their own SweetAlert (not the doubles above): click its button. */
export const acceptSweetAlert = async (user: UserEvent, label: string) => {
  await user.click(await screen.findByRole("button", { name: label }));
  removeSweetAlerts();
};
