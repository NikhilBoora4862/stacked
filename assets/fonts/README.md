# Fonts for generated images

These files are only read at build time by `app/opengraph-image.tsx` (the
link-preview card). The site itself loads the same fonts through
`next/font/google` in `app/layout.tsx`.

- Instrument Serif (regular and italic): SIL Open Font License 1.1, see `OFL-InstrumentSerif.txt`
- Geist (regular and medium): SIL Open Font License 1.1, see `OFL-Geist.txt`

WOFF, not WOFF2: the image renderer (Satori) can't read WOFF2.
