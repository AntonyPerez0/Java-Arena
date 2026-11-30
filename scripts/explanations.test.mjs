// Tests of the plain-English explanations of part 11 mistakes (src/engine/friendly.ts): exceptions,
// packages and files; of part 12: type parameters, lists and hash maps of your own, Random and
// two-dimensional arrays; of parts 13 and 14: JavaFX, with Java Arena's practice version of it (charts, images, and
// 14.3's game: shapes, keys, AnimationTimer, Point2D, collisions); of 14.4: databases and libraries; and of the extra modules 55 to 59: records, switch, sealed types, patterns, text blocks, var, recursion and linked structures. Each diagnostic is javac's own (the same on the JDK and in the browser, as the
// fidelity suite checks), rebuilt here from its code, place and message. The last tests are of module 1's mistakes
// in a program's frame (the class and the main method), which a program written from an empty editor can have. Run: npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { buildSync } from "esbuild";

// friendly.ts is TypeScript that imports other modules: bundle it into one module to import it here.
const bundle = buildSync({ entryPoints: [new URL("../src/engine/friendly.ts", import.meta.url).pathname], bundle: true, format: "esm", platform: "node", write: false, logLevel: "silent" });
const { explainCrash, explainDiagnostic, PRACTICE_JAVAFX, PRACTICE_JAVAFX_STATIC } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);

/** A program's files from { path: lines }. */
const program = (files) => Object.entries(files).map(([path, lines]) => ({ path, text: lines.join("\n") + "\n" }));

/** javac's diagnostic on a line of a file, with its caret where `at` starts on it, as javac prints it (the source line, then the caret). */
function diag(files, file, line, at, code, message) {
  const source = files.find((f) => f.path === file).text.split("\n")[line - 1];
  const column = source.indexOf(at) + 1;
  assert.ok(column > 0, `${at} isn't on line ${line}`);
  const [first, ...rest] = message.split("\n");
  const formatted = [`${file}:${line}: error: ${first}`, source, `${" ".repeat(column - 1)}^`, ...rest].join("\n");
  return { kind: "error", code, file, line, column, message, formatted };
}

const explain = (files, ...args) => explainDiagnostic(diag(files, ...args), files);
const has = (text, ...parts) => {
  for (const p of parts) assert.ok(text?.includes(p), `missing ${JSON.stringify(p)} in: ${text}`);
};

const UNREPORTED = "compiler.err.unreported.exception.need.to.catch.or.throw";

test("an unreported exception names what throws it, and both ways to handle it", () => {
  const files = program({
    "Main.java": ["import java.nio.file.Files;", "import java.nio.file.Path;", "", "public class Main {", "    public static void main(String[] args) {", '        System.out.println(Files.readAllLines(Path.of("scores.txt")));', "    }", "}"],
  });
  const note = explain(files, "Main.java", 6, "(Path", UNREPORTED, "unreported exception IOException; must be caught or declared to be thrown");
  has(note, "Files.readAllLines(...) can throw IOException", "try { ... } catch (IOException e) { ... }", "add throws IOException to the header of main: public static void main(String[] args) throws IOException");
});

test("a throw of a checked exception names its method, and a header that throws a kind of it keeps its other exceptions", () => {
  const files = program({
    "Main.java": ["public class Main {", "    public static void check(int value) throws IllegalStateException, java.io.FileNotFoundException {", "        if (value < 0) {", '            throw new java.io.IOException("negative");', "        }", "    }", "}"],
  });
  const note = explain(files, "Main.java", 4, "throw", UNREPORTED, "unreported exception IOException; must be caught or declared to be thrown");
  has(note, "check throws IOException here", "public static void check(int value) throws IllegalStateException, IOException", "each call of check must handle it");
});

test("an unreported exception in a lambda, in a constructor, and in a method that replaces an interface's", () => {
  const files = program({
    "Main.java": [
      "import java.io.PrintWriter;",
      "import java.nio.file.Files;",
      "import java.nio.file.Path;",
      "import java.util.List;",
      "",
      "public class Main {",
      "    public static void main(String[] args) throws Exception {",
      '        List.of("a.txt").forEach(name -> Files.writeString(Path.of(name), name));',
      "    }",
      "}",
      "",
      "interface Store {",
      "    void save(String text);",
      "}",
      "",
      "class Report implements Store {",
      "    private PrintWriter writer;",
      "",
      "    public Report(String file) {",
      "        this.writer = new PrintWriter(file);",
      "    }",
      "",
      "    public void save(String text) {",
      '        Files.writeString(Path.of("store.txt"), text);',
      "    }",
      "}",
    ],
  });
  has(explain(files, "Main.java", 8, "(Path", UNREPORTED, "unreported exception IOException; must be caught or declared to be thrown"), "inside a lambda (->)", "throws on main doesn't cover it");
  has(explain(files, "Main.java", 20, "new", UNREPORTED, "unreported exception FileNotFoundException; must be caught or declared to be thrown"), "new PrintWriter(...) can throw FileNotFoundException", "the constructor Report: public Report(String file) throws FileNotFoundException", "the code that creates a Report with new");
  has(explain(files, "Main.java", 24, "(Path", UNREPORTED, "unreported exception IOException; must be caught or declared to be thrown"), "save replaces the method save of Store", "So catch it here", "add throws IOException to save in Store as well");
});

test("catches: never thrown, in the wrong order, a multi-catch of related exceptions, and a try alone", () => {
  const files = program({
    "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        try {", '            System.out.println(Integer.valueOf(args[0]));', "        } catch (Exception e) {", '            System.out.println("error");', "        } catch (NumberFormatException e) {", '            System.out.println("not a number");', "        }", "    }", "}"],
  });
  has(explain(files, "Main.java", 7, "catch", "compiler.err.except.already.caught", "exception NumberFormatException has already been caught"), "The catch for Exception above already catches every NumberFormatException", "Put the catch for NumberFormatException before the one for Exception");
  has(explainDiagnostic({ kind: "error", code: "compiler.err.except.never.thrown.in.try", file: "Main.java", line: 5, column: 11, message: "exception IOException is never thrown in body of corresponding try statement", formatted: "" }), "Nothing in this try block can throw IOException", "such as opening, reading or writing a file");
  has(explainDiagnostic({ kind: "error", code: "compiler.err.multicatch.types.must.be.disjoint", file: "Main.java", line: 5, column: 11, message: "Alternatives in a multi-catch statement cannot be related by subclassing\n  Alternative FileNotFoundException is a subclass of alternative IOException", formatted: "" }), "Leave FileNotFoundException out: catch (IOException e)");
  has(explainDiagnostic({ kind: "error", code: "compiler.err.try.without.catch.finally.or.resource.decls", file: "Main.java", line: 3, column: 9, message: "'try' without 'catch', 'finally' or resource declarations", formatted: "" }), "A try block needs a catch or a finally after it");
});

test("throw with text, throw without new, and a line after throw", () => {
  const files = program({
    "Main.java": ["public class Main {", "    static void set(int age) {", "        if (age < 0) {", '            throw "negative";', "        }", '        throw IllegalArgumentException("x");', "    }", "", "    static int half(int v) {", '        throw new IllegalStateException("odd");', "        return v / 2;", "    }", "}"],
  });
  has(explain(files, "Main.java", 4, "throw", "compiler.err.prob.found.req", "incompatible types: String cannot be converted to Throwable"), "throw needs an exception object, not text", 'throw new IllegalArgumentException("...");');
  has(explain(files, "Main.java", 6, "Illegal", "compiler.err.cant.resolve.location.args", "cannot find symbol\n  symbol:   method IllegalArgumentException(String)\n  location: class Main"), "throw new IllegalArgumentException(...);", "Without new");
  has(explain(files, "Main.java", 11, "return", "compiler.err.unreachable.stmt", "unreachable statement"), "The throw just before this line ends the method");
});

test("an overriding method that adds throws, and a catch's variable used after its block", () => {
  const files = program({
    "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        try {", '            int n = Integer.valueOf("x");', "        } catch (NumberFormatException e) {", '            System.out.println("bad");', "        }", "        System.out.println(e.getMessage() + n);", "    }", "}", "", "interface Saver {", "    void save(String text);", "}"],
  });
  has(explainDiagnostic({ kind: "error", code: "compiler.err.override.meth.doesnt.throw", file: "Main.java", line: 3, column: 17, message: "save(String) in FileSaver cannot implement save(String) in Saver\n  overridden method does not throw IOException", formatted: "" }, files), "save in FileSaver replaces the method save of the interface Saver", "Catch IOException inside save in FileSaver", "add throws IOException to save in Saver too");
  has(explain(files, "Main.java", 8, "e.get", "compiler.err.cant.resolve.location", "cannot find symbol\n  symbol:   variable e\n  location: class Main"), "e is the exception variable of the catch (NumberFormatException e) above", "only inside that catch block");
  has(explain(files, "Main.java", 8, "n)", "compiler.err.cant.resolve.location", "cannot find symbol\n  symbol:   variable n\n  location: class Main"), "n was created inside the try block above", "for example int n = 0;");
});

const BOOK = ["package library.domain;", "", "public class Book {", "    int pages;", "", "    protected String describe() {", '        return "book";', "    }", "}"];

test("a class of another package without its import gets the import line", () => {
  const files = program({
    "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        Book book = new Book();", "    }", "}"],
    "library/domain/Book.java": BOOK,
  });
  has(explain(files, "Main.java", 3, "Book", "compiler.err.cant.resolve.location", "cannot find symbol\n  symbol:   class Book\n  location: class Main"), "Book is in the package library.domain (the file library/domain/Book.java)", "add import library.domain.Book; at the top of Main.java");
});

test("imports of a package or a class that doesn't exist, with near misses", () => {
  const files = program({ "Main.java": ["import libary.domain.Book;", "import library.domain.Bok;", "", "public class Main {", "}"], "library/domain/Book.java": BOOK });
  has(explain(files, "Main.java", 1, ".Book", "compiler.err.doesnt.exist", "package libary.domain does not exist"), "Did you mean library.domain (the folder library/domain/)?");
  has(explain(files, "Main.java", 2, "Bok", "compiler.err.cant.resolve.location", "cannot find symbol\n  symbol:   class Bok\n  location: package library.domain"), "has no class Bok. Did you mean Book?");
});

test("package access and protected access from another package say what the access is and what allows it", () => {
  const files = program({
    "Main.java": ["import library.domain.Book;", "", "public class Main {", "    public static void main(String[] args) {", "        Book book = new Book();", "        System.out.println(book.pages + book.describe());", "    }", "}"],
    "library/domain/Book.java": BOOK,
    "library/logic/RareBook.java": ["package library.logic;", "", "import library.domain.Book;", "", "public class RareBook extends Book {", "    public String compare(Book other) {", "        return other.describe();", "    }", "}"],
  });
  has(explain(files, "Main.java", 6, ".pages", "compiler.err.not.def.public.cant.access", "pages is not public in Book; cannot be accessed from outside package"), "pages has no access word in Book", "only code in Book's own package, library.domain, can use it", "Main.java is in no package");
  has(explain(files, "Main.java", 6, ".describe", "compiler.err.report.access", "describe() has protected access in Book"), "describe() is protected in Book", "and in the classes that extend Book", "Main is neither");
  has(explain(files, "library/logic/RareBook.java", 7, ".describe", "compiler.err.report.access", "describe() has protected access in Book"), "RareBook extends Book, so it can use it on itself", "but not on another Book object");
  has(explain(files, "Main.java", 1, "Book", "compiler.err.not.def.public.cant.access", "Book is not public in library.domain; cannot be accessed from outside package"), "Write public class Book");
});

test("a package line that doesn't match the file's folders is named, since javac doesn't report it", () => {
  const files = program({
    "Main.java": ["import library.domain.Book;", "", "public class Main {", "    public static void main(String[] args) {", "        Book book = new Book();", "    }", "}"],
    "library/domain/Book.java": ["package library;", ...BOOK.slice(1)],
  });
  const access = "cannot access Book\n  bad source file: library/domain/Book.java\n    file does not contain class library.domain.Book\n    Please remove or make sure it appears in the correct subdirectory of the sourcepath.";
  has(explain(files, "Main.java", 1, "Book", "compiler.err.cant.access", access), "that file starts with package library;", "it must start with package library.domain;");
  has(explain(files, "Main.java", 5, "Book", "compiler.err.cant.resolve.location", "cannot find symbol\n  symbol:   class Book\n  location: class Main"), "There is a class Book in library/domain/Book.java", "must start with package library.domain;");
  has(explain(files, "library/domain/Book.java", 3, "class", "compiler.err.duplicate.class", "duplicate class: library.Book"), "must start with package library.domain;", "duplicate class");
});

test("explanations that don't fit fall back to the general ones, as before", () => {
  const files = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        System.out.println(count);", "    }", "}"] });
  assert.equal(explain(files, "Main.java", 3, "count", "compiler.err.cant.resolve.location", "cannot find symbol\n  symbol:   variable count\n  location: class Main"), "Java doesn't know a variable with this name here. Check the spelling (upper and lower case matter) and that the variable was created before this line, inside the same block { }.");
  assert.equal(explain(files, "Main.java", 3, "System", "compiler.err.cant.resolve.location", "cannot find symbol\n  symbol:   class Scanner\n  location: class Main"), "To use Scanner, import it at the top of the file: import java.util.Scanner;");
});

test("crashes: a value the program's own code refuses names the throw and the call", () => {
  const stderr = 'Exception in thread "main" java.lang.IllegalArgumentException: A price can\'t be negative: -2\n\tat shop.model.Item.setPrice(Item.java:14)\n\tat Main.main(Main.java:6)\n';
  const crash = explainCrash(stderr, ["Main.java", "shop/model/Item.java"]);
  assert.equal(crash.placed, true);
  assert.equal(crash.method, "setPrice");
  has(crash.explanation, "Your own code threw it on purpose, with the throw in setPrice (shop/model/Item.java, line 14)", "the call in main (Main.java, line 6) passed it", "Its message says why: A price can't be negative: -2.");
  const constructor = explainCrash('Exception in thread "main" java.lang.IllegalArgumentException: bad\n\tat Person.<init>(Main.java:16)\n\tat Main.main(Main.java:5)\n');
  assert.equal(constructor.method, "the constructor of Person");
  // Thrown by Java's own code: the program didn't throw it itself.
  const library = explainCrash('Exception in thread "main" java.lang.IllegalArgumentException: count is negative: -1\n\tat java.base/java.lang.String.repeat(String.java:4639)\n\tat Main.main(Main.java:5)\n');
  assert.equal(library.placed, undefined);
  has(library.explanation, "A method of Java's own, called on this line, refused a value it was given: count is negative: -1.");
  const capacity = explainCrash('Exception in thread "main" java.lang.IllegalArgumentException: Illegal Capacity: -1\n\tat java.base/java.util.ArrayList.<init>(ArrayList.java:160)\n\tat Main.main(Main.java:5)\n');
  assert.equal(capacity.placed, undefined);
  has(capacity.explanation, "The program created a list with the starting capacity -1", "so it can't be negative");
});

test("crashes: writing into a folder that doesn't exist, reading a file that doesn't, and a cause", () => {
  const write = explainCrash('Exception in thread "main" java.io.FileNotFoundException: reports/summary.txt (No such file or directory)\n\tat java.base/java.io.FileOutputStream.open(FileOutputStream.java:289)\n\tat java.base/java.io.PrintWriter.<init>(PrintWriter.java:207)\n\tat Main.main(Main.java:6)\n');
  has(write.explanation, "tried to write the file reports/summary.txt, but the folder reports doesn't exist", 'Files.createDirectories(Path.of("reports"));');
  const nio = explainCrash('Exception in thread "main" java.nio.file.NoSuchFileException: out/list.txt\n\tat java.base/java.nio.file.Files.newOutputStream(Files.java:228)\n\tat java.base/java.nio.file.Files.write(Files.java:3574)\n\tat Main.main(Main.java:7)\n');
  has(nio.explanation, "the folder out doesn't exist");
  const read = explainCrash('Exception in thread "main" java.lang.RuntimeException: Could not read scores.txt\n\tat Main.read(Main.java:15)\n\tat Main.main(Main.java:8)\nCaused by: java.nio.file.NoSuchFileException: scores.txt\n\tat java.base/java.nio.file.Files.newInputStream(Files.java:160)\n\tat Main.read(Main.java:13)\n\t... 1 more\n');
  assert.equal(read.exception, "NoSuchFileException");
  assert.equal(read.line, 13);
  has(read.explanation, "tried to open a file that doesn't exist: scores.txt");
});

test("an unreported exception in a switch's case -> is in the method, not in a lambda; a lambda inside the case still is one", () => {
  const files = program({
    "Main.java": [
      "import java.nio.file.Files;",
      "import java.nio.file.Path;",
      "import java.util.List;",
      "",
      "public class Main {",
      "    public static void main(String[] args) {",
      "        switch (args.length) {",
      '            case 1 -> Files.readAllLines(Path.of("a.txt"));',
      "            case 2 -> {",
      '                Files.readAllLines(Path.of("b.txt"));',
      "            }",
      '            case 3 -> List.of("c.txt").forEach(n -> Files.readAllLines(Path.of(n)));',
      "            default -> {",
      '                List.of("d.txt").forEach(n -> {',
      "                    Files.readAllLines(Path.of(n));",
      "                });",
      "            }",
      "        }",
      "    }",
      "}",
    ],
  });
  const message = "unreported exception IOException; must be caught or declared to be thrown";
  for (const line of [8, 10]) {
    const note = explain(files, "Main.java", line, "(Path", UNREPORTED, message);
    has(note, "add throws IOException to the header of main: public static void main(String[] args) throws IOException");
    assert.ok(!note.includes("lambda"), note);
  }
  for (const [line, at] of [[12, "(Path.of(n)"], [15, "(Path"]]) has(explain(files, "Main.java", line, at, UNREPORTED, message), "inside a lambda (->)", "throws on main doesn't cover it");
});

test("an unreported exception outside any method: in a field's value, a static block, an instance block, a lambda in a field", () => {
  const files = program({
    "Main.java": [
      "import java.io.IOException;",
      "import java.nio.file.Files;",
      "import java.nio.file.Path;",
      "import java.util.List;",
      "",
      "public class Main {",
      '    static List<String> lines = Files.readAllLines(Path.of("a.txt"));',
      '    List<String> more = Files.readAllLines(Path.of("b.txt"));',
      '    static Runnable r = () -> Files.readAllLines(Path.of("c.txt"));',
      "",
      "    static {",
      "        if (lines.isEmpty()) {",
      '            throw new IOException("empty");',
      "        }",
      "    }",
      "",
      "    {",
      '        Files.readAllLines(Path.of("d.txt"));',
      "    }",
      "}",
    ],
  });
  const message = "unreported exception IOException; must be caught or declared to be thrown";
  const staticField = explain(files, "Main.java", 7, "(Path", UNREPORTED, message);
  has(staticField, "gives a static variable its value, outside any method", "in a static block instead");
  assert.ok(!staticField.includes("the method this code is in"), staticField);
  has(explain(files, "Main.java", 8, "(Path", UNREPORTED, message), "gives an instance variable its value", "add throws IOException to the header of each constructor of Main");
  has(explain(files, "Main.java", 9, "(Path", UNREPORTED, message), "inside a lambda (->)", "Catch it inside the lambda");
  has(explain(files, "Main.java", 13, "throw", UNREPORTED, message), "The throw here throws IOException, a checked exception.", "in a static block (static { ... })", "throw an unchecked exception instead");
  has(explain(files, "Main.java", 18, "(Path", UNREPORTED, message), "in an instance block", "Catch it there: put this code inside try { ... } catch (IOException e) { ... }", "each constructor of Main");
});

test("a catch after its parent's catch names the catch of its own try, not one inside an earlier catch's block", () => {
  const files = program({
    "Main.java": [
      "import java.io.FileNotFoundException;",
      "import java.io.IOException;",
      "",
      "public class Main {",
      "    public static void main(String[] args) {",
      "        try {",
      "            read();",
      "        } catch (IOException e) {",
      "            try {",
      '                Integer.valueOf("x");',
      "            } catch (NumberFormatException n) {",
      '                System.out.println("inner");',
      "            }",
      '        } catch (IllegalStateException e) { System.out.println("state"); } catch (FileNotFoundException e) {',
      '            System.out.println("never");',
      "        } catch (NumberFormatException | FileNotFoundException e) {",
      "        }",
      "    }",
      "}",
    ],
  });
  has(explain(files, "Main.java", 14, "catch (File", "compiler.err.except.already.caught", "exception FileNotFoundException has already been caught"), "The catch for IOException above already catches every FileNotFoundException");
  // In a multi-catch, javac's caret is on the type, inside the catch's parentheses.
  has(explain(files, "Main.java", 16, "FileNotFound", "compiler.err.except.already.caught", "exception FileNotFoundException has already been caught"), "The catch for IOException above already catches every FileNotFoundException");
});

test("a parent's or the same class's constructor called by name: super(...) or this(...), and new elsewhere", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "}",
      "",
      "class Person {",
      "    public Person(String name) {",
      "    }",
      "",
      "    public Person() {",
      '        Person("unknown");',
      "    }",
      "}",
      "",
      "class Student extends Person {",
      "    private Person mentor;",
      "",
      "    public Student(String name) {",
      "        Person(name);",
      '        this.mentor = Person("Bob");',
      "    }",
      "",
      "    public Person make() {",
      '        return Person("x");',
      "    }",
      "}",
    ],
  });
  const missing = "cannot find symbol\n  symbol:   method Person(String)\n  location: class ";
  has(explain(files, "Main.java", 17, "Person", "compiler.err.cant.resolve.location.args", missing + "Student"), "To run Person's constructor from Student's, write super(name); as the first line of Student's constructor", "not new Person(name)");
  has(explain(files, "Main.java", 9, "Person", "compiler.err.cant.resolve.location.args", missing + "Person"), 'write this("unknown"); as the constructor\'s first line');
  for (const line of [18, 22]) has(explain(files, "Main.java", line, "Person(", "compiler.err.cant.resolve.location.args", missing + "Student"), "Person is a class: to create an object of it, write new in front");
});

test("a protected constructor used with new: from a subclass in another package, and from elsewhere", () => {
  const files = program({
    "Main.java": ["import shop.model.Item;", "", "public class Main {", "    public static void main(String[] args) {", "        Item item = new Item(4);", "    }", "}"],
    "shop/model/Item.java": ["package shop.model;", "", "public class Item {", "    protected Item(int price) {", "    }", "}"],
    "shop/web/Screen.java": ["package shop.web;", "", "import shop.model.Item;", "", "public class Screen extends Item {", "    public Screen() {", "        super(2);", "    }", "", "    public Item copy() {", "        return new Item(4);", "    }", "}"],
  });
  const sub = explain(files, "shop/web/Screen.java", 11, "new", "compiler.err.report.access", "Item(int) has protected access in Item");
  has(sub, "a class that extends Item, as Screen does, can run it with super(...)", "can't create an Item with new Item(...)", "make the constructor public in Item");
  assert.ok(!sub.includes("neither"), sub);
  has(explain(files, "Main.java", 5, "new", "compiler.err.report.access", "Item(int) has protected access in Item"), "only code in Item's own package, shop.model, can create an Item with it", "Main is outside that package");
});

test("a class of another package that isn't public: the import, and public too", () => {
  const files = program({
    "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        Helper h = null;", "        Part p = null;", "    }", "}"],
    "shop/model/Helper.java": ["package shop.model;", "", "interface Helper {", "}", "", "class Part {", "}"],
  });
  const missing = (name) => `cannot find symbol\n  symbol:   class ${name}\n  location: class Main`;
  has(explain(files, "Main.java", 3, "Helper", "compiler.err.cant.resolve.location", missing("Helper")), "add import shop.model.Helper;", "Helper must be public too", "write public interface Helper in shop/model/Helper.java");
  has(explain(files, "Main.java", 4, "Part", "compiler.err.cant.resolve.location", missing("Part")), "add import shop.model.Part;", "move it to shop/model/Part.java, as public class Part");
});

test("crashes with a cause: the code wrapped it, so it's not called uncaught, and a class's set-up is named", () => {
  const wrapped = explainCrash('Exception in thread "main" java.lang.RuntimeException: Could not read -4\n\tat Main.parse(Main.java:7)\n\tat Main.main(Main.java:3)\nCaused by: java.lang.IllegalArgumentException: negative: -4\n\tat Main.check(Main.java:12)\n\tat Main.parse(Main.java:7)\n\t... 1 more\n');
  assert.equal(wrapped.exception, "IllegalArgumentException");
  has(wrapped.explanation, "Your own code threw it on purpose, with the throw in check (Main.java, line 12)", "Your code then threw RuntimeException with it as its cause, and nothing caught that");
  for (const not of ["nothing caught it", "handle it where the call is"]) assert.ok(!wrapped.explanation.includes(not), wrapped.explanation);
  const own = explainCrash('Exception in thread "main" java.lang.RuntimeException: Couldn\'t load\n\tat Main.main(Main.java:6)\nCaused by: BadDataException: bad: x\n\tat Main.load(Main.java:11)\n\tat Main.main(Main.java:4)\n');
  has(own.explanation, "Your own code threw it in load (Main.java, line 11).", "Your code then threw RuntimeException with it as its cause");
  assert.ok(!own.explanation.includes("To handle it"), own.explanation);
  const chain = explainCrash('Exception in thread "main" java.lang.RuntimeException: top\n\tat Main.main(Main.java:6)\nCaused by: java.lang.IllegalStateException: middle\n\tat Main.middle(Main.java:14)\n\tat Main.main(Main.java:4)\nCaused by: java.lang.IllegalArgumentException: negative: -1\n\tat Main.check(Main.java:20)\n\tat Main.middle(Main.java:12)\n\t... 1 more\n');
  has(chain.explanation, "Your code then threw IllegalStateException with it as its cause, in turn the cause of RuntimeException, and nothing caught RuntimeException");
  const setUp = explainCrash('Exception in thread "main" java.lang.ExceptionInInitializerError\n\tat Main.main(Main.java:3)\nCaused by: java.lang.IllegalArgumentException: negative limit: -1\n\tat Config.check(Main.java:12)\n\tat Config.<clinit>(Main.java:8)\n\t... 1 more\n');
  has(setUp.explanation, "This happened while Java set up the class Config", "Java threw ExceptionInInitializerError with it as its cause");
  assert.ok(!setUp.explanation.includes("Your code then"), setUp.explanation);
});

test("writing a file: a missing folder or options without CREATE, and ./ is no folder", () => {
  const nio = (name, line) => explainCrash(`Exception in thread "main" java.nio.file.NoSuchFileException: ${name}\n\tat java.base/java.nio.file.Files.newOutputStream(Files.java:228)\n\tat java.base/java.nio.file.Files.write(Files.java:3505)\n\tat java.base/java.nio.file.Files.writeString(Files.java:3721)\n\tat Main.main(Main.java:${line})\n`);
  has(nio("logs/app.log", 6).explanation, "Either the folder logs doesn't exist", 'Files.createDirectories(Path.of("logs"))', "Or the file doesn't exist yet", "leave out StandardOpenOption.CREATE");
  for (const name of ["./app.log", "app.log"]) {
    const e = nio(name, 6).explanation;
    has(e, "there is no such file yet", "leave out StandardOpenOption.CREATE");
    assert.ok(!e.includes("folder"), e);
  }
});

// ---- Part 12: type parameters, lists and hash maps of your own, Random, two-dimensional arrays ----

const BOX = ["class Box<T> {", "    private T value;", "    public Box(T value) { this.value = value; }", "    public T get() { return this.value; }", "    public void set(T value) { this.value = value; }", "}"];

test("a primitive in angle brackets gets its class, with the type written out", () => {
  const files = program({ "Main.java": ["import java.util.*;", "", "public class Main {", "    public static void main(String[] args) {", "        List<int> numbers = new ArrayList<>();", "        HashMap<String, double> prices = new HashMap<>();", "    }", "}"] });
  has(explain(files, "Main.java", 5, "int>", "compiler.err.type.found.req", "unexpected type\n  required: reference\n  found:    int"), "int is a primitive type", "List<int> isn't allowed", "Use its wrapper class Integer instead: List<Integer>");
  has(explain(files, "Main.java", 6, "double>", "compiler.err.type.found.req", "unexpected type\n  required: reference\n  found:    double"), "HashMap<String, Double>");
});

test("new T[10] and new T() in a generic class, and a static member that uses T", () => {
  const files = program({
    "Main.java": ["class OwnList<T> {", "    private T[] values;", "    private static T last;", "    public OwnList() {", "        this.values = new T[10];", "        T first = new T();", "    }", "    public static T make() {", "        return null;", "    }", "}"],
  });
  has(explain(files, "Main.java", 5, "new", "compiler.err.generic.array.creation", "generic array creation"), "new T[10] isn't allowed", "(T[]) new Object[10]", "unchecked or unsafe operations");
  has(explain(files, "Main.java", 6, "T()", "compiler.err.type.found.req", "unexpected type\n  required: class\n  found:    type parameter T"), "T is a type parameter", "such as String in OwnList<String>", "new T() can't know which class to create");
  has(explain(files, "Main.java", 3, "T last", "compiler.err.non-static.cant.be.ref", "non-static type variable T cannot be referenced from a static context"), "T belongs to each OwnList object", "Remove static");
  has(explain(files, "Main.java", 8, "T make", "compiler.err.non-static.cant.be.ref", "non-static type variable T cannot be referenced from a static context"), "public static <T> T make()");
});

