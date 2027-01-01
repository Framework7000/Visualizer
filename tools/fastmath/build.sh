#!/bin/sh
# Needs clang and wasm-ld (Ubuntu: apt install clang lld). Run only after changing fast.c.
cd "$(dirname "$0")" && clang --target=wasm32 -msimd128 -O3 -ffast-math -fno-builtin -nostdlib -ffreestanding -mbulk-memory -Wl,--no-entry -Wl,--import-memory -Wl,--strip-all -o /tmp/fast.wasm fast.c && node -e '
const b = require("fs").readFileSync("/tmp/fast.wasm")
require("fs").writeFileSync("../../src/python/fastmath.ts", "// Made by tools/fastmath/build.sh from fast.c. Do not edit.\nexport const FAST = \"" + b.toString("base64") + "\"\n")
console.log(b.length, "bytes")'
