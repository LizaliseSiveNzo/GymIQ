package za.co.gymiq.pilot
import org.junit.Assert.*
import org.junit.Test

class PolicyTest {
    @Test fun installationRequiresAccountAndExplicitMetrics() {
        assertTrue(permits("/more","connect",listOf(0),emptySet()))
        assertFalse(permits("/more/health","connect",listOf(0),emptySet()))
        assertFalse(permits("/more","connect",emptyList(),emptySet()))
        assertFalse(permits("/more","connect",listOf(3),emptySet()))
        assertFalse(permits("/workout","connect",listOf(1),emptySet()))
        assertNull(accountDigest("member"))
        val a = accountDigest("00112233-0000-4000-8000-000000000001")!!
        val b = accountDigest("00112233-0000-4000-8000-000000000002")!!
        assertFalse(mayUseConnection("refresh",a,null))
        assertTrue(mayUseConnection("connect",a,null))
        assertTrue(mayUseConnection("refresh",a,a))
        assertFalse(mayUseConnection("refresh",b,a))
        assertFalse(mayUseConnection("disconnect",b,a))
        assertTrue(mayUseConnection("connect",b,a))
    }
    @Test fun automaticReadsCannotAddAReadingOrInstall() {
        assertFalse(permits("/more/health","refresh",listOf(0),emptySet()))
        assertFalse(permits("/more/health","refresh",listOf(0,1),setOf(0)))
        assertTrue(permits("/more/health","refresh",listOf(0),setOf(0)))
        assertFalse(permits("/more/health","disconnect",emptyList(),setOf(0)))
    }
}
