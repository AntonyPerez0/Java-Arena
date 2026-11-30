// Builds src/generated/ (course.json, modules/<id>.json, projects/<id>.json and topics.json) from
// content/course.yaml, content/modules/*.yaml, content/projects/*.yaml and content/topics.yaml.
//
// Every reference solution and every example program in the lessons is compiled and run with the
// reference JDK (Eclipse Temurin 21.0.10+7, or JAVA_HOME). The expected outputs the site grades
// against come from those real runs, or are checked against them where the author wrote them down,
// so nothing is hand-typed guesswork. It also checks that starter code doesn't already pass, that
// every step has three challenges, that solutions follow their own require/forbid rules, and that
// the first modules ask for little typing at first and more as they go (scripts/content/ramp.mjs).
//
// A project (content/projects/<id>.yaml) is one program built over several milestones: each
// milestone is checked like a challenge, starting from the previous milestone's model solution,
// and each model solution must still pass every earlier milestone's visible tests, except those
// a milestone names in `replaces`.
//
// The topics reference (content/topics.yaml, shown at /topics/) is checked against the lessons:
// every step an entry links to must exist and have the entry's term, or one of its specific check
// phrases, in it (scripts/content/topics.mjs).
//
// It also writes fidelity/out/content-checks.json: every program with its inputs and the JDK's
// results, which scripts/content-browser.mjs replays in the browser engine.
//
// The images of content/assets (made by scripts/assets/make-images.mjs) that tests and lessons give
// programs are checked and copied to public/images/<name>-<hash>.png, where the site serves them.
//
// Usage: node scripts/build-content.mjs [--no-cache] [--dry] [--drill-file <name>.yaml]
//   --dry          check only: write nothing (no cache, no generated files), so several checks can run at once
//   --drill-file   check only this file of content/drills, or placement.yaml (with --dry, for writing drills)
//   --module-file  check only this file of content/modules and its drills (with --dry, for writing a module)
//   --project-file check only this file of content/projects (with --dry, for writing a project)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import YAML from "yaml";
import { CHECK_CLASS, CHECK_FILE, checkRules, checkSource, mainProgram, normalizeOutput, parseTemplate, templateSolution } from "../src/grader/assemble.js";
import { indentMessages } from "../src/grader/style.js";
import { FILE_MARK, RESERVED_WORDS, baseName, classOfPath, declaredPackage, folderOf, joinFiles, packageOfPath, splitFiles } from "../src/grader/files.js";
import { TEST_RUNNER_CLASS, TEST_RUNNER_FILE, TEST_RUNNER_SOURCE, parseTestReport, testClassesOf, usesJUnit } from "../src/grader/junit.js";
import { JAVAFX_LIBRARY, WINDOW_FILE, usesJavaFX, withoutArenaFiles } from "../src/grader/javafx.js";
import { librariesFor } from "../src/grader/libraries.js";
import { compareWrites, dataPathProblem, fileContent } from "../src/grader/writes.js";
import { ASSET_FOLDER, assetProblem, isAssetFile, pngInfo, textOrBytes, toBase64 } from "../src/grader/assets.ts";
// TypeScript, which Node runs as it is (it has only types to strip): shared with the browser's grader.
import { TEST_FRAMES_WARN, checkWindow, eventLines, framesInEvents, parseEventLine, parseWindow, testWindow, windowOutline, withEventsFile } from "../src/grader/window.ts";
import { REFERENCE_JVM_FLAGS, referenceJavaHome, stderrKey } from "./fidelity/suite.mjs";
import { LAUNCHER_KEY, javaRunArgs } from "./javafx/reference.mjs";
import { unpackLibrary } from "./libraries.mjs";
import { ANY_CLASSES, drawClassDiagrams, UNDRAWN_CLASSES } from "./content/class-diagram.mjs";
import { nondeterminism, nondeterministicUses } from "./content/determinism.mjs";
import { blockKindProblem } from "../src/components/code-blocks.ts";
import { checkTopics } from "./content/topics.mjs";
import { rampProblems } from "./content/ramp.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CACHE_FILE = path.join(ROOT, "node_modules", ".cache", "java-arena-content.json");
const GENERATED = path.join(ROOT, "src", "generated");
// Each step's lesson as a file of its own, fetched when the step is opened (public/ is served as is).
const LESSONS = path.join(ROOT, "public", "lessons");
// The images that programs read (content/assets), copied where the site serves them, with a hash of
// their bytes in their names so a saved copy is never out of date.
const ASSETS_DIR = path.join(ROOT, "content", "assets");
const IMAGES = path.join(ROOT, "public", ASSET_FOLDER);
const CHECKS_JSON = path.join(ROOT, "fidelity", "out", "content-checks.json");
// Projects (content/projects): each one's file is fetched when its page opens, from public/lessons/projects/.
const PROJECTS_DIR = path.join(ROOT, "content", "projects");
const PROJECT_LESSONS = "projects";
const TIME_LIMIT_MS = 10_000;
/** A window's JSON (a test's or an example's) above this many KB is a warning, and above the most an error. */
const WINDOW_KB_WARN = 256;
const WINDOW_KB_MAX = 1024;
const CHALLENGES_PER_STEP = 3;

const JAVA_HOME = referenceJavaHome();
const bin = (tool) => path.join(JAVA_HOME, "bin", tool);
const release = fs.readFileSync(path.join(JAVA_HOME, "release"), "utf8");
const jdkVersion = /^JAVA_RUNTIME_VERSION="([^"]+)"/m.exec(release)?.[1] ?? "unknown";
if (!/^21\./.test(jdkVersion)) {
  console.error(`build-content: ${JAVA_HOME} is Java ${jdkVersion}; the content needs a JDK 21 (unset JAVA_HOME to use the pinned Temurin build).`);
  process.exit(1);
}
const env = { ...process.env, LC_ALL: "C.UTF-8" };
delete env.JAVA_TOOL_OPTIONS;
delete env._JAVA_OPTIONS;
delete env.JDK_JAVA_OPTIONS;

const useCache = !process.argv.includes("--no-cache");
const dry = process.argv.includes("--dry");
const drillFileArg = process.argv.includes("--drill-file") ? process.argv[process.argv.indexOf("--drill-file") + 1] : null;
const moduleFileArg = process.argv.includes("--module-file") ? process.argv[process.argv.indexOf("--module-file") + 1] : null;
const projectFileArg = process.argv.includes("--project-file") ? process.argv[process.argv.indexOf("--project-file") + 1] : null;
if (process.argv.includes("--module-file") && !/\.ya?ml$/.test(moduleFileArg ?? "")) {
  console.error("--module-file needs a file name, such as 13-lists.yaml.");
  process.exit(2);
}
if (process.argv.includes("--project-file") && !/\.ya?ml$/.test(projectFileArg ?? "")) {
  console.error("--project-file needs a file name, such as text-adventure.yaml.");
  process.exit(2);
}
if ((drillFileArg || moduleFileArg || projectFileArg) && !dry) {
  console.error("--drill-file, --module-file and --project-file check part of the content, so they need --dry.");
  process.exit(2);
}
if ([drillFileArg, moduleFileArg, projectFileArg].filter(Boolean).length > 1) {
  console.error("Use one of --drill-file, --module-file and --project-file at a time.");
  process.exit(2);
}
const CACHE_VERSION = 2;
let cache = {};
if (useCache && fs.existsSync(CACHE_FILE)) {
  const c = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
  if (c.version === CACHE_VERSION && c.jdk === jdkVersion) cache = c.entries;
}
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "java-arena-content-"));

/**
 * A library a program may use (JUnit, Java Arena's JavaFX), unpacked once from engine/dist/libraries
 * for the reference JDK's class path: the same class files the site's engine loads. `sha`
 * identifies the archive in cache keys. librariesFor (src/grader/libraries.js) says which a
 * program needs, as it does for the browser's grader.
 */
const libraryDirs = new Map();
function library(name) {
  if (!libraryDirs.has(name)) libraryDirs.set(name, unpackLibrary(name, path.join(TMP, "libraries", name)));
  return libraryDirs.get(name);
}
const errors = [];
const warnings = [];
const checks = []; // for the browser replay
const t0 = Date.now();

// ---------------------------------------------------------------- images (content/assets)
/**
 * The images programs can be given (content/assets, listed in its assets.json by
 * scripts/assets/make-images.mjs), by name: { file, bytes }, where `file` is the AssetFile that
 * tests and lessons store (src/grader/assets.ts: where the site serves it, its size and its
 * description) and `bytes` what a run's folder gets. Each must be a PNG that both Java Arena's
 * JavaFX and real JavaFX read the same way (8-bit RGB or RGBA, no gamma, color profile or text).
 */
const assets = loadAssets();
function loadAssets() {
  const out = new Map();
  const listFile = path.join(ASSETS_DIR, "assets.json");
  if (!fs.existsSync(listFile)) return out;
  let list;
  try {
    list = JSON.parse(fs.readFileSync(listFile, "utf8"));
    if (!Array.isArray(list)) throw new Error("it isn't a list");
  } catch (e) {
    errors.push(`content/assets/assets.json can't be read: ${e.message}`);
    return out;
  }
  for (const a of list) {
    const where = `content/assets/${a?.name}`;
    if (typeof a?.name !== "string" || !/^[A-Za-z0-9_-]+\.png$/.test(a.name)) {
      errors.push(`content/assets/assets.json: ${JSON.stringify(a?.name)} isn't the name of a PNG file in content/assets (letters, digits, _ and -, then .png)`);
      continue;
    }
    if (out.has(a.name)) errors.push(`content/assets/assets.json lists ${a.name} twice`);
    const file = path.join(ASSETS_DIR, a.name);
    if (!fs.existsSync(file)) {
      errors.push(`${where} is listed in assets.json, but the file is missing (run node scripts/assets/make-images.mjs)`);
      continue;
    }
    const bytes = fs.readFileSync(file);
    const problem = assetProblem(bytes);
    if (problem) {
      errors.push(`${where} ${problem}`);
      continue;
    }
    const { width, height } = pngInfo(bytes);
    if (width !== a.width || height !== a.height) errors.push(`${where} is ${width} x ${height}, but assets.json says ${a.width} x ${a.height} (run node scripts/assets/make-images.mjs)`);
    if (typeof a.alt !== "string" || !a.alt.trim()) errors.push(`${where} needs a description (alt) in assets.json, for people who can't see it`);
    const hash = crypto.createHash("sha256").update(bytes).digest("hex").slice(0, 10);
    out.set(a.name, { file: { asset: a.name, url: `${ASSET_FOLDER}${a.name.replace(/\.png$/, "")}-${hash}.png`, width, height, size: bytes.length, alt: String(a.alt ?? "") }, bytes });
  }
  for (const f of fs.readdirSync(ASSETS_DIR)) if (/\.png$/i.test(f) && !out.has(f) && !list.some((a) => a?.name === f)) errors.push(`content/assets/${f} isn't listed in content/assets/assets.json (run node scripts/assets/make-images.mjs)`);
  return out;
}

/** The names of the images, for messages. */
const assetNames = () => [...assets.keys()].join(", ") || "none";

/**
 * A file a test gives the program, as its YAML says: its text, or { asset: landscape.png } for an
 * image of content/assets (stored as that image's AssetFile). Null, with an error, for anything else.
 */
function givenFile(where, name, value) {
  if (value == null || typeof value !== "object") return ensureNl(String(value ?? ""));
  if (Array.isArray(value) || Object.keys(value).join() !== "asset" || typeof value.asset !== "string") {
    errors.push(`${where}: the file ${name} must be its text, or { asset: landscape.png } for an image of content/assets`);
    return null;
  }
  const a = assets.get(value.asset);
  if (!a) {
    errors.push(`${where}: the file ${name} is the asset ${value.asset}, which isn't in content/assets (it has ${assetNames()})`);
    return null;
  }
  return a.file;
}

/** What a run's folder gets for a file a test or an example gives: its text, or an image's bytes. */
const fileBytes = (v) => (isAssetFile(v) ? assets.get(v.asset).bytes : v);

// ---------------------------------------------------------------- compiling and running
const sha = (x) => crypto.createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 24);

/**
 * Compiles are batched: every compile asked for in the same tick goes to one JVM running
 * scripts/content/JavaCheck.java, which runs the JDK's javac on each program in turn.
 * Results are cached by source; class files only exist for this build, so a cached program is
 * compiled again only when one of its runs isn't cached.
 */
let batch = null;
const javacJobs = new Map();
function javacBatch(files, libraries, id) {
  if (javacJobs.has(id)) return javacJobs.get(id);
  if (!batch) {
    batch = new Map();
    const b = batch;
    setImmediate(() => {
      batch = null;
      runBatch(b);
    });
  }
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  batch.set(id, { files, libraries, resolve, dir: path.join(TMP, "jobs", id) });
  javacJobs.set(id, promise);
  return promise;
}

function runBatch(b) {
  for (const job of b.values()) {
    for (const f of job.files) {
      const target = path.join(job.dir, "src", f.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, f.text);
    }
    fs.mkdirSync(path.join(job.dir, "classes"), { recursive: true });
    // Libraries go on javac's class path, as "javac -cp .:junit.jar:hamcrest.jar" would put them.
    if (job.libraries.length) fs.writeFileSync(path.join(job.dir, "classpath.txt"), job.libraries.map((l) => library(l).dir).join(path.delimiter));
  }
  const r = spawnSync(bin("java"), ["-XX:-UsePerfData", path.join(ROOT, "scripts", "content", "JavaCheck.java"), path.join(TMP, "jobs"), ...b.keys()], { env, encoding: "utf8", maxBuffer: 64 << 20 });
  if (r.status !== 0) {
    console.error(r.stdout, r.stderr);
    console.error("build-content: the javac batch failed");
    process.exit(1);
  }
  for (const [id, job] of b) {
    const text = fs.readFileSync(path.join(job.dir, "result.txt"), "utf8");
    const nl = text.indexOf("\n");
    const res = { ok: text.slice(0, nl) === "0", output: text.slice(nl + 1) };
    cache[id] = res;
    job.resolve({ ...res, classes: path.join(job.dir, "classes") });
  }
}

