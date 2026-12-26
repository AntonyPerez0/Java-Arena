# Third-party notices

Java Arena's own code is MIT licensed (see [LICENSE](LICENSE) for its scope). The site also serves the following third-party components, which keep their own licenses. The full license texts ship next to the files in `engine/dist/compiler/licenses/`, `engine/dist/runner/licenses/` and `engine/dist/libraries/licenses/`, and are published with the site.

## The Java engine (downloaded by the browser from this site)

| Component | Where it is | License |
|---|---|---|
| OpenJDK javac, from [openjdk/jdk21u](https://github.com/openjdk/jdk21u) tag `jdk-21.0.10+7`, with Java Arena's patches | `javac.wasm` | GPL-2.0 with the Classpath Exception |
| Code copied from OpenJDK 21's `java.base` (number parsing and printing, string helpers) | `javac.wasm` | GPL-2.0 with the Classpath Exception |
| OpenJDK 21 `java.base` class library (Eclipse Temurin 21.0.10+7 build) | `java-base-sdk.bin` (class files without method bodies), `jdk.zip` (the runtime image) | GPL-2.0 with the Classpath Exception |
| [TeaVM](https://github.com/konsoletyper/teavm) 0.13.1 runtime and class library | `javac.wasm`, `javac.wasm-runtime.js` | Apache-2.0 (with its NOTICE: Alexey Andreev, the Apache Software Foundation, Joda.org) |
| [teavm-javac](https://github.com/konsoletyper/teavm-javac) | `javac.wasm` | Apache-2.0 |
| [jzlib](https://github.com/ymnk/jzlib) 1.1.3 (inside TeaVM's `java.util.zip`) | `javac.wasm` | BSD-style |
| [Ristretto](https://github.com/theseus-rs/ristretto), with Java Arena's patches | `runner.core*.wasm`, `runner.js` | MIT or Apache-2.0 |
| The Rust crates compiled into Ristretto | `runner.core.wasm` | Mostly MIT and/or Apache-2.0; every crate's license text is in `engine/dist/runner/licenses/THIRD_PARTY_LICENSES.txt` |
| [jco](https://github.com/bytecodealliance/jco) runtime helpers generated into `runner.js` | `runner.js` | Apache-2.0 WITH LLVM-exception |
| [JUnit](https://github.com/junit-team/junit4) 4.13.2 (downloaded only when a program uses JUnit) | `junit4.bin` (its class files, unchanged) | Eclipse Public License 1.0; source: https://github.com/junit-team/junit4 tag `r4.13.2` or `junit-4.13.2-sources.jar` on Maven Central |
| Code from [OpenJFX](https://github.com/openjdk/jfx) 21 in seven classes of Java Arena's practice version of JavaFX (listed in [engine/SOURCES.md](engine/SOURCES.md)) | `javafx.bin` | GPL-2.0 with the Classpath Exception ([license](engine/libraries/javafx/OpenJFX-LICENSE.txt)) |
| [Hamcrest](https://github.com/hamcrest/JavaHamcrest) Core 1.3, which JUnit uses | `junit4.bin` (its class files, unchanged) | BSD 3-Clause |

The source code of the GPL-licensed parts, and how to rebuild everything, is described in [engine/SOURCES.md](engine/SOURCES.md).

## Libraries and fonts in the site's pages

The site's pages are built with these npm packages (and their small dependencies). The build writes every package's license text to `licenses/npm-packages.txt`, which is published with the site.

| Component | License |
|---|---|
| [React](https://react.dev) and React DOM 18 | MIT |
| [React Router](https://reactrouter.com) 7 | MIT |
| [CodeMirror](https://codemirror.net) 6 (the code editor, with its Java mode and the One Dark theme) and [Lezer](https://lezer.codemirror.net) | MIT |
| [@uiw/react-codemirror](https://github.com/uiwjs/react-codemirror) | MIT |
| [marked](https://marked.js.org) (lesson Markdown) | MIT |
| [Lucide](https://lucide.dev) icons (`lucide-react`) | ISC |
| [uqr](https://github.com/unjs/uqr) (QR codes of transfer links; a port of Project Nayuki's QR Code generator) | MIT |
| [Inter](https://rsms.me/inter/) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/) fonts, from [Fontsource](https://fontsource.org) | SIL Open Font License 1.1 |

The site's design and parts of its page code are adapted from [C/C++ Arena](https://cpparena.com), by the same author.

## Build and test tools

Vite (MIT) bundles the site and may add small runtime helpers to the published scripts, such as its module preload helper. TypeScript, the Vite React plugin, the `yaml` package, Playwright, axe-core and jsQR (Apache 2.0, reads the QR codes back in the tests) are used to build and test the site and are not part of the published pages.
