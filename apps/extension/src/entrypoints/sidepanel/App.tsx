import { type IconName, Skeleton, TabPanel, Tabs } from "@slayply/ui";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { connect } from "../../ai/ask.js";
import { explainFailure, explainWait, isFixedInSettings } from "../../ai/provider.js";
import type { Settings } from "../../data/settings.js";
import { ApplyView } from "../../features/apply/apply-view.js";
import { postingKey } from "../../features/apply/click.js";
import {
  createSession,
  type JobMemory,
  needsPerson,
  type Session,
} from "../../features/apply/session.js";
import { useTabSession } from "../../features/apply/tab-sessions.js";
import { HomeView } from "../../features/home/home-view.js";
import { JobsView } from "../../features/jobs/jobs-view.js";
import { ProfileView } from "../../features/profile/profile-view.js";
import { SettingsView } from "../../features/settings/settings-view.js";
import { SetupView } from "../../features/setup/setup-view.js";
import { openTab } from "../../page/tab.js";
import { NavProvider, type TabId, useNav } from "../../panel/nav.js";
import { Crash, Problem } from "../../panel/parts.js";
import {
  dataChanged,
  learnFact,
  loadPerson,
  PanelProvider,
  type Services,
  useStored,
} from "../../panel/services.js";
import { ToastProvider, useClearToast } from "../../panel/toast.js";

const TABS: { id: TabId; label: string; icon: IconName }[] = [
  { id: "apply", label: "Apply", icon: "apply" },
  { id: "jobs", label: "Jobs", icon: "jobs" },
  { id: "profile", label: "Profile", icon: "profile" },
  { id: "settings", label: "Settings", icon: "settings" },
];

/** Joins one tab's session to the page, the AI and the stores. */
function sessionFor(services: Services, memory: JobMemory, tabId: number) {
  let provider: Settings["provider"] = "anthropic";
  return createSession({
    memory,
    async restorePosting() {
      const key = postingKey(tabId);
      return (await chrome.storage.session.get(key))[key];
    },
    savePosting: (posting) => chrome.storage.session.set({ [postingKey(tabId)]: posting }),
    openPage: async () => openTab(tabId, await services.settings.load()),
    loadPerson: () => loadPerson(services),
    async connect(signal, onWait) {
      const settings = await services.settings.load();
      provider = settings.provider;
      return connect(settings, signal, (ms) =>
        onWait(ms === null ? null : explainWait(ms, provider)),
      );
    },
    explain: (error) => explainFailure(error, provider),
    isFixedInSettings,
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
    async setJobStatus(id, status) {
      const before = await services.jobs.setStatus(id, status);
      dataChanged();
      return before;
    },
  });
}

const nothing = () => () => undefined;

/** How many fields of the application in front still need the person. */
function useNeeded(session: Session | null): number {
  return useSyncExternalStore(
    session?.subscribe ?? nothing,
    () => session?.getState().rows.filter(needsPerson).length ?? 0,
  );
}

function Main({ services }: { services: Services }) {
  const { tab, go } = useNav();
  const clearToast = useClearToast();
  const [memory] = useState<JobMemory>(() => new Map());
  const create = useCallback(
    (tabId: number) => sessionFor(services, memory, tabId),
    [services, memory],
  );
  const session = useTabSession(create, () => {
    if (tab !== "apply") go("apply");
  });
  const needed = useNeeded(session);
  const words = `${needed} ${needed === 1 ? "field needs" : "fields need"} you`;
  const tabs = TABS.map((one) =>
    one.id === "apply" ? { ...one, badge: { count: needed, words } } : one,
  );
  return (
    <>
      <nav className="shell" aria-label="Slayply">
        <Tabs
          label="Slayply"
          tabs={tabs}
          active={tab}
          onSelect={(id) => {
            clearToast();
            go(id);
          }}
        />
      </nav>
      <main>
        <TabPanel id="apply" active={tab === "apply"}>
          {session ? <ApplyView session={session} home={<HomeView />} /> : <Skeleton />}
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

function Loaded({ services }: { services: Services }) {
  const { data: settings, error } = useStored(services.settings.load);
  useEffect(() => {
    if (settings) document.documentElement.dataset.theme = settings.theme;
  }, [settings]);
  if (error) return <Problem>{error}</Problem>;
  if (!settings) return <Skeleton />;
  return (
    <PanelProvider services={services} settings={settings}>
      {settings.privacyAccepted && settings.setupDone ? (
        <Main services={services} />
      ) : (
        <>
          <header className="shell">
            <p className="name">slayply</p>
          </header>
          <main>
            <SetupView />
          </main>
        </>
      )}
    </PanelProvider>
  );
}

export function App({ services }: { services: Services }) {
  return (
    <Crash>
      <ToastProvider>
        <NavProvider>
          <Loaded services={services} />
        </NavProvider>
      </ToastProvider>
    </Crash>
  );
}
