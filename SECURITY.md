# Security Policy

This repository is private during active development. Security intake is
available only to authorized repository collaborators.

## Supported Versions

The `main` branch and untagged commits are development snapshots and are not
supported releases. Before `1.0.0`, only the latest tagged minor release line
receives security fixes. There are currently no tagged supported releases.

Authorized pre-publication registry consumers may inspect or modify a working
copy only under rights granted separately by the repository owner. The
`UNLICENSED` marker is not a customer source-use license. Customer delivery
requires an executed source-use agreement and a recorded `managed`,
`customized`, or `ejected` ownership mode.

For `managed` source, maintainers own supported-baseline advisories and fixes
while the customer owns credentials, data, provider configuration, and safe
operation. For `customized` source, maintainers can assess and patch the
attributable upstream baseline; the customer owns its changes, merge decisions,
deployment, and resulting security posture. For `ejected` source, the customer
owns monitoring, patching, incident response, recovery, and all modifications.
The delivery record identifies the exact release and modification state.

## Report A Security Concern

Authorized collaborators should create an issue in this private GitHub
repository, apply the `security` label, and assign it to the designated
repository maintainer. Include the affected release or commit, affected
registry items, reproduction details, and impact. Do not include credentials,
tokens, production data, or other secrets in the report.

Do not report security concerns through a public issue tracker or public
channel. If repository access prevents use of the private issue tracker,
contact the repository administrator directly to restore access before sharing
sensitive details.

The project does not operate a public vulnerability-disclosure program, bounty
program, or guaranteed response or remediation SLA. This policy must be
reviewed before the repository becomes public.
