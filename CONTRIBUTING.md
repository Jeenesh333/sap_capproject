# Contributing

Thank you for your interest in improving `sap_capproject`.

## Getting Started

1. Fork the repository and create a branch from `main`.
2. Install dependencies inside `EMS/`:
   ```bash
   cd EMS
   npm ci
   ```
3. Run the integration tests and build:
   ```bash
   npm test
   npm run build
   ```

## Guidelines

- Keep changes small, focused, and easy to review.
- Add or update integration tests in `EMS/test/` whenever you change service behavior or authorization rules.
- Use synthetic placeholder data (`@example.com`) in CSV seed files and tests—never commit real personal data, tokens, or credentials.
- Make sure `npm test` and `npm run build` pass before opening a pull request.
- Follow the [Code of Conduct](./CODE_OF_CONDUCT.md).

## Good First Areas to Help With

- Adding Fiori Elements UI apps in `EMS/app/` (e.g., List Report / Object Page or Freestyle UI5)
- Adding PostgreSQL or SAP HANA deployment documentation (`mta.yaml` / Cloud Foundry)
- Adding OpenAPI / Swagger export verification in CI
- Expanding edge-case tests for concurrent updates and pagination
