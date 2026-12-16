package za.co.gymiq.pilot

import android.os.Bundle
import android.widget.TextView
import android.app.Activity
import androidx.activity.ComponentActivity

// The base contains only the handoff contract. The Health Connect SDK lives in :health.
interface HealthModule {
    fun run(activity: ComponentActivity, action: String, metrics: List<Int>,
            reply: (String, String?) -> Unit)
}

class PrivacyActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        setContentView(TextView(this).apply {
            setPadding(48,100,48,48)
            textSize = 17f
            text = """GymIQ Health

With your permission, GymIQ reads the last seven days of steps, sleep or resting heart rate when you connect, refresh or open Health. It never writes to Health Connect.

Your readings stay encrypted on this device. GymIQ compares workouts with up to 56 days of steps and sleep. Resting heart rate is kept in the current week only. No health readings are uploaded.

Use Account → GymIQ Health to remove readings and disconnect. You can also revoke access in Android Health Connect settings. Signing out clears local readings."""
        })
    }
}
