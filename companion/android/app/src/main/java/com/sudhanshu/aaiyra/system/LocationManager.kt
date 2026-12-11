package com.sudhanshu.aaiyra.system

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.location.Geocoder
import android.location.LocationManager as AndroidLocationManager
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.coroutines.resume

data class AaiyraLocationResult(
    val available: Boolean,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val accuracyMeters: Float? = null,
    val address: String? = null,
    val updatedAt: String = "",
    val error: String? = null
)

class LocationManager(
    private val context: Context,
    private val permissionManager: PermissionManager
) {
    private val fusedClient = LocationServices.getFusedLocationProviderClient(context)

    fun isGpsEnabled(): Boolean {
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as AndroidLocationManager
        return lm.isProviderEnabled(AndroidLocationManager.GPS_PROVIDER) ||
            lm.isProviderEnabled(AndroidLocationManager.NETWORK_PROVIDER)
    }

    @SuppressLint("MissingPermission")
    suspend fun getCurrentLocation(): AaiyraLocationResult = withContext(Dispatchers.IO) {
        val hasFine = permissionManager.hasPermission(Manifest.permission.ACCESS_FINE_LOCATION)
        val hasCoarse = permissionManager.hasPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
        if (!hasFine && !hasCoarse) {
            return@withContext AaiyraLocationResult(
                available = false,
                error = "Location permission is not granted."
            )
        }
        if (!isGpsEnabled()) {
            return@withContext AaiyraLocationResult(
                available = false,
                error = "Device GPS / Location Services are turned off."
            )
        }

        val loc = suspendCancellableCoroutine { cont ->
            val cts = CancellationTokenSource()
            fusedClient.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, cts.token)
                .addOnSuccessListener { location -> cont.resume(location) }
                .addOnFailureListener { cont.resume(null) }
            cont.invokeOnCancellation { cts.cancel() }
        } ?: return@withContext AaiyraLocationResult(
            available = false,
            error = "Unable to acquire GPS fix right now."
        )

        var readableAddress: String? = null
        try {
            val geocoder = Geocoder(context, Locale.getDefault())
            @Suppress("DEPRECATION")
            val addresses = geocoder.getFromLocation(loc.latitude, loc.longitude, 1)
            val first = addresses?.firstOrNull()
            if (first != null) {
                readableAddress = listOfNotNull(
                    first.subLocality,
                    first.locality,
                    first.adminArea,
                    first.countryName
                ).joinToString(", ")
            }
        } catch (_: Exception) {
            readableAddress = null
        }

        val timestamp = SimpleDateFormat("hh:mm:ss a, dd MMM yyyy", Locale.getDefault()).format(Date())
        AaiyraLocationResult(
            available = true,
            latitude = loc.latitude,
            longitude = loc.longitude,
            accuracyMeters = loc.accuracy,
            address = readableAddress,
            updatedAt = timestamp
        )
    }
}
