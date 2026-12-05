// SPDX-License-Identifier: GPL-3.0-only
// Historical experiment API aliases the unchanged shared local accounting helper.
import * as runtimeDrain from "../../module/services/local-write-drain.mjs";
export const LOCAL_WRITE_LIMIT=runtimeDrain.LOCAL_WRITE_LIMIT;
export const LocalDrainRejection=runtimeDrain.LocalDrainRejection;
export const LocalWriteDrain=runtimeDrain.LocalWriteDrain;
