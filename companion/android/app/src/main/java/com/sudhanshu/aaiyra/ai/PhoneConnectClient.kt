package com.sudhanshu.aaiyra.ai

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.RingtoneManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import com.sudhanshu.aaiyra.data.ConversationManager
import com.sudhanshu.aaiyra.data.SettingsRepository
import com.sudhanshu.aaiyra.system.LocationManager
import com.sudhanshu.aaiyra.tools.ToolExecutionEngine
import com.sudhanshu.aaiyra.tools.ToolOutcome
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.math.min

enum class BridgeConnectionState {
    CONNECTED,
    RECONNECTING,
    DISCONNECTED
}

sealed class QrPairingUiState {
    data object Idle : QrPairingUiState()
    data class Claiming(val message: String) : QrPairingUiState()
    data class AwaitingApproval(val message: String) : QrPairingUiState()
    data class Connected(val message: String) : QrPairingUiState()
    data class Error(val message: String) : QrPairingUiState()
}

class PhoneConnectClient(
    private val context: Context,
    private val scope: CoroutineScope,
    private val settingsRepo: SettingsRepository,
    private val conversationManager: ConversationManager,
    private val toolEngine: ToolExecutionEngine,
    private val locationManager: LocationManager,
    private val onSensitiveConfirmation: (ToolOutcome.NeedsConfirmation) -> Unit,
    private val onStatusBanner: (String) -> Unit
) {
    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    private val wsClient = OkHttpClient.Builder()
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .pingInterval(20, TimeUnit.SECONDS)
        .build()

    private val _connectionState = MutableStateFlow(BridgeConnectionState.DISCONNECTED)
    val connectionState: StateFlow<BridgeConnectionState> = _connectionState.asStateFlow()

    private val _networkLabel = MutableStateFlow(detectNetworkLabel())
    val networkLabel: StateFlow<String> = _networkLabel.asStateFlow()

    private val _qrState = MutableStateFlow<QrPairingUiState>(QrPairingUiState.Idle)
    val qrState: StateFlow<QrPairingUiState> = _qrState.asStateFlow()

    private val _lastSyncTime = MutableStateFlow<String?>(null)
    val lastSyncTime: StateFlow<String?> = _lastSyncTime.asStateFlow()

    private var webSocket: WebSocket? = null
    private var heartbeatJob: Job? = null
    private var reconnectJob: Job? = null
    private var pairingPollJob: Job? = null
    private var manualDisconnect = false
    private var reconnectAttempt = 0

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    fun detectNetworkLabel(): String {
        return try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val net = cm.activeNetwork ?: return "Remote Bridge"
            val caps = cm.getNetworkCapabilities(net) ?: return "Remote Bridge"
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                "Local Wi-Fi"
            } else {
                "Remote Bridge"
            }
        } catch (_: Exception) {
            "Remote Bridge"
        }
    }

    fun resetQrState() {
        pairingPollJob?.cancel()
        _qrState.value = QrPairingUiState.Idle
    }

    fun autoConnectIfPaired() {
        val current = settingsRepo.settings.value
        if (current.deviceId.isNotBlank() && current.deviceToken.isNotBlank() && current.serverUrl.isNotBlank()) {
            manualDisconnect = false
            connectWebSocket()
        }
    }

    fun claimQrPayload(rawPayload: String) {
        pairingPollJob?.cancel()
        scope.launch(Dispatchers.IO) {
            try {
                val parsed = JSONObject(rawPayload)
                if (parsed.optString("type") != "aaiyra_quick_connect") {
                    _qrState.value = QrPairingUiState.Error("Not a valid Aaiyra Quick Connect QR code.")
                    return@launch
                }

                val expiresAt = parsed.optLong("expiresAt", 0L)
                if (expiresAt > 0L && System.currentTimeMillis() > expiresAt) {
                    _qrState.value = QrPairingUiState.Error("This QR code expired. Generate a fresh QR code on PC.")
                    return@launch
                }

                val serverUrl = parsed.optString("serverUrl").trimEnd('/')
                val pairingSessionId = parsed.optString("pairingSessionId")
                val oneTimeToken = parsed.optString("oneTimeToken")
                val nonce = parsed.optString("nonce")
                if (serverUrl.isBlank() || pairingSessionId.isBlank() || oneTimeToken.isBlank() || nonce.isBlank()) {
                    _qrState.value = QrPairingUiState.Error("Incomplete QR pairing payload.")
                    return@launch
                }

                _qrState.value = QrPairingUiState.Claiming("QR code detected. Connecting to Aaiyra PC...")

                val netType = detectNetworkLabel()
                _networkLabel.value = netType
                val deviceName = "${Build.MANUFACTURER.replaceFirstChar { it.uppercase() }} ${Build.MODEL}"

                val claimBody = JSONObject()
                    .put("pairingSessionId", pairingSessionId)
                    .put("oneTimeToken", oneTimeToken)
                    .put("nonce", nonce)
                    .put("deviceName", deviceName)
                    .put("platform", "android")
                    .put("networkType", netType)
                    .toString()

                val claimReq = Request.Builder()
                    .url("$serverUrl/api/connect/qr/claim")
                    .post(claimBody.toRequestBody(jsonMediaType))
                    .build()

                val claimJson = httpClient.newCall(claimReq).execute().use { resp ->
                    val bodyStr = resp.body?.string() ?: "{}"
                    val json = JSONObject(bodyStr)
                    if (!resp.isSuccessful || !json.optBoolean("ok", false)) {
                        val err = json.optString("error", "QR pairing failed (HTTP ${resp.code}).")
                        _qrState.value = QrPairingUiState.Error(err)
                        return@launch
                    }
                    json
                }

                val status = claimJson.optString("status")
                if (status == "approved") {
                    val deviceId = claimJson.optString("deviceId")
                    val deviceToken = claimJson.optString("deviceToken")
                    completePairing(serverUrl, deviceId, deviceToken)
                    return@launch
                }

                val statusCheckToken = claimJson.optString("statusCheckToken")
                _qrState.value = QrPairingUiState.AwaitingApproval(
                    "QR verified. Confirm connection on your Windows PC / Aaiyra Dashboard..."
                )

                // Poll approval status securely using one-time statusCheckToken
                pairingPollJob = scope.launch(Dispatchers.IO) {
                    val statusReqBody = JSONObject()
                        .put("statusCheckToken", statusCheckToken)
                        .toString()

                    repeat(150) {
                        delay(1200)
                        try {
                            val req = Request.Builder()
                                .url("$serverUrl/api/connect/qr/status/$pairingSessionId")
                                .post(statusReqBody.toRequestBody(jsonMediaType))
                                .build()
                            httpClient.newCall(req).execute().use { resp ->
                                val json = JSONObject(resp.body?.string() ?: "{}")
                                when (json.optString("status")) {
                                    "approved" -> {
                                        val deviceId = json.optString("deviceId")
                                        val deviceToken = json.optString("deviceToken")
                                        if (deviceId.isNotBlank() && deviceToken.isNotBlank()) {
                                            completePairing(serverUrl, deviceId, deviceToken)
                                            return@launch
                                        }
                                    }
                                    "rejected" -> {
                                        _qrState.value = QrPairingUiState.Error("Pairing request was declined on PC.")
                                        return@launch
                                    }
                                    "expired", "not_found", "unauthorized" -> {
                                        _qrState.value = QrPairingUiState.Error("Pairing session expired. Please scan a new QR code.")
                                        return@launch
                                    }
                                }
                            }
                        } catch (_: Exception) {
                            // Keep polling transiently until timeout
                        }
                    }
                    _qrState.value = QrPairingUiState.Error("Approval timed out. Please generate a fresh QR code.")
                }
            } catch (e: Exception) {
                _qrState.value = QrPairingUiState.Error(e.message ?: "Unable to read QR code.")
            }
        }
    }

    private fun completePairing(serverUrl: String, deviceId: String, deviceToken: String) {
        settingsRepo.update {
            it.copy(
                serverUrl = serverUrl,
                deviceId = deviceId,
                deviceToken = deviceToken
            )
        }
        manualDisconnect = false
        connectWebSocket()
        _qrState.value = QrPairingUiState.Connected("Aaiyra is now connected to your Windows PC.")
        onStatusBanner("Aaiyra is now connected to your Windows PC.")
    }

    fun connectWebSocket() {
        val current = settingsRepo.settings.value
        if (current.deviceId.isBlank() || current.deviceToken.isBlank() || current.serverUrl.isBlank()) {
            _connectionState.value = BridgeConnectionState.DISCONNECTED
            return
        }

        reconnectJob?.cancel()
        heartbeatJob?.cancel()
        webSocket?.close(1000, "Reconnecting")
        webSocket = null

        val cleanHttp = current.serverUrl.trimEnd('/')
        val wsBase = cleanHttp
            .replaceFirst("https://", "wss://")
            .replaceFirst("http://", "ws://")
        val wsUrl = "$wsBase/ws/connect?role=android&deviceId=${current.deviceId}&token=${current.deviceToken}"

        if (reconnectAttempt > 0) {
            _connectionState.value = BridgeConnectionState.RECONNECTING
        }

        val req = Request.Builder().url(wsUrl).build()
        webSocket = wsClient.newWebSocket(req, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                reconnectAttempt = 0
                _connectionState.value = BridgeConnectionState.CONNECTED
                _networkLabel.value = detectNetworkLabel()
                sendTelemetry()
                startHeartbeat()
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                handleServerMessage(text)
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                heartbeatJob?.cancel()
                if (!manualDisconnect) {
                    scheduleReconnect()
                } else {
                    _connectionState.value = BridgeConnectionState.DISCONNECTED
                }
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                heartbeatJob?.cancel()
                if (code == 4001) {
                    // Token revoked / invalid
                    manualDisconnect = true
                    _connectionState.value = BridgeConnectionState.DISCONNECTED
                    onStatusBanner("Device pairing was revoked. Scan a new QR code to reconnect.")
                    return
                }
                if (!manualDisconnect) {
                    scheduleReconnect()
                } else {
                    _connectionState.value = BridgeConnectionState.DISCONNECTED
                }
            }
        })
    }

    private fun scheduleReconnect() {
        val current = settingsRepo.settings.value
        if (manualDisconnect || current.deviceId.isBlank() || current.deviceToken.isBlank()) {
            _connectionState.value = BridgeConnectionState.DISCONNECTED
            return
        }
        reconnectAttempt += 1
        _connectionState.value = if (reconnectAttempt <= 6) {
            BridgeConnectionState.RECONNECTING
        } else {
            BridgeConnectionState.DISCONNECTED
        }
        reconnectJob?.cancel()
        reconnectJob = scope.launch(Dispatchers.IO) {
            val backoffMs = min(15_000L, 1000L shl min(reconnectAttempt - 1, 4))
            delay(backoffMs)
            if (!manualDisconnect) {
                connectWebSocket()
            }
        }
    }

    private fun startHeartbeat() {
        heartbeatJob?.cancel()
        heartbeatJob = scope.launch(Dispatchers.IO) {
            while (isActive && _connectionState.value == BridgeConnectionState.CONNECTED) {
                delay(15_000)
                sendTelemetry()
            }
        }
    }

    fun sendTelemetry() {
        scope.launch(Dispatchers.IO) {
            val battery = getBatteryInfo()
            val net = detectNetworkLabel()
            _networkLabel.value = net
            val nowTime = SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date())
            _lastSyncTime.value = nowTime

            val payload = JSONObject()
                .put("type", "telemetry")
                .put("batteryPercent", battery.first)
                .put("isCharging", battery.second)
                .put("networkType", net)
                .put("localTime", nowTime)

            if (locationManager.hasLocationPermission()) {
                val loc = locationManager.getCurrentLocation()
                if (loc.latitude != null && loc.longitude != null) {
                    payload.put(
                        "location",
                        JSONObject()
                            .put("latitude", loc.latitude)
                            .put("longitude", loc.longitude)
                            .put("address", loc.address ?: "")
                            .put("updatedAt", nowTime)
                    )
                }
            }
            webSocket?.send(payload.toString())
        }
    }

    fun sendPcCommand(action: String, target: String = "", text: String = "") {
        val payload = JSONObject()
            .put("type", "command:relay")
            .put("targetPlatform", "windows")
            .put("action", action)
            .put(
                "payload",
                JSONObject()
                    .put("target", target)
                    .put("text", text)
            )
        val sent = webSocket?.send(payload.toString()) ?: false
        onStatusBanner(
            if (sent) "Sent '$action' to your Windows PC."
            else "Phone is not connected to the bridge yet."
        )
    }

    private fun handleServerMessage(raw: String) {
        try {
            val msg = JSONObject(raw)
            when (msg.optString("type")) {
                "conversation:sync" -> {
                    val arr = msg.optJSONArray("conversations") ?: return
                    conversationManager.clear()
                    for (i in 0 until arr.length()) {
                        val item = arr.getJSONObject(i)
                        conversationManager.addTurn(
                            item.optString("speaker", "Aaiyra"),
                            item.optString("text", "")
                        )
                    }
                    _lastSyncTime.value = SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date())
                }
                "conversation:append" -> {
                    val item = msg.optJSONObject("entry") ?: return
                    conversationManager.addTurn(
                        item.optString("speaker", "Aaiyra"),
                        item.optString("text", "")
                    )
                    _lastSyncTime.value = SimpleDateFormat("hh:mm a", Locale.getDefault()).format(Date())
                }
                "security:disconnect", "security:emergency_disconnect" -> {
                    disconnectManually()
                    onStatusBanner("Disconnected by Prince from dashboard.")
                }
                "command:execute" -> {
                    val action = msg.optString("action")
                    val payload = msg.optJSONObject("payload") ?: JSONObject()
                    executeRemoteCommand(action, payload)
                }
            }
        } catch (_: Exception) {
            // Ignore malformed socket frames
        }
    }

    private fun executeRemoteCommand(action: String, payload: JSONObject) {
        val target = payload.optString("target", "")
        val message = payload.optString("message", "")
        val subject = payload.optString("subject", "")

        when (action) {
            "find_phone" -> {
                try {
                    val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
                    RingtoneManager.getRingtone(context, uri)?.play()
                } catch (_: Exception) {
                }
                sendCommandResult(action, true, "Phone alerted with notification chime.")
            }
            "request_location" -> {
                sendTelemetry()
                sendCommandResult(action, true, "Synced latest Android GPS telemetry.")
            }
            "open_app" -> {
                val outcome = toolEngine.openApp(target)
                when (outcome) {
                    is ToolOutcome.Success -> sendCommandResult(action, true, outcome.message)
                    is ToolOutcome.Failure -> sendCommandResult(action, false, outcome.reason)
                    is ToolOutcome.NeedsConfirmation -> onSensitiveConfirmation(outcome)
                }
            }
            "call_contact" -> {
                val outcome = toolEngine.callContact(target)
                handleToolOutcome(action, outcome)
            }
            "send_whatsapp" -> {
                val outcome = toolEngine.sendWhatsAppMessage(target, message)
                handleToolOutcome(action, outcome)
            }
            "compose_email" -> {
                val outcome = toolEngine.composeEmail(target, subject, message)
                handleToolOutcome(action, outcome)
            }
            "request_camera" -> {
                val outcome = ToolOutcome.NeedsConfirmation(
                    title = "Open Camera?",
                    detail = "Aaiyra received a request from your dashboard/PC to open Android Camera.",
                    onConfirm = {
                        toolEngine.openCamera()
                        sendCommandResult(action, true, "Camera opened on Android.")
                    }
                )
                onSensitiveConfirmation(outcome)
            }
            else -> {
                sendCommandResult(action, true, "Processed $action on Android.")
            }
        }
    }

    private fun handleToolOutcome(action: String, outcome: ToolOutcome) {
        when (outcome) {
            is ToolOutcome.Success -> sendCommandResult(action, true, outcome.message)
            is ToolOutcome.Failure -> sendCommandResult(action, false, outcome.reason)
            is ToolOutcome.NeedsConfirmation -> {
                onSensitiveConfirmation(outcome)
                sendCommandResult(action, true, "Confirmation dialog shown on Prince's phone.")
            }
        }
    }

    private fun sendCommandResult(action: String, ok: Boolean, message: String) {
        webSocket?.send(
            JSONObject()
                .put("type", "command:result")
                .put("action", action)
                .put("ok", ok)
                .put("message", message)
                .toString()
        )
    }

    private fun getBatteryInfo(): Pair<Int, Boolean> {
        val bm = context.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val pct = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        val statusIntent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val status = statusIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val charging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
            status == BatteryManager.BATTERY_STATUS_FULL
        return (if (pct in 0..100) pct else toolEngine.getBatteryPercentage()) to charging
    }

    fun disconnectManually() {
        manualDisconnect = true
        reconnectJob?.cancel()
        heartbeatJob?.cancel()
        webSocket?.close(1000, "Manual disconnect")
        webSocket = null
        _connectionState.value = BridgeConnectionState.DISCONNECTED
    }

    fun unpairAndClear() {
        disconnectManually()
        settingsRepo.update { it.copy(deviceId = "", deviceToken = "") }
        _qrState.value = QrPairingUiState.Idle
        onStatusBanner("Phone unpaired from Aaiyra Connect.")
    }

    fun release() {
        pairingPollJob?.cancel()
        disconnectManually()
    }
}
