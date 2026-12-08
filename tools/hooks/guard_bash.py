"""PreToolUse guard for Bash: block destructive, outward and secret-reading commands.

Backs up the settings.json deny list for what prefix rules cannot express: compound
commands, wrappers (env, xargs, uv run, ...), pipe-to-shell, find -delete, mid-command git
flags, Bash reads of secrets (D-010), and shell writes into locked acceptance dirs.
Best effort, not a shell parser: errs toward blocking.
"""
from __future__ import annotations

import os
import re
import shlex
import sys
from dataclasses import dataclass, field

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir

import hooklib

DESTRUCTIVE = {"rm", "rmdir", "unlink", "sudo", "shred", "srm"}
SHELLS = {"sh", "bash", "zsh", "dash", "ksh", "fish"}
FETCHERS = {"curl", "wget"}
SHELL_RUNNERS = SHELLS | {"source", "."}
SIMPLE_WRAPPERS = {"nohup", "time", "command", "builtin", "exec", "stdbuf", "nice",
                   "caffeinate"}
TIMEOUTS = {"timeout", "gtimeout"}  # flags, then a duration, then the command
KEYWORDS = {"{", "}", "!", "if", "then", "else", "elif", "do", "while", "until", "fi",
            "done", "coproc"}
VALUE_FLAGS = {  # wrapper flags that take a separate value
    "env": {"-u", "-C", "-S"},
    "xargs": {"-I", "-n", "-P", "-L", "-d", "-E", "-s", "-a"},
    "uv": {"--with", "--python", "--project", "--directory", "--group", "--extra", "-p"},
    "nice": {"-n"},
    "timeout": {"-s", "-k", "--signal", "--kill-after"},
    "caffeinate": {"-w", "-t"},
}
VALUE_FLAGS["gtimeout"] = VALUE_FLAGS["timeout"]
GIT_VALUE_OPTS = {"-C", "-c", "--git-dir", "--work-tree", "--namespace"}
BRANCH_FORCE_LONG = {"--delete", "--force"}
BRANCH_FORCE_SHORT = set("DfMC")  # also inside clusters such as -df, -Mf
SAFE_ENV_FILES = {".env.example", ".env.sample", ".env.template", ".env.dist"}
SEPARATORS = set(";&|()")
ASSIGN_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=")


@dataclass
class Segment:
    words: list[str]
    piped_from: list[str] | None = None
    redirects: list[str] = field(default_factory=list)
    herestrings: list[str] = field(default_factory=list)  # bash <<< 'script'


def _close_paren(cmd: str, i: int) -> int:
    """Index of the ')' closing a group whose body starts at i (quote-aware), or len(cmd)."""
    depth, quote = 1, None
    while i < len(cmd):
        c = cmd[i]
        if quote:
            if c == quote:
                quote = None
            elif c == "\\" and quote == '"':
                i += 1
        elif c in "'\"":
            quote = c
        elif c == "\\":
            i += 1
        elif c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return len(cmd)


def _substitutions(cmd: str) -> tuple[str, list[str]]:
    """Pull out $(...), <(...), >(...) and `...` bodies, except inside single quotes."""
    inner, out, i, quote = [], [], 0, None
    while i < len(cmd):
        c = cmd[i]
        if quote == "'":
            quote = None if c == "'" else quote
            out.append(c)
            i += 1
        elif c == "\\" and i + 1 < len(cmd):
            out.append(cmd[i:i + 2])
            i += 2
        elif c in "'\"" and quote in (None, c):
            quote = None if quote == c else c
            out.append(c)
            i += 1
        elif cmd.startswith("$((", i):  # arithmetic: not a command, but may nest $(...)
            j = _close_paren(cmd, i + 2)
            inner += _substitutions(cmd[i + 3:j])[1]
            out.append(" ARITH ")
            i = j + 1
        elif cmd.startswith(("$(", "<(", ">("), i):
            j = _close_paren(cmd, i + 2)
            inner.append(cmd[i + 2:j])
            out.append(" SUBST ")
            i = j + 1
        elif c == "`":
            j = cmd.find("`", i + 1)
            j = len(cmd) if j < 0 else j
            inner.append(cmd[i + 1:j])
            out.append(" SUBST ")
            i = j + 1
        else:
            out.append(c)
            i += 1
    return "".join(out), inner


