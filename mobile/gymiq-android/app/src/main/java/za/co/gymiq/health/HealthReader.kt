package za.co.gymiq.health

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.CancellationException
import java.time.Instant
import java.time.ZoneId

const val PROVIDER = "com.google.android.apps.healthdata"

val Metric.permission: String
    get() = when (this) {
        Metric.STEPS -> HealthPermission.getReadPermission(StepsRecord::class)
        Metric.SLEEP -> HealthPermission.getReadPermission(SleepSessionRecord::class)
        Metric.REST -> HealthPermission.getReadPermission(RestingHeartRateRecord::class)
    }

suspend fun HealthConnectClient.grantedMetrics(): List<Metric> {
    val permissions = permissionController.getGrantedPermissions()
    return Metric.entries.filter { it.permission in permissions }
}

// Aggregate without restricting origin, so the platform can apply source priorities.
// Query each boundary explicitly so the sleep window can cross midnight.
suspend fun HealthConnectClient.readWeek(metric: Metric, now: Instant, zone: ZoneId): List<Reading> {
    val field = when (metric) {
        Metric.STEPS -> StepsRecord.COUNT_TOTAL
        Metric.SLEEP -> SleepSessionRecord.SLEEP_DURATION_TOTAL
        Metric.REST -> RestingHeartRateRecord.BPM_AVG
    }
    return windows(metric, now, zone).map { w ->
        if (w.start >= w.end) return@map Reading(w.day, null)
        try {
            val result = aggregate(AggregateRequest(
                metrics = setOf(field),
                timeRangeFilter = TimeRangeFilter.between(w.start, w.end)
            ))
            val amount = when (metric) {
                Metric.STEPS -> result[StepsRecord.COUNT_TOTAL]
                Metric.SLEEP -> result[SleepSessionRecord.SLEEP_DURATION_TOTAL]?.toMinutes()
                Metric.REST -> result[RestingHeartRateRecord.BPM_AVG]
            }
            Reading(w.day, amount)
        } catch (e: CancellationException) {
            throw e
        } catch (e: SecurityException) {
            throw e
        } catch (_: Exception) {
            Reading(w.day, null, failed = true)
        }
    }
}