/**
 * A compile's cache key. "cp-src" marks results from javac with the sources' folder as its class
 * path (scripts/content/JavaCheck.java), so results from before that are compiled again.
 */
const compileId = (files, libraries) => sha(["compile", "cp-src", files, ...libraries.map((l) => library(l).sha)]);

/** javac's verdict and messages for a program: { ok, output, files, libraries }. */
async function compile(files) {
  const libraries = librariesFor(files);
  const id = compileId(files, libraries);
  const res = cache[id] ?? (await javacBatch(files, libraries, id));
  return { ok: res.ok, output: res.output, files, libraries };
}

// A few JVMs at a time: each run is a separate `java` process, like the browser's fresh runner.
const MAX = Math.max(2, Math.min(8, os.cpus().length));
let active = 0;
const queue = [];
function limit(fn) {
  return new Promise((resolve, reject) => {
    const go = () => {
      active++;
      fn()
        .then(resolve, reject)
        .finally(() => {
          active--;
          if (queue.length) queue.shift()();
        });
    };
    if (active < MAX) go();
    else queue.push(go);
  });
}

/**
 * Runs a compiled program on one input with the reference JVM flags. Cached by program and input.
 * `mainClass` and `args` are for the check program of tests that call methods; `files` are files
 * in its folder that it can read; with `writes`, the result's `written` holds every file in its
 * folder after the run (for tests that check the files a program writes).
 */
async function run(compiled, stdin, opts = {}, tries = 3) {
  const res = await runOnce(compiled, stdin, opts);
  // A line the JVM itself logged (such as "[0.001s][warning]...") isn't the program's output: run it again.
  if (!JVM_LOG.test(res.stdout + res.stderr)) return res;
  if (tries > 1) return run(compiled, stdin, opts, tries - 1);
  errors.push(`the reference JVM kept logging into a program's output:\n${(res.stdout + res.stderr).match(JVM_LOG)[0]}`);
  return res;
}
const JVM_LOG = /^\[\d+\.\d+s\]\[(warning|error)\].*$/m;

/**
 * Every file in a folder and its subfolders, by its path in it (reports/summary.txt): its text, or
 * { binary: base64 of its bytes } for a file that isn't UTF-8 text (an image the program was given).
 */
function folderFiles(dir, prefix = "", out = {}) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) folderFiles(full, `${prefix}${e.name}/`, out);
    else if (e.isFile()) {
      const content = textOrBytes(fs.readFileSync(full));
      out[prefix + e.name] = typeof content === "string" ? content : { binary: toBase64(content) };
    }
  }
  return out;
}