RUNNER_LINE_RE = re.compile(
    r"(?:^|[\s;&|(])(?:\S*/)?(?:sh|bash|zsh|dash|ksh|fish|source|\.)(?=\s|$|[;&|)])")
WORD_END = set(" \t\n;&|<>()")


def _read_delim(cmd: str, i: int) -> tuple[str, bool, int]:
    """Read a heredoc delimiter word at i: (delimiter, quoted, end index). Fails closed."""
    j = i
    while j < len(cmd) and cmd[j] not in WORD_END:
        if cmd[j] in "'\"":
            k = cmd.find(cmd[j], j + 1)
            if k < 0:
                raise ValueError("unbalanced quote in heredoc delimiter")
            j = k
        j += 1
    raw = cmd[i:j]
    delim = re.sub(r"['\"\\]", "", raw)
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", delim):
        raise ValueError(f"unsupported heredoc delimiter {raw!r}")
    return delim, delim != raw, j


def _heredoc_body(cmd: str, i: int, delim: str, strip_tabs: bool) -> tuple[str, int]:
    """Body starting at i up to the delimiter line; (body, index after it). Fails closed."""
    j = i
    while j <= len(cmd):
        nl = cmd.find("\n", j)
        nl = len(cmd) if nl < 0 else nl
        line = cmd[j:nl].lstrip("\t") if strip_tabs else cmd[j:nl]
        if line == delim:
            return cmd[i:j], min(nl + 1, len(cmd))
        if nl >= len(cmd):
            break
        j = nl + 1
    raise ValueError(f"unterminated heredoc ({delim})")


def _copy_backticks(cmd: str, i: int, out: list[str]) -> int:
    """Copy a `...` span verbatim (parsed later as a substitution); fail closed if open."""
    k = cmd.find("`", i + 1)
    if k < 0:
        raise ValueError("unbalanced backtick")
    out.append(cmd[i:k + 1])
    return k + 1


def _raw_substitutions(body: str) -> list[str]:
    """$(...) and `...` parts of unquoted heredoc text, where quotes are plain characters."""
    subs, i = [], 0
    while i < len(body):
        if body.startswith("$(", i):
            depth, j = 1, i + 2
            while j < len(body) and depth:
                depth += {"(": 1, ")": -1}.get(body[j], 0)
                j += 1
            subs.append(body[i + 2:j - 1] if depth == 0 else body[i + 2:])
            i = j
        elif body[i] == "`":
            j = body.find("`", i + 1)
            j = len(body) if j < 0 else j
            subs.append(body[i + 1:j])
            i = j + 1
        else:
            i += 1
    return subs


