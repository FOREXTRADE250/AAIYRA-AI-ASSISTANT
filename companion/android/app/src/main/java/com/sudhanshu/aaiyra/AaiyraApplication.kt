package com.sudhanshu.aaiyra

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build

class AaiyraApplication : Application() {
    companion object {
        const val CHANNEL_BACKGROUND_VOICE = "aaiyra_voice_channel"
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_BACKGROUND_VOICE,
                "Aaiyra Background Voice Assistant",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Persistent indicator when Aaiyra wake-word listening is enabled by Prince."
                setShowBadge(false)
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }
}
