import status from "../docs-website-v2/src/data/release-status.json" with { type: "json" };
import downloads from "../docs-website-v2/src/data/release-sizes.json" with { type: "json" };

const releasePath = (url) => new URL(url).pathname.replace(/\.html$/, "");
const cli = status.recommendedCliVersion;
const vscode = status.openVsxVersion;
const jetbrains = status.jetBrainsMarketplaceVersion;

export const currentRelease = {
  cli,
  vscode,
  jetbrains,
  desktop: downloads.productVersion,
  mobile: downloads.mobileProductVersion || downloads.productVersion,
  userGuide: releasePath(status.upgradeGuide),
  designGuide: releasePath(status.runtimeDesign),
};

export function configureCurrentRelease(md) {
  const pairing =
    `当前公开版本为 CLI **${cli}**、Open VSX **${vscode}** 和 JetBrains **${jetbrains}**。` +
    `桌面下载为 **${currentRelease.desktop}**，移动下载为 **${currentRelease.mobile}**。`;

  md.core.ruler.before("block", "chainlesschain-current-release", (state) => {
    state.src = state.src.replace(
      /^<!-- current-public-release -->$/gm,
      `> ${pairing} [安装与升级](${status.upgradeGuide}) · [运行时设计](${status.runtimeDesign})`,
    );
  });
}
