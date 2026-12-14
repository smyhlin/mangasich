# MangaSich (МанґаСіч)

English · [Українська](README.uk.md)

[Project website](https://smyhlin.github.io/mangasich/) · [![Build and publish](https://github.com/smyhlin/mangasich/actions/workflows/mangasich.yml/badge.svg?branch=main)](https://github.com/smyhlin/mangasich/actions/workflows/mangasich.yml)

One Mihon repository for manga, manhwa, and comics in Ukrainian. Each website is a separate extension, so you can install only the sources you want.

## Add to Mihon

Add this URL to Mihon’s extension repositories:

```text
https://raw.githubusercontent.com/smyhlin/mangasich/repo/index.pb
```

**Initial sources:** ComixTopia, DGManga, Faust, HoneyManga, MANGA/in/UA, Mangarama, UAManga, and Zenko.

**Switching from another repository?** MangaSich signs its own builds. Android will not install an APK over an existing extension with the same package name but a different signing certificate. Back up your Mihon library before switching and replace only the extensions you want from MangaSich.

## How it works

- **`main`** contains the source. GitHub Actions builds and signs the modules under `src/uk` and rejects any non-Ukrainian sources in the index.
- **`repo`** contains the published APKs, JARs, icons, and index. It updates only after a successful build and signature verification.
- Mihon fetches manga directly from each website. MangaSich does not host chapters or images.
- New sources are added after their catalog, search, and reader have been checked. The initial set is not meant to cover every Ukrainian site.

The build infrastructure and seven initial modules come from [Keiyoushi extensions-source](https://github.com/keiyoushi/extensions-source/tree/7bb965251fc13f10b1ce362619d6edd1db4da5ef). See [LICENSE](LICENSE) and [upstream notes](UPSTREAM.md). MangaSich is independent and is not an official Keiyoushi mirror.
