import { CLICK_KEY, type Click, postingKey } from "../features/apply/click.js";

/**
 * A click on the toolbar icon is what lets Slayply read the page (`activeTab`), so it is handled
 * here and not by Chrome's open-on-click setting. Everything else happens in the panel.
 */
export default defineBackground(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });

  chrome.tabs.onRemoved.addListener(
    (tabId) => void chrome.storage.session.remove(postingKey(tabId)),
  );
  chrome.action.onClicked.addListener((tab) => {
    if (tab.id === undefined) return;
    // Opening the panel must come first: Chrome allows it only directly inside the click.
    void chrome.sidePanel.open({ windowId: tab.windowId });
    const click: Click = { tabId: tab.id, windowId: tab.windowId, at: Date.now() };
    void chrome.storage.session.set({ [CLICK_KEY]: click });
  });
});
