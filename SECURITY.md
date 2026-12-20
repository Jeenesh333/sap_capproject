# Security Policy

## Supported Versions

Only the latest commit on the `main` branch receives security updates.

## Local Development Notice

`EMS/package.json` configures **mocked basic authentication** (`[development]` profile only) with placeholder accounts (`hr`, `manager`, `employee`) for local development and automated tests.

**Do not use mocked authentication in production.** Before deploying to SAP BTP or another production environment, configure SAP XSUAA, SAP Cloud Identity Services (IAS), or another production identity provider.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately using GitHub's **Security Advisories** feature on this repository (`https://github.com/Jeenesh333/sap_capproject/security/advisories/new`).

Please include:
- A concise description of the issue and potential impact
- Steps to reproduce or a proof-of-concept request
- Affected files or endpoints

We will acknowledge reports and work on a fix as soon as practical.