async function runOnce(compiled, stdin, { mainClass = "Main", args = [], files = null, writes = false } = {}) {
  const libraries = compiled.libraries ?? [];
  // A JavaFX program runs through the launcher (scripts/javafx/reference.mjs): a change to how it runs runs it again.
  const id = sha(["run", compiled.files, stdin, mainClass, args, REFERENCE_JVM_FLAGS, ...(files ? [files] : []), ...(writes ? ["writes"] : []), ...libraries.map((l) => library(l).sha), ...(libraries.includes(JAVAFX_LIBRARY) ? [LAUNCHER_KEY] : [])]);
  if (cache[id]) return cache[id];
  const { classes } = await javacBatch(compiled.files, libraries, compileId(compiled.files, libraries));
  const classPath = [classes, ...libraries.map((l) => library(l).dir)].join(path.delimiter);
  return limit(
    () =>
      new Promise((resolve) => {
        const cwd = fs.mkdtempSync(path.join(TMP, "run-"));
        // Files the program reads sit in its working folder, as they would next to a real program (an image as its bytes).
        for (const [name, value] of Object.entries(files ?? {})) {
          fs.mkdirSync(path.dirname(path.join(cwd, name)), { recursive: true });
          fs.writeFileSync(path.join(cwd, name), fileBytes(value));
        }
        // A JavaFX program runs through the launcher that lets the JDK run it as the browser does (scripts/javafx/reference.mjs).
        const p = spawn(bin("java"), [...REFERENCE_JVM_FLAGS, ...javaRunArgs({ javaHome: JAVA_HOME, libraries, classPath, mainClass, args })], { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
        let stdout = "";
        let stderr = "";
        let timedOut = false;
        const timer = setTimeout(() => {
          timedOut = true;
          p.kill("SIGKILL");
        }, TIME_LIMIT_MS);
        p.stdout.setEncoding("utf8").on("data", (d) => (stdout += d));
        p.stderr.setEncoding("utf8").on("data", (d) => (stderr += d));
        p.stdin.on("error", () => {});
        p.stdin.end(stdin);
        p.on("close", (code) => {
          clearTimeout(timer);
          // The files the program left in its folder, read before the folder goes (not Java Arena's own, in .arena/).
          const written = writes && !timedOut ? withoutArenaFiles(folderFiles(cwd)) : null;
          // The windows a JavaFX program had when its session ended (written by Java Arena's JavaFX).
          const windowFile = path.join(cwd, WINDOW_FILE);
          const window = libraries.includes(JAVAFX_LIBRARY) && !timedOut && fs.existsSync(windowFile) ? fs.readFileSync(windowFile, "utf8") : null;
          fs.rmSync(cwd, { recursive: true, force: true });
          const res = { stdout, stderr, exitCode: timedOut ? null : code, timedOut, ...(written ? { written } : {}), ...(window != null ? { window } : {}) };
          if (!timedOut && !JVM_LOG.test(stdout + stderr)) cache[id] = res;
          resolve(res);
        });
      }),
  );
}

// ---------------------------------------------------------------- helpers
function readYaml(file) {
  try {
    return YAML.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    errors.push(`${path.relative(ROOT, file)}: YAML error: ${e.message}`);
    return null;
  }
}

// Text ends with exactly one line break, except that an empty last line typed on purpose (input that
// ends with an empty line, written with YAML's |+ or a quoted "\n\n") is kept.
const ensureNl = (s) => (s == null ? s : String(s).replace(/\s*$/, "") + (/\n[ \t]*\n\s*$/.test(String(s)) ? "\n\n" : "\n"));
const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const KEBAB = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
/** The source files of a program (one Main.java, or several files joined with file markers). */
const mainFile = (text) => splitFiles(text);
/** Indentation problems in every file of a program, named by file when there are several. */
const indentProblems = (text) => {
  const files = splitFiles(text);
  return files.flatMap((f) => indentMessages(f.text).map((m) => (files.length > 1 ? `${f.path}: ${m}` : m)));
};
/**
 * Why a file name in a program's map can't be used, or null. A file is named like its class
 * (Person.java); one of a class in a package sits in the package's folders (library/domain/Book.java),
 * whose names are Java names in lower case. Main.java stays at the top: the site runs Main.
 */
function pathProblem(p) {
  if (!/^(?:[a-z][a-z0-9_]*\/)*[A-Z][A-Za-z0-9]*\.java$/.test(p)) return "isn't a Java file name (like Person.java, or library/domain/Book.java for a class in the package library.domain)";
  const reserved = folderOf(p).split("/").find((d) => RESERVED_WORDS.has(d));
  if (reserved) return `is in a folder named ${reserved}, a word Java reserves, so it can't be a package name`;
  if (baseName(p) === "Main.java" && p !== "Main.java") return "must be at the top, not in a folder: the site runs the class Main, which is in no package";
  return null;
}

/**
 * Each file's package line must match its folders: a file in library/domain/ starts with
 * `package library.domain;` and a file at the top has no package line. javac doesn't check this for
 * the files it's given, but a class looked up by its package is looked for in those folders.
 */
function packageProblems(files) {
  // A file whose name is wrong already has its own error.
  return files.filter((f) => !pathProblem(f.path)).flatMap((f) => {
    const want = packageOfPath(f.path);
    const has = declaredPackage(f.text);
    if (has === null) return [`${f.path}: its package line can't be read (it must be the first line of code, such as package ${want || "library.domain"};)`];
    if (want && has !== want) return [`${f.path} is in the folder ${folderOf(f.path)}, so its first line of code must be package ${want};${has ? ` (it says package ${has};)` : " (it has no package line)"}`];
    if (!want && has) return [`${f.path} is at the top, in no package, so it must not have a package line (it says package ${has};). A class of the package ${has} goes in the folder ${has.replace(/\./g, "/")}/`];
    return [];
  });
}

/** The file names and package lines of a lesson example of several files (one that must compile and run). */
const fileProblems = (files) => [...files.flatMap((f) => (f.path === "Main.java" || !pathProblem(f.path) ? [] : [`"${f.path}" ${pathProblem(f.path)}`])), ...packageProblems(files)];

/**
 * A program given in YAML: text (Main.java), or a map of file names to their text, such as
 * { Person.java: ..., Main.java: ... }, which becomes one string with file markers. With
 * `packages`, for programs that must be right (solutions, not starter code, which may hold a
 * mistake on purpose), each file's package line must match its folders.
 */
function codeOf(where, value, { packages = false } = {}) {
  if (value == null || typeof value === "string") return ensureNl(value ?? "");
  if (typeof value !== "object" || Array.isArray(value)) {
    errors.push(`${where}: code must be text, or a map of file names to text`);
    return "";
  }
  const files = Object.entries(value).map(([p, text]) => ({ path: p, text: ensureNl(String(text ?? "")) }));
  for (const f of files) {
    const problem = pathProblem(f.path);
    if (problem) errors.push(`${where}: "${f.path}" ${problem}`);
    const cls = /^\s*public\s+(?:final\s+|abstract\s+)?(?:class|interface|record|enum)\s+(\w+)/m.exec(f.text)?.[1];
    if (cls && `${cls}.java` !== baseName(f.path)) errors.push(`${where}: ${f.path} holds public class ${cls}, which must be in ${folderOf(f.path)}${cls}.java`);
  }
  if (packages) for (const m of packageProblems(files)) errors.push(`${where}: ${m}`);
  // A program runs from Main, except one of classes and their JUnit tests, which the tests run.
  if (!files.some((f) => f.path === "Main.java") && !(usesJUnit(files) && testClassesOf(files).length)) errors.push(`${where}: a program of several files needs a Main.java (or a JUnit test class)`);
  return joinFiles(files);
}

/** Imports a ```java main example gets automatically, when it uses these classes. */
const AUTO_IMPORTS = { Scanner: "java.util.Scanner", ArrayList: "java.util.ArrayList", Arrays: "java.util.Arrays", Collections: "java.util.Collections", HashMap: "java.util.HashMap", Objects: "java.util.Objects", Random: "java.util.Random", List: "java.util.List", Map: "java.util.Map", Set: "java.util.Set", HashSet: "java.util.HashSet", Collection: "java.util.Collection" };
function importsFor(code) {
  // Comments and string and char literals don't count, and neither does a class of the program's own.
  const java = code.replace(/"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, " ");
  const lines = Object.entries(AUTO_IMPORTS)
    .filter(([name]) => new RegExp(`\\b${name}\\b`).test(java) && !new RegExp(`\\b(class|interface|enum|record)\\s+${name}\\b`).test(java))
    .map(([, full]) => `import ${full};\n`);
  return lines.length ? lines.join("") + "\n" : "";
}

/**
 * Event lines (the clicks and typing a JavaFX program gets in .arena/events.txt), from a test's
 * `events` (a list of lines, or a block of text) or an ```events block: one per line, blank lines
 * and // comments left out. A line the library can't read is an error, in its own words.
 */
function readEvents(where, value) {
  if (!(typeof value === "string" || (Array.isArray(value) && value.every((e) => typeof e === "string")))) {
    errors.push(`${where}: events must be a list of event lines, or a block of text with one event per line (events: |)`);
    return null;
  }
  const lines = eventLines(typeof value === "string" ? value : value.join("\n"));
  for (const line of lines) {
    const e = parseEventLine(line);
    // In a YAML list, " #" starts a comment, so "- click #3" is read as "click".
    const hint = Array.isArray(value) && /^(click|type|set|enter|press|drag|release)$/.test(line) ? " (in a YAML list, # after a space starts a comment: write the events as a block, events: |, or quote the line)" : "";
    if (e?.problem !== undefined) errors.push(`${where}: the event ${line} can't be read: ${e.problem}${hint}`);
  }
  // Every frame runs the game's code in the learner's browser, where 300 frames of a game of 20
  // shapes take about 3 seconds (and a phone is slower).
  const frames = framesInEvents(lines);
  if (frames > TEST_FRAMES_WARN) warnings.push(`${where}: runs ${frames} frames; the frames of a test run in the learner's browser every time it's checked (300 frames of a small game take about 3 seconds on a desktop, longer on a phone), so keep it to ${TEST_FRAMES_WARN} or fewer`);
  return lines;
}

/**
 * The window a program left after its events (the model solution's, or an example's), as the
 * library wrote it: there must be one, and every event must have happened (a problem is a mistake
 * in the events). Null after a run that failed (which has its own error).
 */
function solutionWindow(where, r, what = "the solution") {
  if (r.timedOut || r.exitCode !== 0) return null;
  const w = parseWindow(r.window);
  // The lesson file holds the window, which a phone downloads with the step: a canvas of thousands
  // of calls, a large image or many frames make it big. A test keeps its window without the frames
  // (testWindow), an example with them (the page plays them).
  const kept = w && what === "the solution" ? JSON.stringify(testWindow(w)) : r.window;
  const kb = Math.round((kept?.length ?? 0) / 1024);
  const why = w?.frames?.list.length && what !== "the solution" ? "most of it the frames of its animation, a canvas's drawing calls or an image's pixels" : "most of it a canvas's drawing calls or an image's pixels";
  if (kb > WINDOW_KB_MAX) errors.push(`${where}: the window of ${what} is ${kb} KB of JSON (${why}); the lesson file holds it, so keep it under ${WINDOW_KB_MAX} KB: draw fewer shapes, run fewer frames, or use a smaller image`);
  else if (kb > WINDOW_KB_WARN) warnings.push(`${where}: the window of ${what} is ${kb} KB of JSON (${why}), which the lesson file holds; smaller is better on a phone`);
  if (!w) errors.push(`${where}: ${what} leaves no window (main must call launch, and nothing may end the program before the library writes its window: System.exit in start or a handler, or an exception from start that main catches)`);
  else if (w.problems.length) errors.push(`${where}: some events can't happen in the window of ${what}:\n${w.problems.join("\n")}`);
  else if (!w.windows.length && !w.closed) errors.push(`${where}: no window is showing at the end of ${what}'s run (start must call stage.show())`);
  return w;
}

// Every key a lesson file may use. A misspelled key (for example "requires") is an error, not ignored.
const KEYS = {
  module: ["id", "summary", "steps"],
  step: ["id", "slug", "title", "text", "fill", "seed", "solution", "predict", "style", "hints", "tests", "require", "forbid", "seedMayPass", "more"],
  challenge: ["task", "fill", "seed", "solution", "predict", "style", "hints", "tests", "require", "forbid", "seedMayPass"],
  rule: ["pattern", "flags", "message", "min", "max", "raw"],
  test: ["name", "stdin", "args", "call", "files", "writes", "events", "expect", "hidden", "junit", "replace", "outcome"],
  drillFile: ["topic", "drills"],
  project: ["id", "title", "after", "summary", "intro", "seed", "milestones"],
  milestone: ["id", "title", "task", "files", "hints", "tests", "require", "forbid", "solution", "replaces", "style"],
  drill: ["id", "type", "prompt", "pre", "body", "classes", "stdin", "answer", "expect", "fix", "choices", "compiles", "verify", "why", "after", "seed", "solution", "hints", "tests", "require", "forbid", "style", "module"],
};
function checkKeys(where, obj, kind) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    errors.push(`${where}: expected a ${kind} (a set of keys)`);
    return;
  }
  for (const k of Object.keys(obj)) if (!KEYS[kind].includes(k)) errors.push(`${where}: unknown ${kind} key "${k}" (allowed: ${KEYS[kind].join(", ")})`);
}

function checkRuleShape(where, list, kind) {
  if (!Array.isArray(list)) {
    errors.push(`${where}: ${kind} must be a list of rules`);
    return;
  }
  for (const r of list) {
    checkKeys(`${where} ${kind} rule`, r, "rule");
    if (!r || typeof r.pattern !== "string" || typeof r.message !== "string") errors.push(`${where}: each ${kind} rule needs a pattern and a message`);
    else {
      try {
        new RegExp(r.pattern, r.flags ?? "");
      } catch (e) {
        errors.push(`${where}: bad ${kind} pattern ${r.pattern}: ${e.message}`);
      }
      if (kind === "forbid" && (r.min != null || r.max != null)) errors.push(`${where}: forbid rules can't have min or max`);
      // Safari before 16.4 can't read a lookbehind, and the check would fail there.
      if (/\(\?<[=!]/.test(r.pattern)) errors.push(`${where}: ${kind} pattern ${r.pattern} uses a lookbehind, which older Safari can't read; match the text before it instead`);
    }
  }
}

// ---------------------------------------------------------------- worked examples in lesson text
/**
 * Every ```java block in lesson text must say what it is:
 *   ```java run       a complete program; compiled and run. An ```input block right after it is
 *                     what it reads; an ```output block after that must be exactly what it prints.
 *   ```java main      statements; run inside a main method (imports added when needed), same checks.
 *   ```java error     code that must NOT compile. A ```javac block after it must be exactly what
 *                     javac prints for it (the site's compiler prints the same).
 *   ```java fragment  a piece of code that can't run on its own (for example a class body); shown only.
 *   ```java run crash a complete program that must stop with an uncaught exception. After its
 *                     ```input and ```output blocks (both optional), a ```crash block must be what
 *                     Java prints: the exception line and the program's own "at" lines.
 *   ```java window    a complete program that uses JavaFX and shows a window. An ```events block
 *                     right after it holds the clicks and typing to replay (one event per line); then
 *                     ```input and ```output blocks as for java run. The build stores the window the
 *                     program shows after the events in a ```window block (one line of JSON: the
 *                     events, the window JSON and its outline) in place of the events block, for
 *                     the page to draw.
 *   ```file data.txt  a file that the next ```java run (or java window) example reads (shown with
 *                     its name). Several can come before one example.
 *   ```asset landscape.png   (empty) an image of content/assets that the next example gets in its
 *                     folder; the page draws it with its name and size (the build fills the block in).
 * A ```java run example can hold several files: each one after the first starts with a line such as
 * `// ==== Person.java ====` (the page shows it as the file's name), or `// ==== library/domain/Book.java ====`
 * for a class in a package (whose package line must match its folders).
 * A ```classes block describes a UML class diagram (scripts/content/class-diagram.mjs), which is
 * drawn here as HTML: an SVG and the same content as text.
 * Returns the text with plain ```java info strings, the windows stored, the asset blocks filled in and the class diagrams drawn.
 */
async function checkExamples(where, text) {
  if (!text) return text;
  const blocks = [...text.matchAll(/^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm)];
  // The ```window blocks to write: after each java window example, in place of its ```events block.
  const windows = [];
  const eventsUsed = new Set();
  for (let i = 0; i < blocks.length; i++) {
    const info = blocks[i][1].trim();
    const kindProblem = blockKindProblem(info);
    if (kindProblem) errors.push(`${where}, example ${i + 1}: ${kindProblem}`);
    if (!/^java\b/.test(info)) continue;
    const [, kind, extra, ...rest] = info.split(/\s+/);
    const code = blocks[i][2];
    const w = `${where}, example ${i + 1}`;
    if (!["run", "main", "error", "fragment", "test", "window"].includes(kind) || (extra && !(kind === "run" && extra === "crash")) || rest.length) {
      errors.push(`${w}: a java block must be "java run", "java run crash", "java main", "java error", "java test", "java window" or "java fragment"`);
      continue;
    }
    const crash = extra === "crash";
    if (kind === "fragment") continue;
    if (kind === "test") {
      await checkTestExample(w, code, blocks[i + 1]);
      continue;
    }
    if (kind === "window") {
      if (blocks[i + 1]?.[1].trim() === "events") eventsUsed.add(blocks[i + 1]);
      const shown = await checkWindowExample(w, code, blocks, i, exampleFiles(w, blocks, i));
      if (shown) windows.push(shown);
      continue;
    }
    const source = kind === "main" ? mainProgram(code, importsFor(code)) : code;
    const c = await compile(mainFile(source));
    if (kind === "error") {
      if (c.ok) {
        errors.push(`${w}: marked "java error" but it compiles`);
        continue;
      }
      const next = blocks[i + 1];
      if (next && next[1].trim() === "javac") {
        if (normalizeOutput(next[2]) !== normalizeOutput(c.output)) errors.push(`${w}: the javac block says\n${next[2]}\nbut javac prints\n${c.output}`);
      } else warnings.push(`${w}: a "java error" block usually shows javac's message in a javac block after it`);
      checks.push({ where: w, kind: "error", files: mainFile(source), javac: c.output });
      continue;
    }
    if (!c.ok) {
      errors.push(`${w}: does not compile:\n${c.output}`);
      continue;
    }
    if (c.output) errors.push(`${w}: javac printed warnings:\n${c.output}`);
    for (const m of indentProblems(source)) errors.push(`${w}: indentation: ${m}`);
    for (const m of fileProblems(mainFile(source))) errors.push(`${w}: ${m}`);
    const hasInput = blocks[i + 1]?.[1].trim() === "input";
    const stdin = hasInput ? blocks[i + 1][2] : "";
    const files = exampleFiles(w, blocks, i);
    const r = await run(c, stdin, files ? { files } : {});
    // A window is shown by a java window example, which stores it for the page to draw.
    if (parseWindow(r.window)?.windows.length) errors.push(`${w}: shows a window, so it must be a "java window" example`);
    let key = null;
    if (crash) {
      key = stderrKey(r.stderr);
      if (r.timedOut || r.exitCode === 0 || !/^Exception in thread "main" /.test(key)) errors.push(`${w}: marked "java run crash", but it ${r.timedOut ? "times out" : r.exitCode === 0 ? "ends normally" : "doesn't stop with an exception"}\n${r.stderr}`);
    } else {
      if (r.timedOut || r.exitCode !== 0) errors.push(`${w}: exits with ${r.timedOut ? "a time out" : r.exitCode}\n${r.stderr}`);
      if (r.stderr) errors.push(`${w}: printed an error:\n${r.stderr}`);
    }
    let next = i + (hasInput ? 2 : 1);
    const out = blocks[next];
    if (out && out[1].trim() === "output") {
      next++;
      if (normalizeOutput(out[2]) !== normalizeOutput(r.stdout)) errors.push(`${w}: the output block says\n${out[2]}\nbut it prints\n${r.stdout}`);
    } else if (normalizeOutput(r.stdout)) warnings.push(`${w}: prints something but has no output block`);
    if (!crash && blocks[next]?.[1].trim() === "crash") errors.push(`${w}: a crash block follows it, but only a "java run crash" example is checked against one`);
    if (crash) {
      const shown = blocks[next];
      if (!shown || shown[1].trim() !== "crash") errors.push(`${w}: a "java run crash" block needs a crash block after it (and after its output block), with what Java prints:\n${key}`);
      else if (normalizeOutput(shown[2]) !== normalizeOutput(key)) errors.push(`${w}: the crash block says\n${shown[2]}\nbut Java prints\n${key}`);
    }
    checks.push({ where: w, kind: "run", files: mainFile(source), tests: [{ stdin, ...(files ? { files } : {}), stdout: r.stdout, exitCode: r.exitCode, ...(crash ? { stderrKey: key } : {}), ...(r.window != null ? { window: r.window } : {}) }] });
  }
  // An ```events block belongs to the java window example right before it; the build writes the ```window blocks.
  for (const b of blocks) {
    if (b[1].trim() === "events" && !eventsUsed.has(b)) errors.push(`${where}: an events block must come right after a "java window" example`);
    if (b[1].trim() === "window") errors.push(`${where}: a window block is written by the build (from a "java window" example and its events block), not by hand`);
  }
  // Each window goes in a ```window block of one line of JSON, in place of the example's events block or right after its code.
  let withWindows = text;
  for (const x of windows.reverse()) {
    const block = "```window\n" + JSON.stringify(x.data) + "\n```";
    const at = x.events ? x.events.index : x.code.index + x.code[0].length;
    const end = x.events ? x.events.index + x.events[0].length : at;
    withWindows = withWindows.slice(0, at) + (x.events ? block : "\n\n" + block) + withWindows.slice(end);
  }
  const plain = checkAssetBlocks(where, withWindows, blocks).replace(/^```java[ \t]+(run|main|error|fragment|test|window)([ \t]+crash)?[ \t]*$/gm, "```java");
  const drawn = drawClassDiagrams(plain, (m) => errors.push(`${where}: ${m}`));
  if (UNDRAWN_CLASSES.test(drawn)) errors.push(`${where}: a classes block is drawn only when its fence is three backticks at the start of a line (not indented in a list, not in a quote): \`\`\`classes`);
  return drawn;
}

/**
 * The ```file and ```asset blocks since the previous java block: files the example at block i reads
 * (in folders too: the run makes them), or null. An ```asset block puts that image of content/assets
 * in the example's folder, under its own name (checkAssetBlocks checks the block itself).
 */
function exampleFiles(w, blocks, i) {
  let files = null;
  for (let j = i - 1; j >= 0 && !/^java\b/.test(blocks[j][1].trim()); j--) {
    const a = /^asset\s+(\S+)$/.exec(blocks[j][1].trim());
    if (a && assets.has(a[1])) (files ??= {})[a[1]] = assets.get(a[1]).file;
    const f = /^file\s+(\S+)$/.exec(blocks[j][1].trim());
    if (!f) continue;
    if (dataPathProblem(f[1])) errors.push(`${w}: the file block's name "${f[1]}" ${dataPathProblem(f[1])}`);
    else (files ??= {})[f[1]] = blocks[j][2];
  }
  return files;
}

/** An ```asset block, at the start of a line: its info string's first word is asset. */
const ASSET_BLOCK = /^```asset\b/m;

/**
 * Every ```asset block of a text: ```asset landscape.png, empty, naming an image of content/assets.
 * Returns the text with each block filled in for the page (one line of JSON: the file's name and
 * where the image is served, its size and description), which draws it.
 */
function checkAssetBlocks(where, text, blocks) {
  let good = 0;
  for (const b of blocks) {
    const info = b[1].trim();
    if (!/^asset\b/.test(info)) continue;
    const m = /^asset\s+(\S+)$/.exec(info);
    if (!m) errors.push(`${where}: an asset block names one image of content/assets: \`\`\`asset landscape.png`);
    else if (!assets.has(m[1])) errors.push(`${where}: the asset block names ${m[1]}, which isn't in content/assets (it has ${assetNames()})`);
    if (b[2].trim()) errors.push(`${where}: an asset block is empty (the build fills it in): \`\`\`asset ${m?.[1] ?? "landscape.png"}, then \`\`\` on the next line`);
    else if (m && assets.has(m[1])) good++;
  }
  // An empty block may have blank lines in it (the check above trims them).
  let filled = 0;
  const out = text.replace(/^```asset[ \t]+(\S+)[ \t]*\n(?:[ \t]*\n)*```[ \t]*$/gm, (all, name) => {
    if (!assets.has(name)) return all;
    filled++;
    return "```asset " + name + "\n" + JSON.stringify({ name, image: assets.get(name).file }) + "\n```";
  });
  // Every good block must be filled in, or the page would show an empty code box instead of the image.
  if (filled !== good) errors.push(`${where}: ${good - filled} asset block${good - filled === 1 ? " wasn't" : "s weren't"} filled in: write each as \`\`\`asset landscape.png at the start of a line, then \`\`\` at the start of the next line`);
  return out;
}

