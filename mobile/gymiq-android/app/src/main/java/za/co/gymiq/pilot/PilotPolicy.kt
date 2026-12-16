package za.co.gymiq.pilot

import java.security.MessageDigest

internal const val ORIGIN = "https://www.gym-iq.co.za"
private val accountId = Regex("[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}")
internal fun accountDigest(user: String): String? {
    if (!accountId.matches(user)) return null
    return MessageDigest.getInstance("SHA-256").digest(user.toByteArray())
        .joinToString("") { "%02x".format(it) }
}

internal fun mayUseConnection(action:String, account:String, connected:String?):Boolean =
    action == "connect" || account == connected

internal fun permits(path: String?, action: String, chosen: List<Int>, enabled: Set<Int>): Boolean {
    if (path != "/more" && path != "/more/health") return false
    return when (action) {
        "connect" -> path == "/more" && chosen.isNotEmpty() && chosen.all { it in 0..2 }
        "refresh" -> enabled.isNotEmpty() && chosen.toSet() == enabled
        "disconnect" -> path == "/more"
        else -> false
    }
}
