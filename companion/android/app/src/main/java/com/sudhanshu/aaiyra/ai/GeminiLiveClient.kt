package com.sudhanshu.aaiyra.ai

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class GeminiLiveClient(
    private val onReady: () -> Unit,
    private val onAudioOut: (String) -> Unit,
    private val onInputTranscript: (String) -> Unit,
    private val onOutputTranscript: (String) -> Unit,
    private val onInterrupted: () -> Unit,
    private val onToolEvent: (String, JSONObject) -> Unit,
    private val onError: (String) -> Unit,
    private val onClosed: () -> Unit
) {
    private val client = OkHttpClient.Builder()
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .pingInterval(20, TimeUnit.SECONDS)
        .build()

    private var webSocket: WebSocket? = null

    fun connect(serverHttpUrl: String) {
        disconnect()
        val clean = serverHttpUrl.trimEnd('/')
        val wsUrl = clean
            .replaceFirst("https://", "wss://")
            .replaceFirst("http://", "ws://") + "/ws/live"

        val req = Request.Builder().url(wsUrl).build()
        webSocket = client.newWebSocket(req, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                try {
                    val json = JSONObject(text)
                    when (json.optString("type")) {
                        "ready" -> onReady()
                        "audio" -> onAudioOut(json.optString("data"))
                        "inputTranscript" -> onInputTranscript(json.optString("text"))
                        "outputTranscript" -> onOutputTranscript(json.optString("text"))
                        "interrupted" -> onInterrupted()
                        "toolStart" -> onToolEvent(
                            json.optString("name"),
                            json.optJSONObject("args") ?: JSONObject()
                        )
                        "error" -> onError(json.optString("message", "Live API error"))
                        "closed" -> onClosed()
                    }
                } catch (e: Exception) {
                    onError(e.message ?: "Malformed server message")
                }
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                onError(t.message ?: "WebSocket connection failed")
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                onClosed()
            }
        })
    }

    fun sendAudioChunk(pcmBase64: String) {
        val payload = JSONObject().put("audio", pcmBase64).toString()
        webSocket?.send(payload)
    }

    fun sendTextPrompt(text: String) {
        val payload = JSONObject().put("text", text).toString()
        webSocket?.send(payload)
    }

    fun disconnect() {
        webSocket?.close(1000, "User ended session")
        webSocket = null
    }
}
