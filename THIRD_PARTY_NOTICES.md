# Lab and harness marks

The [Pi mark](https://github.com/earendil-works/pi/blob/286cc02c98aeb199e0702f72fc8e9b4265bde8ef/apps/p4-mac/App/AppIcon.icon/Assets/pi-logo.svg)
is from Pi, cropped to remove exterior padding. The remaining marks (including Claude Code, Codex
and OpenCode) in `src/marks.json` are 32×32 RGBA renderings of
[**Lobe Icons**](https://github.com/lobehub/lobe-icons), package
`@lobehub/icons-static-svg@1.107.0`. Monochrome marks use #f1f5fc for
contrast on dark backgrounds. Each value is a zlib-compressed image encoded
as base64. Brand names and marks belong to their respective owners and
are used for identification only. No endorsement is implied.

Standalone builds also bundle [tui](https://github.com/vercel-labs/tui)
(Apache-2.0), [canvas](https://github.com/Brooooooklyn/canvas) (MIT),
[clipboard](https://github.com/Brooooooklyn/Clipboard) (MIT) and
[Bun](https://github.com/oven-sh/bun/tree/bun-v1.4.5). See the licenses
directory in each archive for additional notices and Bun's WebKit rebuild
instructions. To relink with a modified Bun, build this source with that
runtime using the compile command in `.github/workflows/release.yml`.

MIT License

Copyright (c) 2026 Earendil Inc. (Pi)
Copyright (c) 2023 LobeHub
Copyright (c) clipboard contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
