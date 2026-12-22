// ChainlessChain IDE Bridge — JetBrains plugin.
//
// Build requires the IntelliJ Platform SDK (downloaded by the Gradle plugin at
// build time). The protocol/server/lockfile/tools core under
// com.chainlesschain.ide is pure JDK and is also compiled + interop-tested
// independently (see README "Verification").
import org.jetbrains.intellij.platform.gradle.IntelliJPlatformType
import org.jetbrains.intellij.platform.gradle.tasks.PrepareSandboxTask
import org.gradle.api.tasks.WriteProperties
import java.security.MessageDigest

plugins {
    id("java")
    // Kotlin is needed ONLY for the inline-completion (ghost-text) provider: the
    // platform's InlineCompletionProvider is a Kotlin suspend/Flow API that can't
    // be implemented from Java. 1.9.24 matches the Kotlin the 2024.2 platform is
    // built with; kotlin.stdlib.default.dependency=false (gradle.properties) keeps
    // the stdlib out of the plugin zip (the IDE provides it).
    id("org.jetbrains.kotlin.jvm") version "1.9.24"
    id("org.jetbrains.intellij.platform") version "2.7.2"
}

group = "com.chainlesschain"
version = "0.4.246"
val ideVersion = providers.gradleProperty("ideVersion").orElse("2024.2")
val hostIdeVersion = providers.gradleProperty("hostIdeVersion").orElse(ideVersion)
val hostIdeLocalPath = providers.gradleProperty("hostIdeLocalPath")
val uiJourneyRunId = providers.gradleProperty("uiJourneyRunId")
// Resolve both inputs to compileKotlin before saving the native journey cache.
tasks.register("warmVerify01KotlinCompiler") {
    val classpaths = listOf("kotlinCompilerClasspath", "kotlinCompilerPluginClasspathMain")
        .associateWith { files(configurations.named(it)) }
    inputs.files(classpaths.values)
    doLast {
        classpaths.forEach { (name, classpath) ->
            val artifacts = classpath.files
            check(artifacts.isNotEmpty() && artifacts.all { it.isFile }) {
                "Expected $name to resolve to local files"
            }
            logger.lifecycle("Resolved ${artifacts.size} $name artifacts for native tasks")
        }
    }
}

if (uiJourneyRunId.isPresent) require(uiJourneyRunId.get().matches(Regex("[A-Za-z0-9-]{1,80}"))) {
    "uiJourneyRunId must be a bounded directory name"
}

repositories {
    mavenCentral()
    // Remote Robot client + robot-server plugin (GUI smoke gate, gap #8) live
    // on JetBrains' intellij-dependencies repo, not Maven Central.
    maven("https://packages.jetbrains.team/maven/p/ij/intellij-dependencies")
    intellijPlatform {
        defaultRepositories()
    }
}

// ── Real-host UI journey source set ─────────────────────────────────────────
// Remote-Robot-based journeys live in src/uiTest/java, ISOLATED from the
// main/test source sets: they talk plain HTTP to a robot-server inside a
// separately launched sandbox IDE (runIdeForUiTests), so they need neither
// the IntelliJ SDK on their classpath nor any main output. Nothing here is
// wired into `test`, `smokeTest`, `check` or `buildPlugin`; the release
// workflow invokes the host driver separately across its declared OS/IDE
// matrix and retains immutable evidence.
val uiTestSourceSet: SourceSet = sourceSets.create("uiTest") {
    java.srcDir("src/uiTest/java")
}

