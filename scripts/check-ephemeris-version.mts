/**
 * The version the artifacts print must be the version that calculated them.
 *   node --experimental-strip-types scripts/check-ephemeris-version.mts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ASTRONOMIA_VERSION } from "../lib/artifacts/ephemeris-version.ts";

const installed = JSON.parse(readFileSync(new URL("../node_modules/astronomia/package.json", import.meta.url), "utf8")).version;
assert.equal(ASTRONOMIA_VERSION, installed, `lib/artifacts/ephemeris-version.ts says ${ASTRONOMIA_VERSION}, but astronomia ${installed} is installed. Update the constant.`);
console.log(`ephemeris version ok: astronomia ${installed}`);
