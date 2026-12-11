package com.sudhanshu.aaiyra.audio

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.sudhanshu.aaiyra.AaiyraApplication
import com.sudhanshu.aaiyra.MainActivity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

class BackgroundAudioService : Service() {
    companion object {
        const val ACTION_START = "com.sudhanshu.aaiyra.START_LISTENING"
        const val ACTION_STOP = "com.sudhanshu.aaiyra.STOP_LISTENING"
        const val ACTION_WAKE_TRIGGERED = "com.sudhanshu.aaiyra.WAKE_TRIGGERED"
        private const val NOTIFICATION_ID = 9001

        private val _isRunning = MutableStateFlow(false)
        val isRunning: StateFlow<Boolean> = _isRunning

        fun start(context: Context) {
            val intent = Intent(context, BackgroundAudioService::class.java).apply {
                action = ACTION_START
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, BackgroundAudioService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }
    }

    private var wakeDetector: WakeWordDetector? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopWakeListening()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                _isRunning.value = false
                return START_NOT_STICKY
            }
            ACTION_START, null -> {
                val notification = buildNotification()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                    )
                } else {
                    startForeground(NOTIFICATION_ID, notification)
                }
                _isRunning.value = true
                startWakeListening()
            }
        }
        return START_STICKY
    }

    private fun startWakeListening() {
        wakeDetector?.stop()
        wakeDetector = WakeWordDetector(
            context = this,
            onWakeWordDetected = {
                val launch = Intent(this, MainActivity::class.java).apply {
                    action = ACTION_WAKE_TRIGGERED
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                }
                startActivity(launch)
            },
            onError = { _ -> }
        ).also { it.start() }
    }

    private fun stopWakeListening() {
        wakeDetector?.stop()
        wakeDetector = null
    }

    private fun buildNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, BackgroundAudioService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, AaiyraApplication.CHANNEL_BACKGROUND_VOICE)
            .setContentTitle("Aaiyra Voice Assistant Active")
            .setContentText("Say \"Aaiyra\" to talk with me, Prince.")
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setOngoing(true)
            .setContentIntent(openIntent)
            .addAction(android.R.drawable.ic_media_pause, "Stop Mic", stopIntent)
            .build()
    }

    override fun onDestroy() {
        stopWakeListening()
        _isRunning.value = false
        super.onDestroy()
    }
}