/** Hints and drills show no images: an ```asset block there would show as its raw text. */
function noAssetBlock(where, text) {
  if (typeof text === "string" && ASSET_BLOCK.test(text)) errors.push(`${where}: has an asset block, but images are drawn only in step text and tasks`);
}

/**
 * A ```java window example: a complete program that uses JavaFX, optionally followed by an
 * ```events block (the clicks and typing to replay), an ```input block and an ```output block
 * (exactly what it prints, as after java run). It runs on the JDK with the events, and must end
 * normally, print no error and show a window that every event could reach. Returns the window for
 * the page ({ code, events, data }: the example's block, its events block, and what the ```window
 * block holds), or null.
 */
async function checkWindowExample(w, code, blocks, i, files) {
  const own = mainFile(code);
  if (!usesJavaFX(own)) {
    errors.push(`${w}: a "java window" example must use JavaFX (import javafx...)`);
    return null;
  }
  for (const m of indentProblems(code)) errors.push(`${w}: indentation: ${m}`);
  for (const m of fileProblems(own)) errors.push(`${w}: ${m}`);
  for (const m of nondeterminism(own)) errors.push(`${w}: ${m}`);
  let next = i + 1;
  const eventsBlock = blocks[next]?.[1].trim() === "events" ? blocks[next++] : null;
  const events = eventsBlock ? (readEvents(`${w}, events block`, eventsBlock[2]) ?? []) : [];
  const stdin = blocks[next]?.[1].trim() === "input" ? blocks[next++][2] : "";
  const c = await compile(own);
  if (!c.ok) {
    errors.push(`${w}: does not compile:\n${c.output}`);
    return null;
  }
  if (c.output) errors.push(`${w}: javac printed warnings:\n${c.output}`);
  const r = await run(c, stdin, { files: withEventsFile(files, events) });
  if (r.timedOut || r.exitCode !== 0) errors.push(`${w}: exits with ${r.timedOut ? "a time out" : r.exitCode}\n${r.stderr}`);
  if (r.stderr) errors.push(`${w}: printed an error:\n${r.stderr}`);
  const window = solutionWindow(w, r, "the example");
  // (A window never shown is solutionWindow's error.)
  if (window?.closed && !window.problems.length) errors.push(`${w}: a "java window" example must show a window${events.length ? " after its events" : ""}, but it ends with the windows closed`);
  const out = blocks[next];
  if (out && out[1].trim() === "output") {
    next++;
    if (normalizeOutput(out[2]) !== normalizeOutput(r.stdout)) errors.push(`${w}: the output block says\n${out[2]}\nbut it prints\n${r.stdout}`);
  } else if (normalizeOutput(r.stdout)) warnings.push(`${w}: prints something but has no output block`);
  if (blocks[next]?.[1].trim() === "crash") errors.push(`${w}: a crash block follows it, but only a "java run crash" example is checked against one`);
  checks.push({ where: w, kind: "run", files: own, tests: [{ stdin, ...(files ? { files } : {}), events, stdout: r.stdout, exitCode: r.exitCode, window: r.window ?? null }] });
  if (!window?.windows.length || window.problems.length) return null;
  return { code: blocks[i], events: eventsBlock, data: { events, window, outline: windowOutline(window) } };
}

/** Hints and drills show no class diagrams: a ```classes block there would show as its raw description. */
function noClassDiagram(where, text) {
  if (typeof text === "string" && ANY_CLASSES.test(text)) errors.push(`${where}: has a classes block, but class diagrams are drawn only in step text and tasks`);
}

/**
 * A ```java test example: classes and their JUnit test classes, run the way the site runs tests
 * (ArenaTests, which uses JUnit's runner), followed by an ```output block with the report.
 */
async function checkTestExample(w, code, next) {
  const own = mainFile(code);
  const testClasses = testClassesOf(own);
  if (!testClasses.length) return errors.push(`${w}: a "java test" example needs a test class (a file with @Test)`);
  if (!usesJUnit(own)) return errors.push(`${w}: a "java test" example must import JUnit (org.junit)`);
  for (const m of indentProblems(code)) errors.push(`${w}: indentation: ${m}`);
  for (const m of fileProblems(own)) errors.push(`${w}: ${m}`);
  const files = [...own, { path: TEST_RUNNER_FILE, text: TEST_RUNNER_SOURCE }];
  const c = await compile(files);
  if (!c.ok) return errors.push(`${w}: does not compile:\n${c.output}`);
  if (c.output) errors.push(`${w}: javac printed warnings:\n${c.output}`);
  const r = await run(c, "", { mainClass: TEST_RUNNER_CLASS, args: testClasses });
  if (r.timedOut || r.exitCode !== 0 || r.stderr) errors.push(`${w}: the tests didn't run to the end:\n${r.stderr}`);
  if (!next || next[1].trim() !== "output") errors.push(`${w}: a "java test" example needs an output block after it, with the report:\n${r.stdout}`);
  else if (normalizeOutput(next[2]) !== normalizeOutput(r.stdout)) errors.push(`${w}: the output block says\n${next[2]}\nbut the tests print\n${r.stdout}`);
  checks.push({ where: w, kind: "run", files, mainClass: TEST_RUNNER_CLASS, tests: [{ stdin: "", args: testClasses, stdout: r.stdout, exitCode: r.exitCode }] });
}

// ---------------------------------------------------------------- exercises
/**
 * Verifies one challenge and returns the shape the app uses. A challenge is either a fill-in
 * (`fill`: a program with [[blanks]]) or a code challenge (`seed`: starter code, `solution`).
 */
/**
 * A "What does it print?" challenge: the learner reads `predict` (a complete program) and types each
 * line it prints. The answers are the program's real output.
 */
async function buildPredict(where, raw, hints) {
  const program = codeOf(where, raw.predict, { packages: true });
  for (const k of ["seed", "solution", "fill", "tests", "require", "forbid", "style"]) if (raw[k] != null) errors.push(`${where}: a predict challenge can't have ${k}`);
  for (const m of indentProblems(program)) errors.push(`${where}: the program's indentation: ${m}`);
  const c = await compile(mainFile(program));
  if (!c.ok) {
    errors.push(`${where}: the program does not compile:\n${c.output}`);
    return null;
  }
  if (c.output) errors.push(`${where}: javac printed warnings:\n${c.output}`);
  const r = await run(c, "");
  if (r.timedOut || r.exitCode !== 0 || r.stderr) errors.push(`${where}: the program fails: exit ${r.exitCode}\n${r.stderr}`);
  const out = normalizeOutput(r.stdout);
  const lines = out ? out.split("\n") : [];
  if (lines.length === 0 || lines.length > 8) errors.push(`${where}: a predict program should print 1 to 8 lines (it prints ${lines.length})`);
  if (lines.some((l) => !l.trim())) errors.push(`${where}: a predict program shouldn't print empty lines`);
  checks.push({ where, kind: "run", files: mainFile(program), tests: [{ stdin: "", stdout: r.stdout, exitCode: 0 }] });
  return { kind: "predict", seed: program, solution: program, hints, tests: [{ name: "Output", stdin: "", expect: out, hidden: false }], require: [], forbid: [], lines };
}

/**
 * `startName` names the code the learner starts from in messages: "the starter code" in a lesson,
 * the previous milestone's model solution in a project.
 */
