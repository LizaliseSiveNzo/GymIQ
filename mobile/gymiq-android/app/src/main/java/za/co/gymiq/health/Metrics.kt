package za.co.gymiq.health

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale

enum class Metric(val title: String, val label: String, val description: String) {
    STEPS("Steps", "Steps", "Daily step totals from your phone or connected apps."),
    SLEEP("Sleep", "Sleep", "Sleep sessions from noon the previous day to noon on the selected day."),
    REST("Resting heart rate", "Resting HR", "Average resting heart rate recorded for each day, in beats per minute.");

    fun format(value: Long?): String = when {
        value == null -> "No reading"
        this == SLEEP -> String.format(Locale.UK, "%dh %02dm", value / 60, value % 60)
        this == REST -> "$value bpm"
        else -> String.format(Locale.UK, "%,d", value)
    }
}

data class Window(val day: LocalDate, val start: Instant, val end: Instant)

fun windows(metric: Metric, now: Instant, zone: ZoneId): List<Window> {
    val today = now.atZone(zone).toLocalDate()
    return (6L downTo 0L).map { offset ->
        val day = today.minusDays(offset)
        val sleep = metric == Metric.SLEEP
        val start = if (sleep) day.minusDays(1).atTime(12, 0).atZone(zone) else day.atStartOfDay(zone)
        val end = if (sleep) day.atTime(12, 0).atZone(zone) else day.plusDays(1).atStartOfDay(zone)
        Window(day, start.toInstant(), minOf(now, end.toInstant()))
    }
}

data class Reading(val day: LocalDate, val value: Long?, val failed: Boolean = false)
fun average(rows: List<Reading>): Long? = rows.filterNot { it.failed }.mapNotNull { it.value }
    .takeIf { it.isNotEmpty() }?.let { Math.round(it.average()) }
