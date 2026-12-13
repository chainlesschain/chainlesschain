import assert from "node:assert/strict";
import {
  nativeSamplePlatform,
  selectNativeSamples,
} from "./verify01-native-task-campaign.mjs";
import { nativeProviderProfile } from "./verify01-native-provider-profile.mjs";

/** Fresh provider cohorts use one independent host job per JetBrains sample. */
export function nativeProviderCells(
  rows,
  plan,
  sampleIds,
  provider = "volcengine",
  {
    isolateJetbrains = false,
    isolateAllSamples = false,
    sampleIdsByGroup,
    substituteMacos = false,
  } = {},
) {
  nativeProviderProfile(provider);
  assert.ok(Array.isArray(rows) && rows.length > 0);
  assert.equal(new Set(rows.map((row) => row.group)).size, rows.length);
  if (
    provider === "volcengine" &&
    !isolateJetbrains &&
    !isolateAllSamples &&
    !substituteMacos
  )
    return rows;
  const result = rows.flatMap((row) => {
    const platform = row.group.split("-")[0];
    assert.ok(["win32", "linux", "darwin"].includes(platform));
    assert.ok(["cli", "vscode", "jetbrains"].includes(row.entry));
    assert.equal(row.group, `${platform}-${row.entry}`);
    const selectedIds = sampleIdsByGroup
      ? sampleIdsByGroup[row.group]
      : sampleIds;
    if (sampleIdsByGroup && !selectedIds?.length) return [];
    const samplePlatform = nativeSamplePlatform(platform, {
      substituteMacos,
      sampleIds: selectedIds,
      provider,
    });
    const samples = selectNativeSamples(
      plan,
      samplePlatform,
      row.entry,
      selectedIds,
    );
    const cellGroup = substituteMacos ? `${row.group}-for-darwin` : row.group;
    return row.entry === "jetbrains" || isolateAllSamples || substituteMacos
      ? samples.map((sample) => ({
          ...row,
          cell_id: `${cellGroup}-${sample.id}`,
          ...(substituteMacos ? { substitute_platform: platform } : {}),
          sample_ids: sample.id,
          sample_count: 1,
        }))
      : [
          {
            ...row,
            cell_id: cellGroup,
            ...(substituteMacos ? { substitute_platform: platform } : {}),
            sample_ids: selectedIds?.join(",") || "",
            sample_count: samples.length,
          },
        ];
  });
  assert.equal(new Set(result.map((row) => row.cell_id)).size, result.length);
  return result;
}
