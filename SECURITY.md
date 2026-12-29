# Reporting a security concern

Keep potential vulnerabilities, private cluster details and reproduction steps out of public issues and pull requests.

1. Check [Security advisories](https://github.com/nickmaccarthy/ArgoFlow/security/advisories) for a private **Report a vulnerability** option.
2. If unavailable, open a [public issue](https://github.com/nickmaccarthy/ArgoFlow/issues/new) titled **Request for a private security contact**. Include only a request for a private channel. Wait for the maintainer to arrange one before sharing details.
3. In private, include affected versions, installation method, impact and a minimal sanitized reproduction. Remove tokens, cookies, secrets, customer data and real cluster identifiers.

ArgoFlow runs in the Argo CD browser session. Report unexpected cross-Application access, sensitive values rendered in the UI or telemetry, and discrepancies in signed release artifacts. Review the [security model](README.md#security-model) and [image verification instructions](README.md#verify-and-mirror-to-amazon-ecr).