def strip_heredocs(cmd: str) -> str:
    """Quote-aware pre-pass: drop # comments and heredoc bodies (data, not commands).

    Fails closed (ValueError) on $'...' quoting and unterminated or odd heredocs. A body is
    kept as commands when its line runs a shell (bash <<EOF, ... | sh); an unquoted body keeps
    only its $(...) and backtick parts.
    """
    out, stack, pending, line_start, i, n = [], [], [], 0, 0, len(cmd)
    word_start = True  # next char starts a word (only unescaped blanks/operators set this)
    while i < n:
        c = cmd[i]
        if c == "\\" and cmd.startswith("\n", i + 1):  # line continuation: join lines
            i += 2
            continue
        if stack and stack[-1] == '"':  # inside double quotes
            if c == "\\":
                out.append(cmd[i:i + 2])
                i += 2
                continue
            if c == '"':
                stack.pop()
            elif c == "`":
                i = _copy_backticks(cmd, i, out)
                continue
            elif cmd.startswith("$(", i) and not cmd.startswith("$((", i):
                stack.append("(")
                out.append("$(")
                i += 2
                continue
            out.append(c)
            i += 1
            continue
        if cmd.startswith("$'", i):
            raise ValueError("$'...' quoting is not supported")
        at_word_start, word_start = word_start, c in " \t\n;&|("
        if c == "'":
            k = cmd.find("'", i + 1)
            if k < 0:
                raise ValueError("No closing quotation")
            out.append(cmd[i:k + 1])
            i = k + 1
        elif c == "\\":
            out.append(cmd[i:i + 2])
            i += 2
        elif c == "`":
            i = _copy_backticks(cmd, i, out)
        elif c == '"':
            stack.append('"')
            out.append(c)
            i += 1
        elif cmd.startswith("$((", i) or (at_word_start and cmd.startswith("((", i)):
            k = _close_paren(cmd, i + (2 if c == "$" else 1))
            out.append(cmd[i:k + 1])
            i = k + 1
        elif c == "(" or cmd.startswith(("$(", "<(", ">("), i):
            k = 1 if c == "(" else 2
            stack.append("(")
            out.append(cmd[i:i + k])
            i += k
            word_start = True
        elif c == ")" and stack and stack[-1] == "(":
            stack.pop()
            out.append(c)
            i += 1
        elif c == "#" and at_word_start:
            k = cmd.find("\n", i)
            i = n if k < 0 else k
            word_start = True
        elif cmd.startswith("<<<", i):  # here-string: a redirect word, not a heredoc
            out.append("<<<")
            i += 3
        elif cmd.startswith("<<", i):
            k = i + 2
            strip_tabs = cmd.startswith("-", k)
            k += strip_tabs
            while k < n and cmd[k] in " \t":
                k += 1
            delim, quoted, i = _read_delim(cmd, k)
            pending.append((delim, strip_tabs, quoted))
            out.append(" ")
        elif c == "\n":
            line = re.sub(r"[\'\"\\]", "", cmd[line_start:i])  # "bash", b\ash count too
            runs_shell = bool(RUNNER_LINE_RE.search(line))
            out.append(c)
            i += 1
            for delim, strip_tabs, quoted in pending:
                body, i = _heredoc_body(cmd, i, delim, strip_tabs)
                if runs_shell:
                    out.append(body + "\n")
                elif not quoted:  # quotes are literal in a heredoc body: scan without them
                    out.append("".join(f"$({s})\n" for s in _raw_substitutions(body)))
            pending, line_start = [], i
        else:
            out.append(c)
            i += 1
    if pending:
        raise ValueError(f"unterminated heredoc ({pending[0][0]})")
    return "".join(out)


def segments(cmd: str) -> list[Segment]:
    """Split a command line into simple commands; raises ValueError on unbalanced quotes."""
    text, inner = _substitutions(strip_heredocs(cmd))
    text = text.replace("\n", " ; ")
    lex = shlex.shlex(text, posix=True, punctuation_chars=True)
    lex.whitespace_split = True
    lex.commenters = ""  # comments were removed quote-aware in strip_heredocs
    segs, cur, piped, redirect_next = [], Segment([]), None, ""
    for tok in list(lex):
        if redirect_next:
            cur.redirects.append(tok)
            if redirect_next == "<<<":
                cur.herestrings.append(tok)
            redirect_next = ""
        elif tok and set(tok) <= SEPARATORS:
            cur.piped_from = piped
            segs.append(cur)
            piped = cur.words if tok in ("|", "|&") else None
            cur = Segment([])
        elif tok and set(tok) <= set("<>&|") and ("<" in tok or ">" in tok):
            redirect_next = tok
        else:
            cur.words.append(tok)
    cur.piped_from = piped
    segs.append(cur)
    for body in inner:
        segs += segments(body)
    return [s for s in segs if s.words or s.redirects]


def _skip_flags(words: list[str], i: int, value_flags: set[str]) -> int:
    while i < len(words) and (words[i].startswith("-") or ASSIGN_RE.match(words[i])):
        i += 2 if words[i] in value_flags else 1
    return i


