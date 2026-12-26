# Windrise Doc Lens Preview Rule

When creating, editing, or delivering `.docx`, `.doc`, or `.pdf` files with `windrise-doc-lens` enabled, include a clickable offline Sidecar deep link:

- File preview: `[Preview <filename> in Windrise Doc Lens](sidecar://windrise-doc-lens/viewer/?file=<encodedPath>)`
- Use `/` slashes and percent-encode spaces, `(`, `)`, `#`, and non-ASCII chars in `<encodedPath>`.
- Panel home: `[Open Windrise Doc Lens](sidecar://windrise-doc-lens/viewer/)`
