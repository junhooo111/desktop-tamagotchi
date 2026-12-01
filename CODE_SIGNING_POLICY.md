# Code Signing Policy

Dotchi Pet is an open-source desktop pet app (MIT License). Its Windows installer is built from this repository on GitHub Actions
and is intended to be signed with a free certificate from the SignPath Foundation open-source program once it is approved.
(Application status: being prepared. Until the certificate is issued, installers are unsigned and Windows shows an "unknown publisher" warning.)

> Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

## What is signed

- The Windows installer `Dotchi-Pet-Setup-<version>.exe`, built by the workflow
  [`.github/workflows/release-windows.yml`](.github/workflows/release-windows.yml) from a tagged commit (`v*`) of this repository.
- Nothing else. The macOS build is not signed by this process.
- Only artifacts built by that workflow on GitHub Actions are submitted for signing. Files built on a developer's own machine are never signed.
- After signing, `latest.yml` (the auto-update manifest) is regenerated from the signed file so that the update checksum matches.

## Roles

| Role | Who |
|---|---|
| Committer and reviewer | the repository maintainer ([@junhooo111](https://github.com/junhooo111)) |
| Approver (approves each signing request) | the repository maintainer ([@junhooo111](https://github.com/junhooo111)) |

All accounts with access to the repository and to SignPath use multi-factor authentication.
New contributors do not get signing approval rights; all changes reach `main` through the maintainer's review.

## Privacy policy

The application only connects to the network in these cases, and sends no other data:

- It reads public files of this repository (release metadata and a news file) to check for updates and announcements.
- If the user chooses to log in with GitHub, the GitHub login name, avatar URL and the game progress (pets, items, scores) are stored
  in the project's Supabase backend. The e-mail address is not stored.
- Anonymous error reporting is **off by default**. If the user turns it on in the settings, only the kind and count of failures,
  the app version and the operating system type are sent.

There are no ads or analytics. See the "개인정보와 안전" (Privacy and safety) section of the [README](README.md) for details (Korean).

## Contact

Please open an issue at <https://github.com/junhooo111/dotchi-pet/issues>.
