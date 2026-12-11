package com.sudhanshu.aaiyra.system

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat

data class PermissionItem(
    val permission: String,
    val title: String,
    val rationale: String,
    val granted: Boolean,
    val requiredForCoreVoice: Boolean
)

class PermissionManager(private val context: Context) {

    fun requiredPermissions(): List<String> {
        val list = mutableListOf(
            Manifest.permission.RECORD_AUDIO,
            Manifest.permission.READ_CONTACTS,
            Manifest.permission.CALL_PHONE,
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.CAMERA
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            list.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        return list
    }

    fun hasPermission(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(context, permission) ==
            PackageManager.PERMISSION_GRANTED
    }

    fun getPermissionChecklist(): List<PermissionItem> {
        val items = mutableListOf(
            PermissionItem(
                Manifest.permission.RECORD_AUDIO,
                "Microphone Access",
                "Enables real-time voice conversations with Aaiyra and optional wake-word listening.",
                hasPermission(Manifest.permission.RECORD_AUDIO),
                true
            ),
            PermissionItem(
                Manifest.permission.ACCESS_FINE_LOCATION,
                "Precise Location",
                "Allows Aaiyra to tell you your real-time GPS location and local context when asked.",
                hasPermission(Manifest.permission.ACCESS_FINE_LOCATION),
                false
            ),
            PermissionItem(
                Manifest.permission.READ_CONTACTS,
                "Contacts Access",
                "Lets Aaiyra find saved contacts before confirming calls or WhatsApp messages.",
                hasPermission(Manifest.permission.READ_CONTACTS),
                false
            ),
            PermissionItem(
                Manifest.permission.CALL_PHONE,
                "Phone Calling",
                "Places phone calls only after you explicitly confirm the contact.",
                hasPermission(Manifest.permission.CALL_PHONE),
                false
            ),
            PermissionItem(
                Manifest.permission.CAMERA,
                "Camera Intelligence",
                "Captures photos or visual scenes only when you start Camera AI.",
                hasPermission(Manifest.permission.CAMERA),
                false
            )
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            items.add(
                PermissionItem(
                    Manifest.permission.POST_NOTIFICATIONS,
                    "Notifications",
                    "Shows the transparent foreground indicator when background listening is active.",
                    hasPermission(Manifest.permission.POST_NOTIFICATIONS),
                    false
                )
            )
        }
        return items
    }

    fun openAppSettings() {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.fromParts("package", context.packageName, null)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }
}