test("a value of the wrong type for a generic class, a class without its type, and Object[] for T[]", () => {
  const files = program({
    "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        Box<Integer> box = new Box<>(3);", '        box.set("three");', "        String shown = box.get();", "        Box raw = new Box(5);", "        String text = raw.get();", "    }", "}", ...BOX, "interface Container<T> {", "    void put(T value);", "}", "class Shelf implements Container {", "    public void put(String value) { }", "}", "class Stack<T> {", "    private T[] values;", "    public Stack() {", "        this.values = new Object[4];", "    }", "}"],
  });
  has(explain(files, "Main.java", 4, '"three"', "compiler.err.prob.found.req", "incompatible types: String cannot be converted to Integer"), "box is a Box<Integer>, so its T is Integer: set takes an Integer here", "declare it as Box<String>");
  has(explain(files, "Main.java", 5, "()", "compiler.err.prob.found.req", "incompatible types: Integer cannot be converted to String"), "get() gives an Integer here, not a String");
  has(explain(files, "Main.java", 7, "()", "compiler.err.prob.found.req", "incompatible types: Object cannot be converted to String"), "raw is declared as Box, without a type in angle brackets", "Box<String>");
  has(explain(files, "Main.java", 19, "class", "compiler.err.does.not.override.abstract", "Shelf is not abstract and does not override abstract method put(Object) in Container"), "Shelf implements Container without a type in angle brackets", "implements Container<String>", "the put(String) that Shelf already has");
  has(explain(files, "Main.java", 25, "new", "compiler.err.prob.found.req", "incompatible types: Object[] cannot be converted to T[]"), "(T[]) new Object[4]");
});

test("two-dimensional arrays: a row for a value, a value for a row, brackets missing, an index too many", () => {
  const files = program({
    "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        int[][] grid = new int[3][4];", "        int cell = grid[0];", "        grid[1] = 5;", "        int[] flat = new int[3][4];", "        int deep = grid[1][2][0];", "    }", "}"],
  });
  has(explain(files, "Main.java", 4, "[0]", "compiler.err.prob.found.req", "incompatible types: int[] cannot be converted to int"), "grid[0] is a whole row of it", "grid[0][column]");
  has(explain(files, "Main.java", 5, "5", "compiler.err.prob.found.req", "incompatible types: int cannot be converted to int[]"), "grid[1] is a whole row of grid", "grid[1][column] = ...;");
  has(explain(files, "Main.java", 6, "new", "compiler.err.prob.found.req", "incompatible types: int[][] cannot be converted to int[]"), "new int[3][4] creates a two-dimensional array", "int[][] flat");
  has(explain(files, "Main.java", 7, "[0]", "compiler.err.array.req.but.found", "array required, but int found"), "grid[1][2] is already one int value");
});

test("new Random with text, and javac's note about unchecked operations", () => {
  const files = program({ "Main.java": ["import java.util.Random;", "", "public class Main {", "    public static void main(String[] args) {", '        Random random = new Random("seed");', "    }", "}"] });
  const message = "no suitable constructor found for Random(String)\n    constructor Random.Random(Void) is not applicable\n      (argument mismatch; String cannot be converted to Void)\n    constructor Random.Random(long) is not applicable\n      (argument mismatch; String cannot be converted to long)";
  has(explain(files, "Main.java", 5, "new", "compiler.err.cant.apply.symbols", message), "takes a seed, which must be a whole number", "write the number without quotes", "Random(Void)");
  has(explainDiagnostic({ kind: "note", code: "compiler.note.unchecked.filename", file: "Main.java", line: -1, column: -1, message: "Main.java uses unchecked or unsafe operations.", formatted: "" }), "This is a note, not an error", "(T[]) new Object[10]");
});

const crashIn = (lines, stderr) => explainCrash(stderr, program({ "Main.java": lines }));

