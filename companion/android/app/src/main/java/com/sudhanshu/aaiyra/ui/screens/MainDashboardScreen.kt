package com.sudhanshu.aaiyra.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Computer
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.ShowChart
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sudhanshu.aaiyra.ai.AssistantOrbState
import com.sudhanshu.aaiyra.ai.BridgeConnectionState
import com.sudhanshu.aaiyra.data.MarketQuote
import com.sudhanshu.aaiyra.system.AaiyraLocationResult
import com.sudhanshu.aaiyra.tools.ToolOutcome
import com.sudhanshu.aaiyra.ui.components.OrbCanvas
import com.sudhanshu.aaiyra.ui.theme.AaiyraBg
import com.sudhanshu.aaiyra.ui.theme.AaiyraBorder
import com.sudhanshu.aaiyra.ui.theme.AaiyraCyan
import com.sudhanshu.aaiyra.ui.theme.AaiyraMuted
import com.sudhanshu.aaiyra.ui.theme.AaiyraSurface
import com.sudhanshu.aaiyra.ui.theme.AaiyraText

@Composable
fun MainDashboardScreen(
    orbState: AssistantOrbState,
    micLevel: Float,
    statusText: String,
    errorBanner: String?,
    bridgeNotice: String?,
    bridgeState: BridgeConnectionState,
    networkLabel: String,
    lastSyncTime: String?,
    isPaired: Boolean,
    location: AaiyraLocationResult?,
    btcQuote: MarketQuote?,
    pendingConfirmation: ToolOutcome.NeedsConfirmation?,
    onToggleVoice: () -> Unit,
    onOpenQrScanner: () -> Unit,
    onReconnectBridge: () -> Unit,
    onDisconnectBridge: () -> Unit,
    onSendPcCommand: (String, String) -> Unit,
    onRefreshLocation: () -> Unit,
    onRefreshMarkets: () -> Unit,
    onOpenSettings: () -> Unit,
    onDismissConfirmation: () -> Unit
) {
    val statusDotColor = when (bridgeState) {
        BridgeConnectionState.CONNECTED -> Color(0xFF4ADE80) // Green
        BridgeConnectionState.RECONNECTING -> Color(0xFFFACC15) // Yellow
        BridgeConnectionState.DISCONNECTED -> Color(0xFF94A3B8) // Grey
    }
    val statusLabel = when (bridgeState) {
        BridgeConnectionState.CONNECTED -> "Connected"
        BridgeConnectionState.RECONNECTING -> "Reconnecting"
        BridgeConnectionState.DISCONNECTED -> "Disconnected"
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(AaiyraBg)
            .padding(20.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "AAIYRA",
                        color = AaiyraText,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 2.sp
                    )
                    Text(
                        text = "Personal AI for Prince · Made by sudhanshu",
                        color = AaiyraMuted,
                        fontSize = 11.sp
                    )
                }
                IconButton(onClick = onOpenSettings) {
                    Icon(
                        imageVector = Icons.Default.Settings,
                        contentDescription = "Settings",
                        tint = AaiyraText
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Aaiyra Quick Connect Card
            Surface(
                color = AaiyraSurface,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, AaiyraBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier
                                    .size(9.dp)
                                    .background(statusDotColor, CircleShape)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "PC Bridge: $statusLabel",
                                color = AaiyraText,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        Text(
                            text = if (lastSyncTime != null) "$networkLabel · $lastSyncTime" else networkLabel,
                            color = AaiyraMuted,
                            fontSize = 11.sp
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = onOpenQrScanner,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = AaiyraCyan,
                                contentColor = AaiyraBg
                            ),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(
                                imageVector = Icons.Default.QrCodeScanner,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = if (isPaired) "Pair Another PC" else "Scan QR Code",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }

                        if (isPaired) {
                            OutlinedButton(
                                onClick = {
                                    if (bridgeState == BridgeConnectionState.CONNECTED) {
                                        onDisconnectBridge()
                                    } else {
                                        onReconnectBridge()
                                    }
                                },
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Text(
                                    text = if (bridgeState == BridgeConnectionState.CONNECTED) "Disconnect" else "Reconnect",
                                    color = AaiyraCyan,
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }

                    if (bridgeState == BridgeConnectionState.CONNECTED) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = { onSendPcCommand("open_app", "chrome") },
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Default.Computer, contentDescription = null, tint = AaiyraCyan, modifier = Modifier.size(14.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("PC Chrome", color = AaiyraText, fontSize = 11.sp)
                            }
                            OutlinedButton(
                                onClick = { onSendPcCommand("screen_ocr", "") },
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Read PC Screen", color = AaiyraText, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }

            if (errorBanner != null || bridgeNotice != null) {
                Spacer(modifier = Modifier.height(10.dp))
                Surface(
                    color = AaiyraSurface,
                    shape = RoundedCornerShape(10.dp),
                    border = BorderStroke(1.dp, AaiyraBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = errorBanner ?: bridgeNotice ?: "",
                        color = AaiyraCyan,
                        fontSize = 12.sp,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.height(18.dp))

            OrbCanvas(
                orbState = orbState,
                micLevel = micLevel,
                modifier = Modifier.size(230.dp)
            )

            Spacer(modifier = Modifier.height(14.dp))
            Text(
                text = statusText,
                color = AaiyraText,
                fontSize = 16.sp,
                fontWeight = FontWeight.Medium
            )

            Spacer(modifier = Modifier.height(18.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Surface(
                    color = AaiyraSurface,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, AaiyraBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.LocationOn, contentDescription = null, tint = AaiyraCyan, modifier = Modifier.size(16.dp))
                            Text(" Location", color = AaiyraMuted, fontSize = 12.sp)
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = location?.address ?: location?.error ?: "Tap to check GPS",
                            color = AaiyraText,
                            fontSize = 12.sp,
                            maxLines = 2
                        )
                        TextButton(onClick = onRefreshLocation) {
                            Text("Refresh", color = AaiyraCyan, fontSize = 12.sp)
                        }
                    }
                }

                Surface(
                    color = AaiyraSurface,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, AaiyraBorder),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.ShowChart, contentDescription = null, tint = AaiyraCyan, modifier = Modifier.size(16.dp))
                            Text(" BTC / USD", color = AaiyraMuted, fontSize = 12.sp)
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = btcQuote?.let { "$${"%.2f".format(it.priceUsd)} (${it.change24h}%)" }
                                ?: "Tap to sync live feed",
                            color = AaiyraText,
                            fontSize = 12.sp,
                            maxLines = 2
                        )
                        TextButton(onClick = onRefreshMarkets) {
                            Text("Sync", color = AaiyraCyan, fontSize = 12.sp)
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(18.dp))

            Button(
                onClick = onToggleVoice,
                shape = CircleShape,
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (orbState == AssistantOrbState.IDLE) AaiyraCyan else AaiyraSurface,
                    contentColor = if (orbState == AssistantOrbState.IDLE) AaiyraBg else AaiyraText
                ),
                modifier = Modifier.size(70.dp)
            ) {
                Icon(
                    imageVector = if (orbState == AssistantOrbState.IDLE) Icons.Default.Mic else Icons.Default.Stop,
                    contentDescription = "Toggle Voice Assistant",
                    modifier = Modifier.size(28.dp)
                )
            }
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = if (orbState == AssistantOrbState.IDLE) "Tap to talk to Aaiyra" else "Tap to stop",
                color = AaiyraMuted,
                fontSize = 12.sp
            )
        }

        if (pendingConfirmation != null) {
            AlertDialog(
                onDismissRequest = onDismissConfirmation,
                title = { Text(pendingConfirmation.title) },
                text = { Text(pendingConfirmation.detail) },
                confirmButton = {
                    Button(onClick = {
                        pendingConfirmation.onConfirm()
                        onDismissConfirmation()
                    }) {
                        Text("Confirm")
                    }
                },
                dismissButton = {
                    OutlinedButton(onClick = onDismissConfirmation) {
                        Text("Cancel")
                    }
                }
            )
        }
    }
}
