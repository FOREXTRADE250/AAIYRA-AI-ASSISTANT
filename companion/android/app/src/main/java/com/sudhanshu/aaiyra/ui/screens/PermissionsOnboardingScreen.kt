package com.sudhanshu.aaiyra.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sudhanshu.aaiyra.system.PermissionItem
import com.sudhanshu.aaiyra.ui.theme.AaiyraBg
import com.sudhanshu.aaiyra.ui.theme.AaiyraBorder
import com.sudhanshu.aaiyra.ui.theme.AaiyraCyan
import com.sudhanshu.aaiyra.ui.theme.AaiyraMuted
import com.sudhanshu.aaiyra.ui.theme.AaiyraSurface
import com.sudhanshu.aaiyra.ui.theme.AaiyraText

@Composable
fun PermissionsOnboardingScreen(
    permissions: List<PermissionItem>,
    requiredPermissionsArray: Array<String>,
    onPermissionsUpdated: () -> Unit,
    onOpenSettings: () -> Unit,
    onContinue: () -> Unit
) {
    val launcher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) {
        onPermissionsUpdated()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(AaiyraBg)
            .padding(24.dp)
    ) {
        Text(
            text = "Aaiyra AI Assistant",
            color = AaiyraCyan,
            fontSize = 14.sp,
            fontWeight = FontWeight.Medium
        )
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            text = "Permissions & Privacy Setup",
            color = AaiyraText,
            fontSize = 26.sp,
            fontWeight = FontWeight.Bold
        )
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = "Aaiyra never listens silently or runs actions without your approval. Review why each Android permission is requested.",
            color = AaiyraMuted,
            fontSize = 14.sp
        )
        Spacer(modifier = Modifier.height(20.dp))

        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            items(permissions) { item ->
                Surface(
                    color = AaiyraSurface,
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, AaiyraBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = item.title,
                                color = AaiyraText,
                                fontSize = 15.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = item.rationale,
                                color = AaiyraMuted,
                                fontSize = 13.sp
                            )
                        }
                        Text(
                            text = if (item.granted) "Granted" else "Needed",
                            color = if (item.granted) AaiyraCyan else AaiyraMuted,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(start = 12.dp)
                        )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))
        Button(
            onClick = { launcher.launch(requiredPermissionsArray) },
            colors = ButtonDefaults.buttonColors(containerColor = AaiyraCyan, contentColor = AaiyraBg),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(50.dp)
        ) {
            Text("Grant Permissions", fontWeight = FontWeight.SemiBold)
        }
        Spacer(modifier = Modifier.height(10.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            OutlinedButton(
                onClick = onOpenSettings,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(46.dp)
            ) {
                Text("Android Settings", color = AaiyraText)
            }
            OutlinedButton(
                onClick = onContinue,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .weight(1f)
                    .height(46.dp)
            ) {
                Text("Continue", color = AaiyraCyan)
            }
        }
    }
}