def unwrap(words: list[str]) -> list[str]:
    """Strip env assignments and wrapper commands; return [basename(cmd), *args]."""
    i = 0
    while i < len(words):
        if ASSIGN_RE.match(words[i]):
            i += 1
            continue
        name = os.path.basename(words[i])
        if words[i] in KEYWORDS:
            i += 1
        elif words[i] == "function":  # function NAME { ... }
            i += 2
        elif name in SIMPLE_WRAPPERS:
            i = _skip_flags(words, i + 1, VALUE_FLAGS.get(name, set()))
        elif name in TIMEOUTS:
            i = _skip_flags(words, i + 1, VALUE_FLAGS[name]) + 1  # skip the duration
        elif name in ("env", "xargs"):
            i = _skip_flags(words, i + 1, VALUE_FLAGS[name])
        elif name == "uv" and i + 1 < len(words) and words[i + 1] == "run":
            i = _skip_flags(words, i + 2, VALUE_FLAGS["uv"])
        else:
            return [name, *words[i + 1:]]
    return []


def is_secret(token: str) -> bool:
    """Path-like tokens naming .env*, .ssh or credentials files.

    Components are split on "/"; prose ("guard .env reads", "credentials files") is skipped
    because a file-name component never contains whitespace. Bare "credentials" is handled by
    the caller (blocked only if such a file exists).
    """
    parts = token.rstrip("/").split("/")
    base = parts[-1]
    if ".ssh" in parts:
        return True
    if any(ch.isspace() for ch in base):
        return False
    if base.startswith(".env") and base not in SAFE_ENV_FILES:
        return True
    return "credentials" in base and ("/" in token or "." in base)


SEARCHERS = {"grep", "egrep", "fgrep", "rg"}
PRINTERS = {"echo", "printf"}  # their args are text, not files (redirects are still checked)
SEARCH_VALUE_FLAGS = {"-f", "--file", "-A", "-B", "-C", "-m", "--max-count", "--include",
                      "--exclude", "--exclude-dir", "-g", "--glob", "-t", "--type", "-T",
                      "--type-not", "--context", "--after-context", "--before-context"}


def _text_indices(words: list[str], w: list[str]) -> set[int]:
    """Indices in words of args that are text, not file names: grep/rg patterns, echo args.

    w is unwrap(words), always a suffix of words, so its positions map back by an offset.
    """
    if w and w[0] == "git" and git_subcommand(w[1:]) == "grep":
        w = w[_git_sub_index(w[1:]) + 1:]  # git [opts] grep ARGS: treat as grep ARGS
    if not w or w[0] not in PRINTERS | SEARCHERS:
        return set()
    off = len(words) - len(w)
    if w[0] in PRINTERS:
        start = 1
        if w[0] == "printf" and len(w) > 1 and w[1].startswith("-v"):  # printf -v VAR assigns
            start = 3 if w[1] == "-v" else 2
        return set(range(off + start, len(words)))
    pats = [i + 1 for i in range(1, len(w) - 1) if w[i] in ("-e", "--regexp")]
    if not pats:
        pats = [i for i in range(1, len(w))
                if not w[i].startswith("-") and w[i - 1] not in SEARCH_VALUE_FLAGS][:1]
    return {off + i for i in pats}


def _secret_reason(tok: str, base: str) -> str | None:
    bare = "credentials" in tok and not any(ch.isspace() or ch in "/." for ch in tok)
    if is_secret(tok) or (bare and os.path.exists(hooklib.resolve(tok, base))):
        return f"{tok} looks like a secret file; reading secrets is not allowed"
    return None


def _branch_force(arg: str) -> bool:
    if arg in BRANCH_FORCE_LONG:
        return True
    return bool(re.fullmatch(r"-[A-Za-z]+", arg)) and bool(set(arg[1:]) & BRANCH_FORCE_SHORT)


def shell_script(args: list[str]) -> str | None:
    """The script of `sh -c SCRIPT` style args: -c, -lc, -ec ..., with an optional `--`."""
    for i, a in enumerate(args):
        if re.fullmatch(r"-[A-Za-z]*c[A-Za-z]*", a):
            rest = args[i + 1:]
            rest = rest[1:] if rest[:1] == ["--"] else rest
            return rest[0] if rest else None
    return None


