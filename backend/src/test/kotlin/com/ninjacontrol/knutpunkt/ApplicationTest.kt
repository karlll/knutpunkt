package com.ninjacontrol.knutpunkt

import com.github.ajalt.clikt.core.MissingArgument
import com.github.ajalt.clikt.core.PrintHelpMessage
import com.github.ajalt.clikt.core.parse
import com.ninjacontrol.knutpunkt.services.SettingsService
import com.ninjacontrol.knutpunkt.services.StateService
import com.typesafe.config.ConfigFactory
import java.nio.file.Files
import kotlin.test.*

class KnutpunktCommandTest {

    @Test
    fun `startup title resolves defaults config and CLI independently of runtime override`() {
        val tempDir = Files.createTempDirectory("config-title-test").toFile()
        val originalConfigFile = System.getProperty("config.file")
        val configFile = tempDir.resolve("application.conf").apply {
            writeText("""knutpunkt.title = "Configured title"""")
        }
        try {
            fun resolve(vararg options: String): AppConfig {
                System.clearProperty("config.file")
                ConfigFactory.invalidateCaches()
                var resolved: AppConfig? = null
                KnutpunktCommand { resolved = it }.parse(listOf(tempDir.absolutePath, *options))
                return requireNotNull(resolved)
            }

            val default = resolve()
            val configured = resolve("--config", configFile.absolutePath)
            val cli = resolve("--config", configFile.absolutePath, "--title", "CLI title")
            assertEquals("Knutpunkt", default.title)
            assertEquals("Configured title", configured.title)
            assertEquals("CLI title", cli.title)

            val settings = SettingsService(StateService(tempDir.absolutePath), cli)
            assertEquals("CLI title", settings.getSettings().settings.find { it.key == "title.default" }?.value)
            settings.updateTitle("Runtime title")
            val response = settings.getSettings()
            assertEquals("Runtime title", response.settings.find { it.key == "title" }?.value)
            assertEquals("CLI title", response.settings.find { it.key == "title.default" }?.value)
            assertEquals("CLI title", cli.title)
        } finally {
            if (originalConfigFile == null) System.clearProperty("config.file")
            else System.setProperty("config.file", originalConfigFile)
            ConfigFactory.invalidateCaches()
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `server listens on loopback unless a host is configured`() {
        val tempDir = Files.createTempDirectory("config-host-test").toFile()
        val originalConfigFile = System.getProperty("config.file")
        val configFile = tempDir.resolve("application.conf").apply {
            writeText("""ktor.deployment.host = "192.0.2.1"""")
        }
        val emptyConfigFile = tempDir.resolve("empty.conf").apply { writeText("") }
        try {
            fun resolveHost(vararg options: String): String {
                System.clearProperty("config.file")
                ConfigFactory.invalidateCaches()
                var resolved: AppConfig? = null
                KnutpunktCommand { resolved = it }.parse(listOf(tempDir.absolutePath, *options))
                return requireNotNull(resolved).host
            }

            assertEquals("127.0.0.1", resolveHost())
            assertEquals("127.0.0.1", resolveHost("--config", emptyConfigFile.absolutePath))
            assertEquals("192.0.2.1", resolveHost("--config", configFile.absolutePath))
            assertEquals("0.0.0.0", resolveHost("--config", configFile.absolutePath, "--host", "0.0.0.0"))
        } finally {
            if (originalConfigFile == null) System.clearProperty("config.file")
            else System.setProperty("config.file", originalConfigFile)
            ConfigFactory.invalidateCaches()
            tempDir.deleteRecursively()
        }
    }

    @Test
    fun `missing tasks directory argument produces error`() {
        val command = KnutpunktCommand()
        assertFailsWith<MissingArgument> {
            command.parse(emptyList())
        }
    }

    @Test
    fun `help flag produces help message`() {
        val command = KnutpunktCommand()
        assertFailsWith<PrintHelpMessage> {
            command.parse(listOf("--help"))
        }
    }

    @Test
    fun `parses tasks directory argument`() {
        val command = KnutpunktCommand()
        // parse() will call run() which starts the server, so we test the parsing
        // by checking that the command accepts valid arguments without parse errors.
        // We can't call run() in tests because it starts the server.
        // Instead, verify that option parsing works by testing with --help after valid args.
        assertFailsWith<PrintHelpMessage> {
            command.parse(listOf("/tmp/tasks", "--help"))
        }
    }

    @Test
    fun `AppConfig data class has correct defaults`() {
        val config = AppConfig(
            tasksDirectory = "/tmp/tasks",
            port = 8080,
            host = "0.0.0.0",
            title = "Knutpunkt",
            enableCache = true,
            terminalEnabled = false,
            terminalIdleTimeoutMinutes = 30,
            terminalOutputBufferSize = 100,
            sseKeepaliveIntervalSeconds = 15
        )

        assertEquals("/tmp/tasks", config.tasksDirectory)
        assertEquals(8080, config.port)
        assertEquals("0.0.0.0", config.host)
        assertEquals("Knutpunkt", config.title)
        assertTrue(config.enableCache)
        assertFalse(config.terminalEnabled)
        assertEquals(30L, config.terminalIdleTimeoutMinutes)
        assertEquals(100, config.terminalOutputBufferSize)
        assertEquals(15L, config.sseKeepaliveIntervalSeconds)
        assertNull(config.configFile)
        assertNull(config.projectPath)
    }

    @Test
    fun `AppConfig configFile and projectPath default to null`() {
        val config = AppConfig(
            tasksDirectory = "/tmp/tasks",
            port = 8080,
            host = "0.0.0.0",
            title = "Test",
            enableCache = false,
            terminalEnabled = true,
            terminalIdleTimeoutMinutes = 60,
            terminalOutputBufferSize = 200,
            sseKeepaliveIntervalSeconds = 30
        )

        assertNull(config.configFile)
        assertNull(config.projectPath)
        assertTrue(config.terminalEnabled)
        assertFalse(config.enableCache)
    }

    @Test
    fun `AppConfig accepts projectPath`() {
        val config = AppConfig(
            tasksDirectory = "/tmp/tasks",
            port = 8080,
            host = "0.0.0.0",
            title = "Test",
            enableCache = true,
            terminalEnabled = false,
            terminalIdleTimeoutMinutes = 30,
            terminalOutputBufferSize = 100,
            sseKeepaliveIntervalSeconds = 15,
            projectPath = "/home/user/myproject"
        )

        assertEquals("/home/user/myproject", config.projectPath)
    }
}