async function buildExercise(where, raw, { startName = null } = {}) {
  if (raw.predict != null) {
    const hints = raw.hints ?? [];
    if (!Array.isArray(hints) || hints.length === 0 || hints.some((h) => typeof h !== "string")) errors.push(`${where}: needs a list of hints (as text)`);
    else
      hints.forEach((h, i) => {
        noClassDiagram(`${where} hint ${i + 1}`, h);
        noAssetBlock(`${where} hint ${i + 1}`, h);
      });
    return buildPredict(where, raw, hints);
  }
  const kind = raw.fill != null ? "fill" : "code";
  if (kind === "code" && raw.seed == null) errors.push(`${where}: needs fill, or seed and solution`);
  const style = raw.style;
  if (style != null && style !== "indent") errors.push(`${where}: style can only be "indent"`);
  if (kind === "fill" && typeof raw.fill !== "string") errors.push(`${where}: a fill challenge is one file of text`);
  const seed = kind === "fill" ? ensureNl(raw.fill) : codeOf(`${where} seed`, raw.seed);
  const solution = kind === "fill" ? ensureNl(templateSolution(raw.fill)) : raw.solution == null ? "" : codeOf(`${where} solution`, raw.solution, { packages: true });
  if (kind === "code" && raw.seed != null && splitFiles(seed).map((f) => f.path).join() !== splitFiles(solution).map((f) => f.path).join())
    errors.push(`${where}: ${startName ?? "the seed"} and the solution must have the same files, in the same order (${startName ? "the starting code has" : "the seed has"} ${splitFiles(seed).map((f) => f.path).join(", ")}; the solution ${splitFiles(solution).map((f) => f.path).join(", ")})`);
  if (!solution) {
    errors.push(`${where}: missing solution`);
    return null;
  }
  if (kind === "fill") {
    const { blanks } = parseTemplate(raw.fill);
    if (blanks.length === 0) errors.push(`${where}: fill challenge has no [[blanks]]`);
    if (blanks.some((b) => !b.answer.trim())) errors.push(`${where}: a blank has an empty answer`);
  }
  // YAML reads an unquoted line with ": " in it as a key and value, not as text: catch that.
  const hints = raw.hints ?? [];
  if (!Array.isArray(hints) || hints.length === 0) errors.push(`${where}: needs a list of hints`);
  else
    hints.forEach((h, i) => {
      if (typeof h !== "string") errors.push(`${where}: hint ${i + 1} isn't plain text (quote it: a ": " inside makes YAML read it as a key and value)`);
      else {
        noClassDiagram(`${where} hint ${i + 1}`, h);
        noAssetBlock(`${where} hint ${i + 1}`, h);
      }
    });
  const require = raw.require ?? [];
  const forbid = raw.forbid ?? [];
  checkRuleShape(where, require, "require");
  checkRuleShape(where, forbid, "forbid");
  const ruleProblems = checkRules(solution, require, forbid);
  if (ruleProblems.length) errors.push(`${where}: the solution breaks its own rules: ${ruleProblems.join("; ")}`);
  // Solutions show good style: every line indented to match its braces.
  for (const m of indentProblems(solution)) errors.push(`${where}: the solution's indentation: ${m}`);

  const testsRaw = raw.tests?.length ? raw.tests : [{}];
  for (const t of testsRaw) checkKeys(`${where} test`, t, "test");
  if (testsRaw.some((t) => t.junit != null)) {
    const tests = await buildJUnitTests(where, testsRaw, { kind, seed, solution, require, forbid, style, seedMayPass: raw.seedMayPass });
    return tests && { kind, seed, solution, hints, tests, require, forbid, ...(style ? { style } : {}) };
  }
  if (testsRaw.every((t) => t.hidden)) errors.push(`${where}: at least one test must be visible`);
  if (testsRaw.some((t) => t.stdin) && !testsRaw.some((t) => t.hidden)) warnings.push(`${where}: reads input but has no hidden test`);
  for (const t of testsRaw) if (t.call != null && (typeof t.call !== "string" || !t.call.trim())) errors.push(`${where}: a test's call must be Java code (as text)`);
  // Command-line arguments (main's args): a list of text, for a test that runs main.
  const argsOf = testsRaw.map((t, i) => {
    if (t.args == null) return null;
    const n = `${where} test ${i + 1}`;
    if (!Array.isArray(t.args) || t.args.some((a) => typeof a !== "string" && typeof a !== "number")) return errors.push(`${n}: args must be a list of text, such as [--name=Ada, extra]`), null;
    if (t.call != null) return errors.push(`${n}: a test with call runs the check, not main, so it can't have args`), null;
    return t.args.map(String);
  });
  // Clicks and typing for a JavaFX program (.arena/events.txt): its window after them is compared
  // with the solution's, as its output is.
  const eventsOf = testsRaw.map((t, i) => {
    if (t.events == null) return null;
    const n = `${where} test ${i + 1}`;
    if (t.call != null) return errors.push(`${n}: a test with events runs main (the window's program), so it can't have call`), null;
    return readEvents(n, t.events);
  });
  const windowed = eventsOf.some((e) => e);
  if (windowed && !usesJavaFX(mainFile(solution))) errors.push(`${where}: a test with events needs a program that uses JavaFX (import javafx...)`);
  if (windowed) for (const m of nondeterminism(mainFile(solution))) errors.push(`${where}: the solution ${m}`);
  if (eventsOf.some((e) => e?.length) && !testsRaw.some((t) => t.hidden)) warnings.push(`${where}: replays clicks and typing but has no hidden test`);
  // Files a test's program reads: a map of file names (scores.txt, or data/scores.txt in a folder) to
  // their text, or to { asset: landscape.png } for an image of content/assets.
  const inputFiles = testsRaw.map((t, i) => {
    if (t.files == null) return null;
    if (typeof t.files !== "object" || Array.isArray(t.files) || Object.keys(t.files).some((n) => dataPathProblem(n))) {
      errors.push(`${where} test ${i + 1}: files must be a map of plain file names (like scores.txt, or data/scores.txt in a folder) to their text, or to { asset: landscape.png } for an image`);
      return null;
    }
    const files = Object.entries(t.files).map(([n, v]) => [n, givenFile(`${where} test ${i + 1}`, n, v)]);
    return files.every(([, v]) => v != null) ? Object.fromEntries(files) : null;
  });
  // Files a test's program must leave in its folder: a list of names, whose text the solution's run
  // gives (as it gives the output), or a map of names to the text they must hold.
  const writesAsked = testsRaw.map((t, i) => {
    if (t.writes == null) return null;
    const n = `${where} test ${i + 1}`;
    const isMap = typeof t.writes === "object" && !Array.isArray(t.writes);
    const names = Array.isArray(t.writes) ? t.writes : isMap ? Object.keys(t.writes) : [];
    if (!names.length || names.some((f) => typeof f !== "string")) {
      errors.push(`${n}: writes must be a list of file names (like [summary.txt]), or a map of file names to the text they must hold`);
      return null;
    }
    const bad = names.filter((f) => dataPathProblem(f)).map((f) => `"${f}" ${dataPathProblem(f)}`);
    if (bad.length) return errors.push(`${n}: in writes, ${bad.join("; ")}`), null;
    if (new Set(names).size !== names.length) return errors.push(`${n}: writes names a file twice`), null;
    return { names, want: isMap ? Object.fromEntries(names.map((f) => [f, String(t.writes[f] ?? "")])) : null };
  });
  // Tests with a `call` run the check program (ArenaCheck), which calls the learner's methods.
  const calls = testsRaw.map((t) => (t.call == null ? undefined : ensureNl(String(t.call))));
  const check = calls.some((x) => x != null);
  // The check program imports the program's own classes in packages (see checkImports), so it's made for each version.
  const filesFor = (text) => (check ? [...mainFile(text), { path: CHECK_FILE, text: checkSource(calls.map((call) => ({ call })), mainFile(text)).text }] : mainFile(text));
  // A test with events gets them in .arena/events.txt, next to its files.
  const how = (i) => ({ ...(check ? { mainClass: CHECK_CLASS, args: [String(i)] } : argsOf[i] ? { args: argsOf[i] } : {}), ...(eventsOf[i] ? { files: withEventsFile(inputFiles[i], eventsOf[i]) } : inputFiles[i] ? { files: inputFiles[i] } : {}), ...(writesAsked[i] ? { writes: true } : {}) });
  // Whether a run of another version (the starter code, a fill-in left empty) wrote a test's files as the solution did.
  const wroteAsWanted = (t, r) => !t.writes || compareWrites(t.writes, r.written).every((f) => f.pass);
  // Whether its window after the test's events is the solution's (as the browser's grader checks it).
  const windowAsWanted = (t, r) => !t.events || checkWindow(t, r.window).pass;

  const c = await compile(filesFor(solution));
  if (!c.ok) {
    errors.push(`${where}: the solution does not compile:\n${c.output}`);
    return null;
  }
  if (c.output) errors.push(`${where}: javac printed warnings for the solution:\n${c.output}`);
  // Typed input ends with Enter, so every input line ends with a line break.
  const stdins = testsRaw.map((t) => (t.stdin == null || t.stdin === "" ? "" : ensureNl(String(t.stdin))));
  const runs = await Promise.all(stdins.map((stdin, i) => run(c, stdin, how(i))));
  const tests = testsRaw.map((t, i) => {
    const r = runs[i];
    const n = `${where} test ${i + 1}`;
    if (r.timedOut) errors.push(`${n}: timed out`);
    else if (r.exitCode !== 0) errors.push(`${n}: the solution exits with ${r.exitCode}\n${r.stderr}`);
    else if (r.stderr) errors.push(`${n}: the solution printed an error:\n${r.stderr}`);
    const actual = normalizeOutput(r.stdout);
    if (t.expect != null && normalizeOutput(String(t.expect)) !== actual) errors.push(`${n}: expected\n${t.expect}\nbut the solution prints\n${actual}`);
    // A program whose result is the files it writes, or its window, may print nothing.
    if (!actual && !writesAsked[i] && !eventsOf[i]) errors.push(`${n}: the solution prints nothing`);
    const writes = writesAsked[i] && !r.timedOut ? solutionWrites(n, writesAsked[i], r.written ?? {}, inputFiles[i]) : null;
    const events = eventsOf[i];
    const window = events ? solutionWindow(n, r) : null;
    const call = calls[i];
    const name = t.name ?? (call && !call.trim().includes("\n") ? call.trim() : testsRaw.length > 1 ? `Test ${i + 1}` : events ? (actual ? "Window and output" : "Window") : writes ? (actual ? "Output and files" : "Files") : "Output");
    // A test with events keeps the solution's window after them, and its outline, which the learner's is compared with.
    // (Without the frames themselves: the task card and the results show the window after the last event.)
    const shown = events ? { events, window: window ? testWindow(window) : { windows: [], problems: [] }, outline: windowOutline(window) } : {};
    return { name, stdin: stdins[i], ...(argsOf[i] ? { args: argsOf[i] } : {}), ...(call ? { call } : {}), ...(inputFiles[i] ? { files: inputFiles[i] } : {}), ...(writes ? { writes } : {}), expect: actual, hidden: !!t.hidden, ...shown };
  });
  // The replay compares every file the run leaves in its folder, where a test checks written files,
  // and a JavaFX program's window JSON, byte for byte.
  checks.push({ where, kind: "run", files: filesFor(solution), ...(check ? { mainClass: CHECK_CLASS } : {}), tests: tests.map((t, i) => ({ stdin: t.stdin, ...(check ? { args: [String(i)] } : argsOf[i] ? { args: argsOf[i] } : {}), ...(inputFiles[i] ? { files: inputFiles[i] } : {}), ...(eventsOf[i] ? { events: eventsOf[i] } : {}), stdout: runs[i].stdout, exitCode: 0, ...(runs[i].written ? { written: runs[i].written } : {}), ...(runs[i].window != null ? { window: runs[i].window } : {}) })) });

  // Starter code must not already pass, or the challenge would be free.
  if (kind === "code" && seed && !raw.seedMayPass) {
    const sc = await compile(filesFor(seed));
    if (sc.ok) {
      const sr = await Promise.all(tests.map((t, i) => run(sc, t.stdin, how(i))));
      const passes = tests.every((t, i) => sr[i].exitCode === 0 && !sr[i].timedOut && normalizeOutput(sr[i].stdout) === t.expect && wroteAsWanted(t, sr[i]) && windowAsWanted(t, sr[i]));
      const styleOk = style !== "indent" || indentProblems(seed).length === 0;
      if (passes && styleOk && checkRules(seed, require, forbid).length === 0) errors.push(`${where}: ${startName ?? "the starter code"} already passes`);
    }
  }
  // A fill-in with all its blanks empty must not pass either.
  if (kind === "fill") {
    const empty = templateEmpty(raw.fill);
    const ec = await compile(filesFor(empty));
    if (ec.ok) {
      const er = await Promise.all(tests.map((t, i) => run(ec, t.stdin, how(i))));
      if (tests.every((t, i) => er[i].exitCode === 0 && normalizeOutput(er[i].stdout) === t.expect && wroteAsWanted(t, er[i]) && windowAsWanted(t, er[i])) && checkRules(empty, require, forbid).length === 0) errors.push(`${where}: the program passes with every blank left empty`);
    }
  }
  return { kind, seed, solution, hints, tests, require, forbid, ...(style ? { style } : {}) };
}

/**
 * The files a test wants written, with their text as the solution's run left them (normalized like
 * output), or null. The solution must write each one; with a map, each must hold the text given.
 * `written` is every file in the run's folder, `given` the files the test put there.
 */
function solutionWrites(n, asked, written, given) {
  const missing = asked.names.filter((f) => written[f] == null);
  const there = Object.keys(written);
  if (missing.length) errors.push(`${n}: the solution doesn't write ${missing.join(", ")} (after its run, its folder holds ${there.length ? there.join(", ") : "no files"})`);
  // writes compares text, as output is: a file that isn't text (an image) can't be checked.
  const binary = asked.names.filter((f) => written[f] != null && typeof written[f] !== "string");
  if (binary.length) {
    errors.push(`${n}: writes names ${binary.join(", ")}, which ${binary.length > 1 ? "aren't" : "isn't"} text after the solution's run; writes checks text files only`);
    return null;
  }
  for (const f of asked.names) if (given?.[f] != null && given[f] === written[f]) errors.push(`${n}: writes names ${f}, but the solution leaves it as the test gives it`);
  if (asked.want) for (const r of compareWrites(asked.want, written)) if (r.got !== null && !r.pass) errors.push(`${n}: ${r.name} should hold\n${r.expected}\nbut the solution writes\n${r.got}`);
  const found = asked.names.filter((f) => written[f] != null);
  return found.length ? Object.fromEntries(found.map((f) => [f, normalizeOutput(written[f])])) : null;
}

/**
 * A task shows the expected output in its last plain ``` block. It must be what the first visible
 * test really prints (the task card shows that test's output too, and drops the task's copy only
 * when the two are the same). In a challenge with a window, that's the first visible test with
 * `events`; else, in a challenge that checks written files, the first visible test with `writes`,
 * as the task card shows it.
 */
/**
 * Tests that run the learner's JUnit tests (`junit: GardenTest`), on the program as written or with
 * some files swapped for other versions (`replace: { Garden.java: ... }`, for example a version with
 * a bug). `outcome: pass` (the default) wants every test to pass; `outcome: fail` wants at least one
 * test to fail, so the tests catch the bug.
 */
async function buildJUnitTests(where, testsRaw, { kind, seed, solution, require, forbid, style, seedMayPass }) {
  if (kind !== "code") return errors.push(`${where}: tests with junit need seed and solution, not fill`), null;
  const names = splitFiles(solution).map((f) => f.path);
  const specs = [];
  testsRaw.forEach((t, i) => {
    const n = `${where} test ${i + 1}`;
    if (t.junit == null || t.stdin != null || t.call != null || t.files != null || t.writes != null || t.expect != null || t.events != null || t.args != null) return errors.push(`${n}: in a challenge with junit tests, every test has junit (and no stdin, args, call, files, writes, events or expect)`);
    // A test class in a package is named with it (garden.GardenTest), as JUnit's runner loads it.
    if (typeof t.junit !== "string" || !names.map(classOfPath).includes(t.junit)) return errors.push(`${n}: junit must name a test class of the program (one of ${names.map(classOfPath).join(", ")})`);
    const outcome = t.outcome ?? "pass";
    if (!["pass", "fail"].includes(outcome)) return errors.push(`${n}: outcome is "pass" (every test passes) or "fail" (at least one fails)`);
    if (typeof t.name !== "string" || !t.name.trim()) errors.push(`${n}: a junit test needs a name that says which version of the program it tests`);
    let replace = null;
    if (t.replace != null) {
      if (typeof t.replace !== "object" || Array.isArray(t.replace) || Object.keys(t.replace).some((f) => !names.includes(f))) return errors.push(`${n}: replace maps files of the program (${names.join(", ")}) to other versions of them`);
      replace = Object.fromEntries(Object.entries(t.replace).map(([f, text]) => [f, ensureNl(String(text ?? ""))]));
    }
    specs.push({ i, junit: t.junit, outcome, replace, name: String(t.name ?? `Test ${i + 1}`), hidden: !!t.hidden });
  });
  if (specs.length !== testsRaw.length) return null;
  if (specs.every((t) => t.hidden)) errors.push(`${where}: at least one test must be visible`);
  const filesOf = (text, replace) => [...splitFiles(text).map((f) => ({ path: f.path, text: replace?.[f.path] ?? f.text })), { path: TEST_RUNNER_FILE, text: TEST_RUNNER_SOURCE }];
  // Runs one test on a version of the program: whether it gets the outcome it wants, and the report.
  const runTest = async (text, t) => {
    const files = filesOf(text, t.replace);
    const c = await compile(files);
    if (!c.ok) return { ok: false, compiled: false, output: c.output, files };
    const r = await run(c, "", { mainClass: TEST_RUNNER_CLASS, args: [t.junit] });
    const report = parseTestReport(r.stdout);
    const ok = !r.timedOut && r.exitCode === 0 && report.complete && report.run > 0 && (t.outcome === "pass" ? report.passed === report.run : report.passed < report.run);
    return { ok, compiled: true, r, report, files };
  };
  const results = await Promise.all(specs.map((t) => runTest(solution, t)));
  specs.forEach((t, k) => {
    const n = `${where} test ${t.i + 1} (${t.name})`;
    const res = results[k];
    if (!res.compiled) errors.push(`${n}: the solution doesn't compile:\n${res.output}`);
    else if (res.r.stderr && !res.ok) errors.push(`${n}: the tests didn't run to the end:\n${res.r.stderr}`);
    else if (!res.ok) errors.push(`${n}: the solution's tests should ${t.outcome === "pass" ? "all pass" : "catch this version (at least one test fails)"}, but they print\n${res.r.stdout}`);
    else checks.push({ where: n, kind: "run", files: res.files, mainClass: TEST_RUNNER_CLASS, tests: [{ stdin: "", args: [t.junit], stdout: res.r.stdout, exitCode: res.r.exitCode }] });
  });
  // Starter code must not already pass, or the challenge would be free.
  if (seed && !seedMayPass) {
    const sr = await Promise.all(specs.map((t) => runTest(seed, t)));
    const styleOk = style !== "indent" || indentProblems(seed).length === 0;
    if (sr.every((x) => x.ok) && styleOk && checkRules(seed, require, forbid).length === 0) errors.push(`${where}: the starter code already passes`);
  }
  return specs.map((t) => ({ name: t.name, stdin: "", junit: t.junit, outcome: t.outcome, ...(t.replace ? { replace: t.replace } : {}), expect: "", hidden: t.hidden }));
}

