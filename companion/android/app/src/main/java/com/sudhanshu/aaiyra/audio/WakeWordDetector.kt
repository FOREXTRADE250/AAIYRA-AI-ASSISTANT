package com.sudhanshu.aaiyra.audio

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer

class WakeWordDetector(
    private val context: Context,
    private val onWakeWordDetected: () -> Unit,
    private val onError: (String) -> Unit
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private var recognizer: SpeechRecognizer? = null
    private var active = false

    private val wakeAliases = listOf("aaiyra", "aira", "ayra", "ira", "eyera", "aaira")

    fun start() {
        if (active) return
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            onError("On-device speech recognizer unavailable.")
            return
        }
        active = true
        mainHandler.post { startListeningInternal() }
    }

    fun stop() {
        active = false
        mainHandler.post {
            try {
                recognizer?.stopListening()
                recognizer?.destroy()
            } catch (_: Exception) {
            }
            recognizer = null
        }
    }

    private fun startListeningInternal() {
        if (!active) return
        try {
            recognizer?.destroy()
            recognizer = SpeechRecognizer.createSpeechRecognizer(context).apply {
                setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onEvent(eventType: Int, params: Bundle?) {}

                    override fun onError(error: Int) {
                        if (active) {
                            mainHandler.postDelayed({ startListeningInternal() }, 600)
                        }
                    }

                    override fun onResults(results: Bundle?) {
                        checkResults(results)
                        if (active) mainHandler.postDelayed({ startListeningInternal() }, 350)
                    }

                    override fun onPartialResults(partialResults: Bundle?) {
                        checkResults(partialResults)
                    }
                })
            }

            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
            }
            recognizer?.startListening(intent)
        } catch (e: Exception) {
            onError(e.message ?: "Wake-word listener failed")
        }
    }

    private fun checkResults(bundle: Bundle?) {
        val matches = bundle?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) ?: return
        val hit = matches.any { phrase ->
            val lower = phrase.lowercase()
            wakeAliases.any { alias -> lower.contains(alias) }
        }
        if (hit && active) {
            stop()
            onWakeWordDetected()
        }
    }
}
