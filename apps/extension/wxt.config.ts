import { defineConfig } from "wxt";
import { licences } from "./licences";
import { EXTENSION_KEY } from "./src/extension-id";
import { OPTIONAL_HOSTS } from "./src/hosts";

export default defineConfig({
  srcDir: "src",
  hooks: {
    "build:publicAssets": (_, files) => {
      files.push({ relativeDest: "licences.txt", contents: licences() });
    },
  },
  manifest: {
    name: "Slayply",
    key: EXTENSION_KEY,
    description:
      "Fills in a job application in one click, with answers written from your own facts. You check it and press submit.",
    // `activeTab` lets Slayply read one page when its icon is clicked there, and nothing before that.
    permissions: ["sidePanel", "storage", "activeTab", "scripting"],
    optional_host_permissions: OPTIONAL_HOSTS,
    action: { default_title: "Fill this application with Slayply" },
    commands: {
      _execute_action: {
        suggested_key: { default: "Alt+Shift+S" },
        description: "Fill this application with Slayply",
      },
    },
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self'",
    },
  },
});
