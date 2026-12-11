package com.sudhanshu.aaiyra.ai

import android.content.Context
import com.sudhanshu.aaiyra.audio.AudioStreamManager
import com.sudhanshu.aaiyra.data.ConversationManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject

enum class AssistantOrbState {
    IDLE, LISTENING, THINKING, SPEAKING
}

class LiveSessionManager(
    context: Context,
    private val scope: CoroutineScope,
    private val conversationManager: ConversationManager
) {
    private val audioStream = AudioStreamManager()

    private val _orbState = MutableStateFlow(AssistantOrbState.IDLE)
    val orbState: StateFlow<AssistantOrbState> = _orbState.asStateFlow()

    private val _micLevel = MutableStateFlow(0f)
    val micLevel: StateFlow<Float> = _micLevel.asStateFlow()

    private val _statusText = MutableStateFlow("Ready for Prince")
    val statusText: StateFlow<String> = _statusText.asStateFlow()

    private val _errorBanner = MutableStateFlow<String?>(null)
    val errorBanner: StateFlow<String?> = _errorBanner.asStateFlow()

    private var liveClient: GeminiLiveClient? = null
    private var active = false

    fun startSession(serverUrl: String, greetingPrompt: String? = null) {
        if (active) return
        active = true
        _errorBanner.value = null
        _orbState.value = AssistantOrbState.THINKING
        _statusText.value = "Connecting to Aaiyra..."

        val client = GeminiLiveClient(
            onReady = {
                _orbState.value = AssistantOrbState.LISTENING
                _statusText.value = "Listening to Prince..."
                audioStream.startCapture(
                    scope = scope,
                    onPcmBase64 = { b64, rms ->
                        _micLevel.value = rms
                        liveClient?.sendAudioChunk(b64)
                    },
                    onError = { msg ->
                        _errorBanner.value = msg
                        stopSession()
                    }
                )
                if (!greetingPrompt.isNullOrBlank()) {
                    liveClient?.sendTextPrompt(greetingPrompt)
                }
            },
            onAudioOut = { audioB64 ->
                _orbState.value = AssistantOrbState.SPEAKING
                _statusText.value = "Aaiyra is speaking..."
                audioStream.playPcmBase64(audioB64)
            },
            onInputTranscript = { text ->
                conversationManager.addTurn("Prince", text)
            },
            onOutputTranscript = { text ->
                conversationManager.addTurn("Aaiyra", text)
            },
            onInterrupted = {
                audioStream.interruptPlayback()
                _orbState.value = AssistantOrbState.LISTENING
                _statusText.value = "Listening..."
            },
            onToolEvent = { toolName, _: JSONObject ->
                _orbState.value = AssistantOrbState.THINKING
                _statusText.value = "Running $toolName..."
            },
            onError = { err ->
                _errorBanner.value = err
                stopSession()
            },
            onClosed = {
                if (active) stopSession()
            }
        )
        liveClient = client
        client.connect(serverUrl)
    }

    fun stopSession() {
        active = false
        audioStream.stopCapture()
        liveClient?.disconnect()
        liveClient = null
        _micLevel.value = 0f
        _orbState.value = AssistantOrbState.IDLE
        _statusText.value = "Ready for Prince"
    }

    fun release() {
        stopSession()
        audioStream.release()
    }
}
