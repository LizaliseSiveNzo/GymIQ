package za.co.gymiq.health

import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import org.json.JSONArray
import java.time.Instant
import java.time.ZoneId
import za.co.gymiq.pilot.HealthModule

class PhoneModule : HealthModule {
    override fun run(activity: ComponentActivity, action: String, metrics: List<Int>,
                     reply: (String, String?) -> Unit) {
        val status = HealthConnectClient.getSdkStatus(activity)
        if (status != HealthConnectClient.SDK_AVAILABLE) {
            reply(if (status == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) "update" else "unavailable", null)
            return
        }
        val client = HealthConnectClient.getOrCreate(activity)
        val requested = metrics.map { Metric.entries[it] }.toSet()
        fun read(ask: Boolean) {
            activity.lifecycleScope.launch {
                try {
                    if (action == "disconnect") {
                        client.permissionController.revokeAllPermissions()
                        reply("removed", null)
                        return@launch
                    }
                    val granted = client.grantedMetrics().toSet()
                    if (ask && !granted.containsAll(requested)) {
                        lateinit var permissions: ActivityResultLauncher<Set<String>>
                        permissions = activity.activityResultRegistry.register(
                            "gymiq-health", PermissionController.createRequestPermissionResultContract()
                        ) {
                            permissions.unregister()
                            read(false)
                        }
                        permissions.launch(requested.map { it.permission }.toSet())
                        return@launch
                    }
                    // A partial grant must not silently expand the selection or erase a prior category.
                    if (!granted.containsAll(requested)) {
                        reply("denied", null)
                        return@launch
                    }
                    val now = Instant.now()
                    val zone = ZoneId.systemDefault()
                    val result = JSONArray().put(1).put(now.toEpochMilli()).put(now.atZone(zone).toLocalDate().toString())
                    var found = false
                    for (metric in Metric.entries) {
                        if (metric !in requested) {
                            result.put(org.json.JSONObject.NULL)
                            continue
                        }
                        val week = client.readWeek(metric, now, zone)
                        if (week.any { it.failed }) {
                            reply("retry", null)
                            return@launch
                        }
                        found = found || week.any { it.value != null }
                        result.put(JSONArray(week.map { it.value ?: org.json.JSONObject.NULL }))
                    }
                    if (found) reply("ok", result.toString()) else reply("empty", null)
                } catch (_: SecurityException) {
                    reply("denied", null)
                } catch (_: Exception) {
                    reply("retry", null)
                }
            }
        }
        read(action == "connect")
    }
}