dependencies {
    intellijPlatform {
        // CI runs the real-host journey against both the minimum supported
        // build (2024.2 / 242) and the current verified build (2025.2).
        intellijIdeaCommunity(ideVersion.get())
        // Java PSI (PsiShortNamesCache etc.) for @-mention class/method symbols.
        // Compile-time only: plugin.xml does NOT depend on com.intellij.java, so the
        // plugin still loads on non-Java IDEs — the symbol lookup is try/catch-guarded
        // and simply yields no symbols when the Java PSI classes are absent.
        // (The terminal customizer was dropped in 0.4.7 — deprecated API; the
        // discovery lockfile covers the "cc in a terminal auto-connects" case.)
        bundledPlugin("com.intellij.java")
        // Terminal buffer access for the getTerminalOutput bridge tool.
        // Compile-time only, same pattern as com.intellij.java above: plugin.xml
        // does NOT depend on org.jetbrains.plugins.terminal — the reader is
        // Throwable-guarded and yields no terminals when the classes are absent.
        bundledPlugin("org.jetbrains.plugins.terminal")
        pluginVerifier() // for ./gradlew verifyPlugin
    }

    // Real JUnit 5 for the pure com.chainlesschain.ide.* layer (SDK-free plain
    // Java) — no IntelliJ platform test framework needed, so `./gradlew test`
    // runs fast and headless. The *SmokeMain harnesses stay as the aggregate
    // gate (smokeTest task); these give per-test isolation + JUnit XML reports.
    testImplementation("org.junit.jupiter:junit-jupiter:5.10.2")
    // Production runs inside an IntelliJ host, which provides Kotlin's stdlib.
    // The isolated smoke/JUnit JVM does not, but main now consumes the
    // schema-generated Kotlin AgentStreamEventType. Keep stdlib test-only so
    // kotlin.stdlib.default.dependency=false still prevents bundling it.
    testRuntimeOnly("org.jetbrains.kotlin:kotlin-stdlib:1.9.24")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")

    // GUI smoke gate (gap #8): Remote Robot client for src/uiTest/java.
    // Declaration only — resolved solely when compiling/running the uiTest
    // source set (uiSmokeTest), never during test/smokeTest/buildPlugin.
    "uiTestImplementation"("com.intellij.remoterobot:remote-robot:0.11.23")
    "uiTestImplementation"("com.intellij.remoterobot:remote-fixtures:0.11.23")
    "uiTestImplementation"("org.junit.jupiter:junit-jupiter:5.10.2")
    "uiTestImplementation"("com.google.code.gson:gson:2.10.1")
    "uiTestRuntimeOnly"("org.junit.platform:junit-platform-launcher")
}

java {
    sourceCompatibility = JavaVersion.VERSION_21
    targetCompatibility = JavaVersion.VERSION_21
}

kotlin {
    jvmToolchain(21)
    sourceSets.named("main") {
        kotlin.srcDir("../agent-protocol/generated/kotlin")
    }
}

// Windows javac defaults to the platform codepage (GBK) — non-ASCII UI
// strings (✓ ⚠ ℹ …) would be miscompiled into mojibake without this.
tasks.withType<JavaCompile> {
    options.encoding = "UTF-8"
}

// Generate a uniquely named classpath resource for Diagnose Bridge. Reading the
// descriptor via PluginManagerCore.getPlugin() became an internal-API usage in
// IntelliJ 2026.2; this keeps the version sourced from project.version without
// depending on the IntelliJ Gradle plugin's composed-JAR manifest behavior.
val generatedPluginMetadataDir =
    layout.buildDirectory.dir("generated/pluginMetadata")
val generatePluginMetadata by tasks.registering(WriteProperties::class) {
    destinationFile.set(generatedPluginMetadataDir.map {
        it.file("META-INF/chainlesschain-plugin.properties")
    })
    property("version", project.version.toString())
    encoding = "UTF-8"
    lineSeparator = "\n"
}
sourceSets["main"].resources.srcDir(generatedPluginMetadataDir)
tasks.processResources {
    dependsOn(generatePluginMetadata)
}

/**
 * Render the top version sections of CHANGELOG.md to HTML for the Marketplace
 * "What's New", so <change-notes> AUTO-SYNCS from the changelog and can never
 * drift again (it lagged at 0.4.19→0.4.28, then again at 0.4.29 because the
 * notes were hand-maintained in plugin.xml). Fail-safe: any read/parse error
 * falls back to a generic pointer rather than breaking the build.
 */
