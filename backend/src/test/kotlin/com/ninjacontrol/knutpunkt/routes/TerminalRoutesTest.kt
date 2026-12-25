package com.ninjacontrol.knutpunkt.routes

import com.ninjacontrol.knutpunkt.models.TerminalMessage
import com.ninjacontrol.knutpunkt.plugins.configureSerialization
import com.ninjacontrol.knutpunkt.plugins.configureWebSockets
import com.ninjacontrol.knutpunkt.services.TerminalService
import io.ktor.client.plugins.websocket.*
import io.ktor.server.routing.*
import io.ktor.server.testing.*
import io.ktor.websocket.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.serialization.json.Json
import java.io.File
import java.nio.file.Files
import kotlin.test.*

class TerminalRoutesTest {

    private lateinit var tempDir: File
    private lateinit var scope: CoroutineScope
    private lateinit var terminalService: TerminalService

    @BeforeTest
    fun setup() {
        tempDir = Files.createTempDirectory("terminal-routes-test").toFile()
        scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
        terminalService = TerminalService(File(tempDir, "tasks").absolutePath, scope)
    }

    @AfterTest
    fun cleanup() {
        terminalService.close()
        scope.cancel()
        tempDir.deleteRecursively()
    }

    @Test
    fun `first message identifies the session for new and rejoined connections`() = testApplication {
        application {
            configureSerialization()
            configureWebSockets()
            routing { route("/api/v1") { terminalRoutes(terminalService) } }
        }
        val client = createClient { install(WebSockets) }

        suspend fun firstMessage(query: String): TerminalMessage {
            lateinit var message: TerminalMessage
            client.webSocket("/api/v1/terminal/session$query") {
                message = Json.decodeFromString((incoming.receive() as Frame.Text).readText())
            }
            return message
        }

        val created = firstMessage("")
        val sessionId = terminalService.listSessions().single().id
        assertEquals(TerminalMessage(type = "session", sessionId = sessionId), created)

        assertEquals(created, firstMessage("?sessionId=$sessionId"))
        assertEquals(1, terminalService.listSessions().size)
    }
}
