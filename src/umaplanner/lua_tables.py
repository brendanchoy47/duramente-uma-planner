"""Strict parser for the plain-data Lua subset used by the wiki modules.

The legacy parser used regexes over ``{...}`` fragments. That silently skips
rows containing nested tables or escaped quotes, and overwrites duplicate IDs.
This parser understands the actual grammar instead:

* assignments: ``local p = {}``, ``p.table_name = {...}``, ``return p``
* table constructors with array items and ``name = value`` or ``[value] = value``
* strings (quoted with escapes, or long bracket strings), numbers, booleans, nil
* line comments and long comments

Anything outside that subset raises :class:`LuaParseError` with a line/column
and a snippet. We never guess or skip unparsable data.
"""

from __future__ import annotations

from dataclasses import dataclass, field
import re
from typing import Any, Iterator


class LuaParseError(ValueError):
    """Raised when source is outside the supported Lua literal subset."""

    def __init__(self, message: str, source: str, pos: int):
        line = source.count("\n", 0, pos) + 1
        last_nl = source.rfind("\n", 0, pos)
        col = pos - last_nl
        start = max(0, pos - 50)
        snippet = source[start : pos + 70].replace("\n", "\\n")
        self.line = line
        self.column = col
        self.position = pos
        super().__init__(f"{message} at line {line}, column {col}: ...{snippet}...")


@dataclass
class LuaTable:
    """A Lua table: array items live at integer keys 1..n, named fields as str."""

    items: dict[Any, Any] = field(default_factory=dict)

    def __getitem__(self, key: Any) -> Any:
        return self.items[key]

    def __contains__(self, key: Any) -> bool:
        return key in self.items

    def __len__(self) -> int:
        return len(self.items)

    def get(self, key: Any, default: Any = None) -> Any:
        return self.items.get(key, default)

    def array(self) -> list[Any]:
        """Return array items in order; errors if the table has named fields."""
        if not self.items:
            return []
        int_keys = [k for k in self.items if isinstance(k, int) and not isinstance(k, bool)]
        if len(int_keys) != len(self.items) or sorted(int_keys) != list(range(1, len(int_keys) + 1)):
            raise ValueError("table is not a pure 1..n array")
        return [self.items[i] for i in range(1, len(int_keys) + 1)]

    def is_array(self) -> bool:
        try:
            self.array()
            return bool(self.items)
        except ValueError:
            return False

    def to_plain(self) -> Any:
        """Convert to plain Python dicts/lists for JSON output."""
        if not self.items:
            return {}
        if self.is_array():
            return [to_plain(v) for v in self.array()]
        return {str(k): to_plain(v) for k, v in self.items.items()}


def to_plain(value: Any) -> Any:
    if isinstance(value, LuaTable):
        return value.to_plain()
    return value


_WS = re.compile(r"\s+")
_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")
_NUMBER = re.compile(
    r"0[xX][0-9a-fA-F]+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?"
)
_SIMPLE_ESCAPES = {
    "a": "\a", "b": "\b", "f": "\f", "n": "\n", "r": "\r", "t": "\t", "v": "\v",
    "\\": "\\", '"': '"', "'": "'", "\n": "\n",
}
_KEYWORDS = {"true": True, "false": False, "nil": None}


