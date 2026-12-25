// SPDX-License-Identifier: GPL-3.0-only
import {createHash} from "node:crypto";
import {inputPins} from "../../scripts/check-classic-register.mjs";

// The recorded curb conflict as it stood before its ruling, for the blocking paths.
export function reopenCurbConflict(data) {
  const copy = structuredClone(data);
  const worksheet = JSON.parse(copy.files["docs/classic-procedures.json"]);
  const [conflict] = worksheet.sourceConflicts;
  conflict.status = "unresolved";
  delete conflict.ruling;
  const text = JSON.stringify(worksheet);
  const pilot = JSON.parse(copy.files["docs/classic-unit-pilot.json"]);
  pilot.inventorySha256 = createHash("sha256").update(text).digest("hex");
  copy.files["docs/classic-procedures.json"] = text;
  copy.files["docs/classic-unit-pilot.json"] = JSON.stringify(pilot);
  return copy;
}

