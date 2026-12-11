package com.sudhanshu.aaiyra.viewmodel

import android.Manifest
import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.sudhanshu.aaiyra.ai.AssistantOrbState
import com.sudhanshu.aaiyra.ai.BridgeConnectionState
import com.sudhanshu.aaiyra.ai.LiveSessionManager
import com.sudhanshu.aaiyra.ai.PhoneConnectClient
import com.sudhanshu.aaiyra.ai.QrPairingUiState
import com.sudhanshu.aaiyra.audio.BackgroundAudioService
import com.sudhanshu.aaiyra.data.AaiyraUserSettings
import com.sudhanshu.aaiyra.data.ConversationManager
import com.sudhanshu.aaiyra.data.MarketDataManager
import com.sudhanshu.aaiyra.data.MarketQuote
import com.sudhanshu.aaiyra.data.SettingsRepository
import com.sudhanshu.aaiyra.system.AaiyraLocationResult
import com.sudhanshu.aaiyra.system.LocationManager
import com.sudhanshu.aaiyra.system.PermissionItem
import com.sudhanshu.aaiyra.system.PermissionManager
import com.sudhanshu.aaiyra.tools.ToolExecutionEngine
import com.sudhanshu.aaiyra.tools.ToolOutcome
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class MainViewModel(application: Application) : AndroidViewModel(application) {
    val permissionManager = PermissionManager(application)
    val settingsRepo = SettingsRepository(application)
    val locationManager = LocationManager(application, permissionManager)
    val conversationManager = ConversationManager()
    val toolEngine = ToolExecutionEngine(application, permissionManager)
    val liveSession = LiveSessionManager(application, viewModelScope, conversationManager)
    val marketManager = MarketDataManager { settingsRepo.settings.value.serverUrl }

    private val _pendingConfirmation = MutableStateFlow<ToolOutcome.NeedsConfirmation?>(null)
    val pendingConfirmation: StateFlow<ToolOutcome.NeedsConfirmation?> = _pendingConfirmation.asStateFlow()

    private val _bridgeNotice = MutableStateFlow<String?>(null)
    val bridgeNotice: StateFlow<String?> = _bridgeNotice.asStateFlow()

    val phoneConnectClient = PhoneConnectClient(
        context = application,
        scope = viewModelScope,
        settingsRepo = settingsRepo,
        conversationManager = conversationManager,
        toolEngine = toolEngine,
        locationManager = locationManager,
        onSensitiveConfirmation = { outcome -> _pendingConfirmation.value = outcome },
        onStatusBanner = { msg -> _bridgeNotice.value = msg }
    )

    val settings: StateFlow<AaiyraUserSettings> = settingsRepo.settings
    val orbState: StateFlow<AssistantOrbState> = liveSession.orbState
    val micLevel: StateFlow<Float> = liveSession.micLevel
    val statusText: StateFlow<String> = liveSession.statusText
    val errorBanner: StateFlow<String?> = liveSession.errorBanner
    val backgroundActive: StateFlow<Boolean> = BackgroundAudioService.isRunning

    val bridgeState: StateFlow<BridgeConnectionState> = phoneConnectClient.connectionState
    val networkLabel: StateFlow<String> = phoneConnectClient.networkLabel
    val qrPairingState: StateFlow<QrPairingUiState> = phoneConnectClient.qrState
    val lastSyncTime: StateFlow<String?> = phoneConnectClient.lastSyncTime

    private val _permissions = MutableStateFlow(permissionManager.getPermissionChecklist())
    val permissions: StateFlow<List<PermissionItem>> = _permissions.asStateFlow()

    private val _showOnboarding = MutableStateFlow(!permissionManager.hasPermission(Manifest.permission.RECORD_AUDIO))
    val showOnboarding: StateFlow<Boolean> = _showOnboarding.asStateFlow()

    private val _location = MutableStateFlow<AaiyraLocationResult?>(null)
    val location: StateFlow<AaiyraLocationResult?> = _location.asStateFlow()

    private val _markets = MutableStateFlow<List<MarketQuote>>(emptyList())
    val markets: StateFlow<List<MarketQuote>> = _markets.asStateFlow()

    init {
        // Automatic session restoration for Always-Available Aaiyra
        phoneConnectClient.autoConnectIfPaired()
    }

    fun refreshPermissions() {
        _permissions.value = permissionManager.getPermissionChecklist()
    }

    fun dismissOnboarding() {
        _showOnboarding.value = false
    }

    fun toggleVoiceSession(greeting: String? = null) {
        if (!permissionManager.hasPermission(Manifest.permission.RECORD_AUDIO)) {
            _showOnboarding.value = true
            return
        }
        if (orbState.value == AssistantOrbState.IDLE) {
            liveSession.startSession(settings.value.serverUrl, greeting)
        } else {
            liveSession.stopSession()
        }
    }

    fun startVoiceIfIdle(greeting: String? = null) {
        if (!permissionManager.hasPermission(Manifest.permission.RECORD_AUDIO)) {
            _showOnboarding.value = true
            return
        }
        if (orbState.value == AssistantOrbState.IDLE) {
            liveSession.startSession(settings.value.serverUrl, greeting)
        }
    }

    fun toggleBackgroundService(enable: Boolean) {
        if (enable && !permissionManager.hasPermission(Manifest.permission.RECORD_AUDIO)) {
            _showOnboarding.value = true
            return
        }
        settingsRepo.update { it.copy(backgroundListeningEnabled = enable) }
        if (enable) {
            BackgroundAudioService.start(getApplication())
        } else {
            BackgroundAudioService.stop(getApplication())
        }
    }

    fun handleScannedQr(rawPayload: String) {
        phoneConnectClient.claimQrPayload(rawPayload)
    }

    fun resetQrScanner() {
        phoneConnectClient.resetQrState()
    }

    fun reconnectBridge() {
        phoneConnectClient.connectWebSocket()
    }

    fun disconnectBridge() {
        phoneConnectClient.disconnectManually()
    }

    fun unpairDevice() {
        phoneConnectClient.unpairAndClear()
    }

    fun sendPhoneToPcCommand(action: String, target: String = "", text: String = "") {
        phoneConnectClient.sendPcCommand(action, target, text)
    }

    fun clearBridgeNotice() {
        _bridgeNotice.value = null
    }

    fun refreshLocation() {
        viewModelScope.launch {
            _location.value = locationManager.getCurrentLocation()
            phoneConnectClient.sendTelemetry()
        }
    }

    fun refreshMarkets() {
        viewModelScope.launch {
            marketManager.fetchLiveMarkets().onSuccess { _markets.value = it }
        }
    }

    fun dismissConfirmation() {
        _pendingConfirmation.value = null
    }

    override fun onCleared() {
        phoneConnectClient.release()
        liveSession.release()
        super.onCleared()
    }
}