test("a grid's index error says which index it was, row or column, and the length", () => {
  const swapped = ["public class Main {", "    public static void main(String[] args) {", "        int[][] grid = new int[3][4];", "        for (int y = 0; y < grid[0].length; y++) {", "            for (int x = 0; x < grid.length; x++) {", "                grid[y][x] = x + y;", "            }", "        }", "    }", "}"];
  let crash = crashIn(swapped, 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3\n\tat Main.main(Main.java:6)\n');
  has(crash.explanation, "In grid[y][x], the first index, y, picks the row, and it was 3: grid has 3 rows", "0 to grid.length - 1, here 0 to 2", "The loops' bounds look swapped");
  const column = ["public class Main {", "    public static void main(String[] args) {", "        int[][] grid = new int[3][4];", "        for (int row = 0; row < grid.length; row++) {", "            for (int col = 0; col <= grid[row].length; col++) {", "                System.out.print(grid[row][col]);", "            }", "        }", "    }", "}"];
  crash = crashIn(column, 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 4 out of bounds for length 4\n\tat Main.main(Main.java:6)\n');
  has(crash.explanation, "the second index, col, picks the column", "that row has 4 values", "use < instead of <=");
  // Without the file's text, the general note.
  crash = explainCrash('Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 4 out of bounds for length 4\n\tat Main.main(Main.java:6)\n');
  has(crash.explanation, "The program asked for index 4 of an array of length 4");
});

test("a list of your own: a full array, its own index error, an Object[] given out, a negative size; Random's bound", () => {
  const list = ["public class Main {", "    public static void main(String[] args) {", "        OwnList<String> list = new OwnList<>(-1);", "    }", "}", "class OwnList<T> {", "    private T[] values;", "    private int count;", "    public OwnList(int capacity) {", "        this.values = (T[]) new Object[capacity];", "    }", "    public void add(T value) {", "        this.values[this.count] = value;", "        this.count++;", "    }", "    public T value(int index) {", "        if (index < 0 || index >= this.count) {", '            throw new ArrayIndexOutOfBoundsException("Index " + index + " outside of [0, " + this.count + "]");', "        }", "        return this.values[index];", "    }", "}"];
  let crash = crashIn(list, 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 10 out of bounds for length 10\n\tat OwnList.add(Main.java:13)\n\tat Main.main(Main.java:3)\n');
  has(crash.explanation, "the array is full", "when count reaches values.length, create a bigger array");
  crash = crashIn(list, 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 outside of [0, 1]\n\tat OwnList.value(Main.java:18)\n\tat Main.main(Main.java:3)\n');
  assert.equal(crash.placed, true);
  has(crash.explanation, "Your own code threw it on purpose, with the throw in value (Main.java, line 18): the call in main (Main.java, line 3) asked for an index that value doesn't accept", "Index 3 outside of [0, 1].");
  crash = crashIn(list, 'Exception in thread "main" java.lang.NegativeArraySizeException: -1\n\tat OwnList.<init>(Main.java:10)\n\tat Main.main(Main.java:3)\n');
  has(crash.explanation, "an array of size -1 (new Object[capacity])", "from the call in main (Main.java, line 3)");
  crash = explainCrash("Exception in thread \"main\" java.lang.ClassCastException: class [Ljava.lang.Object; cannot be cast to class [Ljava.lang.String; ([Ljava.lang.Object; and [Ljava.lang.String; are in module java.base of loader 'bootstrap')\n\tat Main.main(Main.java:5)\n");
  has(crash.explanation, "an Object[], as a String[]", "(T[]) new Object[...]", "give one value at a time");
  const random = ["import java.util.*;", "public class Main {", "    public static void main(String[] args) {", "        List<String> names = new ArrayList<>();", "        System.out.println(names.get(new Random(1).nextInt(names.size())));", "    }", "}"];
  crash = crashIn(random, 'Exception in thread "main" java.lang.IllegalArgumentException: bound must be positive\n\tat java.base/java.util.Random.nextInt(Random.java:557)\n\tat Main.main(Main.java:5)\n');
  has(crash.explanation, "nextInt(bound) gives a random number from 0 up to bound - 1", "Here the bound is names.size(), so the list was empty");
});

const lacks = (text, ...parts) => {
  for (const p of parts) assert.ok(!text?.includes(p), `unexpected ${JSON.stringify(p)} in: ${text}`);
};
const GENERIC_ARRAY = ["compiler.err.generic.array.creation", "generic array creation"];

test("generic array creation: a class inside a generic class, type parameters of outer classes and methods, a local class", () => {
  const files = program({
    "Main.java": [
      "class OwnMap<K, V> {",
      "    class Node {",
      "        K key;",
      "        V value;",
      "        Node next;",
      "    }",
      "    private Node[] buckets;",
      "    public OwnMap() {",
      "        this.buckets = new Node[16];",
      "    }",
      "}",
      "class OwnList<T> {",
      "    private T[] values;",
      "    class Snapshot {",
      "        T[] copy() {",
      "            T[] result = new T[values.length];",
      "            return result;",
      "        }",
      "    }",
      "    <E> OwnList(E first) {",
      "        E[] firsts = new E[3];",
      "    }",
      "    void fill() {",
      "        class Local {",
      "            T item;",
      "        }",
      "        Local[] locals = new Local[3];",
      "    }",
      "}",
    ],
  });
  const node = explain(files, "Main.java", 9, "new", ...GENERIC_ARRAY);
  has(node, "Node is a class inside the generic class OwnMap<K, V>, and it isn't static, so it's generic too", "new OwnMap.Node[16]", "static class Node<K, V>", "Node<K, V> next", "Node<K, V>[] buckets");
  lacks(node, "type parameter, and", "new Object");
  has(explain(files, "Main.java", 16, "new", ...GENERIC_ARRAY), "T is a type parameter", "(T[]) new Object[values.length]");
  has(explain(files, "Main.java", 21, "new", ...GENERIC_ARRAY), "E is a type parameter", "(E[]) new Object[3]");
  const local = explain(files, "Main.java", 27, "new", ...GENERIC_ARRAY);
  has(local, "Local is a class declared inside a method of the generic class OwnList<T>", "ArrayList<Local>");
  lacks(local, "static class", "new Object");
});

test("generic array creation keeps every pair of brackets, sizes with brackets of their own, and initializers", () => {
  const files = program({
    "Main.java": [
      "import java.util.ArrayList;",
      "class Grid<T> {",
      "    private T[][] cells;",
      "    Grid(int rows, int cols, T[][] grid) {",
      "        this.cells = new T[rows][cols];",
      "        this.cells = new T[grid.length][grid[0].length];",
      "        this.cells = new T[rows][];",
      "        T[] none = new T[]{};",
      "        ArrayList<String>[][] table = new ArrayList<String>[rows][cols];",
      "    }",
      "}",
    ],
  });
  has(explain(files, "Main.java", 5, "new", ...GENERIC_ARRAY), "new T[rows][cols] isn't allowed", "(T[][]) new Object[rows][cols]");
  has(explain(files, "Main.java", 6, "new", ...GENERIC_ARRAY), "new T[grid.length][grid[0].length] isn't allowed", "(T[][]) new Object[grid.length][grid[0].length]");
  has(explain(files, "Main.java", 7, "new", ...GENERIC_ARRAY), "(T[][]) new Object[rows][]");
  const init = explain(files, "Main.java", 8, "new", ...GENERIC_ARRAY);
  has(init, "(T[]) new Object[] { ... }");
  lacks(init, "new Object[].");
  has(explain(files, "Main.java", 9, "new", ...GENERIC_ARRAY), "Create it without them, new ArrayList[rows][cols]", "ArrayList<String>[][] can still hold it");
});

test("a static class inside a generic class doesn't see its type parameter", () => {
  const STATIC = ["compiler.err.non-static.cant.be.ref"];
  const message = (t) => `non-static type variable ${t} cannot be referenced from a static context`;
  const files = program({
    "Main.java": [
      "class OwnList<T> {",
      "    private static class Node {",
      "        T value;",
      "        Node next;",
      "        static void show(T shown) {",
      "        }",
      "    }",
      "    private Node head;",
      "    public void add(T value) {",
      "        this.head = new Node();",
      "    }",
      "}",
      "class OwnMap<K, V> {",
      "    private record Entry(K key, V value) {",
      "    }",
      "    private Entry first;",
      "}",
    ],
  });
  const node = explain(files, "Main.java", 3, "T value", ...STATIC, message("T"));
  has(node, "T belongs to each OwnList object", "Node is a static class", "remove static from Node's header", "private static class Node<T>", "Node<T> head", "new Node<>(...)");
  lacks(node, "Node object: it's chosen", "new Node<String>()", "inside a static method");
  has(explain(files, "Main.java", 5, "T shown", ...STATIC, message("T")), "Node is a static class", "show is static itself", "static <T> void show(T shown)");
  const entry = explain(files, "Main.java", 14, "K key", ...STATIC, message("K"));
  has(entry, "K belongs to each OwnMap object", "as in new OwnMap<String, Integer>()", "a record inside a class is always static", "private record Entry<K, V>(K key, V value)", "Entry<K, V> first");
  lacks(entry, "remove static");
});

test("a value of the wrong type for a generic class: the type argument of the method's parameter, and Java's own maps", () => {
  const files = program({
    "Main.java": [
      "import java.util.*;",
      "public class Main {",
      "    public static void main(String[] args) {",
      "        Map<String, String> names = new HashMap<>();",
      '        names.put("a", 5);',
      "        Pair<Integer, Integer> pair = new Pair<>(1, 2);",
      '        pair.setSecond("x");',
      '        Box<String> box = new Box<>("a");',
      "        box.setLabel(5);",
      "        Integer shown = box.getLabel();",
      "    }",
      "}",
      "class Pair<K, V> {",
      "    Pair(K first, V second) { }",
      "    void setSecond(V second) { }",
      "}",
      "class Box<T> {",
      "    Box(T value) { }",
      '    String getLabel() { return "box"; }',
      "    void setLabel(String label) { }",
      "}",
    ],
  });
  const wrong = (line, at, from, to) => explain(files, "Main.java", line, at, "compiler.err.prob.found.req", `incompatible types: ${from} cannot be converted to ${to}`);
  has(wrong(5, "5)", "int", "String"), "put takes a String here as the value", "declare it as Map<String, Integer>");
  has(wrong(7, '"x"', "String", "Integer"), "its V is Integer", "declare it as Pair<Integer, String>");
  const label = wrong(9, "5)", "int", "String");
  has(label, "setLabel takes a String here (its parameter is declared as String in Box)");
  lacks(label, "declare it as", "its T is");
  lacks(wrong(10, "()", "String", "Integer"), "write Integer in its angle brackets");
});

test("a variable without its types in angle brackets: maps have keys and values, and a method that gives Object isn't the type parameter", () => {
  const files = program({
    "Main.java": [
      "import java.util.*;",
      "public class Main {",
      "    public static void main(String[] args) {",
      "        HashMap names = new HashMap();",
      '        String one = names.get("a");',
      "        for (String key : names.keySet()) {",
      "        }",
      '        Pair pair = new Pair("a", 1);',
      "        String described = pair.describe();",
      "        Labelled labelled = new Labelled();",
      "        String label = labelled.label();",
      "    }",
      "}",
      "class Pair<K, V> {",
      "    Pair(K key, V value) { }",
      '    Object describe() { return ""; }',
      "}",
      "class Base {",
      '    public Object label() { return "x"; }',
      "}",
      "class Labelled<T> extends Base {",
      "}",
    ],
  });
  const raw = (line, at, to = "String") => explain(files, "Main.java", line, at, "compiler.err.prob.found.req", `incompatible types: Object cannot be converted to ${to}`);
  has(raw(5, '("a")'), "without types in angle brackets", "HashMap<..., String> (with the type of its keys in place of ...)");
  const keys = raw(6, "())");
  has(keys, "its keys are Objects for Java", "HashMap<String, ...> (with the type of its values in place of ...)", "Then its keys are String objects");
  lacks(keys, "its values are");
  lacks(raw(9, "()"), "Pair<", "Then describe() gives");
  lacks(raw(11, "()"), "Labelled<String>");
  has(raw(11, "()"), "A value of type Object could be any object, so Java won't put it in a String variable");
});

test("a class that implements a generic interface without a type and lacks its method is told to add it", () => {
  const files = program({
    "Main.java": ["interface Container<T> {", "    void put(T value);", "}", "class Drawer implements Container {", "}", "class Shelf implements Container {", "    public void put(String value, int count) { }", "}"],
  });
  const missing = (line, cls) => explain(files, "Main.java", line, "class", "compiler.err.does.not.override.abstract", `${cls} is not abstract and does not override abstract method put(Object) in Container`);
  has(missing(4, "Drawer"), "in place of T in implements Container<T> (such as implements Container<String>)", "Then add put to Drawer", "public void put(String value) { ... }");
  const shelf = missing(6, "Shelf");
  has(shelf, "Then add put to Shelf");
  lacks(shelf, "already has", "....");
});

test("an Object where a type parameter is wanted: an Object[] field, a raw list, a parameter declared as Object", () => {
  const files = program({
    "Main.java": [
      "import java.util.*;",
      "class Store<T> {",
      "    private Object[] values = new Object[10];",
      "    private ArrayList raw = new ArrayList();",
      "    public T value(int index) {",
      "        return this.values[index];",
      "    }",
      "    public T first() {",
      "        return raw.get(0);",
      "    }",
      "    public void put(Object value) {",
      "        T t = value;",
      "    }",
      "}",
    ],
  });
  const object = (line, at) => explain(files, "Main.java", line, at, "compiler.err.prob.found.req", "incompatible types: Object cannot be converted to T");
  has(object(6, "[index]"), "values is an Object[]", "Declare values as a T[] instead", "(T[]) new Object[10]");
  has(object(9, "(0)"), "raw is declared as ArrayList, without a type in angle brackets", "ArrayList<T>");
  has(object(12, "value;"), "value is declared as Object", "Declare value as T instead");
});

test("an index error at the length: a loop with <= is one past the end, a list of your own is full", () => {
  const whileLoop = ["public class Main {", "    public static void main(String[] args) {", "        int[] squares = new int[5];", "        int i = 0;", "        while (i <= squares.length) {", "            squares[i] = i * i;", "            i++;", "        }", "    }", "}"];
  let crash = crashIn(whileLoop, 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 5 out of bounds for length 5\n\tat Main.main(Main.java:6)\n');
  has(crash.explanation, "Index 5 is one past the end: a loop with <= length instead of < length");
  lacks(crash.explanation, "the array is full");
  const stack = ["public class Main {", "    public static void main(String[] args) {", "        Stack stack = new Stack();", "        int count = 1;", "        while (count <= 12) {", "            stack.put(count);", "            count++;", "        }", "    }", "}", "class Stack {", "    private int[] values = new int[10];", "    private int count;", "    public void put(int value) {", "        this.values[this.count] = value;", "        this.count++;", "    }", "}"];
  crash = crashIn(stack, 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 10 out of bounds for length 10\n\tat Stack.put(Main.java:15)\n\tat Main.main(Main.java:6)\n');
  has(crash.explanation, "the array is full", "when count reaches values.length");
});

test("an index error raised inside a throw's message isn't one the code threw on purpose", () => {
  const limits = ["public class Main {", "    public static void main(String[] args) {", "        check(5, new int[0]);", "    }", "    static void check(int value, int[] limits) {", "        if (value > 3) {", '            throw new IllegalArgumentException("Over the limit " + limits[0]);', "        }", "    }", "}"];
  let crash = crashIn(limits, 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 0 out of bounds for length 0\n\tat Main.check(Main.java:7)\n\tat Main.main(Main.java:3)\n');
  assert.equal(crash.placed, undefined);
  has(crash.explanation, "an empty array");
  const seat = ["public class Main {", "    static class SeatIndexOutOfBoundsException extends IndexOutOfBoundsException {", "        SeatIndexOutOfBoundsException(String message) {", "            super(message);", "        }", "    }", "    public static void main(String[] args) {", "        seat(12);", "    }", "    static void seat(int number) {", "        if (number > 10) {", '            throw new SeatIndexOutOfBoundsException("No seat " + number);', "        }", "    }", "}"];
  crash = crashIn(seat, 'Exception in thread "main" Main$SeatIndexOutOfBoundsException: No seat 12\n\tat Main.seat(Main.java:12)\n\tat Main.main(Main.java:8)\n');
  assert.equal(crash.placed, true);
  has(crash.explanation, "Your own code threw it on purpose, with the throw in seat (Main.java, line 12)");
});

test("a negative array size names the caller only when the size is a whole-number parameter", () => {
  const parse = ["public class Main {", "    public static void main(String[] args) {", '        int[] numbers = parse("-3");', "        int[] more = make(0);", "    }", "    static int[] parse(String text) {", "        return new int[Integer.valueOf(text)];", "    }", "    static int[] make(int count) {", "        return new int[count - 1];", "    }", "}"];
  let crash = crashIn(parse, 'Exception in thread "main" java.lang.NegativeArraySizeException: -3\n\tat Main.parse(Main.java:7)\n\tat Main.main(Main.java:3)\n');
  has(crash.explanation, "(new int[Integer.valueOf(text)])", "Check where the size comes from");
  lacks(crash.explanation, "from the call in main");
  crash = crashIn(parse, 'Exception in thread "main" java.lang.NegativeArraySizeException: -1\n\tat Main.make(Main.java:10)\n\tat Main.main(Main.java:4)\n');
  has(crash.explanation, "The size is worked out from count, which came to make (Main.java, line 10) from the call in main (Main.java, line 4)");
});

test("a grid's index error: another method's array of the same name doesn't decide row or column, and <= is named", () => {
  const other = ["public class Main {", "    public static void main(String[] args) {", "        int[][] grid = new int[4][2];", "        int[][] other = new int[2][4];", "        System.out.println(get(other, 3, 0));", "    }", "    static int get(int[][] grid, int y, int x) {", "        return grid[y][x];", "    }", "}"];
  let crash = crashIn(other, 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 2\n\tat Main.get(Main.java:8)\n\tat Main.main(Main.java:5)\n');
  has(crash.explanation, "grid[y][x] has two indexes");
  lacks(crash.explanation, "the second index, x, picks the column");
  const diagonal = ["public class Main {", "    public static void main(String[] args) {", "        int[][] grid = new int[3][3];", "        int sum = 0;", "        for (int i = 0; i <= grid.length; i++) {", "            sum += grid[i][i];", "        }", "    }", "}"];
  crash = crashIn(diagonal, 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3\n\tat Main.main(Main.java:6)\n');
  has(crash.explanation, "Index 3 is one past the end: a loop with <= length instead of < length");
});

test("a negative capacity names the class that was created, and an array created as Object[] and cast", () => {
  let crash = explainCrash('Exception in thread "main" java.lang.IllegalArgumentException: Illegal initial capacity: -1\n\tat java.base/java.util.HashMap.<init>(HashMap.java:447)\n\tat java.base/java.util.HashMap.<init>(HashMap.java:470)\n\tat java.base/java.util.HashSet.<init>(HashSet.java:154)\n\tat Main.main(Main.java:5)\n');
  has(crash.explanation, "The program created a set with the starting capacity -1", "new HashSet<>(...)");
  crash = explainCrash('Exception in thread "main" java.lang.IllegalArgumentException: Illegal Capacity: -1\n\tat java.base/java.util.Hashtable.<init>(Hashtable.java:188)\n\tat java.base/java.util.Hashtable.<init>(Hashtable.java:209)\n\tat Main.main(Main.java:5)\n');
  has(crash.explanation, "a map", "new Hashtable<>(...)");
  const cce = (to) => `Exception in thread "main" java.lang.ClassCastException: class [Ljava.lang.Object; cannot be cast to class ${to} (...)\n`;
  crash = crashIn(["public class Main {", "    public static void main(String[] args) {", "        String[] names = (String[]) new Object[3];", "    }", "}"], `${cce("[Ljava.lang.String;")}\tat Main.main(Main.java:3)\n`);
  has(crash.explanation, "An array keeps the type it was created with", "new String[3]");
  lacks(crash.explanation, "generic class", "give one value at a time");
  const map = ["public class Main {", "    public static void main(String[] args) {", "        new OwnMap<String, Integer>();", "    }", "}", "class OwnMap<K, V> {", "    class Node {", "        K key;", "    }", "    private Node[] buckets;", "    public OwnMap() {", "        this.buckets = (Node[]) new Object[16];", "    }", "}"];
  crash = crashIn(map, `${cce("[LOwnMap$Node;")}\tat OwnMap.<init>(Main.java:12)\n\tat Main.main(Main.java:3)\n`);
  has(crash.explanation, "new OwnMap.Node[16]");
  const sorted = ["public class Main {", "    public static void main(String[] args) {", "        new Sorted<String>();", "    }", "}", "class Sorted<T extends Comparable<T>> {", "    private T[] items;", "    Sorted() {", "        this.items = (T[]) new Object[4];", "    }", "}"];
  crash = crashIn(sorted, `${cce("[Ljava.lang.Comparable;")}\tat Sorted.<init>(Main.java:9)\n\tat Main.main(Main.java:3)\n`);
  has(crash.explanation, "T extends Comparable", "(T[]) new Comparable[4]");
});

// ---- Part 13: JavaFX, with Java Arena's practice version of it (engine/libraries/javafx) ----

const FX_IMPORTS = ["import javafx.application.Application;", "import javafx.scene.Scene;", "import javafx.scene.control.Button;", "import javafx.scene.control.Label;", "import javafx.scene.control.TextField;", "import javafx.scene.layout.GridPane;", "import javafx.scene.layout.VBox;", "import javafx.stage.Stage;"];
/** A JavaFX program: the imports above, then a class Main extends Application whose start holds `body`. */
const fxProgram = (body, { imports = FX_IMPORTS, header = "public class Main extends Application {", extra = [] } = {}) =>
  program({ "Main.java": [...imports, "", header, "    @Override", "    public void start(Stage stage) {", ...body.map((l) => `        ${l}`), "    }", ...extra, "}"] });
/** The line of a file that holds some text (1-based). */
const lineOf = (files, text, file = "Main.java") => files.find((f) => f.path === file).text.split("\n").findIndex((l) => l.includes(text)) + 1;
/** The explanation of javac's diagnostic on the line that holds `text`, with the caret where `at` starts. */
const fxExplain = (files, text, at, code, message) => explain(files, "Main.java", lineOf(files, text), at, code, message);
const NOT_FOUND = "compiler.err.cant.resolve.location";
const NOT_FOUND_CALL = "compiler.err.cant.resolve.location.args";

test("a JavaFX class without its import gets the exact import line, and a star import of another package is named", () => {
  const files = fxProgram(['Button button = new Button("Add");', "VBox box = new VBox(10, button);", "box.setPadding(new Insets(10));", "box.setAlignment(Pos.CENTER);", "button.setOnAction((ActionEvent e) -> box.setDisable(true));"], {
    imports: ["import javafx.application.Application;", "import javafx.scene.control.*;", "import javafx.stage.Stage;"],
  });
  has(fxExplain(files, "VBox box", "VBox", NOT_FOUND, "cannot find symbol\n  symbol:   class VBox\n  location: class Main"), "import javafx.scene.layout.VBox;", "(import javafx.scene.control.*; covers only javafx.scene.control itself, not javafx.scene.layout.)");
  has(fxExplain(files, "Insets", "Insets", NOT_FOUND, "cannot find symbol\n  symbol:   class Insets\n  location: class Main"), "To use Insets, import it at the top of the file: import javafx.geometry.Insets;");
  has(fxExplain(files, "Pos.CENTER", "Pos", NOT_FOUND, "cannot find symbol\n  symbol:   variable Pos\n  location: class Main"), "import javafx.geometry.Pos;");
  has(fxExplain(files, "ActionEvent", "ActionEvent", NOT_FOUND, "cannot find symbol\n  symbol:   class ActionEvent\n  location: class Main"), "import javafx.event.ActionEvent;");
  // In a class's header (extends Application) javac names no location.
  const header = program({ "Main.java": ["import javafx.stage.Stage;", "", "public class Main extends Application {", "}"] });
  has(explain(header, "Main.java", 3, "Application", "compiler.err.cant.resolve", "cannot find symbol\n  symbol: class Application"), "import javafx.application.Application;");
  // Node is a word of its own too: only a program that uses JavaFX means JavaFX's Node.
  const list = program({ "Main.java": ["public class Main {", "    private Node first;", "}"] });
  lacks(explain(list, "Main.java", 2, "Node", NOT_FOUND, "cannot find symbol\n  symbol:   class Node\n  location: class Main"), "javafx");
  // A list of the program's own Node class: a value of the wrong type is about that list, not about panes.
  const nodes = program({ "Main.java": ["import java.util.ArrayList;", "import java.util.List;", "", "public class Main {", "    public static void main(String[] args) {", "        List<Node> nodes = new ArrayList<>();", "        nodes.add(5);", "    }", "}", "class Node {", "}"] });
  lacks(explain(nodes, "Main.java", 7, "5)", "compiler.err.cant.apply.symbols", "incompatible types: int cannot be converted to Node"), "pane", "JavaFX");
});

test("a JavaFX class, package or method that the practice version doesn't have says so, without denying real JavaFX has it", () => {
  const files = fxProgram(['CheckBox box = new CheckBox("Ready");', "Buton add = null;", 'Button button = new Button("Add");', "button.setOnMouseMoved(e -> button.setText(\"x\"));", "button.setOnAcion(e -> button.setText(\"y\"));", "button.setMinWidth(100);"], {
    imports: ["import javafx.application.Application;", "import javafx.scene.control.*;", "import javafx.scene.effect.DropShadow;", "import javafx.scene.contol.Label;", "import javafx.scene.layout.Button;", "import javafx.stage.Stage;"],
  });
  const checkBox = fxExplain(files, "CheckBox box", "CheckBox", NOT_FOUND, "cannot find symbol\n  symbol:   class CheckBox\n  location: class Main");
  has(checkBox, "CheckBox is part of real JavaFX (javafx.scene.control.CheckBox), but Java Arena's practice version of JavaFX doesn't have it: it has only the classes and methods its lessons use.", "Its controls are Label, Button, TextField, PasswordField, TextArea and Slider.");
  has(fxExplain(files, "Buton", "Buton", NOT_FOUND, "cannot find symbol\n  symbol:   class Buton\n  location: class Main"), "Did you mean Button?");
  has(fxExplain(files, "effect", "DropShadow", "compiler.err.doesnt.exist", "package javafx.scene.effect does not exist"), "DropShadow (javafx.scene.effect.DropShadow) is part of real JavaFX, but Java Arena's practice version of JavaFX doesn't have the package javafx.scene.effect", "turned with setRotate", "a Canvas and its GraphicsContext");
  has(fxExplain(files, "contol", "Label", "compiler.err.doesnt.exist", "package javafx.scene.contol does not exist"), "Did you mean javafx.scene.control?", "import javafx.scene.control.Label;");
  has(fxExplain(files, "layout.Button", "Button", NOT_FOUND, "cannot find symbol\n  symbol:   class Button\n  location: package javafx.scene.layout"), "Button isn't in javafx.scene.layout: it's in javafx.scene.control. Write import javafx.scene.control.Button;");
  const keys = fxExplain(files, "setOnMouseMoved", ".setOnMouseMoved", NOT_FOUND_CALL, 'cannot find symbol\n  symbol:   method setOnMouseMoved((e)->butt[...]("x"))\n  location: variable button of type Button');
  has(keys, "Java Arena's practice version of JavaFX has no setOnMouseMoved: of the events, it has setOnAction", "setOnMouseClicked", "are part of real JavaFX but not of this version", "To react to a click, use button.setOnAction(e -> ...).");
  has(fxExplain(files, "setOnAcion", ".setOnAcion", NOT_FOUND_CALL, 'cannot find symbol\n  symbol:   method setOnAcion((e)->butt[...]("y"))\n  location: variable button of type Button'), "Did you mean setOnAction?");
  has(fxExplain(files, "setMinWidth", ".setMinWidth", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method setMinWidth(int)\n  location: variable button of type Button"), "Java Arena's practice version of JavaFX has no method setMinWidth(...) in Button: it has only the classes and methods its lessons use", "setOnAction");
  // A program that doesn't use JavaFX: CheckBox may be anything.
  const plain = program({ "Main.java": ["public class Main {", "    private CheckBox box;", "}"] });
  assert.equal(explain(plain, "Main.java", 2, "CheckBox", NOT_FOUND, "cannot find symbol\n  symbol:   class CheckBox\n  location: class Main"), "Java doesn't know a class with this name. Check the spelling and capital letters, and whether it needs an import at the top of the file.");
});

test("launch with a class that doesn't extend Application, and a class that extends it without start(Stage)", () => {
  const helper = program({ "Main.java": ["import javafx.application.Application;", "", "public class Main {", "    public static void main(String[] args) {", "        Application.launch(Main.class, args);", "        launch(args);", "    }", "}"] });
  const launchMessage = "no suitable method found for launch(Class<Main>,String[])\n    method Application.launch(Class<? extends Application>,String...) is not applicable\n      (argument mismatch; Class<Main> cannot be converted to Class<? extends Application>)\n    method Application.launch(String...) is not applicable\n      (varargs mismatch; Class<Main> cannot be converted to String)";
  has(explain(helper, "Main.java", 5, ".launch", "compiler.err.cant.apply.symbols", launchMessage), "launch(Main.class) starts Main as a JavaFX program, so Main must extend Application, and it doesn't", "public class Main extends Application");
  has(explain(helper, "Main.java", 6, "launch", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method launch(String[])\n  location: class Main"), "launch is a method of Application, and Main doesn't extend Application");
  const two = program({ "Main.java": ["import javafx.application.Application;", "", "public class Main {", "    public static void main(String[] args) {", "        launch(args);", "    }", "}", "class App extends Application {", "    public void Start(javafx.stage.Stage stage) {", "    }", "}"] });
  has(explain(two, "Main.java", 5, "launch", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method launch(String[])\n  location: class Main"), "To start App, the class that extends Application, write Application.launch(App.class, args)");
  const abstractStart = "App is not abstract and does not override abstract method start(Stage) in Application";
  has(explain(two, "Main.java", 8, "class", "compiler.err.does.not.override.abstract", abstractStart), "App has a method Start, but JavaFX calls only a method named exactly start", "rename Start to start");
  const noStart = program({ "Main.java": ["import javafx.application.Application;", "", "public class Main extends Application {", "}"] });
  has(explain(noStart, "Main.java", 3, "Main", "compiler.err.does.not.override.abstract", "Main is not abstract and does not override abstract method start(Stage) in Application"), "Main extends Application, so it must have the method start", "@Override public void start(Stage stage) { ... } (with import javafx.stage.Stage;)");
  // @Override start(Stage) in a class that doesn't extend Application.
  const separate = fxProgram(["stage.show();"], { header: "public class Main {" });
  has(explain(separate, "Main.java", lineOf(separate, "@Override"), "@Override", "compiler.err.method.does.not.override.superclass", "method does not override or implement a method from a supertype"), "start(Stage) is the method JavaFX calls in a class that extends Application, and Main doesn't extend Application", "Write public class Main extends Application.");
});

test("start, init and stop may pass a checked exception on, since Application's say throws Exception", () => {
  const files = fxProgram(['Label label = new Label(Files.readString(Path.of("note.txt")));', "stage.show();"], { imports: ["import java.nio.file.Files;", "import java.nio.file.Path;", ...FX_IMPORTS] });
  const note = fxExplain(files, "readString", "(Path", UNREPORTED, "unreported exception IOException; must be caught or declared to be thrown");
  has(note, "Application's start says throws Exception, so start may say so too: add throws IOException to the header of start: public void start(Stage stage) throws IOException", 'JavaFX prints "Exception in Application start method"');
  lacks(note, "can't pass IOException on");
});

test("an event handler or a change listener that changes a local variable: keep the value in an instance variable", () => {
  const files = fxProgram(['Button button = new Button("Add");', "int clicks = 0;", "button.setOnAction(e -> {", "    clicks++;", '    button.setText("Clicks: " + clicks);', "});", 'String text = "";', "TextField field = new TextField();", "field.textProperty().addListener((change, oldValue, newValue) -> {", "    text = newValue;", "});"]);
  const lambda = "local variables referenced from a lambda expression must be final or effectively final";
  const handler = fxExplain(files, "clicks++", "clicks", "compiler.err.cant.ref.non.effectively.final.var", lambda);
  has(handler, "clicks is a local variable of start, and the event handler given to setOnAction changes it", "declare private int clicks = 0; in the class, outside start, and remove int clicks = 0; from start");
  lacks(handler, "stream", "for-each");
  has(fxExplain(files, '"Clicks: "', "clicks)", "compiler.err.cant.ref.non.effectively.final.var", lambda), "an instance variable");
  has(fxExplain(files, "text = newValue", "text", "compiler.err.cant.ref.non.effectively.final.var", lambda), "the change listener given to addListener changes it", 'declare private String text = ""; in the class');
  // An inner class new EventHandler<ActionEvent>() { ... }.
  const inner = fxProgram(['Button button = new Button("Add");', "int clicks = 0;", "button.setOnAction(new EventHandler<ActionEvent>() {", "    @Override", "    public void handle(ActionEvent event) {", "        clicks = clicks + 1;", "    }", "});"], { imports: [...FX_IMPORTS, "import javafx.event.ActionEvent;", "import javafx.event.EventHandler;"] });
  has(fxExplain(inner, "clicks = clicks + 1", "clicks", "compiler.err.cant.ref.non.effectively.final.var", "local variables referenced from an inner class must be final or effectively final"), "the event handler given to setOnAction changes it: code in an inner class can only use", "private int clicks = 0;");
  // A handler that only uses a variable that changes elsewhere: copy it, as before.
  const copy = fxProgram(['Button button = new Button("Add");', 'String message = "Hello";', 'message = message + "!";', "button.setOnAction(e -> button.setText(message));"]);
  has(fxExplain(copy, "setText(message)", "message)", "compiler.err.cant.ref.non.effectively.final.var", lambda), "String messageCopy = message;");
});

test("a handler with the wrong number of parameters, code that runs right away, and a value that isn't a handler", () => {
  const files = fxProgram(['Button button = new Button("Add");', "TextField field = new TextField();", 'button.setOnAction(() -> button.setText("x"));', "field.textProperty().addListener((change, newValue) -> button.setText(newValue));", 'button.setOnAction(button.setText("y"));', 'button.setOnAction("label");', "button.setOnAction(this::handle);"], { extra: ["", "    private void handle() {", "    }"] });
  const params = "incompatible types: incompatible parameter types in lambda expression";
  has(fxExplain(files, "() ->", '("x")', "compiler.err.cant.apply.symbol", params), "setOnAction needs an event handler: a lambda with one parameter, the event", "This lambda has none", 'e -> button.setText("x")');
  has(fxExplain(files, "(change, newValue)", "(change", "compiler.err.cant.apply.symbol", params), "addListener needs a change listener: a lambda with three parameters", "(change, oldValue, newValue) -> button.setText(newValue)");
  const followOn = "incompatible types: T cannot be converted to String\n  where T is a type-variable:\n    T extends Object declared in interface ObservableValue";
  has(fxExplain(files, "(change, newValue)", "newValue))", "compiler.err.cant.apply.symbol", followOn), "This error follows from the listener's parameters");
  has(fxExplain(files, 'setText("y")', '("y")', "compiler.err.void.not.allowed.here", "'void' type not allowed here"), "setOnAction takes an event handler: code to run later, each time button is clicked", 'button.setOnAction(e -> button.setText("y"));');
  has(fxExplain(files, 'setOnAction("label")', '"label"', "compiler.err.cant.apply.symbol", "incompatible types: String cannot be converted to EventHandler<ActionEvent>"), '"label" is a String, not code to run');
  const reference = "incompatible types: invalid method reference\n    method handle in class Main cannot be applied to given types\n      required: no arguments\n      found:    ActionEvent\n      reason: actual and formal argument lists differ in length";
  has(fxExplain(files, "this::handle", "this::handle", "compiler.err.cant.apply.symbol", reference), "but handle takes no parameters", "private void handle(ActionEvent event)", "button.setOnAction(e -> handle());");
});

test("the children list: add with several nodes, a GridPane's cell, other kinds of list, setScene and setText with the wrong value", () => {
  const files = fxProgram(['Button button = new Button("Add");', 'Label label = new Label("0");', "VBox box = new VBox();", "box.getChildren().add(button, label);", "GridPane grid = new GridPane();", "grid.getChildren().add(button, 0, 0);", "ArrayList<Node> list = box.getChildren();", "List<Button> buttons = box.getChildren();", "stage.setScene(box);", "label.setText(5);", "button.getChildren().add(label);", "box.add(label);"], { imports: [...FX_IMPORTS, "import javafx.scene.Node;", "import java.util.ArrayList;", "import java.util.List;"] });
  has(fxExplain(files, "add(button, label)", "button,", "compiler.err.cant.apply.symbols", "incompatible types: Button cannot be converted to int"), "use addAll: box.getChildren().addAll(button, label)");
  const cell = "no suitable method found for add(Button,int,int)\n    method List.add(Node) is not applicable\n      (actual and formal argument lists differ in length)\n    method List.add(int,Node) is not applicable\n      (actual and formal argument lists differ in length)";
  has(fxExplain(files, "grid.getChildren()", ".add", "compiler.err.cant.apply.symbols", cell), "A GridPane places a node in a cell with its own add", "grid.add(button, 0, 0)");
  has(fxExplain(files, "ArrayList<Node>", "();", "compiler.err.prob.found.req", "incompatible types: ObservableList<Node> cannot be converted to ArrayList<Node>"), "getChildren() gives an ObservableList<Node>", "Declare the variable as ObservableList<Node> (with import javafx.collections.ObservableList;), or as List<Node>");
  has(fxExplain(files, "List<Button>", "();", "compiler.err.prob.found.req", "incompatible types: ObservableList<Node> cannot be converted to List<Button>"), "getChildren() gives a list of Node", "a List<Button>");
  has(fxExplain(files, "setScene(box)", "box)", "compiler.err.cant.apply.symbol", "incompatible types: VBox cannot be converted to Scene"), "setScene takes a Scene, and box is a VBox", "stage.setScene(new Scene(box));");
  has(fxExplain(files, "setText(5)", "5)", "compiler.err.cant.apply.symbol", "incompatible types: int cannot be converted to String"), 'label.setText("" + 5)');
  has(fxExplain(files, "button.getChildren()", ".getChildren", "compiler.err.report.access", "getChildren() has protected access in Parent"), "button is a Button, and a Button can't hold other nodes", "new HBox(button, ...)");
  lacks(fxExplain(files, "button.getChildren()", ".getChildren", "compiler.err.report.access", "getChildren() has protected access in Parent"), "make it public in Parent");
  has(fxExplain(files, "box.add(label)", ".add", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method add(Label)\n  location: variable box of type VBox"), "a pane keeps its nodes in its list of children", "box.getChildren().add(...)");
  const empty = fxProgram(["stage.setScene(new Scene());"]);
  const constructors = "no suitable constructor found for Scene(no arguments)\n    constructor Scene.Scene(Parent) is not applicable\n      (actual and formal argument lists differ in length)\n    constructor Scene.Scene(Parent,double,double) is not applicable\n      (actual and formal argument lists differ in length)";
  has(fxExplain(empty, "new Scene()", "new", "compiler.err.cant.apply.symbols", constructors), "new Scene(root) or new Scene(root, 300, 200)");
});

test("a Node from getChildren() used as the Button it holds: Java goes by the type, so keep the Button or cast", () => {
  const files = fxProgram(['Button button = new Button("Add");', "VBox box = new VBox(button);", "Node first = box.getChildren().get(0);", 'first.setText("Changed");', "Button again = box.getChildren().get(0);", "for (Button b : box.getChildren()) {", "}"], { imports: [...FX_IMPORTS, "import javafx.scene.Node;"] });
  const setText = fxExplain(files, "first.setText", ".setText", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method setText(String)\n  location: variable first of type Node");
  has(setText, "first is a Node, and Node has no method setText(...)", "Java goes by the variable's type, Node", "getChildren().get(...) gives a Node", "if (first instanceof Label) { Label label = (Label) first; label.setText(...); }");
  has(fxExplain(files, "Button again", "(0)", "compiler.err.prob.found.req", "incompatible types: Node cannot be converted to Button"), "getChildren().get(...) gives a Node", "(Button) box.getChildren().get(0)");
  has(fxExplain(files, "for (Button b", "()) {", "compiler.err.prob.found.req", "incompatible types: Node cannot be converted to Button"), "for (Node node : box.getChildren()) { if (node instanceof Button) { Button button = (Button) node; ... } }");
});

test("a shape's own method through a Shape or Node variable: Java goes by the type, so keep the shape or cast; a Canvas's setFill is its GraphicsContext's", () => {
  const imports = [...FX_IMPORTS, "import javafx.scene.Node;", "import javafx.scene.layout.Pane;", "import javafx.scene.paint.Color;", "import javafx.scene.shape.Circle;", "import javafx.scene.shape.Shape;", "import javafx.scene.canvas.Canvas;"];
  const files = fxProgram(["Shape s = new Circle(10);", "s.setRadius(5);", "Pane pane = new Pane(s);", "Node n = pane.getChildren().get(0);", "n.setFill(Color.RED);", "Canvas canvas = new Canvas(100, 100);", "canvas.setFill(Color.RED);"], { imports });
  const radius = fxExplain(files, "s.setRadius", ".setRadius", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method setRadius(int)\n  location: variable s of type Shape");
  has(radius, "s is a Shape, and Shape has no method setRadius(...)", "Circle has it, but Java goes by the variable's type, Shape", "Circle circle = new Circle(...)", "if (s instanceof Circle) { Circle circle = (Circle) s; circle.setRadius(...); }");
  const fill = fxExplain(files, "n.setFill", ".setFill", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method setFill(Color)\n  location: variable n of type Node");
  has(fill, "n is a Node, and Node has no method setFill(...)", "Polygon, Circle, Rectangle, Line and Text have it, but Java goes by the variable's type, Node", "getChildren().get(...) gives a Node", "Polygon polygon = new Polygon(...)");
  lacks(fill, "Shape shape = new Shape");
  const canvas = fxExplain(files, "canvas.setFill", ".setFill", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method setFill(Color)\n  location: variable canvas of type Canvas");
  has(canvas, "canvas is a Canvas, and Canvas has no method setFill(...): setFill is a method of GraphicsContext, the canvas's drawing tools", "GraphicsContext gc = canvas.getGraphicsContext2D(); gc.setFill(...);");
});

/** What JavaFX's launch prints when start (or init, stop, the constructor) throws: the wrapper, then the cause. */
const fxWrapped = (head, cause, frames) =>
  `Exception in Application start method\nException in thread "main" java.lang.RuntimeException: ${head}\n\tat arena.fx.Session$Launch.session(Session.java:199)\n\tat java.base/java.lang.Thread.run(Thread.java:1583)\nCaused by: ${cause}\n${frames}\t... 1 more\n`;

test('"Exception in Application start method": the cause is the real problem, at its line; a node added twice; no constructor', () => {
  const lines = ["import javafx.application.Application;", "import javafx.scene.Scene;", "import javafx.scene.control.Button;", "import javafx.scene.layout.HBox;", "import javafx.stage.Stage;", "", "public class Main extends Application {", "    @Override", "    public void start(Stage stage) {", '        Button button = new Button("Add");', "        HBox box = new HBox(button, button);", "    }", "}"];
  const stderr = fxWrapped("Exception in Application start method", "java.lang.IllegalArgumentException: Children: duplicate children added: parent = HBox@6344e235", "\tat javafx.scene.Parent$Children.check(Parent.java:83)\n\tat javafx.scene.layout.HBox.<init>(HBox.java:20)\n\tat Main.start(Main.java:11)\n\tat arena.fx.Session$FxThread.run(Session.java:237)\n");
  const crash = crashIn(lines, stderr);
  assert.equal(crash.exception, "IllegalArgumentException");
  assert.equal(crash.line, 11);
  assert.equal(crash.placed, true);
  has(crash.explanation, 'Your start method threw it while it built the window, so JavaFX printed "Exception in Application start method"', 'whose cause (after "Caused by:") is this exception. The cause is the real problem, and its first line in your code is Main.java, line 11, in start.', "The program added a node to an HBox that already holds it: button is already one of its children", "create two nodes, as in two new Button(...)");
  lacks(crash.explanation, "Java's own");
  // Thrown in an event handler (JavaFX goes on, and the grader passes handler: true): no wrapper, and the note says the handler runs again.
  const handler = explainCrash('Exception in thread "main" java.lang.IllegalArgumentException: Children: duplicate children added: parent = HBox@62482e0d\n\tat javafx.scene.Parent$Children.check(Parent.java:89)\n\tat Main.lambda$start$0(Main.java:11)\n\tat javafx.scene.control.Button.fire(Button.java:25)\n', program({ "Main.java": lines }), { handler: true });
  has(handler.explanation, "This happened in an event handler, which runs again each time its event happens");
  lacks(handler.explanation, "Exception in Application");
  // A constructor with parameters: JavaFX can't create the object.
  const ctor = ["import javafx.application.Application;", "import javafx.stage.Stage;", "", "public class Main extends Application {", "    public Main(String title) {", "    }", "    public void start(Stage stage) {", "    }", "}"];
  const noCtor = crashIn(ctor, 'Exception in Application constructor\nException in thread "main" java.lang.RuntimeException: Unable to construct Application instance: class Main\n\tat arena.fx.Session$Launch.session(Session.java:146)\nCaused by: java.lang.NoSuchMethodException: Main.<init>()\n\tat java.base/java.lang.Class.getConstructor0(Class.java:3763)\n\t... 1 more\n');
  has(noCtor.explanation, "JavaFX couldn't create your Main object", "its constructor takes (String title). Remove the parameters");
  // A NullPointerException in init: its own explanation, after the wrapper's.
  const init = crashIn(["public class Main extends javafx.application.Application {", "    private String name;", "    public void init() {", "        System.out.println(name.length());", "    }", "}"], fxWrapped("Exception in Application init method", 'java.lang.NullPointerException: Cannot invoke "String.length()" because "this.name" is null', "\tat Main.init(Main.java:4)\n").replace("start method\n", "init method\n"));
  has(init.explanation, "Your init method threw it, before start", "Main.java, line 4, in init", "the instance variable name holds no object");
});

test("a Main that extends Application without a usable main: the JDK's launcher looks for real JavaFX, and the note says what main it needs", () => {
  // The JDK's launcher (and the browser engine, which hands such a class to it) prints this for a
  // missing main, and also for a misspelled, non-public or non-static one, or one without String[].
  const crash = explainCrash("Error: JavaFX runtime components are missing, and are required to run this application\n");
  assert.equal(crash.exception, "no main method");
  assert.equal(crash.line, null);
  has(crash.explanation, "Java Arena starts every program at public static void main(String[] args)", "your Main class extends Application", "public static void main(String[] args) { launch(Main.class); }", "Check the spelling of main, and that it is public static void with a String[] parameter", "Real JavaFX started from the module path can start an Application class without main");
  lacks(crash.explanation, "System.exit");
});

test("an exception that escaped an event handler (handler: true): the same explanation, but the program didn't stop", () => {
  const lines = ["import javafx.application.Application;", "import javafx.scene.control.Button;", "import javafx.stage.Stage;", "", "public class Main extends Application {", "    public void start(Stage stage) {", '        Button b = new Button("B");', "        b.setOnAction(e -> {", '            throw new IllegalStateException("closed");', "        });", "    }", "}"];
  const stderr = 'Exception in thread "main" java.lang.IllegalStateException: closed\n\tat Main.lambda$start$0(Main.java:9)\n\tat javafx.scene.control.Button.fire(Button.java:25)\n';
  has(crashIn(lines, stderr).explanation, "with the throw in start (Main.java, line 9), and nothing caught it, so the program stopped.");
  const handler = explainCrash(stderr, program({ "Main.java": lines }), { handler: true });
  has(handler.explanation, "with the throw in start (Main.java, line 9), and nothing in the handler caught it.", "Its message says why: closed.");
  lacks(handler.explanation, "stopped");
  const library = explainCrash('Exception in thread "main" java.util.EmptyStackException\n\tat java.base/java.util.Stack.peek(Stack.java:103)\n\tat java.base/java.util.Stack.pop(Stack.java:85)\n\tat Main.lambda$start$0(Main.java:9)\n', program({ "Main.java": lines }), { handler: true });
  assert.equal(library.explanation, "Nothing in the handler caught it.");
});

test("launch in a class that isn't an Application, launch twice, and a null child", () => {
  let crash = crashIn(["public class Main {", "    public static void main(String[] args) {", "        javafx.application.Application.launch(args);", "    }", "}"], 'Exception in thread "main" java.lang.RuntimeException: Error: class Main is not a subclass of javafx.application.Application\n\tat javafx.application.Application.launch(Application.java:48)\n\tat Main.main(Main.java:3)\n');
  has(crash.explanation, "launch(args) starts the class whose main calls it, here Main, as a JavaFX program, so Main must extend Application");
  crash = explainCrash('Exception in thread "main" java.lang.IllegalStateException: Application launch must not be called more than once\n\tat arena.fx.Session.launch(Session.java:74)\n\tat javafx.application.Application.launch(Application.java:50)\n\tat Main.main(Main.java:12)\n');
  has(crash.explanation, "it can run only once in a program", "Call launch once");
  crash = crashIn(["public class Main {", "    private javafx.scene.control.Button button;", "    void build(javafx.scene.layout.VBox box) {", "        box.getChildren().add(button);", "    }", "}"], 'Exception in thread "main" java.lang.NullPointerException: Children: child node is null: parent = VBox@557f61f9\n\tat javafx.scene.Parent$Children.check(Parent.java:74)\n\tat Main.build(Main.java:4)\n');
  has(crash.explanation, "The program added null to the children of a VBox: button holds no node yet");
});

test("empty text turned into a number in a JavaFX program: a text field read in a handler or in start, a piece after split, and the input", () => {
  const head = ["import javafx.application.Application;", "import javafx.scene.Scene;", "import javafx.scene.control.*;", "import javafx.scene.layout.VBox;", "import javafx.stage.Stage;", "", "public class Main extends Application {", "    public void start(Stage stage) {", "        TextField field = new TextField();", '        Button add = new Button("Add");'];
  const tail = ["        stage.setScene(new Scene(new VBox(field, add)));", "        stage.show();", "    }", "}"];
  const nfe = (line, method = "lambda$start$0", message = 'For input string: ""') =>
    `Exception in thread "main" java.lang.NumberFormatException: ${message}\n\tat java.base/java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)\n\tat java.base/java.lang.Integer.parseInt(Integer.java:672)\n\tat java.base/java.lang.Integer.valueOf(Integer.java:989)\n\tat Main.${method}(Main.java:${line})\n\tat javafx.scene.control.Button.fire(Button.java:25)\n`;
  // getText() on the line, in a handler: the field is empty until something is typed.
  const onLine = program({ "Main.java": [...head, "        add.setOnAction(e -> {", "            int number = Integer.valueOf(field.getText());", "        });", ...tail] });
  const direct = explainCrash(nfe(12), onLine, { handler: true });
  has(direct.explanation, "The program tried to turn empty text into a number. The text came from a text field, and getText() gives \"\" until something is typed.");
  lacks(direct.explanation, "nextLine", "split");
  // Through a variable that holds the field's text; Double.valueOf says "empty String".
  const viaVariable = program({ "Main.java": [...head, "        add.setOnAction(e -> {", "            String text = field.getText();", "            double number = Double.valueOf(text);", "        });", ...tail] });
  has(explainCrash(nfe(13, "lambda$start$0", "empty String"), viaVariable, { handler: true }).explanation, "The text came from a text field, and getText() gives \"\" until something is typed.");
  // Read in start: nobody has typed yet, so the field is always empty there.
  const inStart = program({ "Main.java": [...head, "        int number = Integer.valueOf(field.getText());", ...tail] });
  const start = explainCrash(fxWrapped("Exception in Application start method", 'java.lang.NumberFormatException: For input string: ""', "\tat java.base/java.lang.Integer.parseInt(Integer.java:672)\n\tat java.base/java.lang.Integer.valueOf(Integer.java:989)\n\tat Main.start(Main.java:11)\n\tat arena.fx.Session$FxThread.run(Session.java:237)\n"), inStart);
  has(start.explanation, "read in start: start runs before the user types anything, so a field read there is always empty", "Read the field in the event handler instead");
  lacks(start.explanation, "nextLine");
  // A piece after split: a field that isn't empty can give one too, so the note doesn't blame an empty field.
  const split = program({ "Main.java": [...head, "        add.setOnAction(e -> {", '            for (String piece : field.getText().split(",")) {', "                int number = Integer.valueOf(piece);", "            }", "        });", ...tail] });
  const pieces = explainCrash(nfe(13), split, { handler: true });
  has(pieces.explanation, 'An empty piece after split can cause this, as when "1,,2" is split at ","');
  lacks(pieces.explanation, "getText() gives", "nextLine");
  // A handler line that shows neither: an empty field is the likely cause.
  const other = program({ "Main.java": [...head, "        add.setOnAction(e -> {", "            int number = Integer.valueOf(read(field));", "        });", ...tail.slice(0, 3), "    static String read(TextField f) { return f.getText(); }", "}"] });
  has(explainCrash(nfe(12), other, { handler: true }).explanation, 'In an event handler, it often comes from an empty text field: getText() gives "" until something is typed.');
  // A console program keeps the input's explanation.
  const scanner = crashIn(["import java.util.Scanner;", "public class Main {", "    public static void main(String[] args) {", "        Scanner scanner = new Scanner(System.in);", "        int number = Integer.valueOf(scanner.nextLine());", "    }", "}"], nfe(5, "main"));
  has(scanner.explanation, "An empty line read with nextLine(), or an empty piece after split, can cause this.");
});

test("a layout given to a second scene, and a node in a pane made a scene's root: explained without the node's @hash", () => {
  const lines = ["import javafx.application.Application;", "import javafx.scene.Scene;", "import javafx.scene.control.Button;", "import javafx.scene.layout.*;", "import javafx.stage.Stage;", "", "public class Main extends Application {", "    public void start(Stage stage) {", "        VBox menu = new VBox();", '        Button back = new Button("Back");', "        back.setOnAction(e -> stage.setScene(new Scene(menu)));", "        stage.setScene(new Scene(menu));", "        stage.show();", "    }", "}"];
  const another = 'Exception in thread "main" java.lang.IllegalArgumentException: VBox@59721f8[styleClass=root]is already set as root of another scene\n\tat javafx.scene.Scene.attach(Scene.java:39)\n\tat javafx.scene.Scene.<init>(Scene.java:18)\n\tat Main.lambda$start$0(Main.java:11)\n\tat javafx.scene.control.Button.fire(Button.java:25)\n';
  const handler = explainCrash(another, program({ "Main.java": lines }), { handler: true });
  has(handler.explanation, "The program gave a scene a root, a VBox, that is already the root of another scene. A layout can be the root of only one scene", "Make each scene once, in start, keep it in a variable, and switch the window to it with stage.setScene(thatScene).", "setRoot", "This happened in an event handler, which runs again each time its event happens");
  lacks(handler.explanation, "@", "styleClass", "Java's own");
  const inMain = crashIn(lines, another.replace("Main.lambda$start$0(Main.java:11)", "Main.start(Main.java:12)"));
  lacks(inMain.explanation, "event handler", "@");
  const inPane = crashIn(lines, 'Exception in thread "main" java.lang.IllegalArgumentException: VBox@4003b52bis already inside a scene-graph and cannot be set as root\n\tat javafx.scene.Scene.attach(Scene.java:36)\n\tat javafx.scene.Scene.<init>(Scene.java:18)\n\tat Main.start(Main.java:12)\n');
  has(inPane.explanation, "The program made a VBox the root of a scene (with new Scene(...) or setRoot), but it is already inside a pane", "remove it from that pane first");
  lacks(inPane.explanation, "@", "Java's own");
});

test("Application.Parameters, what getParameters() gives: a wrong method gets its three methods, a near miss gets Did you mean, and no import is made up for it", () => {
  const files = fxProgram(["getParameters().zzz();", "Parameters p = getParameters();", "p.getNamd();", "Application.Parameters q = getParameters();", "q.getRaww();"]);
  const zzz = fxExplain(files, "getParameters().zzz", ".zzz", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method zzz()\n  location: class Parameters");
  has(zzz, "An Application.Parameters, what getParameters() gives, has no method zzz(). It has three methods, as in real JavaFX: getRaw() gives all the arguments, getUnnamed() those that aren't --name=value, and getNamed() the --name=value ones");
  lacks(zzz, "may be missing", "Parameters's", "There is no method");
  has(fxExplain(files, "p.getNamd", ".getNamd", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method getNamd()\n  location: variable p of type Parameters"), "p is an Application.Parameters, what getParameters() gives, and it has no method getNamd(). Did you mean getNamed?");
  has(fxExplain(files, "q.getRaww", ".getRaww", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method getRaww()\n  location: variable q of type Parameters"), "Did you mean getRaw?");
  // Parameters is a class inside Application: an explanation never offers import javafx.application.Parameters; (it doesn't compile).
  const imported = fxProgram(["getParameters().getRaw();"], { imports: [...FX_IMPORTS, "import javafx.application.Parameters;"] });
  const importNote = fxExplain(imported, "import javafx.application.Parameters", "Parameters", NOT_FOUND, "cannot find symbol\n  symbol:   class Parameters\n  location: package javafx.application");
  has(importNote, "Parameters isn't a class of javafx.application of its own, so this import doesn't compile: it's Application.Parameters", "Remove the import.", "in a class that extends Application, write Parameters, with no import of its own");
  lacks(importNote, "import javafx.application.Parameters;", "has no class Parameters");
  const misspelt = fxProgram(["Parameter p = getParameters();"]);
  const typo = fxExplain(misspelt, "Parameter p", "Parameter", NOT_FOUND, "cannot find symbol\n  symbol:   class Parameter\n  location: class Main");
  has(typo, "There is no class Parameter. Did you mean Parameters, the class of what getParameters() gives?");
  lacks(typo, "import javafx.application.Parameters;");
  // A class of the program's own called Parameters: its own methods, not JavaFX's.
  const own = fxProgram(["new Parameters().zzz();"], { extra: ["}", "class Parameters {"] });
  lacks(fxExplain(own, "new Parameters().zzz", ".zzz", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method zzz()\n  location: class Parameters") ?? "", "Application.Parameters");
});

const UNEXPECTED = ["compiler.err.unexpected.type", "unexpected type\n  required: variable\n  found:    value"];
const NOT_A_SETTER = "If the method has a setter to go with it";
const ACTION_SELF = "has no setOnAction: of the events, it has setOnAction";
const MOUSE_KEYS = "are part of real JavaFX but not of this version";

test("setOnAction on a node that has none (only buttons and text fields do here, and in real JavaFX that node has none either), window events, other real events, and a made-up one", () => {
  const files = fxProgram(['Label label = new Label("Hi");', "VBox box = new VBox(label);", "TextArea area = new TextArea();", "HBox row = new HBox();", "label.setOnAction(e -> { });", "box.setOnAction(e -> { });", "area.setOnAction(e -> { });", "row.setOnAction(e -> { });", "stage.setOnAction(e -> { });", "stage.setOnCloseRequest(e -> { });", "label.setOnScroll(e -> { });", "label.setOnClick(e -> { });"], { imports: [...FX_IMPORTS, "import javafx.scene.control.TextArea;", "import javafx.scene.layout.HBox;"] });
  const call = (v, type, method) => fxExplain(files, `${v}.${method}`, `.${method}`, NOT_FOUND_CALL, `cannot find symbol\n  symbol:   method ${method}((e)->{ })\n  location: variable ${v} of type ${type}`);
  const label = call("label", "Label", "setOnAction");
  has(label, "label is a Label, and Label has no method setOnAction(...): in Java Arena's practice version of JavaFX, only buttons and text fields have setOnAction (a click on a Button, or Enter in a TextField), and in real JavaFX a Label doesn't have it either.", "To react to a click, add a Button and use its setOnAction(e -> ...).");
  lacks(label, ACTION_SELF, MOUSE_KEYS, "Mouse");
  const box = call("box", "VBox", "setOnAction");
  has(box, "VBox has no method setOnAction(...): in Java Arena's practice version of JavaFX, only buttons and text fields have setOnAction", "and in real JavaFX a VBox doesn't have it either.", "add a Button");
  lacks(box, ACTION_SELF, MOUSE_KEYS);
  const area = call("area", "TextArea", "setOnAction");
  has(area, "only buttons and text fields have setOnAction", "and in real JavaFX a TextArea doesn't have it either.", "To react to typing, a change listener on the text works: area.textProperty().addListener((observable, oldValue, newValue) -> ...).");
  lacks(area, ACTION_SELF, MOUSE_KEYS);
  // "an HBox", "a Stage": the article goes by how the name is read aloud.
  has(call("row", "HBox", "setOnAction"), "and in real JavaFX an HBox doesn't have it either.");
  has(call("stage", "Stage", "setOnAction"), "and in real JavaFX a Stage doesn't have it either.");
  const close = call("stage", "Stage", "setOnCloseRequest");
  has(close, "Java Arena's practice version of JavaFX has no setOnCloseRequest: its windows have no events of their own", "which are part of real JavaFX", "override stop()");
  lacks(close, "Mouse", "To react to a click", ACTION_SELF);
  has(call("label", "Label", "setOnScroll"), "has no setOnScroll: of the events, it has setOnAction", "Keyboard, scroll and drag-and-drop events", MOUSE_KEYS);
  const made = call("label", "Label", "setOnClick");
  has(made, "has no setOnClick: of the events, it has setOnAction");
  lacks(made, "part of real JavaFX");
});

test("Stage, Button or Node in a program that doesn't use JavaFX: no javafx import, and a near name of the program's own still counts", () => {
  const tent = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", '        Stage tent = new Stage("Blue Tent");', "    }", "}"] });
  const stage = explain(tent, "Main.java", 3, "Stage", NOT_FOUND, "cannot find symbol\n  symbol:   class Stage\n  location: class Main");
  lacks(stage, "import javafx", "JavaFX");
  const game = program({ "Main.java": ["public class Main {", "    private Button start;", "}"] });
  lacks(explain(game, "Main.java", 2, "Button", NOT_FOUND, "cannot find symbol\n  symbol:   class Button\n  location: class Main"), "javafx");
  const near = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", '        Stage tent = new Stage("Blue Tent");', "    }", "}", "class Stag {", "}"] });
  has(explain(near, "Main.java", 3, "Stage", NOT_FOUND, "cannot find symbol\n  symbol:   class Stage\n  location: class Main"), "Did you mean Stag");
  // A JavaFX program with every import forgotten still gets JavaFX's import line.
  const forgot = program({ "Main.java": ["public class Main extends Application {", "    public void start(Stage stage) {", "    }", "}"] });
  has(explain(forgot, "Main.java", 2, "Stage", NOT_FOUND, "cannot find symbol\n  symbol:   class Stage\n  location: class Main"), "import javafx.stage.Stage;");
});

test("= on a value: == written as =, a list's get(i) given a value, ++ on a call, and getChildren() =", () => {
  const files = program({
    "Main.java": [
      "import java.util.ArrayList;",
      "import java.util.List;",
      "",
      "public class Main {",
      "    public static void main(String[] args) {",
      "        List<Integer> list = new ArrayList<>();",
      "        int a = 1;",
      "        int b = 2;",
      "        if (list.size() = 0) {",
      "        }",
      "        while (a + b = 3) {",
      "        }",
      "        boolean ok = a + b = 3;",
      "        list.get(0) = 5;",
      "        list.get(0) += 1;",
      "        list.size()++;",
      "        Math.max(a, b) = 4;",
      "    }",
      "}",
    ],
  });
  const at = (line, caret) => explain(files, "Main.java", line, caret, ...UNEXPECTED);
  const size = at(9, "() = 0");
  has(size, "To compare, use ==", "Write list.size() == 0.");
  lacks(size, NOT_A_SETTER);
  has(at(11, "+ b"), "To compare, use ==", "Write a + b == 3.");
  has(at(13, "+ b"), "Write a + b == 3.");
  const get = at(14, "(0) = 5");
  has(get, "use set: list.set(0, 5);");
  lacks(get, NOT_A_SETTER, "==");
  has(at(15, "(0) +="), "list.set(0, list.get(0) + 1);");
  const plus = at(16, "()++");
  has(plus, "++ changes a variable, and list.size() is a value that a method call gives");
  lacks(plus, "left side of =", NOT_A_SETTER);
  has(at(17, "(a, b)"), "The left side of = must be a variable", NOT_A_SETTER);
  // The children list: its own note still wins.
  const children = fxProgram(["VBox box = new VBox();", "box.getChildren() = null;"]);
  has(fxExplain(children, "box.getChildren() =", "(", ...UNEXPECTED), "getChildren() gives the pane's list of children, and a list a method gives can't be replaced with =");
});

test("launch in a class that has start(Stage) but doesn't extend Application: extends Application first, the other Application class second (fidelity 63)", () => {
  const files = program({
    "CounterApp.java": ["import javafx.application.Application;", "import javafx.stage.Stage;", "", "public class CounterApp extends Application {", "    @Override", "    public void start(Stage stage) {", '        stage.setTitle("Counter");', "        stage.show();", "    }", "", "    public static void open(String[] args) {", "        Application.launch(Helper.class, args);", "    }", "}", "", "class Helper {", "}"],
    "Main.java": ["import javafx.application.Application;", "import javafx.stage.Stage;", "", "public class Main {", "    @Override", "    public void start(Stage stage) {", "        stage.show();", "    }", "", "    public static void main(String[] args) {", "        launch(args);", "        Application.launch(Main.class, args);", "    }", "}"],
  });
  const mismatch = (cls) => `no suitable method found for launch(Class<${cls}>,String[])\n    method Application.launch(Class<? extends Application>,String...) is not applicable\n      (argument mismatch; Class<${cls}> cannot be converted to Class<? extends Application>)\n    method Application.launch(String...) is not applicable\n      (varargs mismatch; Class<${cls}> cannot be converted to String)`;
  has(explain(files, "Main.java", 5, "@Override", "compiler.err.method.does.not.override.superclass", "method does not override or implement a method from a supertype"), "Write public class Main extends Application.");
  assert.equal(
    explain(files, "Main.java", 11, "launch", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method launch(String[])\n  location: class Main"),
    "launch is a method of Application, and Main doesn't extend Application, so Main can't call it by its name alone. Main has start(Stage), so it's meant as the JavaFX program: write public class Main extends Application. Then launch(Main.class) in main starts it. Or, to start CounterApp instead, write Application.launch(CounterApp.class, args).",
  );
  assert.equal(
    explain(files, "Main.java", 12, ".launch", "compiler.err.cant.apply.symbols", mismatch("Main")),
    "launch(Main.class) starts Main as a JavaFX program, so Main must extend Application, and it doesn't. Main has start(Stage), so it's meant as one: write public class Main extends Application. Or, to start CounterApp instead, write Application.launch(CounterApp.class, args).",
  );
  has(explain(files, "CounterApp.java", 12, ".launch", "compiler.err.cant.apply.symbols", mismatch("Helper")), "Did you mean CounterApp.class?");
  // A class that extends something else isn't told to extend Application; without the import, the note gives it.
  const pane = program({ "Main.java": ["import javafx.scene.layout.Pane;", "import javafx.stage.Stage;", "", "public class Main extends Pane {", "    public void start(Stage stage) {", "    }", "    public static void main(String[] args) {", "        launch(args);", "    }", "}"] });
  lacks(explain(pane, "Main.java", 8, "launch", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method launch(String[])\n  location: class Main"), "has start(Stage)");
  const noImport = program({ "Main.java": ["import javafx.stage.Stage;", "", "public class Main {", "    public void start(Stage stage) {", "    }", "    public static void main(String[] args) {", "        launch(args);", "    }", "}"] });
  has(explain(noImport, "Main.java", 7, "launch", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method launch(String[])\n  location: class Main"), "write public class Main extends Application (with import javafx.application.Application;).");
});

test("a node added twice in a lambda that start runs right away is no event handler; an inner-class handler is one", () => {
  const lines = ["import java.util.List;", "import javafx.application.Application;", "import javafx.scene.control.Button;", "import javafx.scene.layout.HBox;", "import javafx.stage.Stage;", "", "public class Main extends Application {", "    @Override", "    public void start(Stage stage) {", '        Button a = new Button("A");', "        HBox box = new HBox(a);", "        List.of(a, a).forEach(button -> box.getChildren().add(button));", "    }", "}"];
  const stderr = fxWrapped("Exception in Application start method", "java.lang.IllegalArgumentException: Children: duplicate children added: parent = HBox@6344e235", "\tat javafx.scene.Parent$Children.check(Parent.java:83)\n\tat Main.lambda$start$0(Main.java:12)\n\tat java.base/java.lang.Iterable.forEach(Iterable.java:75)\n\tat Main.start(Main.java:12)\n\tat arena.fx.Session$FxThread.run(Session.java:237)\n");
  const crash = crashIn(lines, stderr);
  has(crash.explanation, "Your start method threw it while it built the window", "its first line in your code is Main.java, line 12, in start.");
  lacks(crash.explanation, "event handler", "called from start");
  const inner = explainCrash('Exception in thread "main" java.lang.IllegalArgumentException: Children: duplicate children added: parent = HBox@62482e0d\n\tat javafx.scene.Parent$Children.check(Parent.java:89)\n\tat Main$1.handle(Main.java:12)\n\tat Main$1.handle(Main.java:10)\n\tat javafx.scene.control.Button.fire(Button.java:25)\n', program({ "Main.java": lines }), { handler: true });
  has(inner.explanation, "This happened in an event handler, which runs again each time its event happens");
});

test("a static call on a class's name: no \"HBox is a HBox\", only static methods listed; an HBox, not a HBox", () => {
  const files = fxProgram(['Button button = new Button("Add");', "HBox box = new HBox(button);", "HBox.setMargin(button, null);", "javafx.scene.layout.HBox.setMargin(button, null);", "GridPane.setColumnIndex(button, 1);", "HBox.setSpacin(5);", "box.setHgap(5);", "Pane.setAlignment(button);"], { imports: [...FX_IMPORTS, "import javafx.scene.layout.HBox;", "import javafx.scene.layout.Pane;"] });
  const at = (text, method, args, cls) => fxExplain(files, text, `.${method}`, NOT_FOUND_CALL, `cannot find symbol\n  symbol:   method ${method}(${args})\n  location: class ${cls}`);
  const margin = at("HBox.setMargin", "setMargin", "Button,<null>", "HBox");
  has(margin, "HBox has no static method setMargin(...) in Java Arena's practice version of JavaFX", "HBox has no static methods here");
  lacks(margin, "HBox is a HBox", "every control and pane has");
  has(at("layout.HBox.setMargin", "setMargin", "Button,<null>", "HBox"), "HBox has no static method setMargin(...)");
  has(at("GridPane.setColumnIndex", "setColumnIndex", "Button,int", "GridPane"), "GridPane has no static method setColumnIndex(...)", "Did you mean getColumnIndex?");
  const spacin = at("HBox.setSpacin", "setSpacin", "int", "HBox");
  has(spacin, "Did you mean setSpacing?", "setSpacing isn't static: it belongs to each HBox, so call it on one, as in box.setSpacing(...).");
  const pane = at("Pane.setAlignment", "setAlignment", "Button", "Pane");
  has(pane, "Pane has no static method setAlignment(...)");
  lacks(pane, "instanceof");
  has(fxExplain(files, "box.setHgap", ".setHgap", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method setHgap(int)\n  location: variable box of type HBox"), "box is an HBox");
});

test("add on a Scene, a Stage or in start goes to the root pane's children, with the method written; whole lists of methods", () => {
  const files = fxProgram(['Label label = new Label("Hi");', "Scene scene = new Scene(new VBox());", "scene.add(label);", "stage.add(label);", "scene.addAll(label, label);", "add(label);", "TextArea area = new TextArea();", "area.setMinWidth(100);", "stage.centerOnScreen();"], { imports: [...FX_IMPORTS, "import javafx.scene.control.TextArea;"] });
  const sceneAdd = fxExplain(files, "scene.add(", ".add", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method add(Label)\n  location: variable scene of type Scene");
  has(sceneAdd, "scene is a Scene, and Scene has no method add(...): a Scene holds one node, its root", "root.getChildren().add(...)");
  lacks(sceneAdd, "GridPane");
  const stageAdd = fxExplain(files, "stage.add(", ".add", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method add(Label)\n  location: variable stage of type Stage");
  has(stageAdd, "a Stage is the window itself", "root.getChildren().add(...)");
  lacks(stageAdd, "GridPane");
  const addAll = fxExplain(files, "scene.addAll", ".addAll", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method addAll(Label,Label)\n  location: variable scene of type Scene");
  has(addAll, "root.getChildren().addAll(...)");
  lacks(addAll, "ObservableList");
  const bare = fxExplain(files, "add(label);", "add", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method add(Label)\n  location: class Main");
  has(bare, "the window's nodes go in a pane, the root of its Scene", "root.getChildren().add(...)");
  lacks(bare, "GridPane");
  has(fxExplain(files, "setMinWidth", ".setMinWidth", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method setMinWidth(int)\n  location: variable area of type TextArea"), "isEditable, getLength, setFont and getFont, and those every control");
  has(fxExplain(files, "centerOnScreen", ".centerOnScreen", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method centerOnScreen()\n  location: variable stage of type Stage"), "getScene, isShowing and hide.");
});

test("getChildren().add with three or five values: a column and a row only when they are numbers", () => {
  const files = fxProgram(['Label a = new Label("a");', 'Label b = new Label("b");', 'Label c = new Label("c");', "HBox row = new HBox();", "row.getChildren().add(a, b, c);", "row.getChildren().add(a, 0, 1);", "GridPane grid = new GridPane();", "int col = 0;", "grid.getChildren().add(a, col, col);", "grid.getChildren().add(a, b, c);"], { imports: [...FX_IMPORTS, "import javafx.scene.layout.HBox;"] });
  const msg = (types) => `no suitable method found for add(${types})\n    method Collection.add(Node) is not applicable\n      (actual and formal argument lists differ in length)\n    method List.add(Node) is not applicable\n      (actual and formal argument lists differ in length)`;
  const labels = fxExplain(files, "row.getChildren().add(a, b", ".add", "compiler.err.cant.apply.symbols", msg("Label,Label,Label"));
  has(labels, "use addAll: row.getChildren().addAll(a, b, c).");
  lacks(labels, "column");
  has(fxExplain(files, "row.getChildren().add(a, 0", ".add", "compiler.err.cant.apply.symbols", msg("Label,int,int")), "nothing with a column and a row", "grid.add(node, column, row)");
  has(fxExplain(files, "grid.getChildren().add(a, col", ".add", "compiler.err.cant.apply.symbols", msg("Label,int,int")), "A GridPane places a node in a cell with its own add", "grid.add(a, col, col)");
  const gridLabels = fxExplain(files, "grid.getChildren().add(a, b", ".add", "compiler.err.cant.apply.symbols", msg("Label,Label,Label"));
  has(gridLabels, "grid.getChildren().addAll(a, b, c).");
  lacks(gridLabels, "column");
});

test("the table of the practice version's classes and methods matches the library's class files", async () => {
  const { referenceJavaHome } = await import("./fidelity/suite.mjs");
  const { libraryDir } = await import("./libraries.mjs");
  const { spawnSync } = await import("node:child_process");
  const { readdirSync } = await import("node:fs");
  const dir = libraryDir("javafx");
  const classes = readdirSync(join(dir, "javafx"), { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(".class") && !f.includes("$"))
    .map((f) => `javafx.${f.slice(0, -".class".length).replace(/\//g, ".")}`);
  const env = { ...process.env };
  delete env.JAVA_TOOL_OPTIONS;
  const r = spawnSync(join(referenceJavaHome(), "bin", "javap"), ["-public", "-cp", dir, ...classes], { encoding: "utf8", env });
  assert.equal(r.status, 0, r.stderr);
  const found = {};
  const foundStatic = {};
  for (const block of r.stdout.split(/^(?=public )/m).filter((b) => b.startsWith("public "))) {
    const head = /^public (?:abstract |final )*(?:class|interface) javafx\.([\w.]+)\.(\w+)(?:<[^{]*?>)?(?: extends ([\w.<>?, ]+?))?(?: implements ([\w.<>?, ]+?))? \{/.exec(block);
    assert.ok(head, block.split("\n")[0]);
    const [, sub, name, ext = "", impl = ""] = head;
    // The parent among the practice version's classes: the class it extends, or else the first interface (StringProperty's ObservableValue).
    const fxParent = (list) => /^javafx\.[\w.]+\.(\w+)/.exec(list.split(/,\s*/).find((t) => t.startsWith("javafx.")) ?? "")?.[1] ?? "";
    const methods = [...block.matchAll(/^ {2}public (?:[\w$<>?,. \[\]]+ )?(\w+)\(/gm)].map((m) => m[1]).filter((m) => m !== name && !/^(?:toString|equals|hashCode|values|valueOf)$/.test(m));
    found[name] = { pkg: `javafx.${sub}`, parent: fxParent(ext) || fxParent(impl), methods: [...new Set(methods)].sort().join(" ") };
    const statics = [...block.matchAll(/^ {2}public (?:[\w$]+ )*?static (?:[\w$<>?,. \[\]]+ )?(\w+)\(/gm)].map((m) => m[1]).filter((m) => !/^(?:values|valueOf)$/.test(m));
    if (statics.length) foundStatic[name] = [...new Set(statics)].sort().join(" ");
  }
  const table = Object.fromEntries(Object.entries(PRACTICE_JAVAFX).map(([name, c]) => [name, { pkg: c.pkg, parent: c.parent, methods: [...new Set(c.methods.split(" ").filter(Boolean))].sort().join(" ") }]));
  assert.deepEqual(table, found);
  // The static methods, which a call on the class's name (GridPane.getColumnIndex(...)) can use.
  assert.deepEqual(Object.fromEntries(Object.entries(PRACTICE_JAVAFX_STATIC).map(([name, m]) => [name, m.split(" ").sort().join(" ")])), foundStatic);
});

// ---- Part 14 (sections 14.1 and 14.2): charts, drawing, images and sound with the practice JavaFX ----
// Each message below is javac's or the practice library's own, from a program compiled and run on the JDK with the library on the class path.

const CHART_IMPORTS = ["import javafx.application.Application;", "import javafx.scene.Scene;", "import javafx.scene.chart.BarChart;", "import javafx.scene.chart.CategoryAxis;", "import javafx.scene.chart.LineChart;", "import javafx.scene.chart.NumberAxis;", "import javafx.scene.chart.XYChart;", "import javafx.stage.Stage;"];
const BAD_TYPES = "compiler.err.prob.found.req";

test("part 14: a chart, axis, color, canvas, image or mouse class without its import gets its import line; XYChart.Series without XYChart, Series without XYChart., and an import of Series", () => {
  const files = fxProgram(
    ["NumberAxis years = new NumberAxis();", "XYChart.Series<Number, Number> rain = new XYChart.Series<>();", "Series<Number, Number> snow = new Series<>();", "snow.getData().add(new Data<>(2020, 120));", 'Image photo = new Image("file:photo.png");', "painter.setFill(Color.DARKBLUE);", "canvas.setOnMouseDragged((MouseEvent event) -> {});"],
    { imports: ["import javafx.application.Application;", "import javafx.scene.chart.Data;", "import javafx.stage.Stage;"] },
  );
  for (const [name, pkg, text] of [["NumberAxis", "javafx.scene.chart", "NumberAxis years"], ["Image", "javafx.scene.image", "Image photo"], ["MouseEvent", "javafx.scene.input", "MouseEvent event"]])
    has(fxExplain(files, text, name, NOT_FOUND, `cannot find symbol\n  symbol:   class ${name}\n  location: class Main`), `To use ${name}, import it at the top of the file: import ${pkg}.${name};`);
  has(fxExplain(files, "Color.DARKBLUE", "Color", NOT_FOUND, "cannot find symbol\n  symbol:   variable Color\n  location: class Main"), "import javafx.scene.paint.Color;");
  // Without its import, XYChart before a dot reads as a package.
  has(fxExplain(files, "XYChart.Series<Number", ".Series", "compiler.err.doesnt.exist", "package XYChart does not exist"), "XYChart.Series is the class Series inside XYChart", "it reads XYChart as the name of a package", "import javafx.scene.chart.XYChart;");
  has(fxExplain(files, "Series<Number, Number> snow", "Series", NOT_FOUND, "cannot find symbol\n  symbol:   class Series\n  location: class Main"), "Series is a class inside XYChart: a line of data points with a name", "write XYChart.Series (with import javafx.scene.chart.XYChart; at the top of the file)", "XYChart.Series<Number, Number> series = new XYChart.Series<>();");
  has(fxExplain(files, "new Data<>", "Data", NOT_FOUND, "cannot find symbol\n  symbol:   class Data\n  location: class Main"), "Data is a class inside XYChart: one data point, an x value and a y value", "new XYChart.Data<>(2020, 15)");
  has(fxExplain(files, "chart.Data", "chart.", NOT_FOUND, "cannot find symbol\n  symbol:   class Data\n  location: package javafx.scene.chart"), "Data isn't a class of javafx.scene.chart of its own: it's a class inside XYChart, so import XYChart instead, import javafx.scene.chart.XYChart;", "import javafx.scene.chart.XYChart.Data; works too");
  // A class XYChart doesn't have inside it.
  const point = program({ "Main.java": ["import javafx.scene.chart.XYChart.Point;", "", "public class Main {", "}"] });
  has(explain(point, "Main.java", 1, ".Point", NOT_FOUND, "cannot find symbol\n  symbol:   class Point\n  location: class javafx.scene.chart.XYChart"), "XYChart has two classes inside it, Series", "and Data", "it has no class Point.");
  // A program without JavaFX: Series and Data may be classes not written yet.
  lacks(explain(program({ "Main.java": ["public class Main {", "    Series s;", "}"] }), "Main.java", 2, "Series", NOT_FOUND, "cannot find symbol\n  symbol:   class Series\n  location: class Main"), "XYChart");
});

test("part 14: a chart whose axis is for other values than its angle brackets say, and data points and series of the wrong types", () => {
  const files = fxProgram(
    ["LineChart<Number, Number> growth = new LineChart<>(new CategoryAxis(), new NumberAxis());", "BarChart<String, Number> votes = new BarChart<>(new NumberAxis(), new NumberAxis());", "CategoryAxis years = new CategoryAxis();", "LineChart<Number, Number> prices = new LineChart<Number, Number>(years, new NumberAxis());", "XYChart.Series<Number, Number> population = new XYChart.Series<>();", 'population.getData().add(new XYChart.Data<>("2015", 5472));', 'population.getData().add(new XYChart.Data<Number, Number>("2016", 5487));', "XYChart.Series<String, Number> parties = new XYChart.Series<>();", "parties.getData().add(new XYChart.Data<>(1, 20));", "growth.getData().add(parties);", "parties.getData().add(new XYChart.Data<Number, Number>(1, 2));", "votes.getData().add(new XYChart.Series<Number, Number>());", "parties.getData().add(0, new XYChart.Data<Number, Number>(3, 4));"],
    { imports: CHART_IMPORTS },
  );
  const category = fxExplain(files, "growth = new", "<>(new Category", BAD_TYPES, "incompatible types: cannot infer type arguments for LineChart<>\n    reason: inference variable X has incompatible equality constraints Number,String");
  has(category, "A chart's axes decide the types of its values", "Here the x axis (new CategoryAxis()) is a CategoryAxis, for names", "the angle brackets say the x values are Numbers", "give the chart a NumberAxis there: new NumberAxis()", "LineChart<String, Number>", "XYChart.Series<String, Number>");
  const bar = fxExplain(files, "votes = new", "<>(new Number", BAD_TYPES, "incompatible types: cannot infer type arguments for BarChart<>\n    reason: inference variable X has incompatible equality constraints String,Number");
  has(bar, "Here the x axis (new NumberAxis()) is a NumberAxis, for numbers", "the x values are Strings", "give the chart a CategoryAxis there: new CategoryAxis()", "A BarChart needs one of each");
  lacks(bar, "BarChart<Number, Number>", "XYChart.Series<Number, Number>", "write Number for them");
  has(fxExplain(files, "prices = new", "years,", BAD_TYPES, "incompatible types: CategoryAxis cannot be converted to Axis<Number>"), "Here the x axis (years) is a CategoryAxis", "the x values are Numbers");
  has(fxExplain(files, '"2015"', ".Data<>", BAD_TYPES, "incompatible types: cannot infer type arguments for Data<>\n    reason: inference variable X has incompatible bounds\n      equality constraints: Number\n      lower bounds: String"), "new XYChart.Data<>(x, y) takes the x value first and the y value second", 'Here the x value must be a Number, and "2015" is a String', "write the number without quotes, 2015", "XYChart.Series<String, Number>");
  has(fxExplain(files, '"2016"', '"2016"', BAD_TYPES, "incompatible types: String cannot be converted to Number"), 'Here the x value must be a Number, and "2016" is a String');
  has(fxExplain(files, "(1, 20)", ".Data<>", BAD_TYPES, "incompatible types: cannot infer type arguments for Data<>\n    reason: inference variable X has incompatible bounds\n      equality constraints: String\n      lower bounds: Integer"), "the x value must be a String, and 1 is an Integer", 'write this one in quotes, "1"');
  has(fxExplain(files, "growth.getData().add(parties)", "parties", BAD_TYPES, "incompatible types: Series<String,Number> cannot be converted to Series<Number,Number>"), "parties is an XYChart.Series<String, Number>, and a chart of Number and Number values takes only XYChart.Series<Number, Number>", "the x values (String and Number) differ");
  // An argument with a comma inside its angle brackets: never cut there.
  const point = fxExplain(files, "(new XYChart.Data<Number, Number>(1, 2))", "new XYChart", BAD_TYPES, "incompatible types: Data<Number,Number> cannot be converted to Data<String,Number>");
  has(point, "This is an XYChart.Data<Number, Number>, and a series of String and Number values takes only XYChart.Data<String, Number>");
  lacks(point, "Data<Number is");
  const series = fxExplain(files, "votes.getData().add(new", "new XYChart", BAD_TYPES, "incompatible types: Series<Number,Number> cannot be converted to Series<String,Number>");
  has(series, "This is an XYChart.Series<Number, Number>, and a chart of String and Number values takes only XYChart.Series<String, Number>");
  lacks(series, "Series<Number is");
  const second = fxExplain(files, "add(0, new", "new XYChart", BAD_TYPES, "incompatible types: Data<Number,Number> cannot be converted to Data<String,Number>");
  has(second, "This is an XYChart.Data<Number, Number>");
  lacks(second, "Data<Number is");
});

test("part 14: a BarChart's axes: its advice never leaves it two axes of the same kind, and two axes the wrong way round are swapped", () => {
  const files = fxProgram(
    ["BarChart<String, Number> upright = new BarChart<>(new NumberAxis(), new CategoryAxis());", "BarChart<Number, String> sideways = new BarChart<>(new CategoryAxis(), new NumberAxis());", "CategoryAxis names = new CategoryAxis();", "NumberAxis heights = new NumberAxis();", "BarChart<String, Number> named = new BarChart<String, Number>(heights, names);", "BarChart<Number, Number> numbers = new BarChart<>(new CategoryAxis(), new NumberAxis());", "BarChart<String, String> texts = new BarChart<>(new CategoryAxis(), new NumberAxis());"],
    { imports: CHART_IMPORTS },
  );
  const never = ["BarChart<Number, Number>", "BarChart<String, String>", "XYChart.Series<Number, Number>", "XYChart.Series<String, String>"];
  const upright = fxExplain(files, "upright = new", "<>(new Number", BAD_TYPES, "incompatible types: cannot infer type arguments for BarChart<>\n    reason: inference variable X has incompatible equality constraints String,Number");
  has(upright, "Here the x axis (new NumberAxis()) is a NumberAxis", "the two axes are the wrong way round for the angle brackets: swap them so they fit, new BarChart<>(new CategoryAxis(), new NumberAxis()).", "if you want the bars to lie sideways, with their names on the y axis, swap the types in the angle brackets instead so they match the axes: BarChart<Number, String>, and in its series' too, XYChart.Series<Number, String>.");
  lacks(upright, ...never, "give the chart a CategoryAxis there");
  const sideways = fxExplain(files, "sideways = new", "<>(new Category", BAD_TYPES, "incompatible types: cannot infer type arguments for BarChart<>\n    reason: inference variable X has incompatible equality constraints Number,String");
  has(sideways, "Here the x axis (new CategoryAxis()) is a CategoryAxis", "swap them so they fit, new BarChart<>(new NumberAxis(), new CategoryAxis()).", "if you want the bars to stand up, with their names on the x axis, swap the types in the angle brackets instead so they match the axes: BarChart<String, Number>, and in its series' too, XYChart.Series<String, Number>.");
  lacks(sideways, ...never, "give the chart a NumberAxis there");
  // Variables for the axes, with the types written in.
  const named = fxExplain(files, "named = new", "heights,", BAD_TYPES, "incompatible types: NumberAxis cannot be converted to Axis<String>");
  has(named, "Here the x axis (heights) is a NumberAxis", "swap them so they fit, new BarChart<>(names, heights).");
  lacks(named, ...never);
  // Number and Number in the angle brackets: only other angle brackets fit, as another axis would make two NumberAxes.
  const numbers = fxExplain(files, "numbers = new", "<>(new Category", BAD_TYPES, "incompatible types: cannot infer type arguments for BarChart<>\n    reason: inference variable X has incompatible equality constraints Number,String");
  has(numbers, "Write String for the x values in the angle brackets, BarChart<String, Number>, and in its series' too, XYChart.Series<String, Number>.", "A BarChart needs one of each");
  lacks(numbers, ...never, "give the chart a NumberAxis there");
  const texts = fxExplain(files, "texts = new", "<>(new Category", BAD_TYPES, "incompatible types: cannot infer type arguments for BarChart<>\n    reason: inference variable Y has incompatible equality constraints String,Number");
  has(texts, "Here the y axis (new NumberAxis()) is a NumberAxis", "Write Number for the y values in the angle brackets, BarChart<String, Number>");
  lacks(texts, ...never, "give the chart a CategoryAxis there");
});

test("part 14: chart classes without their types in angle brackets: javac's note says which, and an Object from a raw series", () => {
  const raw = fxProgram(["XYChart.Series series = new XYChart.Series();", "series.getData().add(new XYChart.Data(1, 2));", "for (XYChart.Data<Number, Number> point : series.getData()) {", "}"], { imports: CHART_IMPORTS });
  const note = explainDiagnostic({ kind: "note", code: "compiler.note.unchecked.filename", file: "Main.java", line: -1, column: -1, message: "Main.java uses unchecked or unsafe operations.", formatted: "Note: Main.java uses unchecked or unsafe operations." }, raw);
  has(note, "This is a note, not an error: the program compiles and runs.", "here that's because XYChart.Series is written without its types in angle brackets", "XYChart.Series<Number, Number> series = new XYChart.Series<>();");
  has(fxExplain(raw, "for (XYChart", "series.getData()", BAD_TYPES, "incompatible types: Object cannot be converted to Data<Number,Number>"), "series is declared without its types in angle brackets, so for Java its getData() holds plain Objects");
  // With the types written in, the note is the general one, as before.
  const typed = fxProgram(["XYChart.Series<Number, Number> series = new XYChart.Series<>();"], { imports: CHART_IMPORTS });
  const general = explainDiagnostic({ kind: "note", code: "compiler.note.unchecked.filename", file: "Main.java", line: -1, column: -1, message: "Main.java uses unchecked or unsafe operations.", formatted: "Note: Main.java uses unchecked or unsafe operations." }, typed);
  has(general, "This is a note, not an error. Java says it can't check some types for you, most often because of a cast such as (T[]) new Object[10]");
});

test("part 14: a slider's listener for Double, its Number values used as numbers, and doubles from getValue, getWidth and getX where an int is wanted", () => {
  const files = fxProgram(
    ["Slider size = new Slider(0, 100, 50);", "size.valueProperty().addListener((ObservableValue<? extends Double> o, Double oldValue, Double newValue) -> {});", "size.valueProperty().addListener((ObservableValue<? extends Number> o, Double oldValue, Double newValue) -> {});", "size.valueProperty().addListener((o, oldValue, newValue) -> {", "    int width = newValue;", "    double twice = newValue * 2;", "});", "int start = size.getValue();", 'Image photo = new Image("file:photo.png");', "WritableImage copy = new WritableImage(photo.getWidth(), photo.getHeight());", "canvas.setOnMouseClicked(event -> {", "    int x = event.getX();", "});"],
    { imports: [...FX_IMPORTS, "import javafx.scene.control.Slider;", "import javafx.beans.value.ObservableValue;", "import javafx.scene.image.Image;", "import javafx.scene.image.WritableImage;"] },
  );
  const listener = fxExplain(files, "extends Double>", "(Observable", BAD_TYPES, "incompatible types: ChangeListener<Double> cannot be converted to ChangeListener<? super Number>");
  has(listener, "A slider's valueProperty() is a DoubleProperty, and JavaFX makes it an ObservableValue<Number>, not <Double>: its change listeners get Numbers.", "with Number where this says Double", "newValue.doubleValue()");
  has(fxExplain(files, "extends Number>", "{})", BAD_TYPES, "incompatible types: incompatible parameter types in lambda expression"), "its change listeners get Numbers", "where this says Double (Number oldValue, Number newValue)");
  has(fxExplain(files, "int width", "newValue", BAD_TYPES, "incompatible types: Number cannot be converted to int"), "newValue is a Number", "write newValue.intValue(), which drops the decimals");
  has(fxExplain(files, "newValue * 2", "*", "compiler.err.operator.cant.be.applied.1", "bad operand types for binary operator '*'\n  first type:  Number\n  second type: int"), "* doesn't work on it", "newValue.doubleValue() * 2");
  has(fxExplain(files, "int start", "()", BAD_TYPES, "incompatible types: possible lossy conversion from double to int"), "size.getValue() gives a double", "(int) size.getValue() drops the decimals", "(int) Math.round(size.getValue())");
  has(fxExplain(files, "new WritableImage(photo", "(), photo", BAD_TYPES, "incompatible types: possible lossy conversion from double to int"), "photo.getWidth() gives a double: JavaFX measures sizes in doubles", "cast it: (int) photo.getWidth().");
  has(fxExplain(files, "int x = event", "()", BAD_TYPES, "incompatible types: possible lossy conversion from double to int"), "event.getX() gives a double: the mouse's position can be between two pixels", "(int) event.getX()");
  // Outside JavaFX, the general note, as before.
  const plain = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        int x = Math.sqrt(2);", "    }", "}"] });
  has(explain(plain, "Main.java", 3, "(2)", BAD_TYPES, "incompatible types: possible lossy conversion from double to int"), "This would squeeze a bigger or more precise number type into a smaller one");
});

test("part 14: a double where an int is wanted: the slider's or the mouse's wording only for a slider, a slider's value property, a mouse event or an untyped handler parameter", () => {
  const files = program({ "Main.java": ["import java.util.Map;", "import javafx.application.Application;", "import javafx.scene.canvas.Canvas;", "import javafx.scene.control.Slider;", "import javafx.stage.Stage;", "", "public class Main extends Application {", "    private Slider level = new Slider(0, 10, 5);", "", "    @Override", "    public void start(Stage stage) {", "        Map<String, Double> prices = Map.of(\"tea\", 2.5);", "        for (Map.Entry<String, Double> e : prices.entrySet()) {", "            int twice = e.getValue() * 2;", "        }", "        Slider size = new Slider(0, 100, 50);", "        int start = size.getValue();", "        int now = level.getValue();", "        Canvas canvas = new Canvas(100, 100);", "        canvas.setOnMouseClicked(e -> {", "            int x = e.getX();", "        });", "        int v = size.valueProperty().getValue() * 2;", "    }", "}"] });
  const lossy = (text, at) => fxExplain(files, text, at, BAD_TYPES, "incompatible types: possible lossy conversion from double to int");
  // A Map.Entry<String, Double>'s getValue: not a slider's, and a cast to int doesn't take a Double.
  const entry = lossy("int twice", "* 2");
  has(entry, "e.getValue() gives a decimal number", "(int) Math.round(e.getValue()) gives the nearest one, whether e.getValue() gives a double or a Double.");
  lacks(entry, "slider", "(int) e.getValue()");
  // A slider as a local variable and as a field.
  has(lossy("int start", "();"), "size.getValue() gives a double, such as 25.0 or 25.4 (a slider moves", "(int) size.getValue() drops the decimals");
  has(lossy("int now", "();"), "level.getValue() gives a double, such as 25.0 or 25.4 (a slider moves", "(int) level.getValue() drops the decimals");
  // The handler's e has no type written, and the for loop's e (an Entry) has ended: the mouse's wording.
  has(lossy("int x = e.getX()", "();"), "e.getX() gives a double: the mouse's position can be between two pixels", "(int) e.getX()");
  // A slider's value property gives a Double from getValue(), and its get() gives the double that a cast takes.
  const property = lossy("int v = size", "* 2");
  has(property, "size.valueProperty().getValue() gives a double, such as 25.0", "(int) size.valueProperty().get() drops the decimals");
  lacks(property, "(int) size.valueProperty().getValue()");
});

test("part 14: a Number used as a number: the note names what javac points at, and speaks of a slider only for a change listener's parameter", () => {
  const files = program({ "Main.java": ["import java.util.List;", "import javafx.application.Application;", "import javafx.beans.value.ChangeListener;", "import javafx.beans.value.ObservableValue;", "import javafx.scene.control.Slider;", "import javafx.stage.Stage;", "", "public class Main extends Application {", "    @Override", "    public void start(Stage stage) {", "        List<Number> nums = List.of(1, 2.5);", "        int first = nums.get(0);", "        Number n = nums.get(1);", "        double half = n / 2;", "        double more = 1 + nums.get(0) * 3;", "        Slider size = new Slider(0, 100, 50);", "        size.valueProperty().addListener((o, was, now) -> {", "            int width = now;", "            double twice = 2 * now;", "        });", "        size.valueProperty().addListener(new ChangeListener<Number>() {", "            @Override", "            public void changed(ObservableValue<? extends Number> o, Number oldValue, Number newValue) {", "                long w = newValue;", "            }", "        });", "        int v = size.valueProperty().getValue();", "    }", "}"] });
  const op = (o, first, second) => `bad operand types for binary operator '${o}'\n  first type:  ${first}\n  second type: ${second}`;
  // A call: javac's caret is on its parenthesis.
  const call = fxExplain(files, "int first", "(0)", BAD_TYPES, "incompatible types: Number cannot be converted to int");
  has(call, "nums.get(0) is a Number, an object that holds a number", "write nums.get(0).intValue(), which drops the decimals (or nums.get(0).doubleValue() for the double)");
  lacks(call, "newValue", "slider");
  // Arithmetic on a Number that isn't a listener's: its own name, on the side javac says.
  const half = fxExplain(files, "n / 2", "/", "compiler.err.operator.cant.be.applied.1", op("/", "Number", "int"));
  has(half, "n is a Number, an object that holds a number, and / doesn't work on it", "n.doubleValue() gives it as a double", "as in n.doubleValue() / 2");
  lacks(half, "newValue", "slider");
  has(fxExplain(files, "1 + nums", "*", "compiler.err.operator.cant.be.applied.1", op("*", "Number", "int")), "nums.get(0) is a Number", "as in nums.get(0).doubleValue() * 3");
  // A lambda listener's parameter named now, and a Number on the right of the operator.
  const width = fxExplain(files, "int width", "now", BAD_TYPES, "incompatible types: Number cannot be converted to int");
  has(width, "now is a Number: a slider's change listener gets its old and new value as Numbers", "write now.intValue()");
  lacks(width, "newValue");
  const twice = fxExplain(files, "2 * now", "*", "compiler.err.operator.cant.be.applied.1", op("*", "int", "Number"));
  has(twice, "now is a Number (a slider's change listener gets", "now.doubleValue() gives it as a double", "as in 2 * now.doubleValue()");
  lacks(twice, "newValue");
  // An anonymous ChangeListener's changed.
  has(fxExplain(files, "long w", "newValue", BAD_TYPES, "incompatible types: Number cannot be converted to long"), "newValue is a Number: a slider's change listener gets", "write newValue.longValue()");
});

test("part 14: sound can't play in this page: javafx.scene.media and its classes say so plainly", () => {
  const files = fxProgram(['AudioClip bell = new AudioClip("file:bell.wav");'], { imports: [...FX_IMPORTS, "import javafx.scene.media.AudioClip;", "import javafx.scene.media.*;"] });
  const sound = "Sound can't play in this page: the browser engine that runs your program here has no way to play it";
  has(fxExplain(files, "media.AudioClip", "AudioClip", "compiler.err.doesnt.exist", "package javafx.scene.media does not exist"), "AudioClip (javafx.scene.media.AudioClip) is part of real JavaFX, for sound.", sound, "run the program with real JavaFX on your own computer");
  const video = "Sound and video can't play in this page: the browser engine that runs your program here has no way to play them, so the practice version has nothing of javafx.scene.media (AudioClip, Media, MediaPlayer, MediaView)";
  has(fxExplain(files, "media.*", "import", "compiler.err.doesnt.exist", "package javafx.scene.media does not exist"), "The package javafx.scene.media is part of real JavaFX, for sound and video.", video, "to hear or see it");
  has(fxExplain(files, "AudioClip bell", "AudioClip", NOT_FOUND, "cannot find symbol\n  symbol:   class AudioClip\n  location: class Main"), "AudioClip is part of real JavaFX (javafx.scene.media.AudioClip), for sound.", sound);
  lacks(fxExplain(files, "AudioClip bell", "AudioClip", NOT_FOUND, "cannot find symbol\n  symbol:   class AudioClip\n  location: class Main"), "video");
  // Media, MediaPlayer and MediaView play video too.
  const media = fxProgram(['Media clip = new Media("file:film.mp4");', "MediaView view = new MediaView();"], { imports: [...FX_IMPORTS, "import javafx.scene.media.MediaView;"] });
  has(fxExplain(media, "media.MediaView", "MediaView", "compiler.err.doesnt.exist", "package javafx.scene.media does not exist"), "MediaView (javafx.scene.media.MediaView) is part of real JavaFX, for sound and video.", video);
  has(fxExplain(media, "Media clip", "Media", NOT_FOUND, "cannot find symbol\n  symbol:   class Media\n  location: class Main"), "Media is part of real JavaFX (javafx.scene.media.Media), for sound and video.", video, "to hear or see it");
});

/** A part 14 program's start, with its imports, for crashes: `body` from line 10 on. */
const crash14 = (body) => ["import javafx.application.Application;", "import javafx.scene.chart.*;", "import javafx.scene.control.*;", "import javafx.scene.image.*;", "import javafx.scene.paint.Color;", "import javafx.stage.Stage;", "", "public class Main extends Application {", "    public void start(Stage stage) {", ...body.map((l) => `        ${l}`), "    }", "}"];
/** The cause of "Exception in Application start method", thrown in the library and passing through start at `line`. */
const startCrash = (lines, cause, javaFrames, line) => explainCrash(fxWrapped("Exception in Application start method", cause, `${javaFrames.map((f) => `\tat ${f}\n`).join("")}\tat Main.start(Main.java:${line})\n`), program({ "Main.java": lines }));

test("part 14 crashes: colors out of range, and text Color.web can't read", () => {
  const lines = crash14(["Color a = Color.rgb(300, 0, 0);", "Color b = Color.color(1.5, 0, 0);", "Color c = new Color(255, 0, 0, 1);", "Color d = Color.rgb(10, 20, 30, 2.0);", 'Color e = Color.web("#ff00zz");']);
  const rgb = startCrash(lines, "java.lang.IllegalArgumentException: Color.rgb's red parameter (300) expects color values 0-255", ["javafx.scene.paint.Color.checkByte(Color.java:365)", "javafx.scene.paint.Color.rgb(Color.java:357)", "javafx.scene.paint.Color.rgb(Color.java:352)"], 10);
  has(rgb.explanation, "Color.rgb(red, green, blue) takes each part of the color as a whole number from 0 to 255, and its red was 300.", "Math.min(255, value)");
  const color = startCrash(lines, "java.lang.IllegalArgumentException: Color's red value (1.5) must be in the range 0.0-1.0", ["javafx.scene.paint.Color.check(Color.java:332)", "javafx.scene.paint.Color.<init>(Color.java:320)", "javafx.scene.paint.Color.color(Color.java:347)", "javafx.scene.paint.Color.color(Color.java:342)"], 11);
  has(color.explanation, "Color.color(red, green, blue) takes each part of the color as a decimal number from 0.0 to 1.0, not from 0 to 255, and its red was 1.5.");
  const made = startCrash(lines, "java.lang.IllegalArgumentException: Color's red value (255.0) must be in the range 0.0-1.0", ["javafx.scene.paint.Color.check(Color.java:332)", "javafx.scene.paint.Color.<init>(Color.java:320)"], 12);
  has(made.explanation, "new Color(red, green, blue, opacity) takes each part", "its red was 255.0", "use Color.rgb(...) instead, as in Color.rgb(255, 0, 0)");
  const opacity = startCrash(lines, "java.lang.IllegalArgumentException: Color's opacity value (2.0) must be in the range 0.0-1.0", ["javafx.scene.paint.Color.check(Color.java:332)", "javafx.scene.paint.Color.<init>(Color.java:320)", "javafx.scene.paint.Color.color(Color.java:347)", "javafx.scene.paint.Color.rgb(Color.java:358)"], 13);
  has(opacity.explanation, "The opacity, the last value of Color.rgb(red, green, blue, opacity), is a decimal number from 0.0 (fully see-through) to 1.0 (solid), and it was 2.0.");
  const web = startCrash(lines, "java.lang.IllegalArgumentException: Invalid color specification", ["javafx.scene.paint.Color.invalid(Color.java:424)", "javafx.scene.paint.Color.web(Color.java:415)", "javafx.scene.paint.Color.web(Color.java:376)"], 14);
  has(web.explanation, "Color.web(text) reads a color written as on a web page", 'Here it got "#ff00zz".');
  // The same message from the program's own throw is still the program's own.
  const own = explainCrash('Exception in thread "main" java.lang.IllegalArgumentException: Invalid color specification\n\tat Main.check(Main.java:3)\n\tat Main.main(Main.java:6)\n', program({ "Main.java": ["public class Main {", "    static void check() {", '        throw new IllegalArgumentException("Invalid color specification");', "    }", "    public static void main(String[] args) {", "        check();", "    }", "}"] }));
  has(own.explanation, "Your own code threw it on purpose, with the throw in check");
});

test("part 14 crashes: an image that didn't load, a name without file:, a pixel outside the image, a size of 0, and a null color", () => {
  const lines = crash14(['Image photo = new Image("file:missing.png");', "PixelReader reader = photo.getPixelReader();", "System.out.println(reader.getColor(0, 0));", 'Image other = new Image("landscape.png");', "WritableImage copy = new WritableImage(10, 5);", "copy.getPixelWriter().setColor(3, 5, Color.RED);", "System.out.println(copy.getPixelReader().getArgb(10, 0));", "WritableImage none = new WritableImage(0, 5);", "Color shade = null;", "copy.getPixelWriter().setColor(0, 0, shade);"]);
  const reader = startCrash(lines, 'java.lang.NullPointerException: Cannot invoke "javafx.scene.image.PixelReader.getColor(int, int)" because "<local3>" is null', [], 12);
  has(reader.explanation, "getPixelReader() gave null: the image has no pixels to read, because it couldn't be loaded", "new Image(...) doesn't throw then", "isError() is true", "print image.getException()");
  const url = startCrash(lines, "java.lang.IllegalArgumentException: Invalid URL: Invalid URL or resource not found", ["arena.fx.Images.load(Images.java:92)", "javafx.scene.image.Image.<init>(Image.java:40)"], 13);
  has(url.explanation, 'new Image(...) got "landscape.png" without file: in front', 'write new Image("file:landscape.png")');
  const write = startCrash(lines, "java.lang.IndexOutOfBoundsException: 3, 5", ["javafx.scene.image.Image.check(Image.java:91)", "javafx.scene.image.WritableImage$Writer.setArgb(WritableImage.java:37)", "javafx.scene.image.WritableImage$Writer.setColor(WritableImage.java:50)"], 15);
  has(write.explanation, "The program wrote the pixel at x 3, y 5, and that's outside the image", "from y 0 to getHeight() - 1 down", "A loop with <= instead of <, or x and y swapped");
  const read = startCrash(lines, "java.lang.IndexOutOfBoundsException: 10, 0", ["javafx.scene.image.Image.check(Image.java:91)", "javafx.scene.image.Image$Reader.getArgb(Image.java:104)"], 16);
  has(read.explanation, "The program read the pixel at x 10, y 0");
  // A list's index error keeps its own explanation.
  const list = explainCrash('Exception in thread "main" java.lang.IndexOutOfBoundsException: Index 3 out of bounds for length 3\n\tat java.base/java.util.ArrayList.get(ArrayList.java:427)\n\tat Main.main(Main.java:5)\n', ["Main.java"]);
  has(list.explanation, "The program asked for index 3 of a list with 3 values.");
  const zero = startCrash(lines, "java.lang.IllegalArgumentException: Image dimensions must be positive (w,h > 0)", ["arena.fx.Images.checkSize(Images.java:149)", "arena.fx.Images.blank(Images.java:155)", "javafx.scene.image.WritableImage.<init>(WritableImage.java:18)"], 17);
  has(zero.explanation, "new WritableImage(width, height) needs a width and a height of at least 1 pixel", "they're 0 when it couldn't be loaded");
  const nullColor = startCrash(lines, "java.lang.NullPointerException: Color cannot be null", ["javafx.scene.image.WritableImage$Writer.setColor(WritableImage.java:44)"], 19);
  has(nullColor.explanation, "The program gave setColor null instead of a color: shade holds no Color.");
});

test("part 14 crashes: a series or a point added twice, null series, points and values, a bar chart's axes, one axis twice, a category twice", () => {
  const lines = crash14(["LineChart<Number, Number> chart = new LineChart<>(new NumberAxis(), new NumberAxis());", "XYChart.Series<Number, Number> s = new XYChart.Series<>();", "chart.getData().add(s);", "chart.getData().add(s);"]);
  const files = program({ "Main.java": lines });
  // Printed on the JavaFX Application Thread (the chart's list listener threw it): the grader reads it with handler: true.
  const fxThread = (cause, frames, line) => explainCrash(`Exception in thread "main" ${cause}\n${frames.map((f) => `\tat ${f}\n`).join("")}\tat Main.start(Main.java:${line})\n\tat arena.fx.Session$FxThread.run(Session.java:253)\n`, files, { handler: true });
  const listFrames = ["arena.fx.Charts$2.changed(Charts.java:266)", "arena.fx.ObservableArrayList.changed(ObservableArrayList.java:52)", "arena.fx.ObservableArrayList.add(ObservableArrayList.java:95)", "java.base/java.util.AbstractList.add(AbstractList.java:113)"];
  has(fxThread("java.lang.IllegalArgumentException: Duplicate series added", listFrames, 13).explanation, "The program added a series to a chart that already has it", "create another XYChart.Series");
  has(fxThread("java.lang.IllegalArgumentException: Duplicate data added", listFrames, 13).explanation, "the same XYChart.Data object twice", "create a new XYChart.Data<>(x, y) for each point");
  has(fxThread('java.lang.NullPointerException: Cannot read field "setToRemove" because "<local5>" is null', listFrames, 13).explanation, "The program added null to a chart's series");
  has(fxThread('java.lang.NullPointerException: Cannot read field "setToRemove" because "<local6>" is null', listFrames, 13).explanation, "The program added null to a series' data points");
  has(fxThread('java.lang.NullPointerException: Cannot invoke "java.lang.Number.doubleValue()" because the return value of "javafx.scene.chart.XYChart$Data.getYValue()" is null', listFrames, 13).explanation, "A data point of the chart has null for its x or y value");
  has(fxThread("java.lang.IllegalArgumentException: Children: duplicate children added: parent = Group@76e6cad[styleClass=plot-content]", listFrames, 13).explanation, "the same data point in two series of one chart");
  const chartFrames = ["arena.fx.Charts.checkAxes(Charts.java:58)", "javafx.scene.chart.BarChart.<init>(BarChart.java:20)"];
  has(startCrash(lines, "java.lang.IllegalArgumentException: Axis type incorrect, one of X,Y should be CategoryAxis and the other NumberAxis", chartFrames, 10).explanation, "A BarChart needs one CategoryAxis, for the bars' names, and one NumberAxis, for their heights");
  has(startCrash(lines, "java.lang.IllegalArgumentException: Children: duplicate children added: parent = Chart$1@14b5984b[styleClass=chart-content]", chartFrames, 10).explanation, "The program gave a chart the same axis twice");
  has(startCrash(lines, "java.lang.IllegalArgumentException: Duplicate category added; A already present", ["arena.fx.Charts.checkCategories(Charts.java:72)", "javafx.scene.chart.CategoryAxis.<init>(CategoryAxis.java:23)"], 10).explanation, 'A CategoryAxis\'s categories must all be different, and "A" is in its list twice.');
  has(startCrash(lines, 'java.lang.NullPointerException: Cannot invoke "javafx.scene.chart.Axis.getSide()" because "<parameter1>" is null', ["arena.fx.Charts.checkAxes(Charts.java:46)", "javafx.scene.chart.LineChart.<init>(LineChart.java:20)"], 10).explanation, "The program created a chart with null for its x axis.");
  // A pane's own duplicate keeps its explanation.
  const pane = startCrash(lines, "java.lang.IllegalArgumentException: Children: duplicate children added: parent = HBox@6344e235", ["javafx.scene.Parent$Children.check(Parent.java:83)"], 10);
  has(pane.explanation, "The program added a node to an HBox that already holds it");
});

// ------------------------------------------------------------------ part 14.3 and 14.4: a game, then libraries and databases

/** The imports of a part 14.3 game, then `extra` ones. */
const GAME_IMPORTS = ["import javafx.application.Application;", "import javafx.scene.Scene;", "import javafx.stage.Stage;"];

test("part 14.3: shape, pane, Point2D, timer and key classes without their imports get their import lines; the errors that follow from them in a timer say so", () => {
  const files = fxProgram(
    [
      "Pane pane = new Pane();",
      "Polygon ship = new Polygon(-5, -5, 10, 0, -5, 5);",
      "Circle rock = new Circle(450, 200, 25);",
      "Rectangle wall = new Rectangle(10, 10, 20, 380);",
      "Line border = new Line(0, 0, 600, 0);",
      'Text points = new Text(10, 20, "Points: 0");',
      "Point2D speed = new Point2D(0, 0);",
      "scene.setOnKeyPressed((KeyEvent event) -> {",
      "    if (event.getCode() == KeyCode.LEFT) {",
      "    }",
      "});",
      "new AnimationTimer() {",
      "    @Override",
      "    public void handle(long now) {",
      "        if (Shape.intersect(ship, rock).getBoundsInLocal().getWidth() != -1) {",
      "            stop();",
      "        }",
      "    }",
      "}.start();",
    ],
    { imports: GAME_IMPORTS },
  );
  for (const [name, pkg, text] of [["Pane", "javafx.scene.layout", "Pane pane"], ["Polygon", "javafx.scene.shape", "Polygon ship"], ["Circle", "javafx.scene.shape", "Circle rock"], ["Rectangle", "javafx.scene.shape", "Rectangle wall"], ["Line", "javafx.scene.shape", "Line border"], ["Text", "javafx.scene.text", "Text points"], ["Point2D", "javafx.geometry", "Point2D speed"], ["KeyEvent", "javafx.scene.input", "KeyEvent event"], ["AnimationTimer", "javafx.animation", "new AnimationTimer"]])
    has(fxExplain(files, text, name, NOT_FOUND, `cannot find symbol\n  symbol:   class ${name}\n  location: class Main`), `To use ${name}, import it at the top of the file: import ${pkg}.${name};`);
  has(fxExplain(files, "KeyCode.LEFT", "KeyCode", NOT_FOUND, "cannot find symbol\n  symbol:   variable KeyCode\n  location: class Main"), "import javafx.scene.input.KeyCode;");
  // Inside the anonymous class of a class Java doesn't know, javac names no location.
  has(fxExplain(files, "Shape.intersect", "Shape", "compiler.err.cant.resolve", "cannot find symbol\n  symbol: variable Shape"), "To use Shape, import it at the top of the file: import javafx.scene.shape.Shape;");
  has(fxExplain(files, "stop();", "stop", "compiler.err.cant.resolve", "cannot find symbol\n  symbol: method stop()"), "stop is a method of AnimationTimer, and this code is inside new AnimationTimer() { ... }", "it needs import javafx.animation.AnimationTimer; at the top of the file");
  has(explain(files, "Main.java", lineOf(files, "public void handle(long now)") - 1, "@Override", "compiler.err.method.does.not.override.superclass", "method does not override or implement a method from a supertype"), "This method is inside new AnimationTimer() { ... }, and Java doesn't know AnimationTimer here", "can't tell what handle replaces", "Add the import, and this error goes away.");
  // With the import, @Override on handle(long) has nothing to say: the next rule (the general one) speaks.
  const imported = fxProgram(["new AnimationTimer() {", "    @Override", "    public void handle(long now) {", "    }", "}.start();"], { imports: [...GAME_IMPORTS, "import javafx.animation.AnimationTimer;"] });
  lacks(explain(imported, "Main.java", lineOf(imported, "public void handle(long now)") - 1, "@Override", "compiler.err.method.does.not.override.superclass", "method does not override or implement a method from a supertype"), "import javafx.animation");
});

const HANDLE_MISSING = "compiler.err.does.not.override.abstract";
const OVERRIDES_NOTHING = ["compiler.err.method.does.not.override.superclass", "method does not override or implement a method from a supertype"];

test("part 14.3: an AnimationTimer without handle(long): another name, int or no parameter, a misspelling without @Override, nothing, new AnimationTimer(), and a class that extends it (fidelity 74)", () => {
  const files = fxProgram(
    [
      "new AnimationTimer() {",
      "    public void run(long now) {",
      "    }",
      "}.start();",
      "new AnimationTimer() {",
      "    @Override",
      "    public void handle(int now) {",
      "    }",
      "}.start();",
      "new AnimationTimer() {",
      "    @Override",
      "    public void handle() {",
      "    }",
      "}.start();",
      "new AnimationTimer() {",
      "    public void handel(long now) {",
      "    }",
      "}.start();",
      "new AnimationTimer() {",
      "}.start();",
      "AnimationTimer timer = new AnimationTimer();",
    ],
    { imports: [...GAME_IMPORTS, "import javafx.animation.AnimationTimer;"], extra: ["}", "", "class Spinner extends AnimationTimer {", "    @Override", "    public void handle(double now) {", "    }"] },
  );
  const lines = files[0].text.split("\n");
  const timerAt = (k) => lines.findIndex((l, i) => l.includes("new AnimationTimer() {") && lines.slice(0, i + 1).filter((x) => x.includes("new AnimationTimer() {")).length === k) + 1;
  const missing = (k) => explain(files, "Main.java", timerAt(k), "{", HANDLE_MISSING, `<anonymous Main$${k}> is not abstract and does not override abstract method handle(long) in AnimationTimer`);
  const must = "A new AnimationTimer() { ... } must write handle(long now), the method JavaFX calls once per frame";
  has(missing(1), must, "It has run(long now) instead, but JavaFX calls only handle: rename it, public void handle(long now) { ... }.");
  has(missing(2), "Its handle takes (int now) instead, so to Java it's another method, and the timer still has no handle(long).");
  has(missing(3), "Its handle takes no parameter instead", "even when it doesn't use now");
  has(missing(4), "It has handel(long now) instead: the name must be handle, spelled exactly so, or JavaFX never calls it.", "Write @Override above it");
  has(missing(5), "It has none yet: add it inside the braces, as in new AnimationTimer() { @Override public void handle(long now) { ... } }.start();");
  // @Override is on the line above the method.
  const at = (text) => lineOf(files, text) - 1;
  has(explain(files, "Main.java", at("public void handle(int now)"), "@Override", ...OVERRIDES_NOTHING), "@Override says that handle replaces AnimationTimer's handle, but AnimationTimer's takes exactly one parameter, a long", "and this one takes (int now). Write it as public void handle(long now) { ... }");
  has(explain(files, "Main.java", at("public void handle()"), "@Override", ...OVERRIDES_NOTHING), "and this one takes none", "even when it doesn't use now");
  has(explain(files, "Main.java", at("public void handle(double now)"), "@Override", ...OVERRIDES_NOTHING), "and this one takes (double now)");
  has(fxExplain(files, "AnimationTimer timer", "AnimationTimer()", "compiler.err.abstract.cant.be.instantiated", "AnimationTimer is abstract; cannot be instantiated"), "AnimationTimer is abstract: its handle(long now), which JavaFX calls once per frame, has no body there", "new AnimationTimer() { @Override public void handle(long now) { ... } }.start();");
  has(explain(files, "Main.java", lineOf(files, "class Spinner"), "class", HANDLE_MISSING, "Spinner is not abstract and does not override abstract method handle(long) in AnimationTimer"), "Spinner extends AnimationTimer, so it must write handle(long now)", "Its handle takes (double now) instead");
  // A misspelled handle with @Override: Java says so at the method.
  const typo = fxProgram(["new AnimationTimer() {", "    @Override", "    public void handel(long now) {", "    }", "}.start();"], { imports: [...GAME_IMPORTS, "import javafx.animation.AnimationTimer;"] });
  has(explain(typo, "Main.java", lineOf(typo, "handel") - 1, "@Override", ...OVERRIDES_NOTHING), "@Override says that handel replaces a method of AnimationTimer, and the one a timer writes is handle(long now), which JavaFX calls once per frame", "Did you mean handle?");
  const typoTimer = explain(typo, "Main.java", lineOf(typo, "new AnimationTimer() {"), "{", HANDLE_MISSING, "<anonymous Main$1> is not abstract and does not override abstract method handle(long) in AnimationTimer");
  has(typoTimer, "It has handel(long now) instead", "The @Override above it already makes Java check that the method really replaces one");
  lacks(typoTimer, "Write @Override above it");
  // Shape is abstract too.
  const shape = fxProgram(["Shape rock = new Shape();"], { imports: [...GAME_IMPORTS, "import javafx.scene.shape.Shape;"] });
  has(fxExplain(shape, "new Shape", "new", "compiler.err.abstract.cant.be.instantiated", "Shape is abstract; cannot be instantiated"), "Create one of its kinds, a Polygon, a Circle, a Rectangle, a Line or a Text", "Shape rock = new Circle(30);");
  // A class of the program's own called AnimationTimer keeps the general explanations.
  const own = program({ "Main.java": ["abstract class AnimationTimer {", "    abstract void handle(long now);", "}", "", "class Loop extends AnimationTimer {", "}"] });
  lacks(explain(own, "Main.java", 5, "class", HANDLE_MISSING, "Loop is not abstract and does not override abstract method handle(long) in AnimationTimer"), "JavaFX");
});

test("part 14.3: Point2D's x and y read and changed as variables, a setter it doesn't have, + on points, and new Point2D() (fidelity 75)", () => {
  const files = fxProgram(["speed.x = speed.x + 0.05;", "speed.y += 0.1;", "speed.x++;", "speed.setX(1);", "ship.setTranslateX(ship.getTranslateX() + speed.x);", "speed = speed + new Point2D(1, 1);", "Point2D start = new Point2D();", "System.out.println(speed.getX);"], {
    imports: [...GAME_IMPORTS, "import javafx.geometry.Point2D;"],
    header: "public class Main extends Application {\n    private Point2D speed = new Point2D(0, 0);",
  });
  const access = (text, at, xy) => fxExplain(files, text, at, "compiler.err.report.access", `${xy} has private access in Point2D`);
  has(access("speed.x = speed.x", ".x", "x"), "A Point2D's x and y are private, and a Point2D never changes once it's created", "speed = new Point2D(speed.getX() + 0.05, speed.getY());");
  has(access("speed.y += 0.1", ".y", "y"), "speed = speed.add(0, 0.1);");
  has(access("speed.x++", ".x", "x"), "speed = speed.add(1, 0);");
  const read = explain(files, "Main.java", lineOf(files, "getTranslateX() + speed.x"), "x);", "compiler.err.report.access", "x has private access in Point2D");
  assert.equal(read, "A Point2D's x and y are private: read them with its methods, speed.getX() and speed.getY().");
  has(fxExplain(files, "speed.setX(1)", ".setX", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method setX(int)\n  location: variable speed of type Point2D"), "speed is a Point2D, and a Point2D has no setX(...).", "A Point2D never changes once it's created", "speed = new Point2D(newX, speed.getY());", "A call such as speed.add(1, 0); on a line of its own changes nothing");
  has(fxExplain(files, "speed = speed + new", "+", "compiler.err.operator.cant.be.applied.1", "bad operand types for binary operator '+'\n  first type:  Point2D\n  second type: Point2D"), "Java's + works on numbers, and a Point2D is an object", "write speed.add(new Point2D(1, 1)).");
  has(fxExplain(files, "Point2D start", "new", "compiler.err.cant.apply.symbol", "constructor Point2D in class Point2D cannot be applied to given types;\n  required: double,double\n  found:    no arguments\n  reason: actual and formal argument lists differ in length"), "new Point2D(...) takes both, as in new Point2D(0, 0) (Point2D.ZERO is that point)");
  has(fxExplain(files, "speed.getX)", ".getX", NOT_FOUND, "cannot find symbol\n  symbol:   variable getX\n  location: variable speed of type Point2D"), "getX is a method of Point2D, so it needs parentheses: speed.getX().");
  // A private x of the program's own class keeps its own explanation.
  const own = program({ "Main.java": ["class Point2D {", "    private int x;", "}", "", "public class Main {", "    int read(Point2D p) {", "        return p.x;", "    }", "}"] });
  lacks(explain(own, "Main.java", 7, ".x", "compiler.err.report.access", "x has private access in Point2D"), "never changes");
});

test("part 14.3: compound assignments on points, x and y scaled, receivers that aren't variables, Point2D's class used as a point, and normalise", () => {
  const files = fxProgram(
    [
      "speed += other;",
      "speed *= 2;",
      "speed -= other;",
      "speed /= k + 1;",
      "speed /= k;",
      "factor *= speed;",
      "speed = speed + other;",
      "speed.x *= 2;",
      "speed.y /= 2;",
      "speed.x *= a + b;",
      "speed.x %= 3;",
      "getMovement().x += 1;",
      "points[0].x += 1;",
      "Point2D.x = 5;",
      "Point2D.setX(1);",
      "ship.speed.setX(1);",
      "this.speed.setX(1);",
      "points[0].setX(1);",
      "list.get(0).setX(1);",
      "new Point2D(1, 2).setX(3);",
      "speed.normalise();",
      "Point2D dir = speed.normalized();",
    ],
    { imports: [...GAME_IMPORTS, "import javafx.geometry.Point2D;"], header: "public class Main extends Application {\n    private Point2D speed = new Point2D(0, 0);" },
  );
  const bad = (text, at, op, first, second) => fxExplain(files, text, at, "compiler.err.operator.cant.be.applied.1", `bad operand types for binary operator '${op}'\n  first type:  ${first}\n  second type: ${second}`);
  has(bad("speed += other", "+", "+", "Point2D", "Point2D"), "Java's += works on numbers", "so keep it in the variable: write speed = speed.add(other);");
  has(bad("speed *= 2", "*", "*", "Point2D", "int"), "write speed = speed.multiply(2);");
  has(bad("speed -= other", "-", "-", "Point2D", "Point2D"), "write speed = speed.subtract(other);");
  has(bad("speed /= k + 1", "/", "/", "Point2D", "int"), "write speed = speed.multiply(1.0 / (k + 1));");
  has(bad("speed /= k;", "/", "/", "Point2D", "int"), "write speed = speed.multiply(1.0 / k);");
  // The number on the left: a Point2D can't be kept in it, so no code.
  const factor = bad("factor *= speed", "*", "*", "double", "Point2D");
  has(factor, "Each gives a new Point2D.");
  lacks(factor, "write");
  has(bad("speed = speed + other", "+", "+", "Point2D", "Point2D"), "write speed.add(other).");
  const access = (text, at, xy) => fxExplain(files, text, at, "compiler.err.report.access", `${xy} has private access in Point2D`);
  has(access("speed.x *= 2", ".x", "x"), "speed = new Point2D(speed.getX() * 2, speed.getY());");
  has(access("speed.y /= 2", ".y", "y"), "speed = new Point2D(speed.getX(), speed.getY() / 2);");
  has(access("speed.x *= a + b", ".x", "x"), "speed = new Point2D(speed.getX() * (a + b), speed.getY());");
  has(access("speed.x %= 3", ".x", "x"), "speed = new Point2D(speed.getX() % 3, speed.getY());");
  for (const text of ["speed.x *= 2", "speed.y /= 2", "speed.x *= a + b"]) lacks(access(text, text.slice(5, 7), text[6]), "new x", "new y");
  // A Point2D that a call gives: no variable to keep the new one in.
  const call = access("getMovement().x", ".x", "x");
  has(call, "This Point2D comes from a method call, not from a variable", "through a setter");
  lacks(call, "getMovement() =");
  has(access("points[0].x", ".x", "x"), "points[0] = points[0].add(1, 0);");
  // The class itself: x and y belong to each Point2D.
  const cls = access("Point2D.x = 5", ".x", "x");
  has(cls, "x and y are private, and each Point2D object has its own: they don't belong to the class");
  lacks(cls, "Point2D = new");
  const setX = (text, at, location) => fxExplain(files, text, at, NOT_FOUND_CALL, `cannot find symbol\n  symbol:   method setX(int)\n  location: ${location}`);
  const staticSetX = setX("Point2D.setX(1)", ".setX", "class Point2D");
  has(staticSetX, "isn't a static method of Point2D, and Point2D has no setX at all");
  lacks(staticSetX, "Point2D = new");
  has(setX("ship.speed.setX(1)", ".setX", "variable speed of type Point2D"), "ship.speed = new Point2D(newX, ship.speed.getY());");
  has(setX("this.speed.setX(1)", ".setX", "variable speed of type Point2D"), "this.speed = new Point2D(newX, this.speed.getY());");
  has(setX("points[0].setX(1)", ".setX", "class Point2D"), "points[0] = new Point2D(newX, points[0].getY());");
  const got = setX("list.get(0).setX(1)", ".setX", "class Point2D");
  has(got, "This Point2D comes from a method call", "list.set(0, list.get(0).add(1, 0));");
  lacks(got, "list.get(0) =");
  const created = setX("new Point2D(1, 2).setX(3)", ".setX", "class Point2D");
  has(created, "new Point2D(1, 2) is a Point2D", "This Point2D comes from new");
  lacks(created, "new Point2D(1, 2) =");
  const normalise = (text, method) => fxExplain(files, text, `.${method}`, NOT_FOUND_CALL, `cannot find symbol\n  symbol:   method ${method}()\n  location: variable speed of type Point2D`);
  has(normalise("speed.normalise()", "normalise"), "It's spelled normalize: speed.normalize() gives a new Point2D of length 1 pointing the same way, so keep it, as in speed = speed.normalize();");
  const dir = normalise("speed.normalized()", "normalized");
  has(dir, "It's spelled normalize", "Point2D direction = speed.normalize();");
  lacks(dir, "speed = speed.normalize()", "add(1, 0)");
});

test("part 14.3: names that aren't KeyCode constants get the closest real one; a KeyCode compared with text or given text (fidelity 76)", () => {
  const files = fxProgram(
    [
      "scene.setOnKeyPressed(event -> {",
      "    pressed.put(event.getText(), Boolean.TRUE);",
      "    if (event.getCode() == KeyCode.LEFT_ARROW || event.getCode() == KeyCode.SPACEBAR) {",
      "    }",
      "    if (event.getCode() == KeyCode.ESC || event.getCode() == KeyCode.a || event.getCode() == KeyCode.Up || event.getCode() == KeyCode.NUM1) {",
      "    }",
      '    if (event.getCode() == "RIGHT") {',
      "    }",
      "    if (event.getText() == KeyCode.A) {",
      "    }",
      "    switch (event.getCode()) {",
      '        case "DOWN":',
      "            break;",
      "    }",
      "});",
      'scene.setOnKeyReleased(event -> pressed.put("LEFT", Boolean.FALSE));',
    ],
    { imports: [...GAME_IMPORTS, "import javafx.scene.input.KeyCode;"] },
  );
  const constant = (name) => fxExplain(files, `KeyCode.${name}`, name, NOT_FOUND, `cannot find symbol\n  symbol:   variable ${name}\n  location: class KeyCode`);
  const names = "KeyCode names the keys as JavaFX does: LEFT, RIGHT, UP and DOWN for the arrow keys, SPACE, ENTER, ESCAPE, SHIFT and CONTROL, A to Z for the letters, and DIGIT0 to DIGIT9";
  has(constant("LEFT_ARROW"), "KeyCode has no constant LEFT_ARROW. Did you mean KeyCode.LEFT (the key called Left)?", names);
  has(constant("SPACEBAR"), "Did you mean KeyCode.SPACE (the key called Space)?");
  has(constant("ESC"), "Did you mean KeyCode.ESCAPE (the key called Esc)?");
  has(constant("a"), "Its constants are written in capital letters: KeyCode.A (the key called A).");
  has(constant("Up"), "Its constants are written in capital letters: KeyCode.UP (the key called Up).");
  has(constant("NUM1"), "Did you mean KeyCode.DIGIT1 (the key 1 above the letters)?");
  // A name nothing is close to: only the names.
  const far = fxExplain(fxProgram(["KeyCode k = KeyCode.FIRE;"], { imports: [...GAME_IMPORTS, "import javafx.scene.input.KeyCode;"] }), "KeyCode.FIRE", "FIRE", NOT_FOUND, "cannot find symbol\n  symbol:   variable FIRE\n  location: class KeyCode");
  has(far, "KeyCode has no constant FIRE.", names);
  lacks(far, "Did you mean");
  has(fxExplain(files, '== "RIGHT"', "==", "compiler.err.incomparable.types", "incomparable types: KeyCode and String"), 'event.getCode() is a KeyCode, and "RIGHT" is a String: a KeyCode is a constant of an enum, not text', "Compare it with the constant itself: event.getCode() == KeyCode.RIGHT.");
  has(fxExplain(files, "getText() == KeyCode.A", "==", "compiler.err.incomparable.types", "incomparable types: String and KeyCode"), 'event.getText() gives the key\'s text as a String (such as "a")', "event.getCode() == KeyCode.A.");
  const textToKey = "incompatible types: String cannot be converted to KeyCode";
  has(fxExplain(files, 'case "DOWN"', '"DOWN"', "compiler.err.prob.found.req", textToKey), "This switch is on a KeyCode, so each case is one of KeyCode's constants, written by its name alone, without quotes: case DOWN:");
  has(fxExplain(files, 'pressed.put("LEFT"', '"LEFT"', "compiler.err.prob.found.req", textToKey), '"LEFT" is text, a String, and here Java needs a KeyCode', "Write the constant itself: KeyCode.LEFT.");
  has(fxExplain(files, "pressed.put(event.getText()", "(), Boolean", "compiler.err.prob.found.req", textToKey), "event.getText() gives the key's text as a String", "Use event.getCode(), which gives the key's KeyCode");
  // KeyCode.valueOf with a name that isn't one: the closest real one.
  const lines = ["import javafx.application.Application;", "import javafx.scene.input.KeyCode;", "import javafx.stage.Stage;", "", "public class Main extends Application {", "    public void start(Stage stage) {", '        KeyCode code = KeyCode.valueOf("LEFT_ARROW");', "    }", "}"];
  const crash = explainCrash(fxWrapped("Exception in Application start method", "java.lang.IllegalArgumentException: No enum constant javafx.scene.input.KeyCode.LEFT_ARROW", "\tat java.base/java.lang.Enum.valueOf(Enum.java:293)\n\tat javafx.scene.input.KeyCode.valueOf(KeyCode.java:9)\n\tat Main.start(Main.java:7)\n"), program({ "Main.java": lines }));
  has(crash.explanation, 'KeyCode has no constant named "LEFT_ARROW": the name must match exactly, capital letters included. Did you mean LEFT?');
  // A name close to no constant, in any case: the names, not capitals.
  const valueOf = (name) => explainCrash(fxWrapped("Exception in Application start method", `java.lang.IllegalArgumentException: No enum constant javafx.scene.input.KeyCode.${name}`, "\tat java.base/java.lang.Enum.valueOf(Enum.java:293)\n\tat javafx.scene.input.KeyCode.valueOf(KeyCode.java:9)\n\tat Main.start(Main.java:7)\n"), program({ "Main.java": lines })).explanation;
  for (const name of ["Fire", "JUMP"]) {
    has(valueOf(name), `KeyCode has no constant named "${name}"`, names);
    lacks(valueOf(name), "toUpperCase", "Did you mean");
  }
  // Swapped letters and KEY around the name find the key; a word near a key that isn't it doesn't.
  const named = (name) => fxExplain(fxProgram([`KeyCode k = KeyCode.${name};`], { imports: [...GAME_IMPORTS, "import javafx.scene.input.KeyCode;"] }), `KeyCode.${name}`, name, NOT_FOUND, `cannot find symbol\n  symbol:   variable ${name}\n  location: class KeyCode`);
  for (const [name, code] of [["RIGTH", "RIGHT"], ["SHFIT", "SHIFT"], ["SAPCE", "SPACE"], ["ENTRE", "ENTER"], ["W_KEY", "W"], ["SPACE_KEY", "SPACE"], ["UP_KEY", "UP"]]) has(named(name), `Did you mean KeyCode.${code} `);
  for (const name of ["SHOOT", "QUIT"]) lacks(named(name), "Did you mean");
  lacks(named("ACCEL"), "CANCEL");
});

test("part 14.3: collisions: what Shape.intersect gives compared with a number or used as a boolean, a Bounds method on the shape, ship.intersect(rock), a Bounds compared with a number, getWidth without parentheses, intersects (fidelity 77)", () => {
  const files = fxProgram(
    [
      "if (Shape.intersect(ship, rock) != 0) {",
      "}",
      "if (Shape.intersect(ship, rock)) {",
      "}",
      "Shape overlap = Shape.intersect(ship, rock);",
      "boolean hit = overlap.getWidth() != -1;",
      "if (ship.intersect(rock)) {",
      "}",
      "if (overlap.getBoundsInLocal() != -1) {",
      "}",
      "if (overlap.getBoundsInLocal().getWidth != -1) {",
      "}",
      "if (ship.intersects(rock)) {",
      "}",
    ],
    { imports: [...GAME_IMPORTS, "import javafx.scene.shape.Circle;", "import javafx.scene.shape.Polygon;", "import javafx.scene.shape.Shape;"], header: "public class Main extends Application {\n    Polygon ship = new Polygon(0, 0, 10, 0, 5, 5);\n    Circle rock = new Circle(5);" },
  );
  const is = "Shape.intersect(a, b) doesn't say true or false: it gives a new Shape, the area that a and b have in common, and that shape is empty when they don't overlap (it is never null).";
  const check = "Shape.intersect(ship, rock).getBoundsInLocal().getWidth() != -1";
  has(fxExplain(files, "rock) != 0", "!=", "compiler.err.operator.cant.be.applied.1", "bad operand types for binary operator '!='\n  first type:  Shape\n  second type: int"), is, check);
  has(fxExplain(files, "if (Shape.intersect(ship, rock)) {", "intersect", "compiler.err.prob.found.req", "incompatible types: Shape cannot be converted to boolean"), is);
  has(fxExplain(files, "overlap.getWidth()", ".getWidth", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method getWidth()\n  location: variable overlap of type Shape"), is, "getWidth() is a method of those bounds, so it comes after getBoundsInLocal()");
  has(fxExplain(files, "ship.intersect(rock)", ".intersect", "compiler.err.cant.apply.symbol", "method intersect in class Shape cannot be applied to given types;\n  required: Shape,Shape\n  found:    Circle\n  reason: actual and formal argument lists differ in length"), "intersect is a static method of Shape", "Write Shape.intersect(ship, rock) instead of ship.intersect(rock).");
  has(fxExplain(files, "getBoundsInLocal() != -1", "!=", "compiler.err.operator.cant.be.applied.1", "bad operand types for binary operator '!='\n  first type:  Bounds\n  second type: int"), "getBoundsInLocal() gives the bounds of a node, a Bounds: the box around it, not a number.", "getBoundsInLocal().getWidth()");
  has(fxExplain(files, ".getWidth != -1", ".getWidth", NOT_FOUND, "cannot find symbol\n  symbol:   variable getWidth\n  location: class Bounds"), "getWidth is a method of Bounds, so it needs parentheses: overlap.getBoundsInLocal().getWidth().");
  has(fxExplain(files, "ship.intersects", ".intersects", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method intersects(Circle)\n  location: variable ship of type Polygon"), "To check whether two shapes overlap, use Shape.intersect", is, "A node's intersects(...) of real JavaFX takes a Bounds");
  // A Shape compared with a number elsewhere, with no intersect near: no note about intersect.
  const other = fxProgram(["Shape s = new Circle(5);", "if (s != 0) {", "}"], { imports: [...GAME_IMPORTS, "import javafx.scene.shape.Circle;", "import javafx.scene.shape.Shape;"] });
  lacks(fxExplain(other, "s != 0", "!=", "compiler.err.operator.cant.be.applied.1", "bad operand types for binary operator '!='\n  first type:  Shape\n  second type: int"), "intersect");
});

test("part 14.3 crashes: a list changed while handle goes through it names removeIf, an alive flag and a copy; elsewhere the general note stays", () => {
  const lines = ["import java.util.List;", "import javafx.animation.AnimationTimer;", "", "public class Main {", "    void go(List<Circle> rocks) {", "        new AnimationTimer() {", "            public void handle(long now) {", "                for (Circle rock : rocks) {", "                    rocks.remove(rock);", "                }", "            }", "        }.start();", "    }", "}"];
  const trace = (frames) => `Exception in thread "main" java.util.ConcurrentModificationException\n\tat java.base/java.util.ArrayList$Itr.checkForComodification(ArrayList.java:1095)\n\tat java.base/java.util.ArrayList$Itr.next(ArrayList.java:1049)\n\tat Main$1.handle(Main.java:8)\n${frames}`;
  const game = explainCrash(trace("\tat arena.fx.Frames.runOne(Frames.java:88)\n\tat arena.fx.Session.frames(Session.java:413)\n\tat arena.fx.Session$FxThread.run(Session.java:264)\n"), program({ "Main.java": lines }), { handler: true });
  has(game.explanation, "The game loop's handle went through rocks with a for-each loop and, inside it, removed or added an element of that same list", "rocks.removeIf(rock -> !rock.isAlive())", "remove the hit ones with removeIf itself", "for (... rock : new ArrayList<>(rocks))");
  const plain = explainCrash(trace("\tat Main.go(Main.java:12)\n"), program({ "Main.java": lines }));
  has(plain.explanation, "The program added to or removed from a list while a for-each loop was going through it.");
});

test("part 14.3: Timeline, the transitions and javafx.util.Duration are part of real JavaFX, not of the practice version (fidelity 78)", () => {
  const files = fxProgram(["TranslateTransition move = new TranslateTransition(Duration.seconds(2), ball);", "PathTransition path = null;"], { imports: [...GAME_IMPORTS, "import javafx.animation.Timeline;", "import javafx.util.Duration;"] });
  has(fxExplain(files, "animation.Timeline", ".Timeline", NOT_FOUND, "cannot find symbol\n  symbol:   class Timeline\n  location: package javafx.animation"), "Timeline is part of real JavaFX (javafx.animation.Timeline), but Java Arena's practice version of JavaFX doesn't have it", "it has AnimationTimer, a game loop whose handle runs once per frame; Timeline, TranslateTransition and the other animations are part of real JavaFX but not of this version.");
  has(fxExplain(files, "javafx.util", "javafx.util", "compiler.err.doesnt.exist", "package javafx.util does not exist"), "Duration (javafx.util.Duration) is part of real JavaFX", "Duration is the length of time a Timeline or a transition takes");
  has(fxExplain(files, "PathTransition path", "PathTransition", NOT_FOUND, "cannot find symbol\n  symbol:   class PathTransition\n  location: class Main"), "PathTransition is part of real JavaFX (javafx.animation.PathTransition)");
  // Duration imported from javafx.util is JavaFX's, not java.time's.
  const duration = fxExplain(files, "Duration.seconds", "Duration", NOT_FOUND, "cannot find symbol\n  symbol:   variable Duration\n  location: class Main");
  has(duration, "Duration is part of real JavaFX (javafx.util.Duration)");
  lacks(duration, "java.time");
});

test("part 14.4: java.sql and H2 (no database here), a library's package (Maven), JUnit 5, and the classes they would have given (fidelity 79; java.sql only in the browser)", () => {
  const files = program({
    "Main.java": ["import java.sql.Connection;", "import java.sql.*;", "import org.h2.jdbcx.JdbcDataSource;", "import org.apache.commons.lang3.StringUtils;", "import org.junit.jupiter.api.Test;", "", "public class Main {", "    public static void main(String[] args) throws Exception {", '        Connection c = DriverManager.getConnection("jdbc:h2:./todo");', "        PreparedStatement s = null;", '        String t = StringUtils.capitalize("a");', "        JdbcDataSource source = null;", "    }", "", "    @Test", "    public void adds() {", "    }", "}"],
  });
  const noDb = "This page has no database: the Java that runs here has only Java's basic classes (java.base), not java.sql, and there's no database or database driver (such as H2's) to connect to.";
  const m54 = 'module 54, "Libraries, Maven and databases", shows how to run it there';
  has(explain(files, "Main.java", 1, ".Connection", "compiler.err.doesnt.exist", "package java.sql does not exist"), "Connection (java.sql.Connection) is part of Java's classes for databases, JDBC.", noDb, m54, "keep the data in a data access object of your own");
  has(explain(files, "Main.java", 2, "import", "compiler.err.doesnt.exist", "package java.sql does not exist"), "The package java.sql is part of Java's classes for databases, JDBC.", noDb);
  has(explain(files, "Main.java", 9, "DriverManager", NOT_FOUND, "cannot find symbol\n  symbol:   variable DriverManager\n  location: class Main"), "DriverManager is part of java.sql, Java's classes for databases (JDBC), as in import java.sql.DriverManager;.", noDb);
  has(explain(files, "Main.java", 10, "PreparedStatement", NOT_FOUND, "cannot find symbol\n  symbol:   class PreparedStatement\n  location: class Main"), "PreparedStatement is part of java.sql", noDb);
  has(explain(files, "Main.java", 3, ".jdbcx", "compiler.err.doesnt.exist", "package org.h2.jdbcx does not exist"), "org.h2 is H2, a database written in Java, a library that a project gets through Maven", noDb);
  has(explain(files, "Main.java", 4, ".StringUtils", "compiler.err.doesnt.exist", "package org.apache.commons.lang3 does not exist"), "There is no package org.apache.commons.lang3 here. It isn't part of Java, so it's probably a library: on your own computer, a project gets one through Maven, as a dependency in its pom.xml", "JUnit 4 and Java Arena's practice version of JavaFX, and no other libraries");
  has(explain(files, "Main.java", 5, ".Test", "compiler.err.doesnt.exist", "package org.junit.jupiter.api does not exist"), "org.junit.jupiter.api is JUnit 5, and this page has JUnit 4", "import org.junit.Test;");
  has(explain(files, "Main.java", 11, "StringUtils", NOT_FOUND, "cannot find symbol\n  symbol:   variable StringUtils\n  location: class Main"), "StringUtils is the class the file imports from org.apache.commons.lang3, and that package isn't here", "probably a library");
  has(explain(files, "Main.java", 12, "JdbcDataSource", NOT_FOUND, "cannot find symbol\n  symbol:   class JdbcDataSource\n  location: class Main"), "JdbcDataSource is the class the file imports from org.h2.jdbcx", noDb);
  has(explain(files, "Main.java", 15, "Test", NOT_FOUND, "cannot find symbol\n  symbol:   class Test\n  location: class Main"), "Test is the class the file imports from org.junit.jupiter.api", "import org.junit.Test; instead");
  // A misspelled JUnit 4 package: its real names, not a library.
  for (const pkg of ["org.Junit", "org.junit.asserts", "org.junit.Assert"]) {
    const typo = explain(program({ "Main.java": [`import ${pkg}.Test;`, "public class Main {", "}"] }), "Main.java", 1, ".Test", "compiler.err.doesnt.exist", `package ${pkg} does not exist`);
    has(typo, `There is no package ${pkg}: this page has JUnit 4`, "org.junit (Test, Before, After and Assert), org.junit.runner and org.junit.rules", "import static org.junit.Assert.assertEquals;");
    lacks(typo, "Maven");
  }
  const misspelt = program({ "Main.java": ["import org.Junit.Test;", "public class Main {", "    @Test", "    public void adds() {", "    }", "}"] });
  has(explain(misspelt, "Main.java", 3, "Test", NOT_FOUND, "cannot find symbol\n  symbol:   class Test\n  location: class Main"), "This page has JUnit 4, so org.Junit is probably a misspelling");
  // The rest of JUnit 5 is JUnit 5 too.
  const platform = explain(program({ "Main.java": ["import org.junit.platform.suite.api.Suite;", "public class Main {", "}"] }), "Main.java", 1, ".Suite", "compiler.err.doesnt.exist", "package org.junit.platform.suite.api does not exist");
  has(platform, "org.junit.platform.suite.api is part of JUnit 5, and this page has JUnit 4");
  lacks(platform, "spelling");
  // Connection alone, in a program with no sign of JDBC, may be a class of its own not written yet.
  lacks(explain(program({ "Main.java": ["public class Main {", "    Connection link;", "}"] }), "Main.java", 2, "Connection", NOT_FOUND, "cannot find symbol\n  symbol:   class Connection\n  location: class Main"), "database");
  // A program with packages of its own under com.: a missing one of them is still about its folders.
  const own = program({ "com/shop/Main.java": ["package com.shop;", "", "import com.shop.model.Item;", "", "public class Main {", "}"], "com/shop/domain/Item.java": ["package com.shop.domain;", "", "public class Item {", "}"] });
  lacks(explain(own, "com/shop/Main.java", 3, ".Item", "compiler.err.doesnt.exist", "package com.shop.model does not exist"), "Maven");
  // A misspelled package of Java's own keeps the general note.
  has(explain(program({ "Main.java": ["import java.utils.List;", "public class Main {", "}"] }), "Main.java", 1, ".List", "compiler.err.doesnt.exist", "package java.utils does not exist"), "Check the spelling of the import");
  // On your own computer without H2 on the class path.
  const driver = explainCrash('Exception in thread "main" java.sql.SQLException: No suitable driver found for jdbc:h2:./todo\n\tat java.sql/java.sql.DriverManager.getConnection(DriverManager.java:708)\n\tat java.sql/java.sql.DriverManager.getConnection(DriverManager.java:230)\n\tat Main.main(Main.java:9)\n', files);
  has(driver.explanation, "DriverManager.getConnection found no database driver for the address jdbc:h2:./todo", "com.h2database:h2, a dependency in the project's pom.xml", "Java Arena's page has no database at all.");
});

// ---- The extra modules 55 to 59 (records, switch, sealed types, patterns, text blocks, var, recursion, linked structures) ----
// Each message is javac's own, the same from the JDK and the browser's javac (fidelity errors 80 to 92).

const CANT_ASSIGN = "compiler.err.cant.assign.val.to.var";

test("extra: a record's component assigned from outside, in its own method and in its compact constructor, read as a field and called as getX() (fidelity 80)", () => {
  const files = program({
    "Point.java": ["public record Point(int x, int y) {", "    public Point {", "        if (x < 0) {", "            this.x = 0;", "        }", "    }", "", "    public void moveRight() {", "        x = x + 1;", "    }", "}"],
    "Main.java": ["public class Main {", "    record Book(String title, boolean available) {", "    }", "", "    public static void main(String[] args) {", "        Point p = new Point(1, 2);", "        System.out.println(p.x);", "        p.y = 4;", "        System.out.println(p.getX());", '        Book book = new Book("Dune", true);', '        book.title = "Emma";', "        System.out.println(book.isAvailable());", "    }", "}"],
  });
  has(explain(files, "Point.java", 4, ".x", CANT_ASSIGN, "cannot assign a value to final variable x"), "This is the compact constructor of the record Point", "Java assigns the fields itself when it ends", "x = ...; (without this.)", "Here: x = 0;");
  has(explain(files, "Point.java", 9, "x =", CANT_ASSIGN, "cannot assign a value to final variable x"), "x is a component of the record Point, and a record's components are final", "not even in Point's own methods", "return new Point(x + 1, y);");
  has(explain(files, "Main.java", 11, ".title", CANT_ASSIGN, "cannot assign a value to final variable title"), "title is a component of the record Book", 'book = new Book("Emma", book.available());');
  has(explain(files, "Main.java", 7, ".x", "compiler.err.report.access", "x has private access in Point"), "x is a component of the record Point", "read it with p.x(), with parentheses");
  has(explain(files, "Main.java", 8, ".y", "compiler.err.report.access", "y has private access in Point"), "can't change after it is created", "p = new Point(p.x(), 4);");
  has(explain(files, "Main.java", 9, ".getX", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method getX()\n  location: variable p of type Point"), "Point is a record", "without get: p.x(), not p.getX()", "Its accessors are x() and y().");
  has(explain(files, "Main.java", 12, ".isAvailable", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method isAvailable()\n  location: variable book of type Book"), "without is: book.available(), not book.isAvailable()");
  // A final variable that isn't a record's component, and a private variable of an ordinary class, keep their notes.
  const plain = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        final int max = 3;", "        max = 4;", "    }", "}"] });
  assert.equal(explain(plain, "Main.java", 4, "max", CANT_ASSIGN, "cannot assign a value to final variable max"), "This variable is final, so it can't get a new value after the first one.");
  const cls = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        Item item = new Item();", "        System.out.println(item.price);", "    }", "}"], "Item.java": ["public class Item {", "    private int price;", "}"] });
  has(explain(cls, "Main.java", 4, ".price", "compiler.err.report.access", "price has private access in Item"), "price is private in Item", "getPrice");
});

test("extra: a record that extends a class, has an instance variable, or a canonical constructor that leaves a field without a value; a class that extends a record (fidelity 81 to 83)", () => {
  const ext = program({ "Main.java": ["class Shape {", "}", "", "record Circle(double radius) extends Shape {", "}"] });
  has(explain(ext, "Main.java", 4, " extends", "compiler.err.expected", "'{' expected"), "A record can't extend a class: every record already extends Java's class Record", "record Circle(double radius) implements Shape", "make it an interface");
  const intf = program({ "Main.java": ["interface Shape {", "}", "", "record Circle(double radius) extends Shape {", "}"] });
  has(explain(intf, "Main.java", 4, " extends", "compiler.err.expected", "'{' expected"), "Shape is an interface, so write implements instead of extends: record Circle(double radius) implements Shape.");
  // '{' expected elsewhere keeps its note.
  const other = program({ "Main.java": ["public class Main", "    int x;", "}"] });
  has(explain(other, "Main.java", 1, "Main", "compiler.err.expected", "'{' expected"), "Java expected '{' here.");
  const field = program({ "Main.java": ["public class Main {", "    record Counter(String name) {", "        int count;", "    }", "}"] });
  has(explain(field, "Main.java", 3, "count", "compiler.err.record.cannot.declare.instance.fields", "field declaration must be static\n  (consider replacing field with record component)"), "A record can't have instance variables besides its components", "record Counter(String name, int count)", "static int count;");
  const canonical = program({ "Main.java": ["public class Main {", "    record Temperature(double celsius, String place) {", "        Temperature(double celsius, String place) {", "            this.celsius = celsius;", "        }", "    }", "}"] });
  has(explain(canonical, "Main.java", 5, "}", "compiler.err.var.might.not.have.been.initialized", "variable place might not have been initialized"), "canonical constructor", "place never gets one", "this.place = place;", "Temperature { ... }");
  // An ordinary local variable keeps its note.
  const local = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        int sum;", "        System.out.println(sum);", "    }", "}"] });
  has(explain(local, "Main.java", 4, "sum", "compiler.err.var.might.not.have.been.initialized", "variable sum might not have been initialized"), "This variable is used before it has a value.");
  const sub = program({ "Main.java": ["record Point(int x, int y) {", "}", "", "class Point3D extends Point {", "}"] });
  has(explain(sub, "Main.java", 4, "Point {", "compiler.err.cant.inherit.from.final", "cannot inherit from final Point"), "Point is a record, and records are final");
});

test("extra: switch expressions that don't cover every value: an enum's constant, a sealed interface's record, an int; and a switch statement with patterns (fidelity 84)", () => {
  const files = program({
    "Main.java": [
      "sealed interface Shape permits Circle, Square, Triangle {",
      "}",
      "record Circle(double radius) implements Shape {",
      "}",
      "record Square(double side) implements Shape {",
      "}",
      "record Triangle(double base, double height) implements Shape {",
      "}",
      "public class Main {",
      "    enum Light { RED, YELLOW, GREEN }",
      "    static double area(Shape shape) {",
      "        return switch (shape) {",
      "            case Circle c -> Math.PI * c.radius() * c.radius();",
      "            case Square s -> s.side() * s.side();",
      "        };",
      "    }",
      "    static String action(Light light) {",
      "        return switch (light) {",
      '            case RED -> "stop";',
      '            case GREEN -> "go";',
      "        };",
      "    }",
      "    static String dayName(int day) {",
      "        return switch (day) {",
      '            case 1 -> "Monday";',
      "        };",
      "    }",
      "    static void describe(Object value) {",
      "        switch (value) {",
      "            case String s -> System.out.println(s);",
      "        }",
      "    }",
      "}",
    ],
  });
  const NOT_ALL = "the switch expression does not cover all possible input values";
  has(explain(files, "Main.java", 12, "switch", "compiler.err.not.exhaustive", NOT_ALL), "Shape is sealed, and the classes that may implement it are Circle, Square and Triangle", "no case for Triangle", "case Triangle t -> ...;");
  has(explain(files, "Main.java", 18, "switch", "compiler.err.not.exhaustive", NOT_ALL), "This switch expression on light has no case for YELLOW of the enum Light", "case YELLOW -> ...;");
  has(explain(files, "Main.java", 24, "switch", "compiler.err.not.exhaustive", NOT_ALL), "This switch expression on day has cases for only some values, and a number has far more possible values", "default -> ...");
  has(explain(files, "Main.java", 29, "switch", "compiler.err.not.exhaustive.statement", "the switch statement does not cover all possible input values"), "A switch statement that uses patterns (case String s) or case null must handle every possible value", "default -> ...");
});

test("extra: a case's block without yield, colon cases without a value, a switch with no values, return, break and a value on its own in a switch expression (fidelity 84 to 86)", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    static String size(int length) {",
      "        return switch (length) {",
      '            case 1 -> "short";',
      "            case 2 -> {",
      '                String word = "medium";',
      "            }",
      '            default -> "long";',
      "        };",
      "    }",
      "    static String count(int n) {",
      "        return switch (n) {",
      "            case 0:",
      '                yield "none";',
      "            default:",
      '                System.out.println("many");',
      "        };",
      "    }",
      "    static String name(int day) {",
      "        String text = switch (day) {",
      "            case 1 -> {",
      '                return "Monday";',
      "            }",
      "            case 2 -> {",
      "                break;",
      "            }",
      "            default -> {",
      '                "other";',
      "            }",
      "        };",
      "        return text;",
      "    }",
      "    static void print(int n) {",
      "        String text = switch (n) {",
      "            case 1:",
      '                System.out.println("one");',
      "            default:",
      '                System.out.println("many");',
      "        };",
      "    }",
      "}",
    ],
  });
  has(explain(files, "Main.java", 7, "}", "compiler.err.rule.completes.normally", "switch rule completes without providing a value\n  (switch rules in switch expressions must either provide a value or throw)"), "The block of case 2 -> { ... } ends without giving a value", "yield result;", "return doesn't work here");
  has(explain(files, "Main.java", 17, "}", "compiler.err.switch.expression.completes.normally", "switch expression completes without providing a value\n  (switch expressions must either provide a value or throw for all possible input values)"), "uses cases with a colon (case 0:)", "must end with yield and its value", "case 0 -> ...;");
  has(explain(files, "Main.java", 22, "return", "compiler.err.return.outside.switch.expression", "attempt to return out of a switch expression"), "return can't be used inside a switch expression", 'yield "Monday";', "return switch (...) { ... };");
  has(explain(files, "Main.java", 25, "break", "compiler.err.break.outside.switch.expression", "attempt to break out of a switch expression"), "break can't leave a switch expression");
  has(explain(files, "Main.java", 28, '"other"', "compiler.err.not.stmt", "not a statement"), '"other" on its own isn\'t a statement', 'yield "other";');
  has(explain(files, "Main.java", 34, "switch", "compiler.err.switch.expression.no.result.expressions", "switch expression does not have any result expressions"), "None of the cases of this switch expression gives a value", "(String text = switch ...)", "remove String text = in front of it");
  // "not a statement" outside a switch expression keeps its note.
  const plain = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        int x = 1;", "        x + 1;", "    }", "}"] });
  has(explain(plain, "Main.java", 4, "x + 1", "compiler.err.not.stmt", "not a statement"), "This isn't a complete statement on its own.");
});

test("extra: a duplicate case, a switch on a double, a long and a boolean, a case value of another type, a dominated case, and arrow and colon cases mixed (fidelity 85 and 87)", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    static String label(int day) {",
      "        return switch (day) {",
      '            case 1 -> "Monday";',
      '            case 2, 3 -> "midweek";',
      '            case 3 -> "Wednesday";',
      '            default -> "other";',
      "        };",
      "    }",
      "    static int code(String letter, int k) {",
      "        switch (k) {",
      '            case "1" -> System.out.println(1);',
      "            default -> System.out.println(0);",
      "        }",
      "        return switch (letter) {",
      "            case 'a' -> 1;",
      "            default -> 0;",
      "        };",
      "    }",
      "    static String kind(Object value) {",
      "        return switch (value) {",
      '            case CharSequence text -> "text";',
      '            case String s -> "string";',
      '            case Integer n -> "number";',
      '            case 0 -> "zero";',
      '            default -> "other";',
      "        };",
      "    }",
      "    static void print(int size, String day) {",
      "        switch (size) {",
      '            case 1 -> System.out.println("small");',
      "            case 2:",
      '                System.out.println("big");',
      "                break;",
      "        }",
      "        switch (day) {",
      '            case "sat":',
      '                System.out.println("weekend");',
      "                break;",
      '            case "mon" -> System.out.println("work");',
      "        }",
      "    }",
      "}",
    ],
  });
  has(explain(files, "Main.java", 6, "case", "compiler.err.duplicate.case.label", "duplicate case label"), "This switch already has case 3 (on line 5)", "list them in one case");
  for (const [t, extra] of [["double", "Use if and else if instead"], ["long", "you could cast it: switch ((int) value)"], ["boolean", "if (on) { ... } else { ... }"]])
    has(explainDiagnostic({ kind: "error", code: "compiler.err.selector.type.not.allowed", file: "Main.java", line: 1, column: 1, message: `selector type ${t} is not allowed`, formatted: "" }, files), `switch can't switch on a ${t}`, "In Java 21 it works on int, char, short and byte values, on Strings and enums", extra);
  has(explain(files, "Main.java", 12, '"1"', "compiler.err.prob.found.req", "incompatible types: String cannot be converted to int"), "This case's value is a String, but the switch works on an int", "Write the number without quotes: 1.");
  has(explain(files, "Main.java", 16, "'a'", "compiler.err.prob.found.req", "incompatible types: char cannot be converted to String"), "This case's value is a char, but the switch works on a String", "Text goes in double quotes: \"a\", not 'a'.");
  has(explain(files, "Main.java", 23, "String s", "compiler.err.pattern.dominated", "this case label is dominated by a preceding case label"), "case CharSequence text (on line 22)", "every String is a CharSequence", "case String s above case CharSequence text");
  has(explain(files, "Main.java", 25, "0", "compiler.err.pattern.dominated", "this case label is dominated by a preceding case label"), "case Integer n (on line 24)", "constants go before the patterns", "case 0 above case Integer n");
  has(explain(files, "Main.java", 32, "case", "compiler.err.switch.mixing.case.types", "different case kinds used in the switch"), "its first case uses an arrow (case 1 -> ...), and case 2 uses a colon (case 2:)", "write case 2 -> ...");
  has(explain(files, "Main.java", 40, "case", "compiler.err.switch.mixing.case.types", "different case kinds used in the switch"), 'its first case uses a colon (case "sat":), and case "mon" uses an arrow', 'write case "mon": like the others');
  // A wrong value outside a case keeps its note.
  const plain = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", '        int x = "5";', "    }", "}"] });
  has(explain(plain, "Main.java", 3, '"5"', "compiler.err.prob.found.req", "incompatible types: String cannot be converted to int"), "The value on the right has a different type");
});

test("extra: a class a sealed type doesn't permit, and a permitted class without final, sealed or non-sealed (fidelity 88)", () => {
  const files = program({
    "Main.java": ["sealed interface Payment permits Cash, Card {", "}", "record Cash(int cents) implements Payment {", "}", "class Card implements Payment {", "}", "record Voucher(String code) implements Payment {", "}", "sealed abstract class Vehicle permits Car, Bus {", "}", "final class Car extends Vehicle {", "}", "abstract class Bus extends Vehicle {", "}", "final class Bike extends Vehicle {", "}"],
  });
  const SEALED = "compiler.err.cant.inherit.from.sealed";
  has(explain(files, "Main.java", 7, "record", SEALED, "class is not allowed to extend sealed class: Payment (as it is not listed in its 'permits' clause)"), "Payment is sealed: only the classes named after permits in its header (Cash and Card) may implement it, and Voucher isn't one of them", "sealed interface Payment permits Cash, Card, Voucher", "remove implements Payment from Voucher");
  has(explain(files, "Main.java", 15, "Bike", SEALED, "class is not allowed to extend sealed class: Vehicle (as it is not listed in its 'permits' clause)"), "(Car and Bus) may extend it", "sealed abstract class Vehicle permits Car, Bus, Bike", "remove extends Vehicle from Bike");
  const MODS = ["compiler.err.non.sealed.sealed.or.final.expected", "sealed, non-sealed or final modifiers expected"];
  has(explain(files, "Main.java", 5, "class", ...MODS), "Card implements the sealed interface Payment", "final (none may), sealed (only the ones it lists after permits) or non-sealed (any may)", "final class Card implements Payment");
  has(explain(files, "Main.java", 13, "class", ...MODS), "Bus extends the sealed class Vehicle", "An abstract class is meant to be extended, so it can't be final", "non-sealed abstract class Bus extends Vehicle");
});

test("extra: a pattern variable used after its if, and inside the block of a negated instanceof (fidelity 89)", () => {
  const files = program({
    "Main.java": ["public class Main {", "    static int length(Object value) {", "        if (value instanceof String text) {", "            System.out.println(text);", "        }", "        return text.length();", "    }", "    static int twice(Object value) {", "        if (!(value instanceof Integer number)) {", "            System.out.println(number);", "        }", "        return 0;", "    }", "}"],
  });
  const missing = (name) => `cannot find symbol\n  symbol:   variable ${name}\n  location: class Main`;
  has(explain(files, "Main.java", 6, "text", NOT_FOUND, missing("text")), "text is a pattern variable: instanceof String text on line 3 creates it", "inside the if's block (and after && in the same condition)", "if (!(... instanceof String text)) { return; }");
  has(explain(files, "Main.java", 10, "number", NOT_FOUND, missing("number")), "number is a pattern variable", "the block runs when the test was false, so number doesn't exist in it", "Use number in the else block");
  // A variable created in an ended block still gets the block note; an unknown name the general one.
  const block = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        if (args.length > 0) {", "            int count = 1;", "        }", "        System.out.println(count);", "        System.out.println(totl);", "    }", "}"] });
  has(explain(block, "Main.java", 6, "count", NOT_FOUND, missing("count")), "count was created inside the if block above");
  has(explain(block, "Main.java", 7, "totl", NOT_FOUND, missing("totl")), "Java doesn't know a variable with this name here.");
});

test("extra: text after a text block's opening \"\"\", its closing \"\"\" read as another opening, and one on one line (fidelity 90)", () => {
  const files = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", '        String poem = """Roses are red,', "            violets are blue.", '            """;', '        String one = """hello""";', "    }", "}"] });
  const OPEN = ["compiler.err.illegal.text.block.open", "illegal text block open delimiter sequence, missing line terminator"];
  has(explain(files, "Main.java", 3, "Roses", ...OPEN), 'A text block\'s opening """ must end its line', 'keep String poem = """ on this line', "(Roses are red,) to the next line");
  has(explain(files, "Main.java", 5, ";", ...OPEN), 'Java read this """ as the start of another text block, because the text block above (on line 3) didn\'t open properly');
  const one = program({ "Main.java": ["public class Main {", '    String one = """hello""";', "}"] });
  has(explain(one, "Main.java", 2, "hello", ...OPEN), "can't be on one line", '"hello"');
});

test("extra: var without a value, with null, an array initializer or a lambda, a var variable given another type, and var outside a method (fidelity 91 and 92)", () => {
  const INFER = "compiler.err.cant.infer.local.var.type";
  const files = program({ "Main.java": ["public class Main {", "    private var count = 0;", "    static var twice(int x) {", "        return x * 2;", "    }", "    static int half(var x) {", "        return x / 2;", "    }", "    public static void main(String[] args) {", "        var total;", "        var best = null;", "        var numbers = {1, 2, 3};", "        var add = (int x) -> x * 2;", "        var size = 0;", '        size = "many";', "        var a = 1, b = 2;", "    }", "}"] });
  has(explain(files, "Main.java", 10, "total", INFER, "cannot infer type for local variable total\n  (cannot use 'var' on variable without initializer)"), "a var variable needs its value on the same line: var total = 0;", "int total;");
  has(explain(files, "Main.java", 11, "best", INFER, "cannot infer type for local variable best\n  (variable initializer is 'null')"), "null has no type of its own", "String best = null;");
  has(explain(files, "Main.java", 12, "numbers", INFER, "cannot infer type for local variable numbers\n  (array initializer needs an explicit target-type)"), "int[] numbers = {1, 2, 3};", "var numbers = new int[] {1, 2, 3};");
  has(explain(files, "Main.java", 13, "add", INFER, "cannot infer type for local variable add\n  (lambda expression needs an explicit target-type)"), "A lambda has no type of its own");
  has(explain(files, "Main.java", 15, '"many"', "compiler.err.prob.found.req", "incompatible types: String cannot be converted to int"), "size was created with var size = 0;, so Java gave it the type of that first value, int", "var doesn't let a variable change type later");
  const HERE = ["compiler.err.restricted.type.not.allowed.here", "'var' is not allowed here"];
  has(explain(files, "Main.java", 2, "var", ...HERE), "var works only for local variables", "a lambda's parameters and a record pattern's components", "count is an instance variable", "private int count = 0;");
  // var as an instanceof pattern's type: the pattern variable is local, so the message must not open with "only for local variables".
  const pattern = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", '        Object o = "x";', "        if (o instanceof var x) {", "            System.out.println(x);", "        }", "    }", "}"] });
  const inst = explain(pattern, "Main.java", 4, "var", ...HERE);
  has(inst, "A pattern after instanceof must name the type it checks for", "o instanceof String x");
  assert.ok(!inst.includes("only for local variables"), inst);
  has(explain(files, "Main.java", 3, "var", ...HERE), "A method's return type must be written out: replace var before twice(...)");
  has(explain(files, "Main.java", 6, "var", ...HERE), "A method's parameters must have their types written out: replace var before x");
  has(explain(files, "Main.java", 16, "var", "compiler.err.restricted.type.not.allowed.compound", "'var' is not allowed in a compound declaration"), "var a = 1; and then var b = 2;");
});

/** HotSpot's trace of a StackOverflowError: the same frames over and over (it prints up to 1024; a few are enough here). */
const overflow = (frames, times = 30) => `Exception in thread "main" java.lang.StackOverflowError\n${Array.from({ length: times }, () => frames.map((f) => `\tat ${f}\n`).join("")).join("")}`;

test("extra crashes: a StackOverflowError names the method and why the recursion never ended: no base case, the same value, a base case jumped over, two methods", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    static int factorial(int n) {",
      "        return n * factorial(n - 1);",
      "    }",
      "    static int countDown(int n) {",
      "        if (n == 0) {",
      "            return 0;",
      "        }",
      "        return countDown(n - 2);",
      "    }",
      "    static int sum(int n) {",
      "        if (n == 0) {",
      "            return 0;",
      "        }",
      "        return n + sum(n);",
      "    }",
      "    static boolean isEven(int n) {",
      "        if (n == 0) {",
      "            return true;",
      "        }",
      "        return isOdd(n + 1);",
      "    }",
      "    static boolean isOdd(int n) {",
      "        if (n == 0) {",
      "            return false;",
      "        }",
      "        return isEven(n - 1);",
      "    }",
      "}",
    ],
  });
  const none = explainCrash(overflow(["Main.factorial(Main.java:3)"]), files);
  assert.equal(none.line, 3);
  has(none.explanation, "factorial calls itself on line 3 (Main.java)", "Java keeps every unfinished call on the call stack", "factorial has no base case", "if (n <= 0) { return ...; }");
  has(explainCrash(overflow(["Main.countDown(Main.java:9)"]), files).explanation, "countDown has a base case (the if on line 6), but the calls never reach it", "An == test is missed when the value jumps over it", "n <= 0");
  has(explainCrash(overflow(["Main.sum(Main.java:15)"]), files).explanation, "It calls itself with the same value it got (sum(n))", "sum(n - 1)");
  has(explainCrash(overflow(["Main.isOdd(Main.java:27)", "Main.isEven(Main.java:21)"]), files).explanation, "isOdd and isEven kept calling each other (line 27 and line 21)", "At least one of them needs a base case");
  // A void method has no answer to give back: its base case just returns.
  const bounce = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", "        bounce(40);", "    }", "", "    public static void bounce(int height) {", "        System.out.println(height);", "        bounce(height / 2);", "    }", "    static <T> void each(T item) {", "        each(item);", "    }", "}"] });
  const v = explainCrash(overflow(["Main.bounce(Main.java:8)"]), bounce).explanation;
  has(v, "bounce has no base case: a case, checked before the call, that stops without calling bounce again", "if (height <= 0) { return; }");
  lacks(v, "return ...;", "answer");
  const generic = explainCrash(overflow(["Main.each(Main.java:11)"]), bounce).explanation;
  has(generic, "each has no base case", "if (...) { return; }");
  lacks(generic, "return ...;");
  // Without the program's text, or in Java's own code, the general note stays.
  assert.equal(explainCrash(overflow(["Main.factorial(Main.java:3)"])).explanation.startsWith("factorial calls itself on line 3"), true);
  has(explainCrash(overflow(["java.base/java.util.AbstractCollection.toString(AbstractCollection.java:457)"]), files).explanation, "A method kept calling itself (or methods kept calling each other) without stopping");
});

test("extra crashes: a NullPointerException on a node: past the end of a linked list, an empty list's head, and a tree's leaf in a recursive method", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    static class Node {",
      "        int value;",
      "        Node next;",
      "        Node getNext() {",
      "            return next;",
      "        }",
      "    }",
      "    static class LinkedList {",
      "        private Node head;",
      "        int first() {",
      "            return head.value;",
      "        }",
      "    }",
      "    static class TreeNode {",
      "        int value;",
      "        TreeNode left;",
      "        TreeNode right;",
      "    }",
      "    static int size(TreeNode node) {",
      "        return 1 + size(node.left) + size(node.right);",
      "    }",
      "    public static void main(String[] args) {",
      "        Node current = new Node();",
      "        while (current.next.next != null) {",
      "            current = current.getNext();",
      "        }",
      "    }",
      "}",
    ],
  });
  const npe = (m, frames) => explainCrash(`Exception in thread "main" java.lang.NullPointerException: ${m}\n${frames.map((f) => `\tat ${f}\n`).join("")}`, files);
  has(npe('Cannot read field "next" because "<local1>.next" is null', ["Main.main(Main.java:25)"]).explanation, "The program read next of current.next, but current.next is null: there is no Node there", "In a linked list, null marks the end", "check current.next != null before using current.next.next", "while (node != null)");
  has(npe('Cannot invoke "Main$Node.getNext()" because "<local1>" is null', ["Main.main(Main.java:26)"]).explanation, "The program called getNext() on current, but current is null", "a variable that has followed it past the last node");
  has(npe('Cannot read field "value" because "this.head" is null', ["Main$LinkedList.first(Main.java:12)", "Main.main(Main.java:24)"]).explanation, "head is null while the LinkedList is empty: no node has been added yet", "if (head == null)");
  has(npe('Cannot read field "left" because "<parameter1>" is null', ["Main.size(Main.java:21)", "Main.size(Main.java:21)", "Main.main(Main.java:24)"]).explanation, "The program read left of node, but node is null: there is no TreeNode there", "a leaf's left and right are null", "A recursive method such as size reaches null at every leaf", "if (node == null) { return ...; }");
  // A null that isn't a node keeps the general note.
  has(npe('Cannot invoke "String.length()" because "<local1>" is null', ["Main.main(Main.java:25)"]).explanation, "The program called length() on a String that is null");
});

test("extra: a final variable next to a record with a component of its name keeps the plain note: a class's field, a local, a local in a record's method, and a receiver that isn't a record", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    record Point(int x, int y) {",
      "        Point shift() {",
      "            final int x = 1;",
      "            x = 2;",
      "            return this;",
      "        }",
      "    }",
      "    static class Spot {",
      "        final int x = 0;",
      "        void move() {",
      "            this.x = 3;",
      "        }",
      "    }",
      "    static Spot spot() {",
      "        return new Spot();",
      "    }",
      "    public static void main(String[] args) {",
      "        final int x = 5;",
      "        x = 6;",
      "        Spot s = new Spot();",
      "        s.x = 7;",
      "        spot().x = 8;",
      "        var p = new Point(1, 2);",
      "        p.x = 4;",
      "    }",
      "}",
    ],
  });
  const PLAIN = "This variable is final, so it can't get a new value after the first one.";
  const final = (line, at) => explain(files, "Main.java", line, at, CANT_ASSIGN, "cannot assign a value to final variable x");
  assert.equal(final(5, "x ="), PLAIN);
  assert.equal(final(12, ".x"), PLAIN);
  assert.equal(final(20, "x ="), PLAIN);
  assert.equal(final(22, ".x"), PLAIN);
  assert.equal(final(23, ".x"), PLAIN);
  // var p = new Point(...): p's type is the record, so the record's note.
  has(final(25, ".x"), "x is a component of the record Point", "p = new Point(4, p.y());");
});

test("extra: a wrong value in a case's code on the case's line keeps the general note; only the label gets the case note", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    static void f(int k) {",
      "        int total = 0;",
      '        String name = "";',
      "        switch (k) {",
      '            case 1 -> total = "one";',
      "            case 2: name = 5; break;",
      "            case 6 -> { String q = 3; }",
      "        }",
      "    }",
      "    static void g(Object o) {",
      "        switch (o) {",
      "            case String t -> { int q = t; }",
      "            default -> { }",
      "        }",
      "    }",
      "}",
    ],
  });
  for (const [line, at, from, to] of [[6, '"one"', "String", "int"], [7, "5;", "int", "String"], [8, "3;", "int", "String"], [13, "t;", "String", "int"]]) {
    const note = explain(files, "Main.java", line, at, BAD_TYPES, `incompatible types: ${from} cannot be converted to ${to}`);
    lacks(note, "This case's value");
    has(note, "The value on the right has a different type");
  }
});

test("extra crashes: a StackOverflowError is explained by the part of the trace that repeats: Java's code or a helper on top, and toString through String.valueOf (HotSpot's traces)", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    static String stars(int n) {",
      '        return new StringBuilder().append("*").append(stars(n - 1)).toString();',
      "    }",
      "    static int square(int n) {",
      "        return n * n;",
      "    }",
      "    static int sumSquares(int n) {",
      "        return square(n) +",
      "            sumSquares(n - 1);",
      "    }",
      "    static class Bead {",
      "        String color;",
      "        Bead next;",
      "        public String toString() {",
      '            return color + " " + next;',
      "        }",
      "    }",
      "}",
    ],
  });
  const trace = (top, frames, times = 30) => `Exception in thread "main" java.lang.StackOverflowError\n${top.map((f) => `\tat ${f}\n`).join("")}${Array.from({ length: times }, () => frames.map((f) => `\tat ${f}\n`).join("")).join("")}`;
  // Java's own code on top (the -Xint trace and the JIT's differ there): stars still has no base case.
  const library = explainCrash(trace(["java.base/java.lang.StringBuilder.<init>(StringBuilder.java:106)"], ["Main.stars(Main.java:3)"]), files).explanation;
  has(library, "stars calls itself on line 3 (Main.java)", "stars has no base case", "if (n <= 0) { return ...; }");
  // A helper on top: one method, and the line of its call of itself, not square's.
  const helper = explainCrash(trace(["Main.square(Main.java:6)", "Main.sumSquares(Main.java:9)"], ["Main.sumSquares(Main.java:10)"]), files).explanation;
  has(helper, "sumSquares calls itself on line 10 (Main.java)", "sumSquares has no base case");
  lacks(helper, "kept calling each other", "square");
  // toString through String.valueOf: objects linked in a circle.
  const circle = explainCrash(trace([], ["java.base/java.lang.String.valueOf(String.java:4454)", "Main$Bead.toString(Main.java:16)"]), files).explanation;
  has(circle, "Bead's toString ended up calling itself again (line 16, Main.java)", "went around in a circle (such as a.next = a");
  lacks(circle, "base case");
});

test("extra: a sealed type without a permits list: its subtypes in its file go in the new list, nested ones by their path", () => {
  const files = program({
    "Main.java": ["public class Main {", "}", "sealed interface Shape {", "    record Circle(double r) implements Shape {", "    }", "}", "record Square(double s) implements Shape {", "}"],
    "Hexagon.java": ["public record Hexagon(double s) implements Shape {", "}"],
  });
  const note = explain(files, "Hexagon.java", 1, "record", "compiler.err.cant.inherit.from.sealed", "class is not allowed to extend sealed class: Shape (as it is not listed in its 'permits' clause)");
  has(note, "it has no permits list, so only the classes in its own file (Shape.Circle and Square) may implement it", "sealed interface Shape permits Shape.Circle, Square, Hexagon", "remove implements Shape from Hexagon");
});

test("extra: a switch on one of two enums that share constants names the selector's enum; an enum of Java's own gets the general note", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    enum Color { RED, GREEN, BLUE }",
      "    enum Light { RED, GREEN, AMBER }",
      "    static String a(Light light) {",
      "        return switch (light) {",
      '            case RED -> "stop";',
      '            case GREEN -> "go";',
      "        };",
      "    }",
      "    static String b(Object any) {",
      "        return switch (Main.pick()) {",
      '            case Color.RED -> "r";',
      '            case Color.GREEN -> "g";',
      "        };",
      "    }",
      "    static String d(java.time.DayOfWeek day) {",
      "        return switch (day) {",
      '            case RED -> "m";',
      "        };",
      "    }",
      "    static Color pick() {",
      "        return Color.RED;",
      "    }",
      "}",
    ],
  });
  const NOT_ALL = "the switch expression does not cover all possible input values";
  has(explain(files, "Main.java", 5, "switch", "compiler.err.not.exhaustive", NOT_ALL), "no case for AMBER of the enum Light");
  has(explain(files, "Main.java", 11, "switch", "compiler.err.not.exhaustive", NOT_ALL), "no case for BLUE of the enum Color");
  const other = explain(files, "Main.java", 17, "switch", "compiler.err.not.exhaustive", NOT_ALL);
  lacks(other, "enum Color", "enum Light");
  has(other, "Add default -> ... at the end");
});

test("extra: an ordinary variable of the same name created after the pattern gets the block note, not the pattern note", () => {
  const missing = (name) => `cannot find symbol\n  symbol:   variable ${name}\n  location: class Main`;
  // (a) a for loop's variable created after the pattern, used after the loop.
  const forLoop = program({ "Main.java": ["public class Main {", "    static int a(Object o) {", "        if (o instanceof String s) {", "            System.out.println(s);", "        }", "        for (int s = 0; s < 3; s++) {", "            System.out.println(s);", "        }", "        return s;", "    }", "}"] });
  const a = explain(forLoop, "Main.java", 9, "s", NOT_FOUND, missing("s"));
  has(a, "s was created in the header of the for loop above");
  assert.ok(!a.includes("pattern variable"), a);
  // (b) the local comes before the pattern: the pattern is the one meant, and keeps the pattern note.
  const before = program({ "Main.java": ["public class Main {", "    static int b(Object o) {", "        if (o != null) {", "            int s = 1;", "        }", "        if (o instanceof String s) {", "            System.out.println(s);", "        }", "        return s.length();", "    }", "}"] });
  has(explain(before, "Main.java", 9, "s", NOT_FOUND, missing("s")), "s is a pattern variable: instanceof String s on line 6 creates it");
  // (c) a for-each variable created after the pattern.
  const forEach = program({ "Main.java": ["public class Main {", "    static int c(Object o, String[] words) {", "        if (o instanceof String s) {", "            System.out.println(s);", "        }", "        for (String s : words) {", "            System.out.println(s);", "        }", "        return s.length();", "    }", "}"] });
  const c = explain(forEach, "Main.java", 9, "s", NOT_FOUND, missing("s"));
  assert.ok(!c.includes("pattern variable"), c);
  has(c, "s was created");
  // (d) a block local created after the pattern.
  const blockLocal = program({ "Main.java": ["public class Main {", "    static int d(Object o) {", "        if (o instanceof String s) {", "            System.out.println(s);", "        }", "        if (o != null) {", "            int s = 2;", "        }", "        return s;", "    }", "}"] });
  const dd = explain(blockLocal, "Main.java", 9, "s", NOT_FOUND, missing("s"));
  has(dd, "s was created inside the if block above");
  assert.ok(!dd.includes("pattern variable"), dd);
});

test("extra: a pattern variable in the else block, after || in the condition, after && of a negated test, and in a ?: (javac's carets)", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    static int a(Object v) {",
      "        if (v instanceof String t) {",
      "            return 1;",
      "        } else {",
      "            return t.length();",
      "        }",
      "    }",
      "    static boolean b(Object v) {",
      "        if (v instanceof String t || t.isEmpty()) {",
      "            return true;",
      "        }",
      "        return false;",
      "    }",
      "    static boolean c(Object v) {",
      "        if (!(v instanceof Integer k) && k > 0) {",
      "            return true;",
      "        }",
      "        return false;",
      "    }",
      "    static int d(Object v) {",
      "        return v instanceof String s ? 1 : s.length();",
      "    }",
      "}",
    ],
  });
  const missing = (name) => `cannot find symbol\n  symbol:   variable ${name}\n  location: class Main`;
  const elseNote = explain(files, "Main.java", 6, "t.", NOT_FOUND, missing("t"));
  has(elseNote, "In the else block the test was false, so t doesn't exist there", "Move the code that uses t into the if's block");
  lacks(elseNote, "after that block");
  const or = explain(files, "Main.java", 10, "t.isEmpty", NOT_FOUND, missing("t"));
  has(or, "After || the test may have been false", "use && instead");
  lacks(or, "after that block");
  const and = explain(files, "Main.java", 16, "k >", NOT_FOUND, missing("k"));
  has(and, "the instanceof test was false", "With || instead");
  lacks(and, "always leaves");
  const ternary = explain(files, "Main.java", 22, "s.length", NOT_FOUND, missing("s"));
  has(ternary, "the part of ? : for false");
  lacks(ternary, "if's block (and", "after that block");
});

test("extra: arrow and colon cases mixed with a default: default is named as a label, and counts as the first one", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    static void a(int k) {",
      "        switch (k) {",
      "            case 1 -> System.out.println(1);",
      "            default: System.out.println(0);",
      "        }",
      "        switch (k) {",
      "            case 1: System.out.println(1); break;",
      "            default -> System.out.println(0);",
      "        }",
      "        switch (k) {",
      "            default -> System.out.println(0);",
      "            case 1: System.out.println(1);",
      "        }",
      "    }",
      "}",
    ],
  });
  const MIXED = ["compiler.err.switch.mixing.case.types", "different case kinds used in the switch"];
  const one = explain(files, "Main.java", 5, "default", ...MIXED);
  has(one, "its first case uses an arrow (case 1 -> ...), and default uses a colon (default:)", "write default -> ...");
  lacks(one, "this case");
  const two = explain(files, "Main.java", 9, "default", ...MIXED);
  has(two, "its first case uses a colon (case 1:), and default uses an arrow (default -> ...)", "write default: like the others");
  const three = explain(files, "Main.java", 13, "case", ...MIXED);
  has(three, "its first label, default, uses an arrow (default -> ...), and case 1 uses a colon (case 1:)", "write case 1 -> ...");
});

test("extra: var for a static field keeps its modifiers, and var in a catch or a record's header names what goes there instead", () => {
  const files = program({ "Main.java": ["public class Main {", "    static var count = 0;", '    private static final var NAME = "x";', "    record R(var x) {}", "    public static void main(String[] args) {", "        try {", "            System.out.println(1);", "        } catch (var e) {", "        }", "    }", "}"] });
  const HERE = ["compiler.err.restricted.type.not.allowed.here", "'var' is not allowed here"];
  const count = explain(files, "Main.java", 2, "var", ...HERE);
  has(count, "count is a class variable", "static int count = 0;");
  lacks(count, "instance variable", "private int");
  has(explain(files, "Main.java", 3, "var", ...HERE), 'private static final String NAME = "x";');
  const record = explain(files, "Main.java", 4, "var", ...HERE);
  has(record, "A record's components are listed in its header with their types written out", "record R(int x)");
  lacks(record, "method's parameters");
  const caught = explain(files, "Main.java", 8, "var", ...HERE);
  has(caught, "A catch must name the type of exception it catches", "catch (Exception e)");
  lacks(caught, "such as int");
});

test("extra crashes: a null link of a class that isn't a list or a tree keeps the general note; a list's next without a loop keeps the list note", () => {
  const files = program({
    "Main.java": [
      "public class Main {",
      "    static class Person {",
      "        String name;",
      "        Person mentor;",
      "    }",
      "    static class Clue {",
      "        String place;",
      "        Clue next;",
      "    }",
      "    public static void main(String[] args) {",
      "        Person ada = new Person();",
      "        System.out.println(ada.mentor.name);",
      "        Clue first = new Clue();",
      "        System.out.println(first.next.next.place);",
      "    }",
      "}",
    ],
  });
  const npe = (m, line) => explainCrash(`Exception in thread "main" java.lang.NullPointerException: ${m}\n\tat Main.main(Main.java:${line})\n`, files).explanation;
  const person = npe('Cannot read field "name" because "<local1>.mentor" is null', 12);
  lacks(person, "linked list", "In a tree");
  has(person, "null");
  has(npe('Cannot read field "next" because "<local2>.next" is null', 14), "In a linked list, null marks the end", "first.next");
  // A family tree's Person.parent (or child) is not a list's link: the general note, unless a loop follows it.
  const family = program({
    "Main.java": [
      "public class Main {",
      "    static class Person {",
      "        String name;",
      "        Person parent;",
      "        Person child;",
      "    }",
      "    public static void main(String[] args) {",
      "        Person ada = new Person();",
      "        System.out.println(ada.parent.name);",
      "        System.out.println(ada.child.name);",
      "        int depth = 0;",
      "        for (Person p = ada; p.parent.name != null; p = p.parent) {",
      "            depth++;",
      "        }",
      "    }",
      "}",
    ],
  });
  const fam = (m, line) => explainCrash(`Exception in thread "main" java.lang.NullPointerException: ${m}\n\tat Main.main(Main.java:${line})\n`, family).explanation;
  for (const [m, line] of [['Cannot read field "name" because "<local1>.parent" is null', 9], ['Cannot read field "name" because "<local1>.child" is null', 10]]) {
    const text = fam(m, line);
    lacks(text, "linked list", "In a tree", "while (node != null)");
    has(text, "null");
  }
  // A loop that follows parent keeps the linked note.
  has(fam('Cannot read field "name" because "<local3>.parent" is null', 12), "Check for null before using a node");
});

test("extra: getFirst() on a generic record names its accessor", () => {
  const files = program({ "Main.java": ["public class Main {", "    record Pair<A, B>(A first, B second) {}", "    public static void main(String[] args) {", '        Pair<String, Integer> p = new Pair<>("a", 1);', "        System.out.println(p.getFirst());", "    }", "}"] });
  has(explain(files, "Main.java", 5, ".getFirst", NOT_FOUND_CALL, "cannot find symbol\n  symbol:   method getFirst()\n  location: variable p of type Pair<String,Integer>"), "Pair is a record", "p.first(), not p.getFirst()");
});

// ---------------------------------------------------------------- the frame of a program (modules 1 to 3)

const EXPECTED = "compiler.err.expected";
const ILLEGAL_TYPE = "compiler.err.illegal.start.of.type";
const OUTSIDE = "compiler.err.expected4";
const OUTSIDE_MESSAGE = "class, interface, enum, or record expected";

test("a statement directly inside the class: both of javac's messages say it belongs in the main method", () => {
  const files = program({ "Main.java": ["public class Main {", "", '        System.out.println("The frame is mine now.");', "", "}"] });
  for (const note of [explain(files, "Main.java", 3, "(", EXPECTED, "<identifier> expected"), explain(files, "Main.java", 3, '"The', ILLEGAL_TYPE, "illegal start of type")])
    has(note, "directly inside the class", "has to be inside a method", "public static void main(String[] args) {");
  // The same for a statement after a main method that was closed too early, and for a value given to a variable.
  const early = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", "    }", '    System.out.println("Hi");', "    count = 5;", "}"] });
  has(explain(early, "Main.java", 4, "(", EXPECTED, "<identifier> expected"), "directly inside the class", "after its { and before its }");
  has(explain(early, "Main.java", 5, "=", EXPECTED, "<identifier> expected"), "directly inside the class");
});

test("an <identifier> expected that isn't a stray statement keeps the general note", () => {
  const files = program({ "Main.java": ["public class Main {", "    public static void greet(String) {", "    }", "}"] });
  has(explain(files, "Main.java", 2, ")", EXPECTED, "<identifier> expected"), "Check for a missing bracket, parenthesis or semicolon");
});

test("a line outside the class, and one closing brace too many", () => {
  const bare = program({ "Main.java": ['System.out.println("Hi");'] });
  has(explain(bare, "Main.java", 1, "System", OUTSIDE, OUTSIDE_MESSAGE), "outside the class", "public class Main {", "inside the main method");
  const extra = program({ "Main.java": ["public class Main {", "    public static void main(String[] args) {", "    }", "}", "}"] });
  has(explain(extra, "Main.java", 5, "}", OUTSIDE, OUTSIDE_MESSAGE), "nothing left to close", "every { needs exactly one }");
});

test("a method outside the class isn't explained as a preview feature", () => {
  const files = program({ "Main.java": ["public class Main {", "}", "public static void main(String[] args) {", "}"] });
  const note = explain(files, "Main.java", 3, "void", "compiler.err.preview.feature.disabled.plural", "unnamed classes are a preview feature and are disabled by default.\n  (use --enable-preview to enable unnamed classes)");
  has(note, "This method is outside the class", "public class Main { comes before it", "the class's closing brace } comes after it");
  // A variable outside the class gets the same message from javac.
  const variable = program({ "Main.java": ["int count = 0;", "public class Main {", "}"] });
  has(explain(variable, "Main.java", 1, "count", "compiler.err.preview.feature.disabled.plural", "unnamed classes are a preview feature and are disabled by default.\n  (use --enable-preview to enable unnamed classes)"), "This line is outside the class");
});

test("in a class of its own, the notes name that class and don't send a statement to main", () => {
  const files = program({ "Main.java": ["public class Main {", "}"], "Book.java": ["public class Book {", "    private int pages;", "    pages = 5;", '    System.out.println("x");', "}", "import java.util.List;", "int extra = 1;"] });
  const note = explain(files, "Book.java", 4, "(", EXPECTED, "<identifier> expected");
  has(note, "directly inside the class", "one of the class's methods (or its constructor)");
  assert.ok(!note.includes("main"), note);
  has(explain(files, "Book.java", 6, "import", OUTSIDE, OUTSIDE_MESSAGE), "An import goes at the very top of the file");
  has(explain(files, "Book.java", 7, "extra", "compiler.err.preview.feature.disabled.plural", "unnamed classes are a preview feature and are disabled by default.\n  (use --enable-preview to enable unnamed classes)"), "public class Book { comes before it");
});

test("a keyword of the frame with a capital letter", () => {
  const upper = program({ "Main.java": ["Public class Main {", "    public Static void main(String[] args) {", "    }", "}"] });
  has(explain(upper, "Main.java", 1, "Public", OUTSIDE, OUTSIDE_MESSAGE), "lower case: public, not Public");
  has(explain(upper, "Main.java", 2, " void", EXPECTED, "<identifier> expected"), "lower case: static, not Static");
  // In text, a capital letter is fine: the note is about the code.
  const text = program({ "Main.java": ["public class Main {", '    System.out.println("Static and Public");', "}"] });
  has(explain(text, "Main.java", 2, "(", EXPECTED, "<identifier> expected"), "directly inside the class");
});

test("an import inside the class, and string with a small s", () => {
  const files = program({ "Main.java": ["public class Main {", "    import java.util.Scanner;", "    public static void main(string[] args) {", "    }", "}"] });
  has(explain(files, "Main.java", 2, "import", ILLEGAL_TYPE, "illegal start of type"), "An import goes at the very top of the file, above the class");
  has(explain(files, "Main.java", 3, "string", "compiler.err.cant.resolve.location", "cannot find symbol\n  symbol:   class string\n  location: class Main"), "String starts with a capital S");
});
