# Slayply 2.1.0

You can now use Codex on your computer to read your resume, check your match and write answers. Claude, OpenAI and Gemini keys still work.

## Connect Codex

1. Choose **Codex** during setup or in **Settings → AI**.
2. Copy the setup prompt and paste it into Codex on the same computer. You need Node.js 24.21 or later and a signed-in Codex CLI that supports isolated dynamic tools.
3. Keep the local connection running. Click **Connect and test** and allow Chrome to reach 127.0.0.1.
4. Keep the recommended model or choose another from your Codex list. Slayply tests the model before saving it.

Your Codex provider receives the same filtered requests as a key-based provider. Its usage limits apply. The local adapter listens on 127.0.0.1:47321. Use a trusted computer and never expose the port. Stop the adapter when you finish.

## Update

Download and unzip `slayply-extension.zip`. Replace the contents of your existing extension folder and click reload on `chrome://extensions`. You can keep using your current provider.

## What we tested

A signed-in Codex CLI (0.180.0-alpha.5.1) read a fictional resume and filled a sample application in Chromium. The test checked two written answers, left a missing fact and personal questions for the applicant, and verified that the form stayed unsubmitted. The Codex app-server protocol is experimental.
