# Security and credential rules

- No secrets in the repository: GEE service-account JSON, OAuth tokens,
  Google Drive folder IDs of private projects, or absolute personal paths in committed code.
- Earth Engine authentication stays in the user's environment
  (`earthengine authenticate`); the project id is passed on the CLI.
- Download API keys only into a local `.env` (ignored by git) or the OS keyring.
- Before publishing (GitHub / Zenodo), scan the diff and history:
  `git log -p | grep -Ei "api[_-]?key|token|service_account|private_key"`.
- Never log credentials, full request URLs with keys, or raster absolute paths that
  contain a username.
- Data files (`data/**`) and run artifacts (`outputs/**`) are not committed.
