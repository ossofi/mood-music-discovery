# Image vulnerability scan

Tool: Grype 0.124.0, run on 2026-12-18 for images tagged `1.0.0`.
Counts are all known vulnerabilities per severity (fixed or not). The list below each image shows Critical and High findings that have a fixed version. Regenerate with `./scripts/scan-images.sh`.

| Image | Critical | High | Medium | Low | Other |
|---|---|---|---|---|---|
| `mood-swing/frontend:1.0.0` | 0 | 12 | 10 | 0 | 0 |
| `mood-swing/backend:1.0.0` | 0 | 9 | 3 | 0 | 0 |
| `mood-swing/api-mock:1.0.0` | 0 | 12 | 7 | 1 | 0 |
| `mood-swing/db:1.0.0` | 0 | 9 | 3 | 0 | 0 |

## mood-swing/frontend:1.0.0

| Severity | Package | Installed | Vulnerability | Fixed in |
|---|---|---|---|---|
| High | busybox | 1.37.0-r31 | CVE-2026-124747 | 1.37.0-r34 |
| High | busybox | 1.37.0-r31 | CVE-2026-38753 | 1.37.0-r33 |
| High | busybox | 1.37.0-r31 | CVE-2026-38754 | 1.37.0-r32 |
| High | busybox | 1.37.0-r31 | CVE-2026-38755 | 1.37.0-r34 |
| High | busybox-binsh | 1.37.0-r31 | CVE-2026-124747 | 1.37.0-r34 |
| High | busybox-binsh | 1.37.0-r31 | CVE-2026-38753 | 1.37.0-r33 |
| High | busybox-binsh | 1.37.0-r31 | CVE-2026-38754 | 1.37.0-r32 |
| High | busybox-binsh | 1.37.0-r31 | CVE-2026-38755 | 1.37.0-r34 |
| High | ssl_client | 1.37.0-r31 | CVE-2026-124747 | 1.37.0-r34 |
| High | ssl_client | 1.37.0-r31 | CVE-2026-38753 | 1.37.0-r33 |
| High | ssl_client | 1.37.0-r31 | CVE-2026-38754 | 1.37.0-r32 |
| High | ssl_client | 1.37.0-r31 | CVE-2026-38755 | 1.37.0-r34 |

## mood-swing/backend:1.0.0

| Severity | Package | Installed | Vulnerability | Fixed in |
|---|---|---|---|---|
| High | busybox | 1.38.0-r9 | CVE-2026-124747 | 1.38.0-r12 |
| High | busybox | 1.38.0-r9 | CVE-2026-38753 | 1.38.0-r10 |
| High | busybox | 1.38.0-r9 | CVE-2026-38755 | 1.38.0-r13 |
| High | busybox-binsh | 1.38.0-r9 | CVE-2026-124747 | 1.38.0-r12 |
| High | busybox-binsh | 1.38.0-r9 | CVE-2026-38753 | 1.38.0-r10 |
| High | busybox-binsh | 1.38.0-r9 | CVE-2026-38755 | 1.38.0-r13 |
| High | ssl_client | 1.38.0-r9 | CVE-2026-124747 | 1.38.0-r12 |
| High | ssl_client | 1.38.0-r9 | CVE-2026-38753 | 1.38.0-r10 |
| High | ssl_client | 1.38.0-r9 | CVE-2026-38755 | 1.38.0-r13 |

## mood-swing/api-mock:1.0.0

| Severity | Package | Installed | Vulnerability | Fixed in |
|---|---|---|---|---|
| High | @faker-js/faker | 5.5.3 | GHSA-qxc2-j82w-r537 | 10.5.0 |
| High | @faker-js/faker | 6.3.1 | GHSA-qxc2-j82w-r537 | 10.5.0 |
| High | busybox | 1.38.0-r9 | CVE-2026-124747 | 1.38.0-r12 |
| High | busybox | 1.38.0-r9 | CVE-2026-38753 | 1.38.0-r10 |
| High | busybox | 1.38.0-r9 | CVE-2026-38755 | 1.38.0-r13 |
| High | busybox-binsh | 1.38.0-r9 | CVE-2026-124747 | 1.38.0-r12 |
| High | busybox-binsh | 1.38.0-r9 | CVE-2026-38753 | 1.38.0-r10 |
| High | busybox-binsh | 1.38.0-r9 | CVE-2026-38755 | 1.38.0-r13 |
| High | lodash | 4.17.21 | GHSA-r5fr-rjxr-66jc | 4.18.0 |
| High | ssl_client | 1.38.0-r9 | CVE-2026-124747 | 1.38.0-r12 |
| High | ssl_client | 1.38.0-r9 | CVE-2026-38753 | 1.38.0-r10 |
| High | ssl_client | 1.38.0-r9 | CVE-2026-38755 | 1.38.0-r13 |

## mood-swing/db:1.0.0

| Severity | Package | Installed | Vulnerability | Fixed in |
|---|---|---|---|---|
| High | busybox | 1.38.0-r9 | CVE-2026-124747 | 1.38.0-r12 |
| High | busybox | 1.38.0-r9 | CVE-2026-38753 | 1.38.0-r10 |
| High | busybox | 1.38.0-r9 | CVE-2026-38755 | 1.38.0-r13 |
| High | busybox-binsh | 1.38.0-r9 | CVE-2026-124747 | 1.38.0-r12 |
| High | busybox-binsh | 1.38.0-r9 | CVE-2026-38753 | 1.38.0-r10 |
| High | busybox-binsh | 1.38.0-r9 | CVE-2026-38755 | 1.38.0-r13 |
| High | ssl_client | 1.38.0-r9 | CVE-2026-124747 | 1.38.0-r12 |
| High | ssl_client | 1.38.0-r9 | CVE-2026-38753 | 1.38.0-r10 |
| High | ssl_client | 1.38.0-r9 | CVE-2026-38755 | 1.38.0-r13 |
