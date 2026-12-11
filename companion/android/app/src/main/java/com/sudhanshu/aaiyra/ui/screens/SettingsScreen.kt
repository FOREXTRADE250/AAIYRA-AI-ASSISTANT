package com.sudhanshu.aaiyra.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sudhanshu.aaiyra.data.AaiyraUserSettings
import com.sudhanshu.aaiyra.ui.theme.AaiyraBg
import com.sudhanshu.aaiyra.ui.theme.AaiyraBorder
import com.sudhanshu.aaiyra.ui.theme.AaiyraCyan
import com.sudhanshu.aaiyra.ui.theme.AaiyraMuted
import com.sudhanshu.aaiyra.ui.theme.AaiyraSurface
import com.sudhanshu.aaiyra.ui.theme.AaiyraText

@Composable
fun SettingsScreen(
    settings: AaiyraUserSettings,
    backgroundActive: Boolean,
    onUpdateServerUrl: (String) -> Unit,
    onToggleBackground: (Boolean) -> Unit,
    onToggleWakeWord: (Boolean) -> Unit,
    onToggleConfirmSensitive: (Boolean) -> Unit,
    onCycleLanguage: () -> Unit,
    onOpenPermissions: () -> Unit,
    onBack: () -> Unit
) {
    var serverDraft by remember(settings.serverUrl) { mutableStateOf(settings.serverUrl) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(AaiyraBg)
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Aaiyra Settings",
                color = AaiyraText,
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold
            )
            TextButton(onClick = onBack) {
                Text("Done", color = AaiyraCyan)
            }
        }

        Surface(
            color = AaiyraSurface,
            shape = RoundedCornerShape(14.dp),
            border = BorderStroke(1.dp, AaiyraBorder)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Secure Backend Bridge", color = AaiyraText, fontWeight = FontWeight.SemiBold)
                OutlinedTextField(
                    value = serverDraft,
                    onValueChange = { serverDraft = it },
                    label = { Text("Aaiyra Server URL") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedButton(
                    onClick = { onUpdateServerUrl(serverDraft.trim()) },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Save Backend Endpoint", color = AaiyraCyan)
                }
            }
        }

        Surface(
            color = AaiyraSurface,
            shape = RoundedCornerShape(14.dp),
            border = BorderStroke(1.dp, AaiyraBorder)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                SettingToggleRow(
                    title = "Background Wake-Word Service",
                    subtitle = if (backgroundActive) "Foreground mic active (notification visible)" else "Paused",
                    checked = settings.backgroundListeningEnabled,
                    onCheckedChange = onToggleBackground
                )
                SettingToggleRow(
                    title = "Wake Word (\"Aaiyra\")",
                    subtitle = "Listen for \"Aaiyra\" when foreground service is running",
                    checked = settings.wakeWordEnabled,
                    onCheckedChange = onToggleWakeWord
                )
                SettingToggleRow(
                    title = "Confirm Calls & Messages",
                    subtitle = "Require explicit tap confirmation before placing calls or sending WhatsApp/email",
                    checked = settings.confirmSensitiveActions,
                    onCheckedChange = onToggleConfirmSensitive
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("Assistant Language", color = AaiyraText, fontWeight = FontWeight.Medium)
                        Text("Current: ${settings.language}", color = AaiyraMuted, fontSize = 12.sp)
                    }
                    OutlinedButton(onClick = onCycleLanguage) {
                        Text("Switch", color = AaiyraCyan)
                    }
                }
            }
        }

        OutlinedButton(
            onClick = onOpenPermissions,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Manage Android Permissions", color = AaiyraText)
        }

        Spacer(modifier = Modifier.height(8.dp))
        Surface(
            color = AaiyraSurface,
            shape = RoundedCornerShape(14.dp),
            border = BorderStroke(1.dp, AaiyraBorder)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("About Aaiyra AI", color = AaiyraText, fontWeight = FontWeight.SemiBold)
                Spacer(modifier = Modifier.height(4.dp))
                Text("Personal AI Assistant for Prince", color = AaiyraCyan, fontSize = 13.sp)
                Text("Made by sudhanshu", color = AaiyraMuted, fontSize = 13.sp)
            }
        }
    }
}

@Composable
private fun SettingToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
            Text(title, color = AaiyraText, fontWeight = FontWeight.Medium, fontSize = 15.sp)
            Text(subtitle, color = AaiyraMuted, fontSize = 12.sp)
        }
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
