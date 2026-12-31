// v411: an answer of the text AI that was cut off or has small slips is still read. Run: node tests/v411.mjs
import assert from "node:assert/strict"; import { mendJson } from "../providers/anthropic.js";
assert.deepEqual(mendJson('{"a":1,"b":[1,2,],}'), { a: 1, b: [1, 2] });
assert.deepEqual(mendJson('{"say":"نص","do":[{"op":"a"},{"op":"b","x":[1,2'), { say: "نص", do: [{ op: "a" }, { op: "b" }] });
assert.deepEqual(mendJson('{"a":"line\nbreak"}'), { a: "line\nbreak" }); assert.deepEqual(mendJson('{"a":1} and more'), { a: 1 });
assert.equal(mendJson("{"), undefined); assert.equal(mendJson("no"), undefined); console.log("v411.mjs: ok"); process.exit(0);
