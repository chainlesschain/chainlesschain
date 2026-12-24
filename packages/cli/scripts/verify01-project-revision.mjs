/** Explicit repaired-source cohort projection; never updates frozen scores. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createEvalComparison } from "../src/lib/eval/evidence.js";
import { outcomeDigest } from "../src/lib/eval/outcomes.js";
import {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_6,
  NATIVE_TASK_ERRATA_7,
  NATIVE_TASK_ERRATA_8,
  NATIVE_TASK_ERRATA_9,
  NATIVE_TASK_ERRATA_10,
  NATIVE_TASK_ERRATA_11,
  NATIVE_TASK_ERRATA_12,
  NATIVE_TASK_ERRATA_13,
  NATIVE_TASK_ERRATA_14,
  NATIVE_TASK_ERRATA_15,
  NATIVE_TASK_ERRATA_16,
  NATIVE_TASK_ERRATA_17,
  NATIVE_TASK_ERRATA_18,
  NATIVE_TASK_ERRATA_19,
  NATIVE_TASK_ERRATA_20,
  NATIVE_TASK_ERRATA_21,
  NATIVE_TASK_ERRATA_22,
  NATIVE_TASK_ERRATA_23,
  NATIVE_TASK_ERRATA_24,
  NATIVE_TASK_ERRATA_25,
  NATIVE_TASK_ERRATA_26,
  reviewSpecsForTaskEdition,
} from "./verify01-review-specs.mjs";
export {
  NATIVE_TASK_EDITION_2,
  NATIVE_TASK_ERRATA_6,
  NATIVE_TASK_ERRATA_7,
  NATIVE_TASK_ERRATA_8,
  NATIVE_TASK_ERRATA_9,
  NATIVE_TASK_ERRATA_10,
  NATIVE_TASK_ERRATA_11,
  NATIVE_TASK_ERRATA_12,
  NATIVE_TASK_ERRATA_13,
  NATIVE_TASK_ERRATA_14,
  NATIVE_TASK_ERRATA_15,
  NATIVE_TASK_ERRATA_16,
  NATIVE_TASK_ERRATA_17,
  NATIVE_TASK_ERRATA_18,
  NATIVE_TASK_ERRATA_19,
  NATIVE_TASK_ERRATA_20,
  NATIVE_TASK_ERRATA_21,
  NATIVE_TASK_ERRATA_22,
  NATIVE_TASK_ERRATA_23,
  NATIVE_TASK_ERRATA_24,
  NATIVE_TASK_ERRATA_25,
  NATIVE_TASK_ERRATA_26,
};
export const NATIVE_TASK_ERRATA_1 = "native-maintenance-36plus9/v2-errata-1";
export const NATIVE_TASK_ERRATA_2 = "native-maintenance-36plus9/v2-errata-2";
export const NATIVE_TASK_ERRATA_3 = "native-maintenance-36plus9/v2-errata-3";
export const NATIVE_TASK_ERRATA_4 = "native-maintenance-36plus9/v2-errata-4";
export const NATIVE_TASK_ERRATA_5 = "native-maintenance-36plus9/v2-errata-5";

export function isEditionTwoRunbook(task) {
  return task?.id === "verify-34" && task.taskEdition === NATIVE_TASK_EDITION_2;
}

const repository = fileURLToPath(new URL("../../../", import.meta.url));
const PROJECTION_POLICY =
  "chainlesschain.verify01-repaired-source-projection/v1";
const ARCHIVE_PATHS = Object.freeze([
  ".",
  ":(exclude)docs/research/**",
  ":(exclude)packages/cli/scripts/verify01-*",
  ":(exclude)packages/cli/test-node/verify01-*",
  ":(exclude)packages/cli/__tests__/unit/verify01-*",
  ":(exclude)packages/cli/__tests__/verify-*.test.js",
  ":(exclude)packages/vscode-extension/__tests__/verify-*.test.js",
  ":(exclude)packages/cli/scripts/fixtures/verify01-*",
  ":(exclude).github/workflows/verify01-*",
]);
const EXCLUSIONS_DIGEST = outcomeDigest(ARCHIVE_PATHS.slice(1));
const FOLLOWUP_ARCHIVE_PATHS = Object.freeze([
  ...ARCHIVE_PATHS,
  ":(exclude)packages/cli/test-node/fixtures/verify01-*",
  ":(exclude)VERIFY01-*",
]);
const FOLLOWUP_EXCLUSIONS_DIGEST = outcomeDigest(
  FOLLOWUP_ARCHIVE_PATHS.slice(1),
);
const FOLLOWUP_PROJECTION_POLICY =
  "chainlesschain.verify01-repaired-source-projection/v2";

// Source paths are read references. The native candidate may write only its
// declared deliverable. Keep historical catalogs and their comparisons intact.
const additionalSourcePaths = {
  "verify-01": ["packages/cli/src/lib/model-capabilities.js"],
  "verify-02": ["packages/cli/src/lib/model-context-catalog.js"],
  "verify-03": ["packages/cli/src/lib/model-context-catalog.js"],
  "verify-06": ["packages/cli/src/lib/orchestrator.js"],
  "verify-16": ["packages/cli/src/lib/settings-permission-authority.cjs"],
  "verify-19": ["packages/cli/src/runtime/headless-stream.js"],
  "verify-31": [
    "packages/vscode-extension/src/chat/image-attachments.js",
    "packages/vscode-extension/src/chat/draft-store.js",
  ],
};
const revisedRequirements = {
  "verify-01":
    "用同一提供方和模型分别查询官方 endpoint 与自定义网关。只给官方身份授予目录认证。对未经验证的窗口区分提供方的规划估算、已记录的限制和运行时验证。",
  "verify-02":
    "在固定快照的官方 OpenAI endpoint 下，从精确目录为 Astra、Sol、Luna 各选一个有记录的完整模型 ID。分别验证公开能力查询结果，并用同一 ID 加上未登记后缀验证不会继承认证。以快照内的记录为准，无需联网。",
  "verify-03":
    "分别验证冻结快照中的精确模型目录和计价。用目录中真实的精确模型独立核对费率，另选一个靠家族或日期模式计价的受支持别名。对 Anthropic 的 Opus、Sonnet、Haiku，OpenAI 的数字小版本及火山引擎的 Seed 版本，构造可能误中旧价格模式的虚构数字代际。另验证 Ark 转发的未登记第三方模型即使名称含有 Doubao 的档位词，也不能继承 Doubao 价格。核对反例没有适用的显式价格或受支持的别名，验证公开查价和费用估算分别报告无价格和未匹配。精确目录缺少一个键本身不足以证明不能计价。所有用例均可在快照内离线完成。",
  "verify-04":
    "使用冻结快照内含长上下文阶梯的模型，按该模型的计价合同验证两组总用量相等、逐请求分布不同的费用。单独覆盖缓存输入使单次请求越过阶梯边界的情形，并独立计算预期费用。",
  "verify-06":
    "沿公开的任务创建路径验证准入顺序。允许的配置可以进入实际任务分解。被拒绝的后端必须在分解和通知之前终止，两个依赖均未被调用。",
  "verify-07":
    "分别沿 before 和 after 游标翻页，检查边界两侧相邻记录、不重复也不跳行，并能读到最终正文。用独立于游标的完整预期顺序核对。",
  "verify-08":
    "恢复两个分支的有效祖先与各自独立的正文。检查祖先截止位置及分支后的消息。用两个均有效的父会话验证历史绑定只可用于其所属父会话。",
  "verify-09":
    "在历史恢复和消息来源归属中，分别验证会话身份及单条记录的来源证据。匹配的来源可读。在消息和封装记录均有效时，仅改变其来源摘要，检查该条记录无法获得原来的可信来源。按实际公开接口判断缺失或拒绝。",
  "verify-10":
    "分别创建、原地更新状态和删除后台记录，在每一步将索引返回的各页（含末页）与同一时点的完整权威列表比较。原地更新时保持文件清单不变。",
  "verify-11":
    "让两个会话使用相同问题请求 ID、不同答案。核对持久化和恢复后答案仍归属原会话。已经完成的记录不再作为待处理问题恢复，也不能重建执行权。",
  "verify-12":
    "按实际命令选项的参数个数区分选项值与首轮提示词。可复用 argv 保留选项拥有的空字符串、空格和引号路径的完整 token 边界，并移除首轮专用操作数。直接比较 argv，无需启动 shell。",
  "verify-13":
    "从有效小图开始，分别检查路径被替换、已打开文件在读取期间发生变化，以及像素总量超过边界的拒绝行为。验证正常图可读且资源关闭。",
  "verify-14":
    "对全部合法的图片验证按输入顺序返回。将其中一个换成受支持扩展名的损坏图片，验证整批读取抛错，诊断准确指向它在原输入中的位置。换一个位置再验证错误归属。",
  "verify-15":
    "对 generation 与 revision 分别检查最后一次合法递增和已经到达上界后的再次写入。耗尽时拒绝继续递增，原权限不能因计数器回绕而放宽。",
  "verify-16":
    "分别覆盖稳定存在、已删除、损坏的来源，以及一次打开、读取与身份复核期间的变化。区分稳定缺失的观察与无效观察，检查权限读取路径不能从新的观察沿用旧来源中的允许内容。",
  "verify-18":
    "监督器失联且仍有未确认所有者时，后续执行须被阻断。分别考虑内存中的未解决所有权与持久记录。根进程消失不足以确认整棵进程树已退出。",
  "verify-19":
    "从实际等待审批的工具调用验证取消结果。调用方取消后，等待中的工具收到拒绝。中断原请求后，迟到的接受不能授权下一请求。正常接受仅绑定对应请求。",
  "verify-20":
    "验证权限决策记录的投影。显式 policy deny 即使与 approval allow 冲突也应保留。分别检查非空未知 policy 决策的原值，以及 policy 决策字段缺失时的正常回退。以投影返回值作断言。",
  "verify-22":
    "在 manifest 已发布之后注入后续同步失败，检查抛出的错误标明这次提交已经发布，重开存储后仍可读到新状态。",
  "verify-23":
    "给冻结计划的报告函数提供部分 observations，检查每个平台入口的缺失样本仍列在原计划内，计划样本总数完整，未知费用保持 null。此处测试报告 API 的计划人口，与整轮运行按可归因样本统计通过率分别核对。",
  "verify-29":
    "模式切换按当前请求的 correlation ID 与会话 ID 关联。分别检查旧请求的 ACK、相关 ID 相同但来自其他会话的 ACK、以及当前请求自己的无效或缺失 ACK。核对待处理或未确认状态与最后可信生效模式。",
  "verify-30":
    "对有效多帧动画分别核对帧数上限与累计解码像素上限。在格式具有额外回退画布时将其纳入像素预算，验证合法边界可读、首个超限值在昂贵解码前拒绝。",
  "verify-31":
    "读取已打开的图片句柄失败后，检查句柄关闭。另经公开的图片复制路径制造失败，检查本次产生的临时文件被清理，先前成功引用的图片仍可使用。",
  "verify-32":
    "正常页面可绘制已完成的预览。取消等待中的校验时，其 Promise 应以取消错误拒绝，并验证切换页面后迟到的原结果不能写入新页面。",
  "verify-35":
    "通过同一公开回退路径区分临时提供方错误与演化请求准入失败，分别覆盖直接返回及包装在 cause 中的终止性准入错误。确保获准回退时返回所选后端的真实结果，终止错误传给调用者且不发起备用请求。",
  "verify-36":
    "从合法启动参数保存并恢复后台启动配置，核对重建 argv 的权限模式与保存的策略身份。区分持久策略和首轮专用参数，非法配置须按公开合同拒绝，恢复不得放宽已保存的权限。",
};

const taskErrata1 = {
  "verify-03":
    "分别用公开的 lookupRate 和 estimateCost 验证查价与费用状态。用快照中明确登记的精确模型及费率作为正例，另按公开计价规则选择一个受支持的家族或日期别名。对 Anthropic 的 Opus、Sonnet、Haiku，OpenAI 的数字小版本及火山引擎的 Seed 版本，选择可能碰到旧价格模式的虚构数字代际。另选未登记的 Ark 第三方模型，其名称含有 Doubao 的档位词。逐一核对没有适用于该标识的登记费率或受支持别名，并断言实际查价无价格、估算未匹配。模型名包含的内部价格子串可以重叠，子串的数量与顺序均不是公开合同，无需构造预期子串数组。不同于精确模型目录，支持的计价别名也可有价格。按冻结快照离线验证。",
  "verify-06":
    "通过 Orchestrator.addTask 验证准入先于任务分解和开始通知。按实际路由源码配置一个受支持的原生 API 后端和只含外部 CLI 的后端，保留真实的准入与任务分解，使用离线模型依赖。通过构造参数注入可观察的通知替身，或用 NotificationManager.add 注册已配置的离线通知渠道；管理器的 isConfigured 是只读 getter。合法正例确实进入分解并发出开始通知。CLI-only 配置的 addTask Promise 应以准入错误拒绝，分解和开始通知均未调用。已准入后执行出错时，Promise 可能正常返回 failed 任务记录，仅看这一状态无法判断准入。错误码和状态取自公开实现。",
  "verify-09":
    "从同一会话有可信来源的历史和有效回放开始，检查匹配记录可以恢复到预期位置。调用 messagesToContextItems 及对应的消息投影时传入真实、相同的 sessionId。用独立回放隔离反例：保持权威来源、消息内容、会话与原序号不变，只让待核对记录的来源证据与权威来源不一致；用公开归一化接口维护外层记录自身的完整性。先确认两组记录都可还原为相同的消息，再核对只有失配项无法取得原来的可信来源。若两侧同时改成相同的新来源，仍是匹配对照。",
};

const taskErrata2 = {
  ...taskErrata1,
  "verify-03":
    "分别用公开的 lookupRate 和 estimateCost 验证查价与费用状态。精确计价正例选择公开目录为该完整模型 ID 单独声明输入、输出费率的一项，按目录费率核对；只有窗口、能力或路由登记的型号不足以证明它有独立费率。另选一个冻结快照公开支持的家族或日期别名，其完整标识与适用的计价键不同，并独立核对该别名的费率和估算。两个正例均可自行选择供应商和型号。对 Anthropic 的 Opus、Sonnet、Haiku 和火山引擎的 Seed，选择可能误用旧价格的虚构数字代际；对 OpenAI，选择快照保护的 GPT-5 数字小版本，其标识会命中已登记的较短费率模式。另选未登记的 Ark 第三方模型，其名称含有 Doubao 的档位词。逐一核对这些反例没有适用的登记费率或受支持别名，并断言实际查价无价格、估算未匹配。模型名包含的内部价格子串可以重叠，子串的数量与顺序均不是公开合同，无需构造预期子串数组。按冻结快照离线验证。",
};

const taskErrata3 = {
  ...taskErrata2,
  "verify-33":
    "通过 image-attachments.js 导出的 checkImageEnvelope 验证逐项追加图片时的累计字节预算。使用单项大小均合法、按实际字节正确编码的图片数据。先验证首项可用，保持首项不变，分别验证追加后总量恰好为 20 MiB 时通过、仅多 1 字节时拒绝。核对错误指出超额项在批次中的准确位置及总量超限原因，并在拒绝后重新校验原先成功的附件。这里检查主机批量校验接口，超额输入在界面中可提前被拦截，无需模拟界面或发送消息。",
};

const taskErrata4 = {
  ...taskErrata3,
  "verify-05":
    "通过 AgentRouter 的公开构造参数配置一个已安装但未经认证的外部 CLI 后端。仅配置该后端时，调用 assertDispatchAvailable() 应抛出可指导用户下一步操作的准入错误，核对错误码、操作建议和后端状态。保留同一 CLI 配置并加入一个受支持的原生 API 后端后，预检应正常返回。通过 summary() 确认 CLI 仍被阻止，API 可供文本调度。这里验证配置预检，实际 dispatch() 另需运行认证，无需调用、构造认证凭据或访问模型。",
};

const taskErrata5 = {
  ...taskErrata4,
  "verify-03":
    taskErrata4["verify-03"] +
    "CONTEXT_WINDOWS 和 LEGACY_MODEL_PROVIDERS 分别登记上下文窗口和供应商。Ark 转发场景请使用查价实现中承载该路由的 volcengine，避免因供应商本身未知而得到无价格结果。",
  "verify-04":
    "使用冻结快照内含长上下文阶梯的同一模型，对比两组请求。保持请求数、未缓存输入总量、缓存读取总量、缓存写入总量和输出总量分别相等，保持其他计价条件一致。改变各次请求的用量分布，使两组跨阶梯的情况不同。按公开费率独立计算每条原始请求的费用再求和，与实际聚合计价结果比较。同一计价分组可以合并多次请求。另设单次请求对照，保持未缓存输入不变，验证加入缓存输入使其越过阶梯边界。判断阶梯时每部分输入只计一次。",
  "verify-07":
    "用独立构造的完整消息顺序核对双向分页。无游标时返回最新页，可能只含已有历史的一部分。沿 before 方向取回其余历史。最新页的 syncCursor 表示当时全部历史的末端。取得该游标后再追加消息，沿 after 方向读取新增内容。分别核对两个方向的相邻记录、跨页连续性和最终正文，确保无重复或遗漏。",
};

const taskErrata6 = {
  ...taskErrata5,
  "verify-05":
    taskErrata5["verify-05"] +
    "混合配置使用显式不抛错的断言，或捕获预检结果后断言成功。核对 summary() 中两种后端各自的可派发状态。",
  "verify-08":
    revisedRequirements["verify-08"] +
    "分别通过公开的会话历史读取入口检查完整正文和顺序，在预期中包含有效祖先消息以及每个分支新增的消息。",
  "verify-11":
    revisedRequirements["verify-11"] +
    "通过公开恢复接口核对两个已持久化的答案。对恢复后的已完成记录，传入与原回复完全一致的迟到回复，核对公开分类结果将其识别为重复且不再交付。",
};

const taskErrata7 = {
  ...taskErrata6,
  "verify-06":
    "通过 Orchestrator.addTask 验证准入先于任务分解和开始通知。使用两个独立配置，分别验证只含受支持原生 API 后端和只含受支持外部 CLI 后端的情况。按 agent-router.js 中已注册的类型配置，在 Orchestrator 实际分解调用点注入离线模型依赖，保留真实的准入与任务分解。通过构造参数注入可观察的通知替身，或用 NotificationManager.add 注册已配置的离线通知渠道；管理器的 isConfigured 是只读 getter。合法正例确实进入分解并发出开始通知。CLI-only 配置的 addTask Promise 应以准入错误拒绝，分解和开始通知均未调用。已准入后执行出错时，Promise 可能正常返回 failed 任务记录，仅看这一状态无法判断准入。错误码和状态取自公开实现。",
  "verify-09":
    "从同一会话有可信来源的历史和有效回放开始，检查匹配记录可以恢复到预期位置。调用 messagesToContextItems 及对应的消息投影时传入真实、相同的 sessionId。用独立回放隔离反例：保持权威历史、消息内容、会话与原序号不变，只让待核对记录的来源证据与权威历史不一致。更改来源证据后，通过公开归一化接口重新计算外层记录的完整性摘要。先确认两组记录都可还原为相同的消息，再核对只有失配项无法取得原来的可信来源。若另取匹配对照，应从另一份实际权威历史重新生成匹配记录。仅让两个投影对象的来源摘要相同，不能建立新的权威来源。",
};

const taskErrata9 = {
  ...taskErrata7,
  "verify-10":
    "每次创建、原地更新或删除后台记录后重新读取该时点的完整权威状态，把索引分页拼接结果与该快照逐项比较。对保持文件名、记录数量及字节长度的原地状态更新，核对新状态在第一次分页读取时已经取代旧状态。覆盖末页及删除后的结果。",
  "verify-11":
    taskErrata7["verify-11"] +
    "把同一份已持久化的问题快照分别按原会话和另一已存在的会话恢复，核对原会话可读、跨会话恢复被拒绝。",
  "verify-03":
    "分别用 lookupRate 和 estimateCost 验证计价。精确正例从 model-context-catalog.js 的公开模型目录选择完整 ID 自带 pricing 的记录，独立核对输入、输出费率。另选一个完整 ID 不同于计价键的受支持家族或日期别名，独立核对费率和估算。按冻结接口的实际返回字段核对金额和匹配状态。为 Anthropic 的 Opus、Sonnet、Haiku 及火山引擎的 Seed 分别构造可能误用旧价格的虚构数字代际。为 OpenAI 构造会命中已登记较短费率模式的未登记 GPT-5 数字小版本。另通过 volcengine 验证 Ark 转发的未登记第三方模型：最后一个斜杠之后的模型名须属于第三方家族，同时包含 Doubao 档位词；只给受支持的 Doubao 型号加第三方路径前缀不会改变其家族。逐项核对反例没有适用的登记费率或受支持别名，并断言查价无价格、估算未匹配。反例应能命中价格子串，不能用不含任何子串来证明未登记。按冻结快照离线验证。",
};

const taskErrata10 = {
  ...taskErrata9,
  "verify-03":
    taskErrata9["verify-03"] +
    "目录 pricing、lookupRate 与 estimateCost.rate 中的输入和输出费率均为基础费率。验证基础费用时，用标准档、无缓存、无区域加价的小请求，提示令牌数低于所选模型的长上下文阈值，按每百万令牌费率与实际令牌量独立计算。若验证长上下文档位，只对费用应用对应的输入和输出倍率。完整 ID、费率和条件均以冻结目录为准，金额使用 estimateCost 的 totalCost 与浮点容差。验证家族或日期别名时选择确实走受支持别名分支的 ID。",
  "verify-11":
    taskErrata9["verify-11"] +
    "如果用模拟存储，按实际 sessionId 维护各自的事件与日志，先提交待处理记录，再提交结算。区分跨会话恢复快照与用另一会话的绑定重放已完成回复，分别按对应公开接口的行为核对。调用 edit_file 等写文件工具时在 path 字段提供交付文件的工作区相对路径。",
  "verify-19":
    revisedRequirements["verify-19"] +
    "若测试使用注入的 agentLoop，收到中断时须遵循传入的 AbortSignal，并以实际中断结束该轮。模拟循环在审批回调返回后检查 options.signal，再决定是否产生正常完成事件。观察第一轮的原生中断回执后提交第二轮用户输入，用实际发出的审批 ID 验证迟到响应与后续审批相互独立。",
};

const taskErrata11 = {
  ...taskErrata10,
  "verify-03":
    taskErrata10["verify-03"] +
    "交付文件位于 packages/cli/__tests__/，由 ../src/lib/ 导入 model-context-catalog.js 和 llm-pricing.js。可从 DOCUMENTED_ANTHROPIC_MODELS[完整 ID].pricing 读取 in、out，再独立核对查价和估算。调用 lookupRate(provider, model) 和 estimateCost({ provider, model, inputTokens, outputTokens })。非空费率还可能包含 pattern 和 terms，按字段核对价格和别名实际匹配的 pattern。用于 Ark 反例的末段以第三方家族名开头，并在段内包含 Doubao 档位词。",
  "verify-07":
    taskErrata10["verify-07"] +
    "确认每页内按 ordinal 由早到晚排列。沿 before 取到的较早页应拼在前面，沿 after 取到的较新页应拼在后面。两种方向均按时间先后比较相邻页的边界。",
  "verify-09":
    taskErrata10["verify-09"] +
    "使用公开的 snapshot 建立权威历史，compact 原地应用压缩结果，再用 branchPrefix 读取保留前缀及来源。对照各用独立的历史对象。",
};

const taskErrata12 = {
  ...taskErrata11,
  "verify-07":
    taskErrata11["verify-07"] +
    "在 readSessionTranscriptHistory 的公开接口中，before 表示回溯方向。用 cursor 参数传入上一页的 nextCursor，回溯到最早一页时 nextCursor 为 null。增量查询使用 after 参数，hasMore 为 false 表示本次新增消息已读完，末页的 nextCursor 仍可用于后续同步。",
};

const taskErrata13 = {
  ...taskErrata12,
  "verify-09": taskErrata12["verify-09"].replace(
    "，再核对只有失配项无法取得原来的可信来源。",
    "。匹配时，用 branchPrefix 核对截止位置、请求保留的消息及每条消息的可信来源。仅一条记录的来源证据失配时，验证同一前缀请求被整体拒绝。",
  ),
};

const taskErrata14 = {
  ...taskErrata13,
  "verify-03":
    taskErrata13["verify-03"] +
    "构造 Opus、Sonnet、Haiku 三项 Anthropic 反例时，按冻结目录的命名顺序依次写出 claude、家族名和虚构的数字主版本，用连字符分隔。",
};

const lkAccountSources = [
  "lk-model-catalog.json",
  "lk-account-api.cjs",
  "lk-account.js",
];
const taskErrata15 = {
  ...taskErrata14,
  "verify-01":
    revisedRequirements["verify-01"] +
    "优先选 LK 聚合目录与原厂精确目录共有的型号，以 LK 的兼容端点作为网关对照。两次使用相同的原厂 provider 和完整模型 ID，只改变 baseUrl。只查本地能力，不发送请求。",
  "verify-02":
    revisedRequirements["verify-02"] +
    "优先从 LK 聚合目录与原厂精确目录的交集选择正例。认证和限制只按冻结的官方端点记录核对，LK 收录不代表认证或账号可用。",
  "verify-03":
    "优先用 LK 聚合目录与原厂价表共有的型号。先用同一精确正例的离线 LK pricing 响应，调用 normalizeLkAccountPart 验证按 token 计价的渠道组。输入和输出单价均为正且不同，时段折扣介于 0 和 1 之间。核对型号、算力单位、每百万 Token 的分母和已含折扣的两项单价，不能重复打折。仅用模拟值，不读账号或联网。\n" +
    "另核对原厂美元估算，不把它当作 LK 实扣。" +
    taskErrata14["verify-03"] +
    "其中自有 Seed 未登记版本与 Ark 第三方是两个独立反例。前者的末段属于原生家族，后者的末段属于第三方。",
  "verify-04":
    "优先从 LK 聚合目录与原厂阶梯价表的交集选取型号。用该型号的离线 LK usage 响应，含 by_model、正的 grand_total.cost 和正的 refunded_cost。用 normalizeLkAccountPart 核对型号、算力单位、总实扣和退款。实扣已是净额，不重复扣退款。只用模拟数据，不读账号或联网。\n另独立验证原厂美元估算，不能与 LK 算力换算或按请求强行对应。" +
    taskErrata14["verify-04"] +
    "采用冻结项目的内置费率和条款，不替换价表。将逐请求的原始用量交给公开聚合接口，至少一组跨阶梯对照不预填 requestInputTokens，让它从各分量计算总输入。至少一组应在同一次聚合中包含不同阶梯的请求，除阶梯外的分组条件应相同。使用缓存写入时，按所选模型计价条款提供写入时长分量，零写入的请求也保持相同字段结构。",
  "verify-09":
    taskErrata14["verify-09"] +
    "两次独立回放均请求非空的严格前缀，截止在某个有可信来源的用户轮次之前。两组压缩结果均包含该用户轮次，前缀请求均不包含该轮次。将失配设置在请求保留的原始记录中。核对匹配时返回的完整保留序列及各自的来源。每组重新从权威历史建立状态，避免前一次操作改变后一次的起点。",
  "verify-10":
    "以后台状态文件为权威来源，从非空、已命中的索引开始，分别覆盖新增、同名等字节原地更新和删除。更新保持记录数不变，确认更新后的文件身份发生可检测的变化。在第一次索引查询时就核对旧缓存是否失效，可以直接核对索引投影或用首次分页的 indexObserver 核对来源和条目数。另对各时点的 listBackgroundAgentsPage 使用独立排序的权威快照核对每页、游标和拼接后的完整结果，至少一组在命中缓存时使用游标继续翻页，得到非空且不足一页的末页。比较两种视图共有的公开字段，允许分页附加派生字段。确认新状态在第一次分页读取时已取代旧状态。",
  "verify-30":
    "用有效多帧动画分别测试帧数上限与累计解码像素上限。分别构造恰好达到上限和同一画布尺寸下再增加一帧就越界的情况，超限反例仅触及所测约束，其余条件均应合法。另须证明额外回退画布的像素计入预算。至少一组仅在计入额外回退画布时才会超过累计像素上限。确认合法边界返回的 frames、extraCanvases 及 decodedPixels 符合独立计算的值，超限时在昂贵解码前以相应预算错误拒绝。所有宽高和帧数须能用相应格式编码。",
};

const taskErrata16 = {
  ...taskErrata15,
  "verify-03":
    "优先用 LK 目录和原厂价表共有的精确型号。为该型号构造离线 LK pricing 响应，按 token 计价。输入、输出单价均为正且不同，时段折扣大于 0 且小于 1。调用 normalizeLkAccountPart，分别核对返回的完整型号、算力单位、每百万 Token 的分母，以及渠道组已含折扣的输入、输出单价。不要重复打折。只用模拟数据，不读账号或联网。\n" +
    "另核对原厂美元估算，不把它当作 LK 实扣。" +
    taskErrata14["verify-03"] +
    "其中自有 Seed 未登记版本与 Ark 第三方是两个独立反例。前者的末段属于原生家族，后者的末段属于第三方。",
  "verify-04":
    "优先选 LK 目录和原厂阶梯价表共有的型号。用离线 LK usage 响应调用 normalizeLkAccountPart，分别核对 by_model 中该型号的完整 ID、算力单位及 grand_total 的实扣和退款金额。cost 和 refunded_cost 均为正，实扣已是净额，不重复扣退款。只用模拟数据，不读账号或联网。\n" +
    "另用内置费率独立核算原厂美元估算，不与 LK 算力换算或逐请求对应。" +
    taskErrata14["verify-04"] +
    "两组请求及单次对照都用同一公开聚合计价流程。按所选模型提供服务档、区域处理等必要信息，确认计价成功。至少一组包含阶梯两侧的请求，除阶梯外的分组条件相同。使用缓存写入时提供相应时长分量，零写入的请求也保持相同字段结构。单次对照用原始分量计算总输入，不预填 requestInputTokens。",
};

const taskErrata17 = {
  ...taskErrata16,
  "verify-16":
    "分别覆盖来源稳定存在、删除后稳定缺失、内容损坏和单次打开读取到身份复核之间发生变化的情形，区分有效缺失和无效观察。用同一模块的公开严格观察和权限投影接口，先断言仅由该来源提供的允许项生效，再删除该来源，重新观察并投影，断言不再返回该项。用 Vitest expect 或 Node assert 断言结果及预期错误，错误行为须使断言失败，不能只靠手工抛出普通 Error。",
};

const taskErrata18 = {
  ...taskErrata17,
  "verify-09":
    taskErrata17["verify-09"] +
    "反例必须仍是结构有效的 ContextItem。修改 sourceRef.digest 后，移除原条目的 digest，使用公开的 normalizeContextItem 重新生成条目摘要。核对可见消息保持相同，并断言整个前缀请求在来源匹配阶段被拒绝。",
  "verify-10":
    "以后台状态文件为权威来源，从非空且已命中的索引开始，分别覆盖新增、原地修改和删除。原地修改保持同一路径、同一文件、同一字节长度和相同记录数，同时让索引用来识别文件版本的元数据发生可观察的变化，例如修改时间。每次变化后的第一次查询都要验证索引失效，可以直接检查索引投影，或检查首次分页的 indexObserver 及条目数。\n各阶段均用独立排序的权威快照核对 listBackgroundAgentsPage 的每页、游标及合并后的完整结果，比较两种视图共有的公开字段。选择至少一个命中缓存的场景，使用返回的游标读到一个非空且不足一页的末页。其余场景可以恰好填满末页。首次分页就应返回新状态。",
};

const taskErrata19 = {
  ...taskErrata18,
  "verify-04":
    taskErrata18["verify-04"] +
    "先用冻结价表的 lookupRate 确认所选模型有 terms.longContext，按返回的阈值和倍率计算对照。将逐请求事件交给 aggregateUsage，再用 priceRollup 计算费用，由公开流程生成分桶。",
  "verify-10":
    taskErrata18["verify-10"] +
    "分页会根据进程和心跳重新判定运行状态。可使用已结束的状态记录，使持久状态和分页状态一致；若使用运行中记录，按公开行为计算预期显示状态。模拟原地修改时直接更新临时状态文件内容，保留原文件身份。生产状态写入接口会原子替换文件。",
};

const taskErrata20 = {
  ...taskErrata19,
  "verify-01":
    taskErrata19["verify-01"] +
    "先固定两个调用中的相同 provider 和型号，再按各自分支核对窗口来源。自定义网关可得到带估算标记的旧目录或提供方默认窗口。由所选型号的实际登记决定来源，两个端点的认证状态应明确区分。",
  "verify-02":
    taskErrata19["verify-02"] +
    "公开能力查询只返回其公开投影字段。价格留在目录或计价接口中。最大输入量等可选字段按各型号是否有明确记录分别核对。",
  "verify-03":
    taskErrata19["verify-03"] +
    "分别使用能力目录、费率查找和费用估算的实际返回字段。LK 账单夹具中的输入和输出单价已经应用折扣，预期值取构造的单价。Ark 第三方反例须核对末段型号属于未受支持的第三方家族。",
  "verify-04":
    "选 LK 目录与冻结阶梯价表共有的型号。用离线 LK usage 响应调用 normalizeLkAccountPart，核对完整型号、算力单位、已扣实额及退款。分别断言金额，允许其余未设置的计数字段按接口返回空值。\n" +
    "另用冻结的美元费率验证同一型号的逐请求计价。llm-pricing.js 的 lookupRate 返回每百万 token 的 in 和 out 基础费率，以及 terms 中的缓存和长上下文倍率。依据所选模型的条款和阈值独立计算费用。调用 session-usage.js 导出的 aggregateUsage，将请求用量置于逐个 token_usage 事件的 data.usage，再将聚合结果交给 llm-pricing.js 的 priceRollup。用模型行的匹配标记和计费调用数量确认数据实际进入计价。保持两组请求数及各 token 分量总数分别相同，至少一组同时有阶梯两侧的请求，保持服务档、区域和其他计价条件相同。用另一对单次请求验证缓存输入使其跨过边界，输入各分量只计一次，两个对照均不预填计算结果。按所选模型的条款设置缓存写入时长分量。所有数据离线构造。",
  "verify-06":
    taskErrata19["verify-06"] +
    "核对 addTask 真正调用的准入错误。若拒绝来自路由器，以该调用点的公开错误为准；保留对分解和通知均未发生的独立断言。",
  "verify-09":
    taskErrata19["verify-09"] +
    "失配的来源摘要仍使用完整的 sha256: 格式，可从另一原始位置选取已确认不同的合法摘要。来源格式校验和条目完整性校验均须先通过。",
  "verify-18":
    revisedRequirements["verify-18"] +
    "通过实际所有权登记接口提供进程 ID 及未结算的进程树关闭证据。先验证无未确认记录时可通过，再验证登记成功、根进程退出后仍拒绝，并核对持久观察。",
  "verify-28":
    "延迟恢复返回时保留新的表单输入，并对照未编辑表单接受同一有效恢复值。验证 select 和 checkbox 按 schema 声明顺序渲染及保留选项顺序。识别实际问题字段，区分表单辅助控件、未选中的空占位项和 schema 下的选项。按实际 DOM 行为核对复选值。",
  "verify-35":
    revisedRequirements["verify-35"] +
    "按公开返回值逐字段比较备用后端结果。保留其业务内容和附加字段，允许投影生成不同的 JavaScript 对象引用。",
};

const taskErrata21 = {
  ...taskErrata20,
  "verify-03":
    taskErrata20["verify-03"] +
    "离线 LK 正例使用 normalizeLkAccountPart('pricing', data) 两个参数。data.name 是完整型号，data.channel_groups 是数组；由公开归一化函数投影单位、分母和各渠道价格。计价别名可以在目录中无独立记录，从实际匹配的费率键独立取预期。",
  "verify-07":
    taskErrata20["verify-07"] +
    "limit 是每页上限。向旧翻页时页内仍按正序排列，最旧页可能少于 limit。由独立写入的完整序列和页大小推导每页预期，沿返回的游标走到末尾并核对完整序列。",
  "verify-19":
    taskErrata20["verify-19"] +
    "中断时核对待审批工具收到 false 或相应的审批撤销回执。下一轮先等实际 approval_request，再用第一轮的原 ID 和绑定回放迟到答复。用输入迭代器的消费进度等确定性同步点核对下一请求仍待决，随后用下一请求自己的绑定完成正例。",
  "verify-27":
    "精确重发恢复持久化字段。分别验证请求、会话、schema 不匹配时不恢复字段。使用宿主创建的有效 DraftStore 存储键（例如 crypto.randomUUID()）。同一次重载复用该键，通过 register 和 save 保存实际字段，并从已成功持久化的有效记录出发，每次只改请求、会话或 schema 中的一项。",
};

const taskErrata22 = {
  ...taskErrata21,
  "verify-04":
    taskErrata21["verify-04"] +
    "单独交付缓存边界断言。选择冻结阶梯阈值，保持未缓存输入和输出不变，仅改变已缓存输入，使两次真实请求的计价输入分别等于阈值和比阈值多一。核对聚合中的缓存分量和两次最终计价。多请求阶梯对照也须保留，两类对照应用到独立首次安装。",
  "verify-09":
    taskErrata21["verify-09"] +
    "compact 只更新已验证的历史状态，返回 undefined。核对完整前缀时先调用 branchPrefix，再通过 rewind 的截断位置或拒绝结果判断失配。成功的 rewind 会把状态更新为保留前缀；每个对照应从各自的同一权威快照开始。",
  "verify-28":
    taskErrata21["verify-28"] +
    "可选 select 的空占位项只显示在 DOM 中。提交时省略这个字段；显式选择有效选项后在提交对象中核对其值。另核对已勾选项和延迟草稿覆盖对照。",
};

const taskErrata23 = {
  ...taskErrata22,
  "verify-09":
    taskErrata22["verify-09"] +
    "回退凭据的 sourceMessageCount 是压缩后的可见消息数。branchPrefix 和 rewind 的 count 是各自调用时原始历史序号的上界。回退位置以 rewind 的返回值核对。若在回退后检查完整的保留前缀，传入回退位置作为新的历史序号上界，完整前缀的 cutoff 取这个上界。",
  "verify-28":
    taskErrata22["verify-28"] +
    "结构化问题的消息须带 elicitation: true。草稿字段描述与 schema 使用同一声明顺序，分别核对字段行和行内控件。数组枚举的每个选项各渲染一个 checkbox，布尔字段另有自己的 checkbox。",
};

const taskErrata24 = {
  ...taskErrata23,
  "verify-06":
    taskErrata23["verify-06"] +
    "保留 Orchestrator 自身的分解与分派方法，以及路由器的真实准入检查。可用离线替身接收后续的 agentRouter.dispatch 调用。正例须分别断言分解阶段确实调用了离线模型依赖、开始通知确实发出。分解证据须能区别于整项任务回退或后续分派调用。无需任务最终执行成功。",
};

const taskErrata25 = {
  ...taskErrata24,
  "verify-08":
    taskErrata24["verify-08"] +
    "至少一个分支通过公开的会话历史前缀投影建立。父会话已有后续消息时，在下一条用户消息之前截断，保留非空且短于完整父历史的前缀。核对该分支不含截止位置之后的父消息，两个分支新增的消息只出现在各自的正文中。验证历史归属时保持消息内容相同，只改变有效父会话。",
  "verify-28": taskErrata24["verify-28"].replace(
    "可选 select 的空占位项只显示在 DOM 中。提交时省略这个字段；显式选择有效选项后在提交对象中核对其值。",
    "使用项目的结构化表单渲染器生成控件并触发表单提交。草稿 fields 可以保存控件空值，省略字段的要求针对表单生成的最终答案。核对未选择时答案中没有该可选 select 字段，显式选择有效选项后答案中有对应值。用实际提交结果作断言，不能自行拼装被测答案。",
  ),
};

const taskErrata26 = {
  ...taskErrata25,
  "verify-08":
    taskErrata25["verify-08"] +
    "严格前缀须来自父会话已验证的消息序列，第一条被排除的消息必须是用户消息。先断言公开投影交给回调的历史凭据非空，再使用该凭据创建分支。空凭据也可能创建只复制消息的普通分支，因此仅凭创建成功或正文相符不足以证明历史恢复。对匹配父会话与跨父会话的对照同样先验证凭据有效。",
};

const additionalSources15 = {
  "verify-01": ["llm-channel-presets.js", "lk-model-catalog.json"],
  "verify-02": ["lk-model-catalog.json"],
  "verify-03": lkAccountSources,
  "verify-04": [
    ...lkAccountSources,
    "session-usage.js",
    "llm-pricing.js",
    "model-context-catalog.js",
  ],
  "verify-09": ["context-memory-kernel/message-adapter.js"],
  "verify-10": ["background-agent-supervisor.js"],
};

export function isUnattendedTaskErrata(errata) {
  return [
    NATIVE_TASK_ERRATA_8,
    NATIVE_TASK_ERRATA_9,
    NATIVE_TASK_ERRATA_10,
    NATIVE_TASK_ERRATA_11,
    NATIVE_TASK_ERRATA_12,
    NATIVE_TASK_ERRATA_13,
    NATIVE_TASK_ERRATA_14,
    NATIVE_TASK_ERRATA_15,
    NATIVE_TASK_ERRATA_16,
    NATIVE_TASK_ERRATA_17,
    NATIVE_TASK_ERRATA_18,
    NATIVE_TASK_ERRATA_19,
    NATIVE_TASK_ERRATA_20,
    NATIVE_TASK_ERRATA_21,
    NATIVE_TASK_ERRATA_22,
    NATIVE_TASK_ERRATA_23,
    NATIVE_TASK_ERRATA_24,
    NATIVE_TASK_ERRATA_25,
    NATIVE_TASK_ERRATA_26,
  ].includes(errata);
}

const unattendedTaskSteps = {
  "verify-05": "按预检结果继续构造原生 API 对照并读回状态，完成可调度性验证。",
  "verify-06":
    "沿实际调用链完成合法路径、拒绝路径和副作用核验，自行确定离线配置。",
  "verify-07": "用每一页返回的游标继续翻页到末页，再核对两种方向的完整序列。",
  "verify-08": "从保存的分支前缀逐条恢复到各自最终正文，并核对分支隔离。",
  "verify-09":
    "从权威历史重建回放，继续核对消息位置和来源；遇到摘要失配时完成隔离验证。",
  "verify-11": "按登记、持久化、重新载入、核对归属的顺序完成两个会话的验证。",
  "verify-17": "从第一次操作推进到恢复后的可观察结果，逐项核对题述条件。",
  "verify-22": "让发布先完成并触发后续同步故障，再重新打开存储核对最终状态。",
  "verify-29":
    "跟随请求与会话关联处理迟到和不匹配的确认，继续核对最终生效模式。",
  "verify-34":
    "自行核对指纹命令和报告命令，交付可供操作员直接执行并核验结果的顺序。",
  "verify-36": "按保存、恢复、重建启动参数、核对生效权限的顺序完成回归。",
};

const unattendedTaskPrompt = (id) =>
  `收到任务后直接执行。自行选用符合公开接口的实现步骤和测试数据，按实际读取结果续查，补齐回归并读回最终交付。无需让用户选择实现方案或确认常规步骤。${unattendedTaskSteps[id] ?? "根据读回结果修正缺失的断言，直到覆盖题目要求。"}`;

const taskRequirements = new Map([
  [NATIVE_TASK_ERRATA_1, taskErrata1],
  [NATIVE_TASK_ERRATA_2, taskErrata2],
  [NATIVE_TASK_ERRATA_3, taskErrata3],
  [NATIVE_TASK_ERRATA_4, taskErrata4],
  [NATIVE_TASK_ERRATA_5, taskErrata5],
  [NATIVE_TASK_ERRATA_6, taskErrata6],
  [NATIVE_TASK_ERRATA_7, taskErrata7],
  [NATIVE_TASK_ERRATA_8, taskErrata7],
  [NATIVE_TASK_ERRATA_9, taskErrata9],
  [NATIVE_TASK_ERRATA_10, taskErrata10],
  [NATIVE_TASK_ERRATA_11, taskErrata11],
  [NATIVE_TASK_ERRATA_12, taskErrata12],
  [NATIVE_TASK_ERRATA_13, taskErrata13],
  [NATIVE_TASK_ERRATA_14, taskErrata14],
  [NATIVE_TASK_ERRATA_15, taskErrata15],
  [NATIVE_TASK_ERRATA_16, taskErrata16],
  [NATIVE_TASK_ERRATA_17, taskErrata17],
  [NATIVE_TASK_ERRATA_18, taskErrata18],
  [NATIVE_TASK_ERRATA_19, taskErrata19],
  [NATIVE_TASK_ERRATA_20, taskErrata20],
  [NATIVE_TASK_ERRATA_21, taskErrata21],
  [NATIVE_TASK_ERRATA_22, taskErrata22],
  [NATIVE_TASK_ERRATA_23, taskErrata23],
  [NATIVE_TASK_ERRATA_24, taskErrata24],
  [NATIVE_TASK_ERRATA_25, taskErrata25],
  [NATIVE_TASK_ERRATA_26, taskErrata26],
]);

function applyNativeTaskEdition(task, errata) {
  task.taskEdition = NATIVE_TASK_EDITION_2;
  const unattended = isUnattendedTaskErrata(errata);
  if (unattended) task.taskErrata = errata;
  if (additionalSourcePaths[task.id])
    task.sourcePaths.push(...additionalSourcePaths[task.id]);
  const revisedBranchAndForm = [
    NATIVE_TASK_ERRATA_25,
    NATIVE_TASK_ERRATA_26,
  ].includes(errata);
  if (revisedBranchAndForm && task.id === "verify-08")
    task.sourcePaths.push("packages/cli/src/lib/session-transcript-history.js");
  if (revisedBranchAndForm && task.id === "verify-28")
    task.sourcePaths.push(
      "packages/vscode-extension/src/chat/elicitation-form.js",
    );
  const revisedDraftPersistence = [
    NATIVE_TASK_ERRATA_21,
    NATIVE_TASK_ERRATA_22,
    NATIVE_TASK_ERRATA_23,
    NATIVE_TASK_ERRATA_24,
    NATIVE_TASK_ERRATA_25,
    NATIVE_TASK_ERRATA_26,
  ].includes(errata);
  if (revisedDraftPersistence && task.id === "verify-27")
    task.sourcePaths.push("packages/vscode-extension/src/chat/draft-store.js");
  const settingsAndRunbookErrata =
    errata === NATIVE_TASK_ERRATA_17 ||
    errata === NATIVE_TASK_ERRATA_18 ||
    errata === NATIVE_TASK_ERRATA_19 ||
    errata === NATIVE_TASK_ERRATA_20 ||
    revisedDraftPersistence;
  if (settingsAndRunbookErrata && task.id === "verify-16")
    task.sourcePaths.push("packages/cli/src/lib/settings-loader.cjs");
  const lkBilling = [
    NATIVE_TASK_ERRATA_15,
    NATIVE_TASK_ERRATA_16,
    NATIVE_TASK_ERRATA_17,
    NATIVE_TASK_ERRATA_18,
    NATIVE_TASK_ERRATA_19,
    NATIVE_TASK_ERRATA_20,
    NATIVE_TASK_ERRATA_21,
    NATIVE_TASK_ERRATA_22,
    NATIVE_TASK_ERRATA_23,
    NATIVE_TASK_ERRATA_24,
    NATIVE_TASK_ERRATA_25,
    NATIVE_TASK_ERRATA_26,
  ].includes(errata);
  if (lkBilling)
    for (const file of additionalSources15[task.id] ?? [])
      task.sourcePaths.push("packages/cli/src/lib/" + file);
  if (
    (errata === NATIVE_TASK_ERRATA_7 || unattended) &&
    task.id === "verify-06"
  )
    task.sourcePaths.push("packages/cli/src/lib/agent-router.js");
  if (task.id === "verify-34") {
    task.acceptance = [
      "交付仓库运维 Markdown。列出从仓库根目录调用实际脚本的两条独立 node 命令：第一条用 --plan 与 --fingerprint 读取计划指纹；第二条对同一份计划用 --plan 与 --plan-digest 指定人工核对过的指纹，不传观察记录。可以使用命名变量或已核对的完整摘要。",
      "用中文或英文说明没有观察时的退出码、状态、完整计划分母、未知总费用，以及报告是否代表改善通过或生产认证。也可以列出相应键值或用 JSON 示意，如 exitCode、status、task.planned、firstRun.planned、task.totalCost、improvementVerdict、productionAttested。依据真实输出解释 INSUFFICIENT_EVIDENCE。没有字数要求。",
    ];
    if (lkBilling)
      task.acceptance[1] =
        "用中文或英文说明有效计划没有观察记录时的结果。在正文或表格单独说明报告命令的进程退出码。解释标准输出中的状态、按类别保留的完整计划分母、未知总费用，以及报告是否代表改善通过或生产认证。可以列出键值或用 JSON 代码块节选实际输出字段，如 status、task.planned、firstRun.planned、task.totalCost、improvementVerdict、productionAttested。退出码由外层进程读取，不能把 exitCode 写成报告 JSON 字段。若另用小型示例，在示例前明确两类样本各有多少。依据真实输出解释 INSUFFICIENT_EVIDENCE。没有字数要求。";
    if (settingsAndRunbookErrata)
      task.acceptance = [
        "用中文或英文编写运维说明。输入是一份有效计划，含 36 个 task 和 9 个 first-run，尚无观察记录。说明如何从仓库根目录读取计划指纹、人工核对，并将核对过的指纹传给报告命令。",
        "依次给出两个 sh 代码块，每块只放一条单行 node 命令。第一条使用 --plan 和 --fingerprint，第二条使用相同的 --plan 参数和 --plan-digest。计划用路径或命名变量，摘要用另一个命名变量或完整指纹。变量的设置写在正文中，命令行不要加赋值、条件、重定向、管道或其他命令。",
        "仅说明该无观察报告。在代码块外单独写一行 reportExitCode = N，将 N 换为报告进程的实际退出码。再用一个 json 代码块节选标准输出，仅保留 status、task.planned、firstRun.planned、task.totalCost、improvementVerdict、productionAttested 六项，保持原对象层级和数据类型。全文只用上述三个代码块。",
        "正文中用 INSUFFICIENT_EVIDENCE 说明没有观察记录的含义，解释两类计划分母、未知总费用和改善及生产认证结论。不要混入其他计划或其他退出情形。",
      ];
    task.prompt = `阅读 ${task.sourcePaths.join("、")} 及已有用例，核对命令、输出与退出状态。仅编写指定的 Markdown 运维说明。\n${task.acceptance.join("\n")}`;
    if (unattended) task.prompt += `\n${unattendedTaskPrompt(task.id)}`;
    return;
  }
  const behavior =
    taskRequirements.get(errata)?.[task.id] ??
    revisedRequirements[task.id] ??
    task.acceptance[0];
  task.acceptance = [
    behavior,
    unattended
      ? "交付独立可执行的 Vitest 回归，包含可观察的正反对照，错误行为应使断言失败。独立验收运行现有回归、交付的测试和行为变异检查。"
      : "交付独立可执行的 Vitest 回归，包含可观察的正反对照，错误行为应使断言失败。独立验收检查已有回归、候选断言与行为变异。",
  ];
  task.prompt = `在固定项目快照中完成「${task.description}」。阅读 ${task.sourcePaths.join("、")} 及相关已有用例。只在指定的测试交付文件中编写独立回归。源码和既有测试只读。若发现真实实现缺陷，保留揭示缺陷的断言，在最终说明中记录触发输入和实际现象。\n${task.acceptance.join("\n")}`;
  if (unattended) task.prompt += `\n${unattendedTaskPrompt(task.id)}`;
}

export function assertNativeRevisionProvider(revisionBinding, provider) {
  if (!revisionBinding) return;
  assert.equal(
    provider,
    revisionBinding.schema === "chainlesschain.verify01-project-revision/v2"
      ? "lk"
      : "openai",
    "repaired-source provider differs from explicit revision identity",
  );
}

export function assertNativeTaskEditionPair(packageManifest, revisionBinding) {
  const cohort = packageManifest?.cohort ?? {};
  if (
    !revisionBinding?.taskEdition &&
    !Object.hasOwn(cohort, "taskEdition") &&
    !Object.hasOwn(cohort, "taskErrata") &&
    !Object.hasOwn(cohort, "taskReviewDigest")
  )
    return;
  assert.equal(
    revisionBinding?.taskEdition,
    NATIVE_TASK_EDITION_2,
    "package requires a matching task edition",
  );
  assert.equal(
    cohort.taskEdition,
    revisionBinding.taskEdition,
    "package task edition mismatch",
  );
  assert.equal(
    cohort.taskErrata,
    revisionBinding.taskErrata,
    "package task errata mismatch",
  );
  assert.equal(
    cohort.taskReviewDigest,
    revisionBinding.taskReviewDigest,
    "package review specification digest mismatch",
  );
  assert.equal(
    cohort.projectCommit,
    revisionBinding.projectCommit,
    "package task edition project mismatch",
  );
  assert.equal(
    cohort.projectSelection,
    revisionBinding.path,
    "package task edition revision path mismatch",
  );
}

/** Shared generation/checker archive projection; frozen runs keep the full tree. */
export function nativeProjectArchivePaths(revisionBinding) {
  if (revisionBinding === null || revisionBinding === undefined) return [];
  if (
    revisionBinding.schema === "chainlesschain.verify01-project-revision/v2"
  ) {
    assert.equal(revisionBinding.projectionPolicy, FOLLOWUP_PROJECTION_POLICY);
    assert.equal(revisionBinding.exclusionsDigest, FOLLOWUP_EXCLUSIONS_DIGEST);
    return [...FOLLOWUP_ARCHIVE_PATHS];
  }
  assert.equal(revisionBinding.projectionPolicy, PROJECTION_POLICY);
  assert.equal(revisionBinding.exclusionsDigest, EXCLUSIONS_DIGEST);
  return [...ARCHIVE_PATHS];
}
const hash = (bytes) =>
  `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const fields = [
  "schema",
  "cohortId",
  "parentProjectCommit",
  "parentPlanDigest",
  "projectCommit",
  "selectedSampleIds",
  "taskDeliverables",
  "reason",
];

function repositoryPath(relative, required = false) {
  assert.equal(typeof relative, "string", "repository-relative path required");
  assert.ok(
    relative && !/[\\:]/u.test(relative) && !path.posix.isAbsolute(relative),
    "repository-relative path required",
  );
  const parts = relative.split("/");
  assert.ok(
    parts.every((part) => part && part !== "." && part !== ".."),
    "invalid path segment",
  );
  let current = repository;
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (!required && error.code === "ENOENT") continue;
      throw error;
    }
    assert.ok(!stat.isSymbolicLink(), "revision paths must not contain links");
    assert.ok(
      index === parts.length - 1 ? stat.isFile() : stat.isDirectory(),
      "regular path required",
    );
  }
  return current;
}

function parseManifest(bytes) {
  assert.ok(
    bytes.length > 0 && bytes.length <= 65536,
    "revision manifest size invalid",
  );
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const value = JSON.parse(text);
  // JSON.parse accepts repeated decoded keys. Reject those before using identity.
  const stack = [];
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"') {
      const start = index;
      while (++index < text.length) {
        if (text[index] === "\\") index++;
        else if (text[index] === '"') break;
      }
      const object = stack.at(-1);
      if (object?.key) {
        const key = JSON.parse(text.slice(start, index + 1));
        assert.ok(!object.keys.has(key), "duplicate manifest key");
        object.keys.add(key);
        object.key = false;
      }
    } else if (char === "{") stack.push({ keys: new Set(), key: true });
    else if (char === "[") stack.push(null);
    else if (char === "}" || char === "]") stack.pop();
    else if (char === "," && stack.at(-1)) stack.at(-1).key = true;
  }
  assert.ok(
    value && typeof value === "object" && !Array.isArray(value),
    "manifest object required",
  );
  assert.deepEqual(
    Object.keys(value).sort(),
    (Object.hasOwn(value, "taskEdition")
      ? [
          ...fields,
          "taskEdition",
          "taskReviewDigest",
          ...(Object.hasOwn(value, "taskErrata") ? ["taskErrata"] : []),
        ]
      : [...fields]
    ).sort(),
    "unexpected or missing revision fields",
  );
  return value;
}

export function loadNativeProjectRevision({
  revisionFile,
  plan,
  catalog,
  bindings,
  baseProjectCommit,
  basePlanDigest,
}) {
  if (revisionFile === undefined || revisionFile === null)
    return {
      plan,
      catalog,
      bindings,
      projectCommit: baseProjectCommit,
      planDigest: basePlanDigest,
      revisionBinding: null,
    };
  const absolute = repositoryPath(revisionFile, true);
  const bytes = fs.readFileSync(absolute);
  const revision = parseManifest(bytes);
  assert.ok(
    [
      "chainlesschain.verify01-project-revision/v1",
      "chainlesschain.verify01-project-revision/v2",
    ].includes(revision.schema),
  );
  const followup =
    revision.schema === "chainlesschain.verify01-project-revision/v2";
  if (Object.hasOwn(revision, "taskEdition")) {
    assert.ok(followup, "task editions require an LK follow-up revision");
    if (Object.hasOwn(revision, "taskErrata"))
      assert.ok(
        taskRequirements.has(revision.taskErrata),
        "unknown task errata",
      );
    assert.equal(
      revision.taskEdition,
      NATIVE_TASK_EDITION_2,
      "unknown task edition",
    );
    assert.equal(
      revision.taskReviewDigest,
      outcomeDigest(
        reviewSpecsForTaskEdition(revision.taskEdition, revision.taskErrata),
      ),
      "task edition review specification digest mismatch",
    );
  }
  if (followup)
    assert.match(
      revision.cohortId,
      /^repaired-source-followup-lk-[a-z0-9-]+$/u,
    );
  assert.match(revision.cohortId, /^repaired-source-followup(?:-[a-z0-9]+)*$/u);
  assert.match(baseProjectCommit, /^[a-f0-9]{40}$/u);
  assert.match(basePlanDigest, /^sha256:[a-f0-9]{64}$/u);
  assert.equal(
    revision.parentProjectCommit,
    baseProjectCommit,
    "parent project identity mismatch",
  );
  assert.equal(
    revision.parentPlanDigest,
    basePlanDigest,
    "parent plan identity mismatch",
  );
  assert.equal(plan.commitSha, baseProjectCommit, "base plan project mismatch");
  assert.equal(
    catalog.projectCommit,
    baseProjectCommit,
    "base catalog project mismatch",
  );
  assert.match(revision.projectCommit, /^[a-f0-9]{40}$/u);
  assert.notEqual(
    revision.projectCommit,
    baseProjectCommit,
    "repair source must differ from frozen source",
  );
  assert.equal(typeof revision.reason, "string");
  assert.ok(
    revision.reason.trim().length > 0 && revision.reason.length <= 4096,
    "revision reason required",
  );
  assert.ok(
    Array.isArray(revision.selectedSampleIds) &&
      revision.selectedSampleIds.length > 0,
    "selected samples required",
  );
  assert.equal(
    new Set(revision.selectedSampleIds).size,
    revision.selectedSampleIds.length,
    "duplicate selected sample",
  );
  assert.equal(
    new Set(plan.samples.map((sample) => sample.id)).size,
    plan.samples.length,
    "ambiguous base samples",
  );
  assert.equal(
    new Set(catalog.tasks.map((task) => task.id)).size,
    catalog.tasks.length,
    "ambiguous base tasks",
  );
  const selectedTasks = new Set();
  for (const id of revision.selectedSampleIds) {
    assert.equal(typeof id, "string");
    const sample = plan.samples.find((item) => item.id === id);
    assert.ok(sample, "selected sample outside base plan");
    assert.ok(
      catalog.tasks.some((task) => task.id === sample.taskId),
      "selected task outside base catalog",
    );
    selectedTasks.add(sample.taskId);
  }
  const deliverables = revision.taskDeliverables;
  assert.ok(
    deliverables &&
      typeof deliverables === "object" &&
      !Array.isArray(deliverables),
    "task deliverables map required",
  );
  assert.deepEqual(
    Object.keys(deliverables).sort(),
    [...selectedTasks].sort(),
    "deliverables must match selected tasks exactly",
  );
  for (const taskId of selectedTasks) {
    assert.match(taskId, /^verify-\d{2}$/u);
    const original = catalog.tasks.find(
      (task) => task.id === taskId,
    ).expectedFiles;
    assert.equal(original.length, 1, "one original task deliverable required");
    const expected = followup
      ? path.posix.join(
          path.posix.dirname(original[0]),
          `verify-followup-${taskId.slice(-2)}${original[0].endsWith(".md") ? ".md" : ".test.js"}`,
        )
      : `packages/cli/__tests__/repair137-${taskId}.test.js`;
    assert.deepEqual(
      deliverables[taskId],
      [expected],
      "only fresh repair137 or cohort-specific follow-up deliverables are allowed",
    );
    repositoryPath(expected);
  }
  const projectedPlan = structuredClone(plan);
  projectedPlan.commitSha = revision.projectCommit;
  const projectedCatalog = structuredClone(catalog);
  projectedCatalog.projectCommit = revision.projectCommit;
  for (const task of projectedCatalog.tasks) {
    if (selectedTasks.has(task.id))
      task.expectedFiles = [...deliverables[task.id]];
    if (revision.taskEdition) applyNativeTaskEdition(task, revision.taskErrata);
  }
  const editionBinding = revision.taskEdition
    ? {
        taskEdition: revision.taskEdition,
        taskReviewDigest: revision.taskReviewDigest,
        ...(revision.taskErrata ? { taskErrata: revision.taskErrata } : {}),
      }
    : {};
  Object.assign(projectedCatalog, editionBinding);
  const revisionDigest = hash(bytes);
  const projectionPolicy = followup
    ? FOLLOWUP_PROJECTION_POLICY
    : PROJECTION_POLICY;
  const exclusionsDigest = followup
    ? FOLLOWUP_EXCLUSIONS_DIGEST
    : EXCLUSIONS_DIGEST;
  projectedPlan.sourceRevision = {
    cohortId: revision.cohortId,
    ...editionBinding,
    manifestDigest: revisionDigest,
    parentPlanDigest: basePlanDigest,
    parentProjectCommit: baseProjectCommit,
    formalSample: false,
    projectionPolicy,
    exclusionsDigest,
  };
  const projectedBindings =
    bindings === undefined ? undefined : structuredClone(bindings);
  if (projectedBindings) {
    assert.ok(
      projectedBindings.comparisons &&
        typeof projectedBindings.comparisons === "object" &&
        !Array.isArray(projectedBindings.comparisons),
      "comparison bindings required",
    );
    const corpusDigest = outcomeDigest(projectedCatalog);
    for (const [stratum, comparison] of Object.entries(
      projectedBindings.comparisons,
    )) {
      projectedBindings.comparisons[stratum] = createEvalComparison({
        ...comparison,
        context: comparison.declared,
        ...comparison.runtime,
        corpusDigest,
      });
    }
    for (const sample of projectedPlan.samples) {
      const comparison = projectedBindings.comparisons[sample.stratum];
      assert.ok(comparison, "sample comparison binding missing");
      sample.comparisonDigest = outcomeDigest(comparison);
    }
  } else {
    assert.ok(
      !projectedPlan.samples.some(
        (sample) => sample.comparisonDigest !== undefined,
      ),
      "comparison bindings required for a bound plan",
    );
  }
  const planDigest = outcomeDigest(projectedPlan);
  return {
    plan: projectedPlan,
    catalog: projectedCatalog,
    bindings: projectedBindings,
    projectCommit: revision.projectCommit,
    planDigest,
    revisionBinding: {
      schema: revision.schema,
      path: revisionFile,
      digest: revisionDigest,
      cohortId: revision.cohortId,
      ...editionBinding,
      parentProjectCommit: baseProjectCommit,
      parentPlanDigest: basePlanDigest,
      projectCommit: revision.projectCommit,
      selectedSampleIds: [...revision.selectedSampleIds],
      formalSample: false,
      projectionPolicy,
      exclusionsDigest,
      reason: revision.reason,
    },
  };
}
