# Tilmech privacy policy

Last updated: 17 December 2026

Tilmech is a Forge app that runs on Atlassian infrastructure ("Runs on Atlassian").

- **What it reads:** the summary, description and comments of the Jira / Jira Service Management tickets it analyses.
- **Where processing happens:** inside Atlassian Forge. Ticket text is sent only to Forge LLMs, which run on Atlassian infrastructure. No third-party APIs or servers operated by the developer are used.
- **Masking:** card numbers (Luhn-checked) and phone numbers are masked before any text is sent to the LLM.
- **What it stores:** the analysis is saved on the ticket itself as a Jira issue property, labels and, optionally, an internal comment. Nothing is copied to systems outside your Atlassian site.
- **Retention and deletion:** the data lives in your Jira site and is removed when you delete the ticket or uninstall the app.
- **Contact:** open an issue at https://github.com/Dantiks/codegeist-2026-tilmech/issues