fun renderChangeNotes(changelog: java.io.File, maxSections: Int): String {
    val fallback = "See the CHANGELOG on GitHub: " +
        "https://github.com/chainlesschain/chainlesschain"
    return try {
        if (!changelog.exists()) return fallback
        fun esc(s: String) = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        fun inline(s: String) = esc(s)
            .replace(Regex("\\*\\*([^*]+)\\*\\*"), "<b>$1</b>")
            .replace(Regex("`([^`]+)`"), "<code>$1</code>")
        val out = StringBuilder()
        var sections = 0
        var inList = false
        var bullet = StringBuilder()
        fun flushBullet() {
            if (bullet.isNotEmpty()) {
                if (!inList) { out.append("<ul>"); inList = true }
                out.append("<li>").append(inline(bullet.toString().trim())).append("</li>")
                bullet = StringBuilder()
            }
        }
        fun closeList() {
            flushBullet()
            if (inList) { out.append("</ul>"); inList = false }
        }
        for (raw in changelog.readLines()) {
            val t = raw.trim()
            if (t.startsWith("## ")) {
                if (sections >= maxSections) break
                closeList()
                if (sections > 0) out.append("<br/>")
                out.append("<b>").append(inline(t.removePrefix("## "))).append("</b><br/>")
                sections++
            } else if (sections in 1..maxSections) {
                when {
                    t.startsWith("- ") -> { flushBullet(); bullet.append(t.removePrefix("- ")) }
                    t.isEmpty() -> flushBullet()
                    t.startsWith("#") -> {}
                    else -> if (bullet.isNotEmpty()) bullet.append(" ").append(t)
                }
            }
        }
        closeList()
        if (out.isBlank()) fallback else out.toString()
    } catch (e: Exception) {
        fallback
    }
}

intellijPlatform {
    if (uiJourneyRunId.isPresent) sandboxContainer.set(layout.buildDirectory.dir("idea-sandbox/${uiJourneyRunId.get()}"))
    // Plain-Java plugin: no UI forms / no @NotNull bytecode instrumentation, so
    // skip code instrumentation (avoids the InstrumentIdeaExtensions ant-task
    // dependency the 2.x plugin otherwise needs).
    instrumentCode = false

    pluginConfiguration {
        ideaVersion {
            sinceBuild = "242"
            untilBuild = provider { null } // no hard upper bound
        }
        // Auto-sync the Marketplace "What's New" from CHANGELOG.md — patchPluginXml
        // overrides plugin.xml's <change-notes> with this, so the two can never
        // drift again. Edit CHANGELOG.md, not plugin.xml.
        changeNotes = provider { renderChangeNotes(file("CHANGELOG.md"), 5) }
    }

    // `./gradlew verifyPlugin` runs the JetBrains Plugin Verifier against newer
    // IDE builds to catch internal / scheduled-for-removal / deprecated API usage
    // before they break on those versions.
    pluginVerification {
        ides {
            // 2025.2 is the newest build resolvable via the Gradle repos here;
            // 2026.x artifacts aren't published to the dependency repo yet, so they
            // can only be checked by the Marketplace verifier post-publish.
            ide(IntelliJPlatformType.IntellijIdeaCommunity, "2025.2")
        }
    }

    // `./gradlew publishPlugin` uploads to the JetBrains Marketplace. The token
    // comes from the CI secret JETBRAINS_PUBLISH_TOKEN (never commit it).
    publishing {
        token = providers.environmentVariable("JETBRAINS_PUBLISH_TOKEN")
    }

    // Marketplace requires signed plugins; supply the cert chain + key via env
    // when releasing (CERTIFICATE_CHAIN / PRIVATE_KEY / PRIVATE_KEY_PASSWORD).
    signing {
        certificateChain = providers.environmentVariable("CERTIFICATE_CHAIN")
        privateKey = providers.environmentVariable("PRIVATE_KEY")
        password = providers.environmentVariable("PRIVATE_KEY_PASSWORD")
    }
}

tasks {
    // Real JUnit 5 over the pure layer. The *SmokeMain harnesses (plain main(),
    // no @Test) are simply ignored by the JUnit runner; the smokeTest task below
    // still runs them as the aggregate gate. Pure classes never touch the SDK, so
    // this needs no platform test framework and runs headless in seconds.
    test {
        useJUnitPlatform()
        systemProperty("file.encoding", "UTF-8")
        // Pure Swing contracts use no Window. Keep their AWT peers headless;
        // the separate uiSmokeTest worker still drives the real IDE desktop.
        systemProperty("java.awt.headless", "true")
        testLogging { events("failed") }
    }
}

// The pure-core regression gate: run the src/test PureLogicSmokeMain harness
// (300+ assertions over the vscode-parity pure layers; exits 1 on any failure)
// without the JUnit/testFramework machinery the disabled `test` task would
// drag in. CI runs this on every push touching the plugin; locally:
//   ./gradlew smokeTest
tasks.register<JavaExec>("smokeTest") {
    group = "verification"
    description = "Run the pure-logic smoke harness (PureLogicSmokeMain)"
    dependsOn(tasks.named("compileTestJava"))
    classpath = sourceSets["test"].runtimeClasspath
    mainClass.set("com.chainlesschain.ide.PureLogicSmokeMain")
    // Non-ASCII assertions (✓ ⚠ 行 …) — keep the JVM off the GBK codepage.
    jvmArgs("-Dfile.encoding=UTF-8")
}

