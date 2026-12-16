package za.co.gymiq.pilot

import android.graphics.Color
import android.view.View
import android.widget.FrameLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

// The parent constrains the actual WebView surface, including CSS fixed and
// 100dvh content. Padding on WebView itself doesn't resize that surface.
internal fun viewport(content: View, onKeyboard: (Boolean) -> Unit): FrameLayout {
    val frame = FrameLayout(content.context)
    frame.setBackgroundColor(Color.rgb(245,248,244))
    frame.addView(content,FrameLayout.LayoutParams(-1,-1))
    ViewCompat.setOnApplyWindowInsetsListener(frame) { v, insets ->
        val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
        val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
        v.setPadding(bars.left,bars.top,bars.right,maxOf(bars.bottom,ime.bottom))
        onKeyboard(ime.bottom > bars.bottom)
        // Do not also forward the same safe-area or keyboard to Chromium.
        WindowInsetsCompat.CONSUMED
    }
    return frame
}
