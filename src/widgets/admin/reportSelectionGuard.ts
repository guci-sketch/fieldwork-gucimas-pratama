/** A selection ticket is intentionally unique even when a report is reopened. */
export type ReportSelectionTicket = Readonly<{ scope: string; id: string }>;
export function createReportSelection(scope: string, id: string): ReportSelectionTicket {
  return { scope, id };
}
export function isCurrentReportSelection(
  current: ReportSelectionTicket | null,
  captured: ReportSelectionTicket | null,
  activeScope: string,
  reportId?: string,
): boolean {
  return !!captured && current === captured && captured.scope === activeScope &&
    (reportId === undefined || captured.id === reportId);
}