// ── Real-host Remote Robot tasks ────────────────────────────────────────────
// Framework decision (2026-07-11): the IntelliJ Platform Gradle Plugin 2.7.2
// used here DOES ship `intellijPlatformTesting` + `robotServerPlugin()`, but
// its `testIdeUi` task is an early Starter-framework integration (archive-
// driven, ide-starter deps must be version-matched by hand) that only matured
// in later 2.x releases — wiring Starter here would be major surgery.
// Remote Robot (com.intellij.remoterobot) works against ANY 2.x setup via the
// classic runIdeForUiTests pattern, so that is what this gate uses:
//
//   1. `./gradlew runIdeForUiTests`  — launches the sandbox IDE (downloads it
//      on first run, ~1 GB) with the robot-server plugin on port 8082 and a
//      throwaway sandbox project; blocks while the IDE runs.
//   2. `./gradlew uiSmokeTest`       — runs src/uiTest/java against that IDE
//      over HTTP; screenshots land in build/reports/ui-smoke/ on failure.
//
// This remains separate from test/smokeTest/buildPlugin because it needs an
// IDE download and a display. `.github/workflows/ide-extensions.yml` runs it
// as a required release dependency on Windows/Linux/macOS against minimum and
// current IDE versions; a failure retains logs/screenshots/protocol evidence.
//
// The registration is guarded: if the testing extension or the robot-server
// dependency helper ever changes shape under a plugin upgrade, the failure is
// downgraded to a configuration warning. The host driver still fails closed
// when the registered launch task is absent.
tasks.register<Test>("uiSmokeTest") {
    group = "verification"
    description = "Deterministic chat/control journey via Remote Robot (needs runIdeForUiTests)"
    testClassesDirs = uiTestSourceSet.output.classesDirs
    classpath = uiTestSourceSet.runtimeClasspath
    useJUnitPlatform()
    // Remote Robot 0.11.x models IDE-side failures as Throwable fields in its
    // Retrofit/Gson response DTOs. On JDK 21, Gson cannot create that adapter
    // unless java.lang is opened to the unnamed test-worker module. Without
    // this, even the first successful response can fail client-side with
    // JsonIOException -> InaccessibleObjectException before a fixture is read.
    // Keep this scoped to the isolated GUI test worker; the plugin/IDE JVM does
    // not need (and must not inherit) the opening.
    jvmArgs("--add-opens", "java.base/java.lang=ALL-UNNAMED")
    // The robot endpoint of the IDE started by runIdeForUiTests.
    systemProperty("ui.robot.url", System.getProperty("ui.robot.url") ?: "http://127.0.0.1:8082")
    systemProperty("ui.journey.phase", System.getProperty("ui.journey.phase") ?: "initial")
    systemProperty("ui.metrics.path", System.getProperty("ui.metrics.path") ?: "")
    systemProperty("ui.recovery.root", System.getProperty("ui.recovery.root") ?: "")
    systemProperty("ui.archivedReply.root", System.getProperty("ui.archivedReply.root") ?: "")
    systemProperty("ui.onboarding.root", System.getProperty("ui.onboarding.root") ?: "")
    systemProperty("ui.cold.root", System.getProperty("ui.cold.root") ?: "")
    systemProperty("ui.cold.boundaries", System.getProperty("ui.cold.boundaries") ?: "false")
    systemProperty("ui.diff.enabled", System.getProperty("ui.diff.enabled") ?: "false")
    System.getProperty("ui.steering.trace")?.let { systemProperty("ui.steering.trace", it) }
    systemProperty("ui.plugin.archive", System.getProperty("ui.plugin.archive") ?: "")
    for (name in listOf("captureRoot", "sampleId", "promptFile", "deadlineMs", "modelTurns", "permissionMode", "workspace", "pluginVersion")) {
        System.getProperty("ui.verify01.$name")?.let { systemProperty("ui.verify01.$name", it) }
    }
    systemProperty("file.encoding", "UTF-8")
    maxParallelForks = 1 // one live IDE + one robot client, never parallelize
    outputs.upToDateWhen { false } // always re-drive the live IDE
    testLogging {
        events("passed", "failed", "skipped")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
        showCauses = true
        showStackTraces = true
    }
}