def _git_sub_index(args: list[str]) -> int:
    i = 0
    while i < len(args) and args[i].startswith("-"):
        i += 2 if args[i] in GIT_VALUE_OPTS else 1
    return i


def git_subcommand(args: list[str]) -> str | None:
    """The git subcommand after global options (-C dir, -c k=v, ...), or None."""
    i = _git_sub_index(args)
    return args[i] if i < len(args) else None


def _git_reason(args: list[str]) -> str | None:
    i = _git_sub_index(args)
    if i >= len(args):
        return None
    sub, rest = args[i], args[i + 1:]
    if any(a == "--output" or a.startswith("--output=") for a in rest):
        return f"git {sub} --output writes files"
    if sub == "push":
        return "git push is not allowed (nothing is pushed)"
    if sub == "clean":
        return "git clean is not allowed"
    if sub == "reset" and "--hard" in rest:
        return "git reset --hard is not allowed"
    if sub == "branch" and any(_branch_force(a) for a in rest):
        return "git branch delete/force is not allowed"
    return None


def _find_reason(args: list[str]) -> str | None:
    if "-delete" in args:
        return "find -delete is not allowed"
    for i, a in enumerate(args):
        if a in ("-exec", "-execdir", "-ok", "-okdir"):
            target = unwrap(args[i + 1:])
            if target and target[0] in DESTRUCTIVE:
                return f"find {a} {target[0]} is not allowed"
    return None


def _write_target_reason(target: str, base: str, root: str) -> str | None:
    resolved = hooklib.resolve(target, base)
    if hooklib.is_inside(resolved, root):
        locked = hooklib.locked_dir(resolved, root)
        if locked:
            return f"write to {target} is in a locked directory ({locked})"
    return None


CLEANUP_SAFE = {None, "list", "add"}
LAUNCHERS = {"script", "unbuffer"}  # run their args as a command (script also gives a TTY)
CLEANUP_RUNNERS = SHELLS | LAUNCHERS


def _cleanup_args(w: list[str]) -> list[str] | None:
    """Args of a tools/cleanup invocation (direct, via python/-m, a shell or script), else None."""
    if w[0] == "cleanup":
        return w[1:]
    if w[0].startswith("python") or w[0] in CLEANUP_RUNNERS:
        for i, a in enumerate(w[1:], 1):
            name = os.path.basename(a)
            if name in ("cleanup", "cleanup.py") or (w[i - 1] == "-m" and
                                                     a.split(".")[-1] == "cleanup"):
                return w[i + 1:]
    return None


def _cleanup_reason(raw: list[str], w: list[str]) -> str | None:
    """Agents may run only `cleanup [list|add ...]`; apply (or anything unclear) is user-only."""
    reason = ("tools/cleanup: agents may only run `list` or `add`; removal (apply) is for "
              "the user's own terminal")
    if w and (w[0].startswith("$") or w[0] in CLEANUP_RUNNERS) and \
            any(a.startswith("$") for a in w) and \
            any(a == "apply" or a.startswith("$") for a in w[1:]):
        return reason  # $c $a: command or subcommand held in a variable (fails closed)
    args = _cleanup_args(w) if w else None
    if args is None:
        return None
    sub, i = None, 0
    while i < len(args):
        if args[i] == "--root":
            i += 2
        elif args[i] in ("-h", "--help"):
            i += 1
        else:
            sub = args[i]
            break
    piped = {os.path.basename(x) for x in raw} & {"xargs", "script", "unbuffer"}
    return reason if sub not in CLEANUP_SAFE or piped else None


MARKER = "CLAUDECODE"  # set in agent shells; cleanup apply refuses while it is set
VAR_BUILTINS = {"unset", "export", "declare", "typeset", "readonly", "local"}
ENV_CLEARING = {"-i", "-", "--ignore-environment"}


def _flags_after(words: list[str], i: int) -> list[str]:
    j = i + 1
    while j < len(words) and words[j].startswith("-"):
        j += 1
    return words[i + 1:j + 1]  # the flags plus the word after them (a flag's value)


