package com.sudhanshu.aaiyra.audio

import android.annotation.SuppressLint
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.util.Base64
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.sqrt

class AudioStreamManager {
    companion object {
        const val INPUT_SAMPLE_RATE = 16000
        const val OUTPUT_SAMPLE_RATE = 24000
    }

    private var audioRecord: AudioRecord? = null
    private var audioTrack: AudioTrack? = null
    private var recordJob: Job? = null
    private val playbackLock = Any()

    @SuppressLint("MissingPermission")
    fun startCapture(
        scope: CoroutineScope,
        onPcmBase64: (String, Float) -> Unit,
        onError: (String) -> Unit
    ) {
        stopCapture()
        val minBuffer = AudioRecord.getMinBufferSize(
            INPUT_SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(3200)

        try {
            val recorder = AudioRecord(
                MediaRecorder.AudioSource.VOICE_COMMUNICATION,
                INPUT_SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,
                minBuffer * 2
            )
            if (recorder.state != AudioRecord.STATE_INITIALIZED) {
                onError("Microphone initialization failed.")
                recorder.release()
                return
            }
            audioRecord = recorder
            recorder.startRecording()

            recordJob = scope.launch(Dispatchers.IO) {
                val byteBuffer = ByteArray(1600) // ~50ms @ 16kHz PCM16
                while (isActive) {
                    val read = recorder.read(byteBuffer, 0, byteBuffer.size)
                    if (read > 0) {
                        var sumSq = 0.0
                        val sampleCount = read / 2
                        for (i in 0 until sampleCount) {
                            val lo = byteBuffer[i * 2].toInt() and 0xFF
                            val hi = byteBuffer[i * 2 + 1].toInt() shl 8
                            val sample = (hi or lo).toShort()
                            sumSq += (sample / 32768.0) * (sample / 32768.0)
                        }
                        val rms = if (sampleCount > 0) sqrt(sumSq / sampleCount).toFloat() else 0f
                        val b64 = Base64.encodeToString(byteBuffer, 0, read, Base64.NO_WRAP)
                        onPcmBase64(b64, rms)
                    }
                }
            }
        } catch (e: Exception) {
            onError(e.message ?: "Audio capture error")
        }
    }

    fun stopCapture() {
        recordJob?.cancel()
        recordJob = null
        try {
            audioRecord?.stop()
        } catch (_: Exception) {
        }
        audioRecord?.release()
        audioRecord = null
    }

    fun ensurePlaybackTrack() {
        synchronized(playbackLock) {
            if (audioTrack != null) return
            val minBuf = AudioTrack.getMinBufferSize(
                OUTPUT_SAMPLE_RATE,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            ).coerceAtLeast(4800)

            audioTrack = AudioTrack(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANT)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build(),
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(OUTPUT_SAMPLE_RATE)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build(),
                minBuf * 2,
                AudioTrack.MODE_STREAM,
                AudioManager.AUDIO_SESSION_ID_GENERATE
            ).apply { play() }
        }
    }

    fun playPcmBase64(base64Audio: String) {
        val bytes = Base64.decode(base64Audio, Base64.DEFAULT)
        synchronized(playbackLock) {
            ensurePlaybackTrack()
            audioTrack?.write(bytes, 0, bytes.size)
        }
    }

    fun interruptPlayback() {
        synchronized(playbackLock) {
            audioTrack?.pause()
            audioTrack?.flush()
            audioTrack?.play()
        }
    }

    fun release() {
        stopCapture()
        synchronized(playbackLock) {
            try {
                audioTrack?.stop()
            } catch (_: Exception) {
            }
            audioTrack?.release()
            audioTrack = null
        }
    }
}