function checkTaskOutput(where, task, ex) {
  if (!ex || ex.kind === "predict" || typeof task !== "string") return;
  // Fences are read in order (an info string such as "java" opens a block too), then the plain ones kept.
  const blocks = [...task.matchAll(/^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/gm)].filter((b) => !b[1].trim());
  // The test the task card shows: the first visible one with events (a window), or else that checks written files, or else prints something.
  const shown = ex.tests.find((t) => !t.hidden && t.events) ?? ex.tests.find((t) => !t.hidden && t.writes) ?? ex.tests.find((t) => !t.hidden && t.expect);
  if (!blocks.length || !shown?.expect) return;
  const block = blocks[blocks.length - 1][2];
  const norm = (x) => normalizeOutput(x).trim();
  if (norm(block) !== norm(shown.expect)) errors.push(`${where}: the task shows the output\n${block}but the test the task card shows (${shown.events ? "the first visible one with events" : shown.writes ? "the first visible one with writes" : "the first visible one"}) prints\n${shown.expect}`);
}

function templateEmpty(template) {
  const { parts } = parseTemplate(template);
  return parts.join("");
}

// ---------------------------------------------------------------- modules
const course = readYaml(path.join(ROOT, "content", "course.yaml"));
if (!course?.modules) {
  console.error("content/course.yaml is missing or has no modules");
  process.exit(1);
}
const planned = new Map(course.modules.map((m, i) => [m.id, { ...m, number: i + 1 }]));
// An extra module (course: extra) is Java Arena's own, not part of the MOOC: it has no MOOC part or
// sections (the site would show them as a MOOC section line), and the extras come after the course.
{
  let extraSeen = null;
  for (const m of planned.values()) {
    if (!["I", "II", "extra"].includes(m.course)) errors.push(`content/course.yaml module ${m.id}: course must be I, II or extra`);
    if (m.course === "extra") {
      if (m.part != null || m.mooc != null) errors.push(`content/course.yaml module ${m.id}: an extra module is not part of the MOOC, so it has no part or mooc sections`);
      extraSeen ??= m.id;
    } else if (extraSeen) errors.push(`content/course.yaml module ${m.id}: the extra modules come after the course (${extraSeen} is an extra before it)`);
  }
}

async function buildStep(file, m, s, i, slugs, ids) {
  const where = `${file} step ${i + 1} (${s?.title ?? "untitled"})`;
  checkKeys(where, s, "step");
  if (typeof s?.title !== "string" || !s.title) errors.push(`${where}: title must be a non-empty string (quote it)`);
  // Saved progress is keyed by step id, so ids are explicit: a position-based id would shift when a step is inserted.
  if (!s?.id || !KEBAB.test(s.id)) errors.push(`${where}: needs an id in kebab-case (progress is saved by id)`);
  if (ids.has(s.id)) errors.push(`${where}: duplicate step id ${s.id}`);
  ids.add(s.id);
  const slug = s.slug ?? slugify(s.title ?? "");
  if (!KEBAB.test(slug)) errors.push(`${where}: bad slug ${slug}`);
  if (slugs.has(slug)) errors.push(`${where}: duplicate slug ${slug} in module ${m.id}`);
  slugs.add(slug);
  // The "**Your turn:**" paragraph and everything after it is the task, shown in its own card.
  for (const k of ["text", "title", "slug", "id"]) if (s?.[k] != null && typeof s[k] !== "string") errors.push(`${where}: ${k} must be text (quote it)`);
  const full = typeof s.text === "string" ? s.text : "";
  const at = full.indexOf("**Your turn:**");
  if (at < 0) errors.push(`${where}: the text needs a "**Your turn:**" paragraph (the task)`);
  const text = await checkExamples(where, at < 0 ? full : full.slice(0, at).trimEnd() + "\n");
  const rest = full.slice(at + "**Your turn:**".length).trim();
  const task = at < 0 ? "" : await checkExamples(`${where} task`, rest.charAt(0).toUpperCase() + rest.slice(1) + "\n");
  const more = s.more ?? [];
  if (more.length + 1 !== CHALLENGES_PER_STEP) errors.push(`${where}: has ${more.length + 1} challenges; every step has ${CHALLENGES_PER_STEP} (the step's own plus ${CHALLENGES_PER_STEP - 1} under "more")`);
  const ex = await buildExercise(`${where} challenge 1`, s);
  checkTaskOutput(`${where} challenge 1`, task, ex);
  const extra = await Promise.all(
    more.map(async (c, k) => {
      const w = `${where} challenge ${k + 2}`;
      checkKeys(w, c, "challenge");
      if (typeof c?.task !== "string" || !c.task) errors.push(`${w}: needs a task (as text)`);
      const cx = await buildExercise(w, c);
      checkTaskOutput(w, c.task, cx);
      return cx && { task: await checkExamples(w, String(c.task ?? "").trim() + "\n"), ...cx };
    }),
  );
  if (!ex) return null;
  return { id: s.id, slug, title: s.title, text, task, ...ex, more: extra.filter(Boolean) };
}

async function buildModules() {
  const dir = path.join(ROOT, "content", "modules");
  const files = (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort() : []).filter((f) => !moduleFileArg || f === moduleFileArg);
  if (moduleFileArg && !files.length) errors.push(`--module-file: no content/modules/${moduleFileArg}`);
  const ids = new Set();
  const out = [];
  for (const name of files) {
    const file = `content/modules/${name}`;
    const data = readYaml(path.join(dir, name));
    if (!data) continue;
    checkKeys(file, data, "module");
    const plan = planned.get(data.id);
    if (!plan) {
      errors.push(`${file}: module ${data.id} is not in content/course.yaml`);
      continue;
    }
    if (!name.startsWith(String(plan.number).padStart(2, "0") + "-")) errors.push(`${file}: the file name should start with ${String(plan.number).padStart(2, "0")}- (its place in the course)`);
    if (typeof data.summary !== "string" || !data.summary) errors.push(`${file}: needs a summary (as text)`);
    if (!Array.isArray(data.steps) || data.steps.length === 0) {
      errors.push(`${file}: needs steps`);
      continue;
    }
    if (data.steps.length !== plan.steps) warnings.push(`${file}: ${data.steps.length} steps, the plan says ${plan.steps}`);
    const slugs = new Set();
    const steps = [];
    // One step at a time keeps the compile batches large and the error list in order.
    const built = await Promise.all(data.steps.map((s, i) => buildStep(file, plan, s, i, slugs, ids)));
    for (const s of built) if (s) steps.push(s);
    // The start of the course grows the typing slowly (a step that failed above is left out of the count).
    if (steps.length === data.steps.length) errors.push(...rampProblems(file, { number: plan.number, part: plan.part ?? null }, steps));
    out.push({ id: plan.id, number: plan.number, title: plan.title, course: plan.course, part: plan.part ?? null, mooc: plan.mooc ?? [], summary: String(data.summary ?? ""), steps });
  }
  return out;
}

// ---------------------------------------------------------------- drills
/**
 * Deathmatch drills: content/drills/<module id>.yaml, and interview-*.yaml (topic: interview).
 * `pre` holds methods, `body` the statements run in main; the learner sees only those two, and the
 * build runs the whole program on the JDK:
 *   predict   the answer is what the program really prints
 *   fill      one [[blank]]; the program with the answer must run, and its output is shown
 *   bug       one line marked // BUG and a `fix`; the fixed program must run and behave differently
 *   compiles  the answer (yes or no) is what javac says
 *   choice    2 to 4 choices; code shown must compile (unless `compiles: false`), and with
 *             `verify: output` the right choice must be exactly what it prints
 *   boss      a real coding challenge, checked like a lesson challenge
 * A drill unlocks when the learner finishes the step `after` names (a slug or id in its module),
 * or the module's last step when it names none. Interview drills are always open.
 */
const DRILL_TYPES = ["predict", "fill", "bug", "compiles", "choice", "boss"];
const indentBy = (s, n) => s.split("\n").map((l) => (l ? " ".repeat(n) + l : l)).join("\n");

/**
 * A drill that uses JavaFX runs its statements inside start, as its prompt says: real JavaFX started with JavaFX on
 * the class path (as fx-check runs it) or from a main class that isn't the Application makes controls only after
 * launch has started the toolkit, so statements in a plain main would only work on Java Arena's practice version.
 * start ends with Platform.exit(), because real JavaFX keeps running while no window was shown.
 */
const drillUsesJavaFX = (pre, body, classes) => usesJavaFX([{ text: `${pre}\n${body}\n${classes}` }]);

/** A drill's complete program: `classes` (classes of its own) go after Main in the same file. */
function drillProgram(pre, body, classes = "") {
  const parts = [];
  if (pre) parts.push(indentBy(pre, 4));
  const fx = drillUsesJavaFX(pre, body, classes);
  if (fx) {
    parts.push("    public static void main(String[] args) {\n        launch(args);\n    }");
    parts.push(`    @Override\n    public void start(javafx.stage.Stage stage) {\n${body ? indentBy(body, 8) + "\n" : ""}        javafx.application.Platform.exit();\n    }`);
  } else parts.push(`    public static void main(String[] args) {\n${body ? indentBy(body, 8) + "\n" : ""}    }`);
  return `${importsFor(`${pre}\n${body}\n${classes}`)}public class Main${fx ? " extends javafx.application.Application" : ""} {\n${parts.join("\n\n")}\n}\n${classes ? `\n${classes}\n` : ""}`;
}

/** What a drill shows: its classes, then Main's methods, then the statements run in main (in start with JavaFX). */
function drillDisplay(pre, body, classes = "") {
  const top = [classes, pre].filter(Boolean).join("\n\n");
  if (top && body) return `${top}\n\n// inside ${drillUsesJavaFX(pre, body, classes) ? "start" : "main"}:\n${body}`;
  return top || body;
}

/** The first error javac printed, without the file and line (they're of the whole program). */
const firstError = (output) => /error: (.*)/.exec(output ?? "")?.[1] ?? "";

async function runDrill(where, program, stdin) {
  for (const m of indentProblems(program)) errors.push(`${where}: indentation: ${m}`);
  const c = await compile(mainFile(program));
  if (!c.ok) {
    errors.push(`${where}: does not compile:\n${c.output}`);
    return null;
  }
  if (c.output) errors.push(`${where}: javac printed warnings:\n${c.output}`);
  const r = await run(c, stdin);
  if (r.timedOut || r.exitCode !== 0 || r.stderr) {
    errors.push(`${where}: the program fails (exit ${r.exitCode}):\n${r.stderr}`);
    return null;
  }
  checks.push({ where, kind: "run", files: mainFile(program), tests: [{ stdin, stdout: r.stdout, exitCode: 0 }] });
  return normalizeOutput(r.stdout);
}