class LuaParser:
    def __init__(self, source: str):
        self.s = source
        self.i = 0
        self.n = len(source)

    # ---- low-level scanning -------------------------------------------------
    def error(self, message: str, pos: int | None = None) -> LuaParseError:
        return LuaParseError(message, self.s, self.i if pos is None else pos)

    def _long_bracket_level(self, pos: int) -> int | None:
        """If a long bracket ``[==[`` starts at pos, return its level."""
        if pos >= self.n or self.s[pos] != "[":
            return None
        j = pos + 1
        while j < self.n and self.s[j] == "=":
            j += 1
        if j < self.n and self.s[j] == "[":
            return j - pos - 1
        return None

    def _read_long_bracket(self, level: int) -> str:
        # current position is at the first '[' of the opening bracket
        self.i += level + 2
        if self.i < self.n and self.s[self.i] == "\n":
            self.i += 1
        close = "]" + "=" * level + "]"
        end = self.s.find(close, self.i)
        if end < 0:
            raise self.error(f"unterminated long string/comment")
        out = self.s[self.i:end]
        self.i = end + len(close)
        return out

    def skip_space(self) -> None:
        s = self.s
        while self.i < self.n:
            m = _WS.match(s, self.i)
            if m:
                self.i = m.end()
                continue
            if s.startswith("--", self.i):
                level = self._long_bracket_level(self.i + 2)
                if level is not None:
                    self.i += 2
                    self._read_long_bracket(level)
                else:
                    nl = s.find("\n", self.i)
                    self.i = self.n if nl < 0 else nl + 1
                continue
            break

    def peek(self) -> str:
        self.skip_space()
        return self.s[self.i] if self.i < self.n else ""

    def starts_keyword(self, word: str) -> bool:
        self.skip_space()
        if not self.s.startswith(word, self.i):
            return False
        end = self.i + len(word)
        return end >= self.n or not (self.s[end].isalnum() or self.s[end] == "_")

    def expect(self, text: str) -> None:
        self.skip_space()
        if not self.s.startswith(text, self.i):
            found = self.s[self.i:self.i + 24].replace("\n", "\\n")
            raise self.error(f"expected {text!r}, found {found!r}")
        self.i += len(text)

    def parse_name(self) -> str:
        self.skip_space()
        m = _NAME.match(self.s, self.i)
        if not m:
            raise self.error("expected identifier")
        self.i = m.end()
        return m.group(0)

    # ---- values -------------------------------------------------------------
    def parse_value(self) -> Any:
        self.skip_space()
        if self.i >= self.n:
            raise self.error("unexpected end of input")
        c = self.s[self.i]
        if c == "{":
            return self.parse_table()
        if c in "\"'":
            return self.parse_quoted_string()
        if c == "[":
            level = self._long_bracket_level(self.i)
            if level is not None:
                return self._read_long_bracket(level)
            raise self.error("unexpected '[' where a value was expected")
        if c == "-":
            self.i += 1
            self.skip_space()
            m = _NUMBER.match(self.s, self.i)
            if not m:
                raise self.error("expected number after unary minus")
            self.i = m.end()
            return -_parse_number(m.group(0))
        m = _NUMBER.match(self.s, self.i)
        if m:
            self.i = m.end()
            return _parse_number(m.group(0))
        m = _NAME.match(self.s, self.i)
        if m:
            word = m.group(0)
            if word in _KEYWORDS:
                self.i = m.end()
                return _KEYWORDS[word]
            raise self.error(f"unsupported bare identifier {word!r} as a value")
        raise self.error(f"unexpected character {c!r} where a value was expected")

    def parse_quoted_string(self) -> str:
        s = self.s
        quote = s[self.i]
        start = self.i
        self.i += 1
        out: list[str] = []
        while self.i < self.n:
            c = s[self.i]
            if c == quote:
                self.i += 1
                return "".join(out)
            if c == "\n":
                raise self.error("unescaped newline in quoted string", start)
            if c != "\\":
                out.append(c)
                self.i += 1
                continue
            # escape sequence
            self.i += 1
            if self.i >= self.n:
                break
            e = s[self.i]
            if e in _SIMPLE_ESCAPES:
                out.append(_SIMPLE_ESCAPES[e])
                self.i += 1
            elif e == "z":
                self.i += 1
                while self.i < self.n and s[self.i].isspace():
                    self.i += 1
            elif e == "x":
                hx = s[self.i + 1:self.i + 3]
                if len(hx) != 2 or not re.fullmatch(r"[0-9a-fA-F]{2}", hx):
                    raise self.error("invalid \\x escape")
                out.append(chr(int(hx, 16)))
                self.i += 3
            elif e == "u":
                m = re.match(r"u\{([0-9a-fA-F]+)\}", s[self.i:])
                if not m:
                    raise self.error("invalid \\u escape")
                out.append(chr(int(m.group(1), 16)))
                self.i += m.end()
            elif e.isdigit():
                m = re.match(r"\d{1,3}", s[self.i:])
                assert m
                code = int(m.group(0))
                if code > 255:
                    raise self.error("decimal escape out of range")
                out.append(chr(code))
                self.i += m.end()
            elif e == "\r":
                # escaped CRLF or CR continues the line
                out.append("\n")
                self.i += 1
                if self.i < self.n and s[self.i] == "\n":
                    self.i += 1
            else:
                # Lua 5.1-style unknown escape: keep the escaped character
                out.append(e)
                self.i += 1
        raise self.error("unterminated quoted string", start)

    def parse_table(self) -> LuaTable:
        self.expect("{")
        t = LuaTable()
        nxt = 1
        while True:
            self.skip_space()
            if self.i >= self.n:
                raise self.error("unterminated table constructor")
            if self.s[self.i] == "}":
                self.i += 1
                return t
            key: Any = None
            keyed = False
            if self.s[self.i] == "[":
                # [expr] = value
                save = self.i
                self.i += 1
                key = self.parse_value()
                self.expect("]")
                self.skip_space()
                if self.i >= self.n or self.s[self.i] != "=":
                    raise self.error("expected '=' after bracketed table key", save)
                self.i += 1
                keyed = True
            else:
                # name = value is distinguishable from a bare value by lookahead
                m = _NAME.match(self.s, self.i)
                if m:
                    save = self.i
                    j = m.end()
                    while j < self.n and self.s[j].isspace():
                        j += 1
                    if j < self.n and self.s[j] == "=" and not self.s.startswith("==", j):
                        key = m.group(0)
                        keyed = True
                        self.i = j + 1
            value = self.parse_value()
            if keyed:
                if isinstance(key, LuaTable):
                    raise self.error("table used as a key")
                if key in t.items:
                    raise self.error(f"duplicate key {key!r} in table constructor")
                t.items[key] = value
            else:
                t.items[nxt] = value
                nxt += 1
            self.skip_space()
            if self.i < self.n and self.s[self.i] in ",;":
                self.i += 1
                continue
            if self.i < self.n and self.s[self.i] == "}":
                continue
            raise self.error("expected ',' or ';' or closing '}' in table constructor")

    # ---- chunk --------------------------------------------------------------
    def parse_chunk(self) -> dict[str, LuaTable]:
        """Parse assignments and return top-level Lua tables by name."""
        env: dict[str, Any] = {}
        tables: dict[str, LuaTable] = {}
        while True:
            self.skip_space()
            if self.i >= self.n:
                break
            if self.starts_keyword("return"):
                self.i += len("return")
                self.skip_space()
                if self.i < self.n:
                    # `return p` is the normal end of a data module. A bare
                    # local name is not a value expression in our subset.
                    m = _NAME.match(self.s, self.i)
                    if m and m.group(0) not in _KEYWORDS:
                        self.i = m.end()
                    else:
                        self.parse_value()
                break
            if self.starts_keyword("local"):
                self.i += len("local")
                name = self.parse_name()
                self.expect("=")
                env[name] = self.parse_value()
                continue
            # expect assignment: identifier ('.' name)* '=' value
            name = self.parse_name()
            path = [name]
            while True:
                self.skip_space()
                if self.i < self.n and self.s[self.i] == ".":
                    self.i += 1
                    path.append(self.parse_name())
                else:
                    break
            self.expect("=")
            value = self.parse_value()
            if len(path) == 1:
                env[path[0]] = value
                continue
            root = env.get(path[0])
            if not isinstance(root, LuaTable):
                # Some modules read from a foreign namespace; only data modules
                # that define their own p tables are supported.
                raise self.error(f"assignment into unknown/unsupported table {'.'.join(path[:-1])!r}")
            cur: LuaTable = root
            for part in path[1:-1]:
                child = cur.get(part)
                if not isinstance(child, LuaTable):
                    child = LuaTable()
                    cur.items[part] = child
                cur = child
            cur.items[path[-1]] = value
            if path[0] == "p" and len(path) == 2 and isinstance(value, LuaTable):
                tables[path[1]] = value
        return tables


def _parse_number(text: str) -> int | float:
    if text.lower().startswith("0x"):
        return int(text, 16)
    if any(c in text for c in ".eE"):
        return float(text)
    return int(text)


def parse_lua_tables(source: str) -> dict[str, LuaTable]:
    """Parse every ``p.<name> = {...}`` table in a Lua data module."""
    return LuaParser(source).parse_chunk()


def iter_array(t: LuaTable, *, where: str = "table") -> Iterator[Any]:
    try:
        return iter(t.array())
    except ValueError as e:
        raise ValueError(f"{where}: expected array table: {e}") from None
