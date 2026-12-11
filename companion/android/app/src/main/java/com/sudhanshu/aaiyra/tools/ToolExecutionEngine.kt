package com.sudhanshu.aaiyra.tools

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.BatteryManager
import android.provider.ContactsContract
import android.provider.MediaStore
import android.provider.Settings
import android.view.KeyEvent
import com.sudhanshu.aaiyra.system.PermissionManager
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class ContactMatch(
    val name: String,
    val phoneNumber: String
)

sealed class ToolOutcome {
    data class Success(val message: String) : ToolOutcome()
    data class NeedsConfirmation(val title: String, val detail: String, val onConfirm: () -> Unit) : ToolOutcome()
    data class Failure(val reason: String) : ToolOutcome()
}

class ToolExecutionEngine(
    private val context: Context,
    private val permissionManager: PermissionManager
) {
    private val appPackageMap = mapOf(
        "youtube" to "com.google.android.youtube",
        "instagram" to "com.instagram.android",
        "whatsapp" to "com.whatsapp",
        "chrome" to "com.android.chrome",
        "calculator" to "com.google.android.calculator",
        "settings" to "com.android.settings"
    )

    fun openApp(nameOrPackage: String): ToolOutcome {
        val key = nameOrPackage.trim().lowercase()
        if (key == "settings") return openSettings()

        val pkg = appPackageMap[key] ?: nameOrPackage.trim()
        val launchIntent = context.packageManager.getLaunchIntentForPackage(pkg)
            ?: return ToolOutcome.Failure("$nameOrPackage is not installed on this phone.")
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(launchIntent)
        return ToolOutcome.Success("Opening $nameOrPackage for you, Prince.")
    }

    fun searchContact(contactName: String): List<ContactMatch> {
        if (!permissionManager.hasPermission(Manifest.permission.READ_CONTACTS)) {
            return emptyList()
        }
        val results = mutableListOf<ContactMatch>()
        val uri = ContactsContract.CommonDataKinds.Phone.CONTENT_URI
        val projection = arrayOf(
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER
        )
        context.contentResolver.query(
            uri,
            projection,
            "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} LIKE ?",
            arrayOf("%$contactName%"),
            null
        )?.use { cursor ->
            val nameIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
            val numIdx = cursor.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
            while (cursor.moveToNext() && results.size < 5) {
                val name = cursor.getString(nameIdx) ?: continue
                val num = cursor.getString(numIdx) ?: continue
                results.add(ContactMatch(name, num))
            }
        }
        return results
    }

    fun callContact(contactName: String): ToolOutcome {
        if (!permissionManager.hasPermission(Manifest.permission.READ_CONTACTS)) {
            return ToolOutcome.Failure("Contacts permission is required to look up $contactName.")
        }
        val matches = searchContact(contactName)
        if (matches.isEmpty()) {
            return ToolOutcome.Failure("No contact matching '$contactName' was found.")
        }
        val chosen = matches.first()
        return ToolOutcome.NeedsConfirmation(
            title = "Confirm Phone Call",
            detail = "Call ${chosen.name} (${chosen.phoneNumber})?",
            onConfirm = {
                val action = if (permissionManager.hasPermission(Manifest.permission.CALL_PHONE)) {
                    Intent.ACTION_CALL
                } else {
                    Intent.ACTION_DIAL
                }
                val intent = Intent(action, Uri.parse("tel:${chosen.phoneNumber}")).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
            }
        )
    }

    fun sendWhatsAppMessage(contactName: String, message: String): ToolOutcome {
        val matches = searchContact(contactName)
        if (matches.isEmpty()) {
            return ToolOutcome.Failure("Could not find $contactName in your contacts.")
        }
        val chosen = matches.first()
        val cleanPhone = chosen.phoneNumber.replace(Regex("[^0-9+]"), "")
        return ToolOutcome.NeedsConfirmation(
            title = "Review WhatsApp Message",
            detail = "Send to ${chosen.name} ($cleanPhone):\n\"$message\"",
            onConfirm = {
                val encoded = URLEncoder.encode(message, "UTF-8")
                val intent = Intent(
                    Intent.ACTION_VIEW,
                    Uri.parse("https://wa.me/$cleanPhone?text=$encoded")
                ).apply {
                    setPackage("com.whatsapp")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                try {
                    context.startActivity(intent)
                } catch (_: Exception) {
                    val fallback = Intent(
                        Intent.ACTION_VIEW,
                        Uri.parse("https://wa.me/$cleanPhone?text=$encoded")
                    ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
                    context.startActivity(fallback)
                }
            }
        )
    }

    fun composeEmail(recipientEmail: String, subject: String, body: String): ToolOutcome {
        return ToolOutcome.NeedsConfirmation(
            title = "Review Email",
            detail = "To: $recipientEmail\nSubject: $subject\n\n$body",
            onConfirm = {
                val intent = Intent(Intent.ACTION_SENDTO).apply {
                    data = Uri.parse("mailto:")
                    putExtra(Intent.EXTRA_EMAIL, arrayOf(recipientEmail))
                    putExtra(Intent.EXTRA_SUBJECT, subject)
                    putExtra(Intent.EXTRA_TEXT, body)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
            }
        )
    }

    fun openCamera(): ToolOutcome {
        val intent = Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return ToolOutcome.Success("Opening camera, Prince.")
    }

    fun openSettings(): ToolOutcome {
        val intent = Intent(Settings.ACTION_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        return ToolOutcome.Success("Opening device settings.")
    }

    fun controlMedia(playPause: Boolean = true): ToolOutcome {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
        val keyCode = if (playPause) KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE else KeyEvent.KEYCODE_MEDIA_NEXT
        am.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, keyCode))
        am.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, keyCode))
        return ToolOutcome.Success("Updated media playback.")
    }

    fun searchWeb(query: String): ToolOutcome {
        val encoded = URLEncoder.encode(query, "UTF-8")
        val intent = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("https://www.google.com/search?q=$encoded")
        ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        context.startActivity(intent)
        return ToolOutcome.Success("Searching the web for $query.")
    }

    fun getBatteryPercentage(): Int {
        val bm = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val level = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        if (level in 0..100) return level
        val status = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val raw = status?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = status?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        return if (raw >= 0 && scale > 0) (raw * 100) / scale else -1
    }

    fun isInternetConnected(): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    fun getCurrentDateTime(): String {
        return SimpleDateFormat("hh:mm a · EEEE, dd MMM yyyy", Locale.getDefault()).format(Date())
    }
}