/** True when Markdown text has something that looks like an HTML tag or comment outside code. */
const htmlLike = (text) => /<[a-zA-Z!\/?]/.test(text.replace(/```[\s\S]*?```/g, "").replace(/(`+)[\s\S]*?\1/g, ""));

async function buildDrill(where, id, topic, d, moduleSteps) {
  checkKeys(where, d, "drill");
  if (!DRILL_TYPES.includes(d?.type)) {
    errors.push(`${where}: type must be one of ${DRILL_TYPES.join(", ")}`);
    return null;
  }
  // Which step unlocks it: named by slug or id, or the module's last step.
  let after;
  if (moduleSteps) {
    const step = d.after == null ? moduleSteps[moduleSteps.length - 1] : moduleSteps.find((s) => s.slug === d.after || s.id === d.after);
    if (!step) errors.push(`${where}: after: no step ${d.after} in module ${topic}`);
    after = step?.id;
  } else if (d.after != null) errors.push(`${where}: interview drills are always open, so they can't have after`);
  if (d.why != null && typeof d.why !== "string") errors.push(`${where}: why must be text (quote it)`);
  if (!d.why && d.type !== "compiles" && d.type !== "boss") errors.push(`${where}: needs an explanation (why)`);
  // Drill text is Markdown, where <tag> or <!-- --> outside backticks would be read as HTML and vanish.
  for (const [key, text] of [["prompt", d.prompt], ["why", d.why], ...(d.choices ?? []).map((c, i) => [`choice ${i + 1}`, c])]) {
    if (typeof text === "string" && htmlLike(text)) errors.push(`${where}: ${key} has text that Markdown reads as HTML; put it in backticks: ${text}`);
    noClassDiagram(`${where} ${key}`, text);
    noAssetBlock(`${where} ${key}`, text);
  }
  const base = { id, topic, type: d.type, why: d.why ?? "", ...(after ? { after } : {}) };
  const pre = d.pre ? String(d.pre).replace(/\s*$/, "") : "";
  const body = d.body ? String(d.body).replace(/\s*$/, "") : "";
  // Classes of the drill's own, such as `class Counter { ... }`: not public, since they share Main.java.
  const classes = d.classes ? String(d.classes).replace(/\s*$/, "") : "";
  if (/^\s*public\s+(?:final\s+|abstract\s+)?class\b/m.test(classes)) errors.push(`${where}: classes share Main.java with Main, so they can't be public (write class Counter, not public class Counter)`);
  const stdin = d.stdin == null || d.stdin === "" ? "" : ensureNl(String(d.stdin));
  const display = drillDisplay(pre, body, classes);
  switch (d.type) {
    case "predict": {
      const answer = await runDrill(where, drillProgram(pre, body, classes), stdin);
      if (answer == null) return null;
      if (!answer) errors.push(`${where}: prints nothing`);
      if (answer.split("\n").length > 4) errors.push(`${where}: prints ${answer.split("\n").length} lines; keep predict drills to 4`);
      if (d.answer != null && normalizeOutput(String(d.answer)) !== answer) errors.push(`${where}: the answer says\n${d.answer}\nbut the program prints\n${answer}`);
      return { ...base, prompt: d.prompt ?? "What does this print?", display, answer, ...(stdin ? { stdin } : {}) };
    }
    case "fill": {
      const { blanks } = parseTemplate(display);
      if (blanks.length !== 1 || !blanks[0].answer.trim()) {
        errors.push(`${where}: a fill drill needs exactly one [[blank]] with an answer`);
        return null;
      }
      const output = await runDrill(where, drillProgram(templateSolution(pre), templateSolution(body), templateSolution(classes)), stdin);
      if (output == null) return null;
      if (!output) errors.push(`${where}: the program prints nothing, so there's no output to aim for`);
      if (d.expect != null && normalizeOutput(String(d.expect)) !== output) errors.push(`${where}: expect says\n${d.expect}\nbut the program prints\n${output}`);
      return { ...base, prompt: d.prompt ?? "Fill the blank so the program prints the output shown.", display, answer: blanks[0].answer, accept: blanks[0].accept, output, ...(stdin ? { stdin } : {}) };
    }
    case "bug": {
      const lines = display.split("\n");
      const at = lines.findIndex((l) => /\/\/\s*BUG\s*$/.test(l));
      if (at < 0 || typeof d.fix !== "string" || !d.fix.trim()) {
        errors.push(`${where}: mark the buggy line with // BUG and give its fix`);
        return null;
      }
      if (lines.filter((l) => /\/\/\s*BUG\s*$/.test(l)).length > 1) errors.push(`${where}: only one line can be marked // BUG`);
      if (/^\s*[{}]\s*;?\s*\/\/\s*BUG\s*$/.test(lines[at])) errors.push(`${where}: the bug line can't be a lone brace`);
      const clean = (x) => x.split("\n").map((l) => l.replace(/\s*\/\/\s*BUG\s*$/, "")).join("\n");
      const fixed = (x) => x.split("\n").map((l) => (/\/\/\s*BUG\s*$/.test(l) ? l.match(/^\s*/)[0] + d.fix.trim() : l)).join("\n");
      const output = await runDrill(`${where} (fixed)`, drillProgram(fixed(pre), fixed(body), fixed(classes)), stdin);
      if (output == null) return null;
      const bc = await compile(mainFile(drillProgram(clean(pre), clean(body), clean(classes))));
      if (bc.ok) {
        const br = await run(bc, stdin);
        if (!br.timedOut && br.exitCode === 0 && !br.stderr && normalizeOutput(br.stdout) === output) errors.push(`${where}: the buggy and the fixed program behave the same`);
      }
      return { ...base, prompt: d.prompt ?? "One line has a bug. Which one?", display: clean(display), answer: String(at + 1), fix: d.fix.trim(), output, ...(stdin ? { stdin } : {}) };
    }
    case "compiles": {
      const program = drillProgram(pre, body, classes);
      const c = await compile(mainFile(program));
      const answer = c.ok ? "yes" : "no";
      if (d.answer != null && String(d.answer) !== answer) errors.push(`${where}: the answer says ${d.answer}, but javac says ${answer}:\n${c.output}`);
      checks.push(c.ok ? { where, kind: "compiles", files: mainFile(program) } : { where, kind: "error", files: mainFile(program), javac: c.output });
      const why = d.why || (c.ok ? "" : `javac says: \`${firstError(c.output)}\``);
      if (!why) errors.push(`${where}: needs an explanation (why)`);
      return { ...base, why, prompt: d.prompt ?? "Does this compile?", display, answer };
    }
    case "choice": {
      const choices = (d.choices ?? []).map(String);
      const answer = Number(d.answer);
      if (choices.length < 2 || choices.length > 4) return void errors.push(`${where}: a choice drill needs 2 to 4 choices`);
      if (new Set(choices).size !== choices.length) errors.push(`${where}: two choices are the same`);
      if (!(answer >= 1 && answer <= choices.length)) return void errors.push(`${where}: answer must be the number of the right choice (1 to ${choices.length})`);
      if (typeof d.prompt !== "string" || !d.prompt) errors.push(`${where}: a choice drill needs a prompt`);
      if (display) {
        const program = drillProgram(pre, body, classes);
        const c = await compile(mainFile(program));
        if (d.compiles === false) {
          if (c.ok) errors.push(`${where}: marked compiles: false, but it compiles`);
          else checks.push({ where, kind: "error", files: mainFile(program), javac: c.output });
        } else if (!c.ok) return void errors.push(`${where}: the code doesn't compile:\n${c.output}`);
        else if (d.verify === "output") {
          const out = await runDrill(where, program, stdin);
          if (out != null) {
            // A choice may be in backticks (as code), which aren't part of the output.
            const shown = (ch) => normalizeOutput(ch.replace(/^`([^`]*)`$/, "$1"));
            if (shown(choices[answer - 1]) !== out) errors.push(`${where}: the right choice is "${choices[answer - 1]}", but the program prints "${out}"`);
            choices.forEach((ch, i) => i !== answer - 1 && shown(ch) === out && errors.push(`${where}: choice ${i + 1} is also what it prints`));
          }
        } else checks.push({ where, kind: "compiles", files: mainFile(program) });
      } else if (d.verify) errors.push(`${where}: verify needs code to run`);
      return { ...base, prompt: d.prompt ?? "", display, answer: String(answer), choices };
    }
    case "boss": {
      if (typeof d.prompt !== "string" || !d.prompt) errors.push(`${where}: a boss drill needs a prompt (the task)`);
      const ex = await buildExercise(where, d);
      if (!ex) return null;
      checkTaskOutput(where, d.prompt, ex);
      return { ...base, prompt: d.prompt ?? "", display: "", answer: "", exercise: ex };
    }
  }
  return null;
}

async function buildDrills(modules) {
  const dir = path.join(ROOT, "content", "drills");
  const files = (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort() : []).filter((f) => (!drillFileArg || f === drillFileArg) && (!moduleFileArg || modules.some((m) => f === `${m.id}.yaml`)));
  const byId = new Map(modules.map((m) => [m.id, m]));
  const seen = new Set();
  const out = [];
  await Promise.all(
    files.map(async (name) => {
      const file = `content/drills/${name}`;
      const data = readYaml(path.join(dir, name));
      if (!data) return;
      checkKeys(file, data, "drillFile");
      const topic = data.topic;
      const interview = topic === "interview";
      if (!interview && !byId.has(topic)) return void errors.push(`${file}: topic ${topic} is not a written module (or "interview")`);
      if (!interview && name !== `${topic}.yaml`) errors.push(`${file}: the file should be named ${topic}.yaml`);
      if (!Array.isArray(data.drills) || !data.drills.length) return void errors.push(`${file}: needs drills`);
      const stem = name.replace(/\.ya?ml$/, "");
      const built = await Promise.all(
        data.drills.map((d, i) => {
          const id = d?.id ?? `${stem}-${i + 1}`;
          if (seen.has(id)) errors.push(`${file}: duplicate drill id ${id}`);
          seen.add(id);
          return buildDrill(`${file} drill ${i + 1} (${d?.type})`, id, topic, d, interview ? null : byId.get(topic).steps);
        }),
      );
      out.push({ file: name, drills: built.filter(Boolean) });
    }),
  );
  out.sort((a, b) => a.file.localeCompare(b.file));
  return out.flatMap((f) => f.drills);
}

/** content/placement.yaml: one drill per question, each naming the module it tests, in course order. */
async function buildPlacement(modules) {
  const file = path.join(ROOT, "content", "placement.yaml");
  if (!fs.existsSync(file)) return [];
  const data = readYaml(file);
  const order = modules.map((m) => m.id);
  let last = -1;
  const out = [];
  for (const [i, q] of (data?.questions ?? []).entries()) {
    const where = `content/placement.yaml question ${i + 1}`;
    const at = order.indexOf(q?.module);
    if (at < 0) {
      errors.push(`${where}: module ${q?.module} is not a written module`);
      continue;
    }
    if (at < last) errors.push(`${where}: the questions must follow the course order`);
    last = at;
    const { module, ...rest } = q;
    const d = await buildDrill(where, `placement-${i + 1}`, module, { ...rest, after: undefined }, modules[at].steps);
    if (d) out.push({ ...d, module });
  }
  return out;
}

// ---------------------------------------------------------------- projects
/**
 * Projects: content/projects/<id>.yaml, one program built over several milestones (see
 * content/README.md, "Projects"). Milestone 1 starts from the project's `seed`, and each later
 * milestone from the previous one's model solution (on the site, from the learner's own passing
 * code), with the files the milestone adds (`files`). Each milestone is checked like a lesson
 * challenge on that starting code, and its model solution must also pass every visible test of the
 * earlier milestones, except those it or a milestone before it names in `replaces` (behavior that
 * is meant to change). Every test of a project has a name of its own, which `replaces` uses.
 */
async function buildProjects() {
  const files = (fs.existsSync(PROJECTS_DIR) ? fs.readdirSync(PROJECTS_DIR).filter((f) => /\.ya?ml$/.test(f)).sort() : []).filter((f) => !projectFileArg || f === projectFileArg);
  if (projectFileArg && !files.length) errors.push(`--project-file: no content/projects/${projectFileArg}`);
  // A module named "projects" would share public/lessons/projects with the project files.
  if (planned.has(PROJECT_LESSONS)) errors.push(`content/course.yaml: a module can't have the id ${PROJECT_LESSONS} (public/lessons/${PROJECT_LESSONS}/ holds the projects)`);
  const built = (await Promise.all(files.map(buildProject))).filter(Boolean);
  // In course order: by the module each comes after, then by title.
  return built.sort((a, b) => (planned.get(a.after)?.number ?? 0) - (planned.get(b.after)?.number ?? 0) || a.title.localeCompare(b.title));
}

/** A project's file: the project, checked, or null. */
async function buildProject(name) {
  const file = `content/projects/${name}`;
  const data = readYaml(path.join(PROJECTS_DIR, name));
  if (!data) return null;
  checkKeys(file, data, "project");
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const id = name.replace(/\.ya?ml$/, "");
  if (!KEBAB.test(id)) errors.push(`${file}: the file's name is the project's id, in kebab-case (like text-adventure.yaml)`);
  if (data.id !== id) errors.push(`${file}: id must be ${id}, the file's name (progress is saved by it)`);
  for (const k of ["title", "summary", "intro"]) if (typeof data[k] !== "string" || !data[k].trim()) errors.push(`${file}: needs ${k === "title" ? "a title" : k === "summary" ? "a summary (one or two sentences for the list of projects)" : "an intro (Markdown: what the program will do)"} (as text)`);
  const after = planned.get(data.after);
  if (!after) errors.push(`${file}: after must be the id of a module in content/course.yaml: the last module whose topics the project needs (it's shown as "after module 20")`);
  const intro = await checkExamples(`${file} intro`, String(data.intro ?? "").trim() + "\n");
  if (data.seed == null) errors.push(`${file}: needs a seed: the code milestone 1 starts from`);
  const seed = codeOf(`${file} seed`, data.seed);
  for (const m of indentProblems(seed)) errors.push(`${file} seed: indentation: ${m}`);
  if (!Array.isArray(data.milestones) || data.milestones.length < 2) {
    errors.push(`${file}: needs milestones, a list of at least 2`);
    return null;
  }
  const ids = new Set();
  // Every test's name in the project, and the milestone it belongs to.
  const testNames = new Map();
  // The earlier milestones' visible tests still in force: { k, test } (a built test).
  let inForce = [];
  // The code the next milestone starts from, before the files it adds.
  let program = seed;
  const milestones = [];
  for (const [k, raw] of data.milestones.entries()) {
    const where = `${file} milestone ${k + 1} (${raw?.title ?? "untitled"})`;
    checkKeys(where, raw, "milestone");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    // Progress is saved by the milestone's id, so it's explicit: a number would shift when one is inserted.
    if (typeof raw.id !== "string" || !KEBAB.test(raw.id)) errors.push(`${where}: needs an id in kebab-case (progress is saved by it)`);
    else if (ids.has(raw.id)) errors.push(`${where}: duplicate milestone id ${raw.id}`);
    ids.add(raw.id);
    if (typeof raw.title !== "string" || !raw.title.trim()) errors.push(`${where}: needs a title (as text)`);
    if (typeof raw.task !== "string" || !raw.task.trim()) errors.push(`${where}: needs a task (Markdown, as text)`);
    // Files the milestone adds to the program, with the text they start with.
    const added = [];
    const have = splitFiles(program).map((f) => f.path);
    if (raw.files != null) {
      if (typeof raw.files !== "object" || Array.isArray(raw.files)) errors.push(`${where}: files maps the names of files this milestone adds to the program (like Item.java) to the text they start with`);
      else
        for (const [p, text] of Object.entries(raw.files)) {
          const problem = pathProblem(p);
          if (problem) errors.push(`${where}: files: "${p}" ${problem}`);
          else if (have.includes(p)) errors.push(`${where}: files: the program already has ${p} (from ${k ? "the earlier milestones" : "the seed"}); files only adds new ones`);
          else added.push({ path: p, text: ensureNl(String(text ?? "")) });
        }
      for (const f of added) for (const m of indentMessages(f.text)) errors.push(`${where}: files: ${f.path}: indentation: ${m}`);
    }
    const start = added.length ? joinFiles([...splitFiles(program), ...added]) : program;
    // Every test is named: replaces names them, and the results show them.
    const tests = Array.isArray(raw.tests) ? raw.tests : [];
    if (!tests.length) errors.push(`${where}: needs tests, each with a name`);
    let ok = true;
    tests.forEach((t, i) => {
      const n = `${where} test ${i + 1}`;
      if (t?.junit != null) {
        ok = false;
        errors.push(`${n}: a project's tests run the program (stdin, args, call, files, writes); junit tests aren't used in projects`);
      }
      if (typeof t?.name !== "string" || !t.name.trim()) errors.push(`${n}: every test of a project needs a name of its own (replaces in a later milestone names it)`);
      else if (testNames.has(t.name)) errors.push(`${n}: the test name "${t.name}" is used already (in milestone ${testNames.get(t.name) + 1}); each test of a project has a name of its own`);
      else testNames.set(t.name, k);
    });
    if (!ok || !tests.length) return null;
    const from = k === 0 ? "the project's seed" : "the previous milestone's model solution";
    const ex = await buildExercise(where, { seed: start, solution: raw.solution, hints: raw.hints, tests, require: raw.require, forbid: raw.forbid, style: raw.style }, { startName: added.length ? `${from} with this milestone's files` : from });
    // A later milestone starts from this one's model solution, so the project stops at the first that fails.
    if (!ex) return null;
    checkTaskOutput(where, raw.task, ex);
    const task = await checkExamples(`${where} task`, String(raw.task ?? "").trim() + "\n");
    // Expected outputs come from one run of the model solution, and later milestones build on it.
    const uses = nondeterministicUses(mainFile(ex.solution));
    if (uses.length) errors.push(`${where}: the model solution uses ${uses.join(", ")}, but a project's expected outputs come from one run of it on the JDK, so it must print the same on every run (give a Random a seed, new Random(42); use day numbers instead of today's date)`);
    // The earlier visible tests it changes on purpose.
    const replaces = [];
    if (raw.replaces != null) {
      if (!Array.isArray(raw.replaces) || raw.replaces.some((x) => typeof x !== "string")) errors.push(`${where}: replaces is a list of the names of earlier milestones' visible tests whose behavior this milestone changes`);
      else
        for (const name of raw.replaces) {
          if (inForce.some((e) => e.test.name === name)) replaces.push(name);
          else if (testNames.get(name) === k) errors.push(`${where}: replaces names "${name}", a test of this milestone; it names earlier milestones' tests`);
          else if (testNames.has(name) && testNames.get(name) < k) errors.push(`${where}: replaces names "${name}" (milestone ${testNames.get(name) + 1}), which is a hidden test or was replaced already; only visible tests still in force can be replaced`);
          else errors.push(`${where}: replaces names "${name}", which isn't a test of an earlier milestone`);
        }
    }
    await checkEarlierTests(where, ex.solution, inForce, replaces);
    inForce = [...inForce.filter((e) => !replaces.includes(e.test.name)), ...ex.tests.filter((t) => !t.hidden).map((test) => ({ k, test }))];
    program = ex.solution;
    milestones.push({ id: raw.id, title: raw.title, task, ...(added.length ? { files: Object.fromEntries(added.map((f) => [f.path, f.text])) } : {}), ...(replaces.length ? { replaces } : {}), ...ex });
  }
  return { id, title: String(data.title ?? ""), summary: String(data.summary ?? ""), after: String(data.after ?? ""), intro, milestones };
}

/**
 * Runs a model solution on earlier milestones' visible tests, each milestone's tests as that
 * milestone's check runs them (with its own check program for tests that call methods). A test still
 * in force that fails is an error; one this milestone replaces that still passes is a warning (it
 * may not need replacing). The runs go to the browser replay too.
 */
async function checkEarlierTests(where, solution, inForce, replaces) {
  const replaced = new Set(replaces);
  const byMilestone = new Map();
  for (const e of inForce) byMilestone.set(e.k, [...(byMilestone.get(e.k) ?? []), e.test]);
  for (const [k, tests] of byMilestone) {
    const res = await runTests(tests, solution);
    const w = `${where}, milestone ${k + 1}'s tests`;
    if (!res.compiled) {
      errors.push(`${w}: the model solution doesn't compile with milestone ${k + 1}'s check:\n${res.output}`);
      continue;
    }
    for (const x of res.results) {
      if (replaced.has(x.test.name)) {
        if (x.pass) warnings.push(`${where}: replaces "${x.test.name}" (milestone ${k + 1}), but its model solution still passes that test`);
      } else if (!x.pass) errors.push(`${where}: the model solution must still pass milestone ${k + 1}'s visible test "${x.test.name}" (or the milestone names it in replaces, when its behavior changes on purpose): ${x.why}`);
    }
    const kept = res.results.filter((x) => !replaced.has(x.test.name) && x.pass);
    if (kept.length) checks.push({ where: w, kind: "run", files: res.files, ...(res.check ? { mainClass: CHECK_CLASS } : {}), tests: kept.map((x) => ({ stdin: x.test.stdin, ...x.inputs, stdout: x.r.stdout, exitCode: 0, ...(x.r.written ? { written: x.r.written } : {}), ...(x.r.window != null ? { window: x.r.window } : {}) })) });
  }
}

/**
 * Runs built tests (as a challenge stores them) on a program on the JDK, as the browser's grader
 * would: { compiled, output, files, check, results: [{ test, pass, why, r, inputs }] }.
 */
async function runTests(tests, text) {
  const check = tests.some((t) => t.call != null);
  const files = check ? [...mainFile(text), { path: CHECK_FILE, text: checkSource(tests.map((t) => ({ call: t.call })), mainFile(text)).text }] : mainFile(text);
  const c = await compile(files);
  if (!c.ok) return { compiled: false, output: c.output, files, check, results: [] };
  const results = await Promise.all(
    tests.map(async (t, i) => {
      // What the replay gives the program: its arguments, and its files (with the events of a window).
      const inputs = { ...(check ? { args: [String(i)] } : t.args ? { args: t.args } : {}), ...(t.files ? { files: t.files } : {}), ...(t.events ? { events: t.events } : {}) };
      const r = await run(c, t.stdin, { ...(check ? { mainClass: CHECK_CLASS, args: [String(i)] } : t.args ? { args: t.args } : {}), ...(t.events ? { files: withEventsFile(t.files, t.events) } : t.files ? { files: t.files } : {}), ...(t.writes ? { writes: true } : {}) });
      const out = normalizeOutput(r.stdout);
      const why = r.timedOut ? "it times out" : r.exitCode !== 0 ? `it exits with ${r.exitCode}\n${r.stderr}` : out !== t.expect ? `the test expects\n${t.expect}\nbut it prints\n${out}` : t.writes && !compareWrites(t.writes, r.written).every((f) => f.pass) ? "the files it writes differ" : t.events && !checkWindow(t, r.window).pass ? "its window differs" : null;
      return { test: t, pass: !why, why, r, inputs };
    }),
  );
  return { compiled: true, files, check, results };
}

// A project check (--project-file) checks that project only; a module or drill check, no projects.
const modules = projectFileArg ? [] : await buildModules();
const drills = projectFileArg ? [] : await buildDrills(modules);
const placement = projectFileArg || moduleFileArg || (drillFileArg && drillFileArg !== "placement.yaml") ? [] : await buildPlacement(modules);
const projects = moduleFileArg || drillFileArg ? [] : await buildProjects();
// The topics reference (content/topics.yaml), checked against the lessons when the whole course is checked.
const topics = moduleFileArg || drillFileArg || projectFileArg ? [] : buildTopics(modules, drills);

/**
 * The topics reference (/topics/): content/topics.yaml, each entry checked against the steps it
 * links to (scripts/content/topics.mjs), sorted A to Z.
 */
function buildTopics(modules, drills) {
  const file = path.join(ROOT, "content", "topics.yaml");
  if (!fs.existsSync(file)) return [];
  const raw = readYaml(file);
  if (raw == null) return [];
  const steps = new Map(modules.flatMap((m) => m.steps.map((s) => [s.id, { step: s, module: m }])));
  const withDrills = new Set(drills.map((d) => d.topic));
  const drillTopics = new Map(modules.filter((m) => withDrills.has(m.id)).map((m) => [m.id, m.title]));
  const checked = checkTopics(raw, { steps, drillTopics });
  errors.push(...checked.errors);
  return checked.topics;
}

if (!dry) {
  fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify({ version: CACHE_VERSION, jdk: jdkVersion, entries: cache }));
}
fs.rmSync(TMP, { recursive: true, force: true });

for (const w of warnings) console.warn("warn:", w);
if (errors.length) {
  for (const e of errors) console.error("\nERROR:", e);
  console.error(`\n${errors.length} content error(s).`);
  process.exit(1);
}

/** A count with its word, singular for one: "1 project", "4 projects". */
const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

if (dry) {
  console.log(`check ok (nothing written): ${count(modules.length, "module")}${moduleFileArg ? ` (${moduleFileArg})` : ""}, ${count(drills.length, "drill")}${drillFileArg ? ` in ${drillFileArg}` : ""}, ${count(placement.length, "placement question")}, ${count(projects.length, "project")}${projectFileArg ? ` (${projectFileArg})` : ""} with ${count(projects.reduce((n, x) => n + x.milestones.length, 0), "milestone")}${topics.length ? `, ${count(topics.length, "topic")}` : ""}`);
  process.exit(0);
}

// The app loads a small index (every page needs it) and each step's lesson only when it's opened:
// public/lessons/<module>/<slug>-<hash>.json, where the hash of its content makes a saved copy
// never stale. The whole modules are for the pre-rendered pages and the tests.
const lessonJson = new Map(modules.flatMap((m) => m.steps.map((s) => [s.id, JSON.stringify(s)])));
const lessonHash = (s) => crypto.createHash("sha256").update(lessonJson.get(s.id)).digest("hex").slice(0, 10);
// A project's page fetches its whole file (the intro and every milestone): public/lessons/projects/<id>-<hash>.json.
const projectJson = new Map(projects.map((x) => [x.id, JSON.stringify(x)]));
const projectHash = (x) => crypto.createHash("sha256").update(projectJson.get(x.id)).digest("hex").slice(0, 10);
const live = new Set(modules.map((m) => m.id));
const plan = course.modules.map((m, i) => ({ id: m.id, number: i + 1, title: m.title, course: m.course, part: m.part ?? null, mooc: m.mooc ?? [], steps: m.steps, live: live.has(m.id) }));
const index = {
  jdk: jdkVersion,
  moocUrl: course.moocUrl,
  plan,
  modules: modules.map(({ steps, ...m }) => ({ ...m, drills: drills.filter((d) => d.topic === m.id).length, steps: steps.map((s) => ({ id: s.id, slug: s.slug, title: s.title, hash: lessonHash(s), challenges: 1 + s.more.length, drills: drills.filter((d) => d.after === s.id).length })) })),
  interviewDrills: drills.filter((d) => d.topic === "interview").length,
  placementQuestions: placement.length,
  // The projects, in course order: what the list of projects and their pages need before the file loads.
  projects: projects.map((x) => ({ id: x.id, title: x.title, summary: x.summary, after: x.after, hash: projectHash(x), milestones: x.milestones.map((m) => ({ id: m.id, title: m.title })) })),
  // The images of content/assets, which the Playground offers as sample files.
  assets: [...assets.values()].map((a) => a.file),
};
// The lesson files first and the index after them, so a running dev server never sees an index
// that names files not written yet; then the lesson files no longer named are removed.
const lessonFiles = new Set();
for (const m of modules) {
  fs.mkdirSync(path.join(LESSONS, m.id), { recursive: true });
  for (const s of m.steps) {
    const file = path.join(LESSONS, m.id, `${s.slug}-${lessonHash(s)}.json`);
    lessonFiles.add(file);
    fs.writeFileSync(file, lessonJson.get(s.id));
  }
}
fs.mkdirSync(path.join(LESSONS, PROJECT_LESSONS), { recursive: true });
for (const x of projects) {
  const file = path.join(LESSONS, PROJECT_LESSONS, `${x.id}-${projectHash(x)}.json`);
  lessonFiles.add(file);
  fs.writeFileSync(file, projectJson.get(x.id));
}
fs.rmSync(GENERATED, { recursive: true, force: true });
fs.mkdirSync(path.join(GENERATED, "modules"), { recursive: true });
fs.mkdirSync(path.join(GENERATED, "projects"), { recursive: true });
fs.writeFileSync(path.join(GENERATED, "course.json"), JSON.stringify(index));
// The topics reference, for /topics/ (its page's own chunk) and the pre-rendered page.
fs.writeFileSync(path.join(GENERATED, "topics.json"), JSON.stringify(topics));
for (const m of modules) fs.writeFileSync(path.join(GENERATED, "modules", `${m.id}.json`), JSON.stringify(m));
// The whole projects, for the pre-rendered pages and the tests.
for (const x of projects) fs.writeFileSync(path.join(GENERATED, "projects", `${x.id}.json`), projectJson.get(x.id));
for (const dir of fs.readdirSync(LESSONS)) {
  const full = path.join(LESSONS, dir);
  for (const f of fs.readdirSync(full)) if (!lessonFiles.has(path.join(full, f))) fs.rmSync(path.join(full, f));
  if (!fs.readdirSync(full).length) fs.rmdirSync(full);
}
// The images, served at the names their AssetFiles give (a hash of their bytes in each); names no longer used are removed.
fs.mkdirSync(IMAGES, { recursive: true });
const imageFiles = new Set();
for (const a of assets.values()) {
  const file = path.join(ROOT, "public", a.file.url);
  imageFiles.add(file);
  if (!fs.existsSync(file) || !fs.readFileSync(file).equals(a.bytes)) fs.writeFileSync(file, a.bytes);
}
for (const f of fs.readdirSync(IMAGES)) if (!imageFiles.has(path.join(IMAGES, f))) fs.rmSync(path.join(IMAGES, f), { recursive: true, force: true });
// Drills and placement questions load only on the practice pages.
fs.writeFileSync(path.join(GENERATED, "drills.json"), JSON.stringify({ drills, placement }));
fs.mkdirSync(path.dirname(CHECKS_JSON), { recursive: true });
fs.writeFileSync(CHECKS_JSON, JSON.stringify({ jdk: jdkVersion, checks }, null, 1));
const steps = modules.reduce((a, m) => a + m.steps.length, 0);
const challenges = modules.reduce((a, m) => a + m.steps.reduce((b, s) => b + 1 + s.more.length, 0), 0);
const runs = checks.reduce((a, c) => a + (c.tests?.length ?? 0), 0);
console.log(`content ok: ${count(modules.length, "module")}, ${count(steps, "step")}, ${count(challenges, "challenge")}, ${count(drills.length, "drill")}, ${count(placement.length, "placement question")}, ${count(projects.length, "project")} with ${count(projects.reduce((n, x) => n + x.milestones.length, 0), "milestone")}, ${count(topics.length, "topic")}; ${count(checks.length, "program")} and ${count(runs, "run")} checked on ${jdkVersion} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
