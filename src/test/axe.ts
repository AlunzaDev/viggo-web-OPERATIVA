import axe, { type Result } from "axe-core";

export type AxeViolation = {
  id: string;
  impact: string;
  selector: string;
  help: string;
};

export async function getSeriousAxeViolations(): Promise<AxeViolation[]> {
  const results = await axe.run(document.body, {
    rules: {
      "color-contrast": { enabled: false },
    },
  });

  return results.violations
    .filter(
      (violation) =>
        violation.impact === "serious" || violation.impact === "critical",
    )
    .flatMap((violation: Result) =>
      violation.nodes.map((node) => ({
        id: violation.id,
        impact: violation.impact ?? "unknown",
        selector: node.target.join(" "),
        help: violation.help,
      })),
    );
}

export async function expectNoSeriousAxeViolations(): Promise<void> {
  const violations = await getSeriousAxeViolations();
  if (violations.length > 0) {
    throw new Error(JSON.stringify(violations, null, 2));
  }
}
