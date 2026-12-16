package za.co.gymiq.pilot

import android.location.Location
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34])
class RunTest {
    @Test fun onlyRunCanOpenLocationOrExport() {
        assertTrue(onRunPage(ORIGIN+"/workout/run"))
        assertFalse(onRunPage(ORIGIN+"/workout"))
        assertFalse(onRunPage("https://example.com/workout/run"))
        assertFalse(onRunPage(null))
    }
    @Test fun delayedPagesRequireAcknowledgement() {
        RunBuffer.begin("current")
        val fix = Location("gps").apply { accuracy=5f }
        repeat(448) { RunBuffer.add("current",fix) }
        assertNull(RunBuffer.page("other",0))
        assertNull(RunBuffer.page("current",1))
        assertEquals(300,RunBuffer.page("current",0)!!.length())
        assertEquals(1L,RunBuffer.page("current",0)!!.getJSONObject(0).getLong("seq"))
        assertNull(RunBuffer.page("current",301))
        val tail=RunBuffer.page("current",300)!!
        assertEquals(148,tail.length())
        assertEquals(301L,tail.getJSONObject(0).getLong("seq"))
        assertEquals(0,RunBuffer.page("current",448)!!.length())
        RunBuffer.clear()
    }
    @Test fun queueRequiresLiveSessionAndClearsOnStop() {
        val fix=Location("gps").apply{ latitude=1.0;longitude=3.0;time=2000;accuracy=4f }
        RunBuffer.begin("first")
        RunBuffer.add("first",fix)
        assertNull(RunBuffer.drain("other"))
        assertEquals(2000L,RunBuffer.drain("first")!!.getJSONObject(0).getLong("timestamp"))
        assertEquals(0,RunBuffer.drain("first")!!.length())
        RunBuffer.add("first",fix)
        RunBuffer.begin("new")
        RunBuffer.add("first",fix)
        assertEquals(0,RunBuffer.drain("new")!!.length())
        RunBuffer.clear()
        assertNull(RunBuffer.drain("new"))
    }
}
