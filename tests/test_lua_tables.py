import unittest

from umaplanner.lua_tables import LuaParseError, LuaTable, parse_lua_tables


class LuaTableTests(unittest.TestCase):
    def test_basic_rows_and_nested(self):
        src = '''
local p={}
p.rows={
{id="1", name="hello", n=12, nested={a="x", b="y"}},
{id="2", name="world", n=-3.5, empty={}},
}
return p
'''
        t = parse_lua_tables(src)
        rows = t["rows"].array()
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]["name"], "hello")
        self.assertEqual(rows[0]["n"], 12)
        self.assertEqual(rows[0]["nested"]["b"], "y")
        self.assertEqual(rows[1]["n"], -3.5)

    def test_escaped_quotes_and_unicode(self):
        src = r'''
local p = {}
p.t = {
  {id="1", text="he said \"hi\", then left", path="a\\b", nl="line1\nline2"},
  {id="2", text="中文，标点：『技能』！"},
}
return p
'''
        rows = parse_lua_tables(src)["t"].array()
        self.assertEqual(rows[0]["text"], 'he said "hi", then left')
        self.assertEqual(rows[0]["path"], "a\\b")
        self.assertEqual(rows[0]["nl"], "line1\nline2")
        self.assertEqual(rows[1]["text"], "中文，标点：『技能』！")

    def test_comments_long_strings_brackets_and_crlf(self):
        src = (
            "-- header comment\r\n"
            "local p={}\r\n"
            "p.t={ --[[ block\ncomment ]]\r\n"
            '{id="1"; ["weird key"]="v"; arr={"a", "b"}; nested_key=true},\r\n'
            "}\r\n"
            "return p\r\n"
        )
        row = parse_lua_tables(src)["t"].array()[0]
        self.assertEqual(row["weird key"], "v")
        self.assertEqual(row["arr"].array(), ["a", "b"])
        self.assertEqual(row["nested_key"], True)

    def test_mixed_table_not_treated_as_array(self):
        t = parse_lua_tables('local p={}\np.t={id="1", x="y"}\nreturn p')["t"]
        self.assertFalse(t.is_array())
        self.assertEqual(t["id"], "1")

    def test_syntax_error_reports_location(self):
        with self.assertRaises(LuaParseError) as cm:
            parse_lua_tables('local p={}\np.t={\n{id="1", name=}\n}\nreturn p')
        self.assertIn("line 3", str(cm.exception))

    def test_duplicate_key_is_error_not_silent_overwrite(self):
        with self.assertRaises(LuaParseError):
            parse_lua_tables('local p={}\np.t={{id="1",id="2"}}\nreturn p')

    def test_unsupported_code_fails_loudly(self):
        with self.assertRaises(LuaParseError):
            parse_lua_tables("local function f() return 1 end\nlocal p={}\n")


if __name__ == "__main__":
    unittest.main()
