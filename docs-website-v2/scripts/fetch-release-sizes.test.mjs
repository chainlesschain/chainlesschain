import assert from "node:assert/strict";
import test from "node:test";
import { releaseAssetSizes } from "./fetch-release-sizes.mjs";

const mobile = [
  { name: "app-arm64-v8a-release.apk", size: 20_000_000 },
  { name: "ChainlessChain.ipa", size: 30_000_000 },
];
const desktop = (build) => [
  { name: `ChainlessChain-Setup-5.0.3-alpha.${build}.exe`, size: 40_000_000 },
];

test("desktop-only releases preserve the verified mobile tag across rebuilds", () => {
  const prior = {
    tag: "v5.0.3.145",
    productVersion: "v5.0.3.145",
    ...releaseAssetSizes({ assets: [...desktop(145), ...mobile] }),
  };
  const latest = { assets: desktop(147) };
  const split = releaseAssetSizes(latest, prior);
  assert.equal(split.mobileTag, "v5.0.3.145");
  assert.equal(split.mobileProductVersion, "v5.0.3.145");
  assert.match(split.sizes["win-setup"].name, /alpha\.147/u);
  assert.equal(split.sizes["android-arm64-v8a"].name, mobile[0].name);
  assert.equal(split.sizes["ios-ipa"].name, mobile[1].name);
  assert.deepEqual(
    releaseAssetSizes(latest, { tag: "v5.0.3.147", ...split }),
    split,
  );
  assert.equal(
    releaseAssetSizes({ assets: [...desktop(148), ...mobile] }, prior)
      .mobileTag,
    undefined,
  );
});