runCatching {
    val uiTestProjectDir = layout.buildDirectory.dir(if (uiJourneyRunId.isPresent)
        "uiTest-project/${uiJourneyRunId.get()}" else "uiTest-project")
    val uiTestHomeDir = layout.buildDirectory.dir(if (uiJourneyRunId.isPresent)
        "uiTest-home/${uiJourneyRunId.get()}" else "uiTest-home")
    val verifyCaptureRoot = System.getProperty("ui.verify01.captureRoot", "")
    val verifyProject = if (verifyCaptureRoot.isNotBlank()) file(requireNotNull(System.getProperty("ui.verify01.workspace")) {
        "VERIFY01 requires an explicit prepared task workspace"
    }).canonicalFile else null
    val verifyHome = if (verifyCaptureRoot.isNotBlank()) file(requireNotNull(System.getProperty("ui.verify01.home")) {
        "VERIFY01 requires an explicit isolated CLI home"
    }).canonicalFile else null
    if (verifyProject != null) require(verifyProject.isDirectory && verifyHome!!.isDirectory
        && file(verifyCaptureRoot).isAbsolute && file(verifyCaptureRoot).isDirectory) {
        "VERIFY01 workspace, home and absolute capture directory must already exist"
    }
    val uiEventCaptureRoot = System.getProperty("ui.event.captureRoot", "")
    val uiEventCaptureDir = if (uiEventCaptureRoot.isNotBlank()) file(uiEventCaptureRoot) else null
    if (uiEventCaptureDir != null) require(uiJourneyRunId.isPresent
        && uiEventCaptureDir.isAbsolute && uiEventCaptureDir.isDirectory
        && uiEventCaptureDir.toPath() == uiEventCaptureDir.canonicalFile.toPath()
        && uiEventCaptureDir.canonicalFile.toPath().startsWith(
            layout.buildDirectory.dir("reports/ui-host-driver").get().asFile.canonicalFile.toPath())) {
        "UI event diagnostics require an existing absolute directory in this build's isolated host captures"
    }
    intellijPlatformTesting.runIde.register("runIdeForUiTests") {
        // Compile/package once against the minimum supported 2024.2 API, then
        // launch that exact artifact in each declared real-host version. Newer
        // IDEs bundle newer Kotlin metadata, so compiling the plugin itself
        // against 2025.2 would no longer prove 2024.2 binary compatibility.
        if (hostIdeLocalPath.isPresent) {
            localPath.set(file(hostIdeLocalPath.get()))
        } else {
            type = IntelliJPlatformType.IntellijIdeaCommunity
            version = hostIdeVersion
        }
        task {
            // Exercise the immutable installed ZIP across real IDE restarts.
            // Development hot reload can interpret sandbox restaging against
            // the restored VFS as live modifications and unload both our plugin
            // and Remote Robot (notably on Windows 2025.2), clearing the loader.
            // Plugin unload/reload lifecycle is a separate acceptance journey.
            autoReload.set(false)
            val onboardingPath = System.getProperty("ui.onboarding.path", "")
            if (onboardingPath.isNotBlank()) {
                require(System.getProperty("ui.onboarding.root", "").isNotBlank()) {
                    "Isolated onboarding PATH requires its diagnostic journey"
                }
                environment.keys.filter { it.equals("path", ignoreCase = true) }
                    .forEach { environment.remove(it) }
                environment("PATH", onboardingPath)
            }
            if (verifyHome != null) {
                environment("HOME", verifyHome.absolutePath)
                environment("USERPROFILE", verifyHome.absolutePath)
                if (onboardingPath.isBlank()) {
                    environment("CHAINLESSCHAIN_HOME", verifyHome.resolve(".chainlesschain").absolutePath)
                } else {
                    // The identity-only journey has an authoritative unset
                    // provider in user.home. Relocation forces a CLI probe and
                    // cannot establish the intended unconfigured file state.
                    environment.keys.filter { it.equals("CHAINLESSCHAIN_HOME", ignoreCase = true)
                        || it.equals("CLAUDE_CONFIG_DIR", ignoreCase = true) }
                        .forEach { environment.remove(it) }
                }
            }
            jvmArgumentProviders += org.gradle.process.CommandLineArgumentProvider {
                listOf(
                    "-Drobot-server.port=8082",
                    "-Drobot-server.host.public=false", // loopback only
                    "-Dide.mac.message.dialogs.as.sheets=false",
                    "-Djb.privacy.policy.text=<!--999.999-->",
                    "-Djb.consents.confirmation.enabled=false",
                    "-Dide.show.tips.on.startup.default.value=false",
                    // Skip the project-trust modal for the sandbox project the
                    // smoke test drives (throwaway dir generated below).
                    "-Didea.trust.all.projects=true",
                    "-Duser.home=${verifyHome?.absolutePath ?: uiTestHomeDir.get().asFile.absolutePath}",
                ) + (if (verifyCaptureRoot.isNotBlank()) listOf(
                    "-Dchainlesschain.verify01.captureRoot=${file(verifyCaptureRoot).canonicalPath}"
                ) else emptyList()) + (if (uiEventCaptureDir != null) listOf(
                    "-Dchainlesschain.uiTest.eventCaptureRoot=${uiEventCaptureDir.canonicalPath}"
                ) else emptyList())
            }
            doFirst {
                if (verifyProject == null) {
                    val dir = uiTestProjectDir.get().asFile
                    dir.mkdirs()
                    dir.resolve("hello.txt").writeText("ChainlessChain UI journey sandbox\n")
                    uiTestHomeDir.get().asFile.mkdirs()
                }
            }
            args(verifyProject?.absolutePath ?: uiTestProjectDir.get().asFile.absolutePath)
        }
        plugins {
            robotServerPlugin("0.11.23")
        }
    }
    // The testing extension prepares testRuntimeClasspath (including JUnit and
    // a standalone Kotlin stdlib). Replace only OUR plugin with its actual ZIP
    // before the GUI host starts; keep Remote Robot as a separate test plugin.
    val uiSandbox = tasks.named<PrepareSandboxTask>("prepareSandbox_runIdeForUiTests")
    val distribution = tasks.named<Zip>("buildPlugin")
    val publicUiPluginArchive = providers.gradleProperty("publicUiPluginArchive")
    val publicUiPluginDigest = providers.gradleProperty("publicUiPluginDigest")
    val sandboxRoot = layout.buildDirectory.dir("idea-sandbox")
    val workspaceRoot = layout.projectDirectory.asFile.parentFile.parentFile.canonicalFile
    val installUiJourneyPlugin = tasks.register<Sync>("installUiJourneyPlugin") {
        group = "verification"
        description = "Install exactly the packaged plugin into the isolated GUI sandbox"
        dependsOn(uiSandbox)
        if (!publicUiPluginArchive.isPresent) dependsOn(distribution)
        into(uiSandbox.flatMap { it.pluginDirectory })
        from(zipTree(if (publicUiPluginArchive.isPresent) file(publicUiPluginArchive.get())
            else distribution.flatMap { it.archiveFile })) {
            eachFile {
                val segments = relativePath.segments
                require(segments.size > 1 && segments.first() == "chainlesschain-ide-bridge") {
                    "Unexpected plugin archive path: $relativePath"
                }
                relativePath = org.gradle.api.file.RelativePath(true, *segments.drop(1).toTypedArray())
            }
            includeEmptyDirs = false
        }
        doFirst {
            if (publicUiPluginArchive.isPresent) {
                val archive = file(publicUiPluginArchive.get())
                require(archive.isAbsolute && archive.isFile && publicUiPluginDigest.isPresent) {
                    "Public plugin requires an absolute archive and external SHA-256 binding"
                }
                val digest = MessageDigest.getInstance("SHA-256")
                    .digest(archive.readBytes()).joinToString("") { "%02x".format(it) }
                require(publicUiPluginDigest.get() == "sha256:$digest") {
                    "Public plugin archive differs from the external byte binding"
                }
            }
            val root = sandboxRoot.get().asFile.canonicalFile.toPath()
            val target = destinationDir.canonicalFile.toPath()
            require(root.startsWith(workspaceRoot.toPath()) && target.startsWith(root)
                    && target != root && target.fileName.toString() == "chainlesschain-ide-bridge") {
                "Refusing to sync GUI plugin outside the workspace sandbox: $target"
            }
        }
    }
    tasks.named("runIdeForUiTests") { dependsOn(installUiJourneyPlugin) }
}.onFailure {
    logger.warn(
        "ChainlessChain: runIdeForUiTests registration failed (${it.message}) — " +
            "real-host journey unavailable; the host driver will fail closed."
    )
}