MARKER_READERS = {"printenv"}  # may name CLAUDECODE as a plain word
SEARCH_TEXT_OPTS = {"--grep", "-S", "-G", "--author", "--committer",  # git log patterns
                    "-k"}  # pytest -k EXPR
GLOB_CHARS = set("*?[")
GIT_ALIAS_RE = re.compile(r"alias\.[^=]+=!(.*)", re.DOTALL)


def _launches(words: list[str], w: list[str], i: int) -> bool:
    """Word i is in command position: a prefix word, the command itself, or an arg of a
    launcher (script, unbuffer) that runs its args as a command."""
    off = len(words) - len(w)
    return i <= off or (bool(w) and w[0] in LAUNCHERS)


def _marker_reason(words: list[str], w: list[str], text: set[int]) -> str | None:
    """Unsetting, assigning or clearing CLAUDECODE, judged on parsed words (text args skipped).

    Out of scope (D-028): code run by an interpreter (python -c, a script file).
    """
    reason = f"changing {MARKER} is not allowed (it marks agent shells)"
    for i, tok in enumerate(words):
        if i in text:
            continue
        prev, name = (words[i - 1] if i else ""), os.path.basename(tok)
        if prev in SEARCH_TEXT_OPTS:
            continue  # git log --grep CLAUDECODE: a pattern
        if tok == MARKER and (not w or w[0] not in MARKER_READERS):
            return reason  # unset/read/export/env -u/printf -v CLAUDECODE ...
        unsetter = any(os.path.basename(x) in ("env", "unset") for x in words[:i])
        if tok in (f"-u{MARKER}", f"--unset={MARKER}", f"-v{MARKER}") or (unsetter and (
                tok.startswith(("-u$", "--unset=$")) or
                (prev in ("-u", "--unset") and tok.startswith("$")))):
            return reason
        if tok.startswith(MARKER + "=") and (
                _launches(words, w, i) or any(os.path.basename(x) == "env" for x in words[:i])):
            return reason
        if name in VAR_BUILTINS and any(a.startswith("$") or MARKER in a.split("=", 1)
                                        for a in words[i + 1:]):
            return reason  # export CLAUDECODE=, unset $v, declare -n r=CLAUDECODE
        if name == "env" and _launches(words, w, i) and \
                set(_flags_after(words, i)) & ENV_CLEARING:
            return reason
        if name == "exec" and _launches(words, w, i) and any(
                re.fullmatch(r"-[a-z]*c[a-z]*", f) for f in _flags_after(words, i)):
            return reason  # exec -c: run with an empty environment
    return None


def _env_split_strings(args: list[str]) -> list[str]:
    """Values of env -S / --split-string (a whole command line packed into one word)."""
    found = []
    for j, a in enumerate(args):
        if not a.startswith("-"):
            break
        if a in ("-S", "--split-string") and j + 1 < len(args):
            found.append(args[j + 1])
        elif a.startswith("--split-string="):
            found.append(a.split("=", 1)[1])
        elif re.fullmatch(r"-[a-zA-Z]*S.+", a):
            found.append(a[a.index("S") + 1:])
    return found


def _stdin_scripts(seg: Segment, w: list[str]) -> list[str]:
    """Script text a shell reads on stdin: `bash <<< TEXT` and `echo TEXT | bash`."""
    if not w or w[0] not in SHELLS or any(not a.startswith("-") for a in w[1:]):
        return []
    found = list(seg.herestrings)
    up = unwrap(seg.piped_from or [])
    if up and up[0] in PRINTERS:
        found.append(" ".join(up[1:]).replace("\\n", "\n"))
    return found


def _piped_interactive_shell(seg: Segment, w: list[str]) -> bool:
    """`... | script -q /dev/null [bash]`: piped input typed into an interactive shell."""
    if not w or w[0] not in LAUNCHERS or seg.piped_from is None:
        return False
    i = _skip_flags(w, 1, {"-F", "-t", "-T"})
    if w[0] == "script":
        i += 1  # the typescript file
    cmd = w[i:]
    return not cmd or (os.path.basename(cmd[0]) in SHELLS and shell_script(cmd[1:]) is None)


