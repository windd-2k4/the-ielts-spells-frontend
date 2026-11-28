import type { WorkspaceSubTab } from "./types";

interface AdmissionsWorkspaceTabsProps {
  activeTab: WorkspaceSubTab;
  leadsCount: number | null;
  scheduledCount: number | null;
  onChangeTab: (tab: WorkspaceSubTab) => void;
}

export function AdmissionsWorkspaceTabs({
  activeTab,
  leadsCount,
  scheduledCount,
  onChangeTab,
}: AdmissionsWorkspaceTabsProps) {
  const tabs: Array<{ id: WorkspaceSubTab; label: string; count: number | null }> = [
    { id: "leads", label: "Yêu cầu tư vấn", count: leadsCount },
    { id: "schedule", label: "Lịch tư vấn", count: scheduledCount },
  ];

  return (
    <header className="border-y border-outline-variant/50 bg-surface pt-4">
      <div style={{ paddingInline: "var(--admin-content-padding-x, 2rem)" }}>
        <h2 className="font-display text-lg font-bold tracking-tight text-on-surface md:text-xl">
          Không gian tuyển sinh
        </h2>

        <nav
          aria-label="Điều hướng không gian tuyển sinh"
          role="tablist"
          className="mt-3 flex items-center gap-6"
        >
          {tabs.map(tab => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeTab(tab.id)}
                className={`relative inline-flex items-center gap-2 pb-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:text-primary ${
                  active
                    ? "text-on-surface"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      active
                        ? "bg-primary/10 text-primary"
                        : "bg-surface-container text-on-surface-variant"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-primary"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
