package za.co.gymiq.health

import org.junit.Assert.*
import org.junit.Test
import java.time.*

class MetricsTest {
    private val zone = ZoneId.of("Africa/Johannesburg")
    private val now = Instant.parse("2026-12-14T06:45:00Z")

    @Test fun stepsRespectLocalDays() {
        val ranges = windows(Metric.STEPS, now, zone)
        assertEquals(7, ranges.size)
        assertEquals(LocalDate.parse("2026-12-08"), ranges.first().day)
        assertEquals(Instant.parse("2026-12-13T22:00:00Z"), ranges.last().start)
        assertEquals(now, ranges.last().end)
        assertTrue(ranges.zipWithNext().all { (a,b) -> a.end == b.start })
    }
    @Test fun eachNightCrossesMidnightOnlyOnce() {
        val ranges = windows(Metric.SLEEP, now, zone)
        assertEquals(Instant.parse("2026-12-13T10:00:00Z"), ranges.last().start)
        assertEquals(now, ranges.last().end)
        assertTrue(ranges.zipWithNext().all { (a,b) -> a.end == b.start })
        val afternoon = windows(Metric.SLEEP, now.plusSeconds(8*3600), zone)
        assertEquals(Instant.parse("2026-12-14T10:00:00Z"), afternoon.last().end)
    }
    @Test fun handlesShortDays() {
        val ranges = windows(Metric.REST, Instant.parse("2026-03-10T12:30:00Z"), ZoneId.of("America/New_York"))
        assertTrue(ranges.any { Duration.between(it.start, it.end).toHours() == 23L })
        assertTrue(ranges.zipWithNext().all { (a,b) -> a.end == b.start })
    }
    @Test fun onlyActualReadingsAffectAverage() {
        val day = LocalDate.parse("2026-12-10")
        assertNull(average(listOf(Reading(day,null))))
        assertEquals(200L, average(listOf(Reading(day,400), Reading(day,null), Reading(day,0), Reading(day,null,true))))
    }
    @Test fun preservesUnitsAndGaps() {
        assertEquals("No reading", Metric.STEPS.format(null))
        assertEquals("0", Metric.STEPS.format(0))
        assertEquals("1,312", Metric.STEPS.format(1312))
        assertEquals("7h 05m", Metric.SLEEP.format(425))
        assertEquals("61 bpm", Metric.REST.format(61))
    }
}
