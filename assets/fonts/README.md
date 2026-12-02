# Fonts for generated images

These files are only read at build time by `app/opengraph-image.tsx` (the
link-preview card). The site itself loads Manrope through `next/font/google`
in `app/layout.tsx`.

- Manrope (500, 700 and 800, Latin subset, from `@fontsource/manrope` 5.3.0):
  SIL Open Font License 1.1, see `OFL-Manrope.txt`

WOFF, not WOFF2: the image renderer (Satori) can't read WOFF2.
