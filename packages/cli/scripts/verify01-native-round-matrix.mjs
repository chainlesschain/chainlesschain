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
    replaceMacosInFullCampaign = false,
  } = {},
) {
  nativeProviderProfile(provider);
  assert.ok(Array.isArray(rows) && rows.length > 0);
  assert.equal(new Set(rows.map((row) => row.group)).size, rows.length);
  if (replaceMacosInFullCampaign) {
    assert.ok(
      provider === "lk" &&
        isolateAllSamples &&
        !substituteMacos &&
        !sampleIds &&
        !sampleIdsByGroup,
      "full macOS substitution requires an isolated LK campaign",
    );
  }
  if (
    provider === "volcengine" &&
    !isolateJetbrains &&
    !isolateAllSamples &&
    !substituteMacos
  )
    return rows;
  const result = rows.flatMap((plannedRow) => {
    const plannedPlatform = plannedRow.group.split("-")[0];
    const replaceMacos =
      replaceMacosInFullCampaign && plannedPlatform === "darwin";
    const chosenPlatform = plannedRow.entry === "jetbrains" ? "win32" : "linux";
    const row = replaceMacos
      ? rows.find(
          ({ group }) => group === `${chosenPlatform}-${plannedRow.entry}`,
        )
      : plannedRow;
    assert.ok(row, "missing equivalent Windows or Linux entry");
    const platform = row.group.split("-")[0];
    assert.ok(["win32", "linux", "darwin"].includes(platform));
    assert.ok(["cli", "vscode", "jetbrains"].includes(row.entry));
    assert.equal(row.group, `${platform}-${row.entry}`);
    const selectedIds = replaceMacos
      ? selectNativeSamples(plan, "darwin", row.entry).map(({ id }) => id)
      : sampleIdsByGroup
        ? sampleIdsByGroup[row.group]
        : sampleIds;
    if (sampleIdsByGroup && !selectedIds?.length) return [];
    const substituteCell = substituteMacos || replaceMacos;
    const samplePlatform = nativeSamplePlatform(platform, {
      substituteMacos: substituteCell,
      sampleIds: selectedIds,
      provider,
    });
    const samples = selectNativeSamples(
      plan,
      samplePlatform,
      row.entry,
      selectedIds,
    );
    const cellGroup = substituteCell ? `${row.group}-for-darwin` : row.group;
    return row.entry === "jetbrains" || isolateAllSamples || substituteCell
      ? samples.map((sample) => ({
          ...row,
          cell_id: `${cellGroup}-${sample.id}`,
          ...(substituteCell ? { substitute_platform: platform } : {}),
          sample_ids: sample.id,
          sample_count: 1,
        }))
      : [
          {
            ...row,
            cell_id: cellGroup,
            ...(substituteCell ? { substitute_platform: platform } : {}),
            sample_ids: selectedIds?.join(",") || "",
            sample_count: samples.length,
          },
        ];
  });
  assert.equal(new Set(result.map((row) => row.cell_id)).size, result.length);
  if (replaceMacosInFullCampaign) {
    assert.equal(result.length, plan.samples.length);
    assert.equal(
      new Set(result.map((row) => row.sample_ids)).size,
      result.length,
    );
  }
  return result;
}