def _inner_scripts(seg: Segment, w: list[str], text: set[int]) -> list[str]:
    """Command lines this command runs from text: SHELL -c SCRIPT anywhere (after script,
    env, ...), env -S STRING, eval ARGS, and a shell's stdin from echo/printf or <<<.
    Text args (echo, grep patterns) are skipped."""
    words = seg.words
    found = [" ".join(w[1:])] if w and w[0] == "eval" else []
    found += _stdin_scripts(seg, w)
    for j, tok in enumerate(words):
        if j in text:
            continue
        name = os.path.basename(tok)
        opaque = tok.startswith("$") or bool(set(tok) & GLOB_CHARS)  # $SHELL, /bin/ba*h
        if name in SHELLS or opaque:
            script = shell_script(words[j + 1:])
            if script is not None:
                found.append(script)
        if j and words[j - 1] == "-c" and (m := GIT_ALIAS_RE.fullmatch(tok)):
            found.append(m.group(1))  # git -c alias.x='!shell code'
        if name == "env":
            found += [f"env {s}" for s in _env_split_strings(words[j + 1:])]
    return found


def check_segment(seg: Segment, base: str, root: str) -> str | None:
    w = unwrap(seg.words)
    text = _text_indices(seg.words, w)  # by position: `grep .env .env` still checks the file
    tokens = [t for i, t in enumerate(seg.words) if i not in text] + seg.redirects
    for tok in tokens:
        if "|" in tok or "\\" in tok:  # regex alternation/escapes, not a path
            continue
        if reason := _secret_reason(tok, base):
            return reason
    for target in seg.redirects:
        if reason := _write_target_reason(target, base, root):
            return reason
    if reason := _marker_reason(seg.words, w, text):
        return reason
    for script in _inner_scripts(seg, w, text):  # bash -c 'script', eval: check them too
        try:
            inner_segs = segments(script)
        except ValueError as e:
            return f"cannot parse inner script ({e}); failing closed"
        for inner in inner_segs:
            if reason := check_segment(inner, base, root):
                return reason
    if not w:
        return None
    if _piped_interactive_shell(seg, w):
        return f"piping input into an interactive shell under {w[0]} is not allowed"
    cmd, args = w[0], w[1:]
    if cmd in DESTRUCTIVE:
        return f"{cmd} is not allowed (move files to delete/ instead)"
    if reason := _cleanup_reason(seg.words, w):
        return reason
    if cmd == "git":
        return _git_reason(args)
    if cmd == "find":
        return _find_reason(args)
    if cmd == "tee":
        for target in (a for a in args if not a.startswith("-")):
            if reason := _write_target_reason(target, base, root):
                return reason
    return None


def decide(payload: dict | None, project_dir: str | None) -> str | None:
    """Return a block reason, or None to allow. Fails closed on bad input."""
    if not project_dir:
        return "CLAUDE_PROJECT_DIR is not set"
    if not isinstance(payload, dict):
        return "hook input is not a JSON object"
    tool = payload.get("tool_name")
    if not isinstance(tool, str):
        return "hook input has no tool_name"
    if tool != "Bash":
        return None
    tool_input = payload.get("tool_input")
    cmd = tool_input.get("command") if isinstance(tool_input, dict) else None
    if not isinstance(cmd, str) or not cmd.strip():
        return "Bash: missing tool_input.command"
    try:
        segs = segments(cmd)
    except ValueError as e:
        return f"cannot parse command ({e}); failing closed"
    base = hooklib.base_dir(payload, project_dir)
    names = set()
    for seg in segs:
        if reason := check_segment(seg, base, project_dir):
            return reason
        names.update(unwrap(seg.words)[:1])
    # Any pipeline, $(...) or <(...) that both downloads and runs a shell: download-and-execute.
    if names & FETCHERS and names & SHELL_RUNNERS:
        return "downloading and running a shell in one command is not allowed"
    return None


if __name__ == "__main__":
    hooklib.run(lambda: decide(hooklib.read_payload(), os.environ.get("CLAUDE_PROJECT_DIR")))
