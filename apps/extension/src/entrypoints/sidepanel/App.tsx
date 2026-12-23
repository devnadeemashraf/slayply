import { TabPanel, Tabs } from "@slayply/ui";
import { useCallback, useEffect, useState } from "react";
import { connect } from "../../ai/ask.js";
import { explainFailure, hasProviderAccess, PROVIDERS } from "../../ai/provider.js";
import { keyFor, type Settings } from "../../data/settings.js";
import { ApplyView } from "../../features/apply/apply-view.js";
import { createSession, type JobMemory } from "../../features/apply/session.js";
import { useTabSession } from "../../features/apply/tab-sessions.js";
import { JobsView } from "../../features/jobs/jobs-view.js";
import { ProfileView } from "../../features/profile/profile-view.js";
import { SettingsView } from "../../features/settings/settings-view.js";
import { SetupView } from "../../features/setup/setup-view.js";
import { openTab } from "../../page/tab.js";
import { Problem } from "../../panel/parts.js";
import {
  dataChanged,
  learnFact,
  loadPerson,
  PanelProvider,
  type Services,
  useStored,
} from "../../panel/services.js";

const TABS = [
  { id: "apply", label: "Apply" },
  { id: "jobs", label: "Jobs" },
  { id: "profile", label: "Profile" },
  { id: "settings", label: "Settings" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** Joins one tab's session to the page, the AI and the stores. */
function sessionFor(services: Services, memory: JobMemory, tabId: number) {
  let provider: Settings["provider"] = "anthropic";
  return createSession({
    memory,
    openPage: async () => openTab(tabId, await services.settings.load()),
    loadPerson: () => loadPerson(services),
    async connect(signal) {
      const settings = await services.settings.load();
      provider = settings.provider;
      const { name } = PROVIDERS[provider];
      if (keyFor(settings, provider) === "") {
        throw new Error(`Add your ${name} key in Settings to have answers written.`);
      }
      if (!(await hasProviderAccess(provider))) {
        throw new Error(`Chrome has not allowed Slayply to reach ${name}. Allow it in Settings.`);
      }
      return connect(settings, signal);
    },
    explain: (error) => explainFailure(error, provider),
    async remember(answer) {
      await services.saved.put(answer);
      dataChanged();
    },
    async learn(fact) {
      await learnFact(services, fact);
      dataChanged();
    },
    async saveJob(id, draft) {
      await services.jobs.save(id, draft);
      dataChanged();
    },
    async markApplied(id) {
      await services.jobs.setStatus(id, "applied");
      dataChanged();
    },
  });
}

function Main({ services }: { services: Services }) {
  const [tab, setTab] = useState<TabId>("apply");
  const [memory] = useState<JobMemory>(() => new Map());
  const create = useCallback(
    (tabId: number) => sessionFor(services, memory, tabId),
    [services, memory],
  );
  const { session, moved } = useTabSession(create, () => setTab("apply"));
  return (
    <>
      <header className="shell">
        <p className="name">Slayply</p>
        <Tabs label="Slayply" tabs={TABS} active={tab} onSelect={setTab} />
      </header>
      <main>
        <TabPanel id="apply" active={tab === "apply"}>
          {session && (
            <ApplyView session={session} moved={moved} onSettings={() => setTab("settings")} />
          )}
        </TabPanel>
        <TabPanel id="jobs" active={tab === "jobs"}>
          <JobsView />
        </TabPanel>
        <TabPanel id="profile" active={tab === "profile"}>
          <ProfileView />
        </TabPanel>
        <TabPanel id="settings" active={tab === "settings"}>
          <SettingsView />
        </TabPanel>
      </main>
    </>
  );
}

export function App({ services }: { services: Services }) {
  const { data: settings, error } = useStored(services.settings.load);
  useEffect(() => {
    if (settings) document.documentElement.dataset.theme = settings.theme;
  }, [settings]);
  if (error) return <Problem>{error}</Problem>;
  if (!settings) return null;
  return (
    <PanelProvider services={services} settings={settings}>
      {settings.privacyAccepted && settings.setupDone ? (
        <Main services={services} />
      ) : (
        <>
          <header className="shell">
            <p className="name">Slayply</p>
          </header>
          <main>
            <SetupView />
          </main>
        </>
      )}
    </PanelProvider>
  );
}
