package com.example.minplayer

import android.Manifest
import android.app.Activity
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.PowerManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.util.Size
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FilterInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap

class MainActivity : Activity() {

    lateinit var web: WebView
    private var insTop = 0f
    private var insBottom = 0f
    private var darkBars = true

    companion object {
        @Volatile
        var current: MainActivity? = null

        fun js(code: String) {
            val a = current ?: return
            a.runOnUiThread { a.web.evaluateJavascript(code, null) }
        }

        fun cmd(c: String) {
            val a = current ?: return
            a.runOnUiThread {
                a.web.evaluateJavascript("window.nativeCmd && window.nativeCmd('" + c + "')", null)
            }
        }
    }
    private var fileCb: ValueCallback<Array<Uri>>? = null

    private class Cand(val title: String, val artist: String, val img: String)

    private val candCache = ConcurrentHashMap<String, List<Cand>>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        current = this
        NativePlayer.init(this)
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.TRANSPARENT
        if (Build.VERSION.SDK_INT >= 29) {
            window.isNavigationBarContrastEnforced = false
            window.isStatusBarContrastEnforced = false
        }
        if (Build.VERSION.SDK_INT >= 28) {
            val lp = window.attributes
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            window.attributes = lp
        }
        applyBars()
        web = WebView(this)
        setContentView(web)
        web.setOnApplyWindowInsetsListener { _, insets ->
            val d = resources.displayMetrics.density
            insTop = insets.systemWindowInsetTop / d
            insBottom = insets.systemWindowInsetBottom / d
            pushInsets()
            insets
        }
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?, request: WebResourceRequest
            ): WebResourceResponse? = serve(request)

            override fun onPageFinished(view: WebView?, url: String?) {
                pushInsets()
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                w: WebView?,
                cb: ValueCallback<Array<Uri>>?,
                p: WebChromeClient.FileChooserParams?
            ): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = cb
                return try {
                    startActivityForResult(p!!.createIntent(), 77)
                    true
                } catch (e: Exception) {
                    fileCb = null
                    false
                }
            }
        }
        web.addJavascriptInterface(Bridge(), "Android")
        web.loadUrl("file:///android_asset/index.html")
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == 77) {
            fileCb?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            fileCb = null
        } else {
            super.onActivityResult(requestCode, resultCode, data)
        }
    }

    private fun applyBars() {
        var f = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        if (!darkBars) {
            f = f or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
            if (Build.VERSION.SDK_INT >= 26) f = f or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
        }
        window.decorView.systemUiVisibility = f
    }

    private fun pushInsets() {
        if (!::web.isInitialized) return
        web.evaluateJavascript(
            "document.documentElement.style.setProperty('--sat','" + insTop + "px');" +
                "document.documentElement.style.setProperty('--sab','" + insBottom + "px')",
            null
        )
    }

    private fun audioPermission(): String =
        if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_AUDIO
        else Manifest.permission.READ_EXTERNAL_STORAGE

    private fun granted(): Boolean =
        checkSelfPermission(audioPermission()) == PackageManager.PERMISSION_GRANTED

    override fun onRequestPermissionsResult(
        requestCode: Int, permissions: Array<out String>, grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        web.evaluateJavascript("window.loadNative && window.loadNative()", null)
    }

    override fun onBackPressed() {
        web.evaluateJavascript("window.onBack ? window.onBack() : 0") { r ->
            if (r != "1") moveTaskToBack(true)
        }
    }

    override fun onDestroy() {
        current = null
        NativePlayer.release()
        stopService(Intent(this, MusicService::class.java))
        web.destroy()
        super.onDestroy()
    }

    private fun notFound() = WebResourceResponse(
        "text/plain", "utf-8", 404, "Not Found", HashMap(), ByteArrayInputStream(ByteArray(0))
    )

    private fun jpeg(bytes: ByteArray) = WebResourceResponse(
        "image/jpeg", null, 200, "OK",
        hashMapOf("Access-Control-Allow-Origin" to "*"), ByteArrayInputStream(bytes)
    )

    private fun serve(req: WebResourceRequest): WebResourceResponse? {
        val u = req.url
        if (u.host != "app.local") return null
        val seg = u.pathSegments
        if (seg.getOrNull(0) == "lyrics") {
            return try { lyrics(u) } catch (e: Exception) { notFound() }
        }
        if (seg.getOrNull(0) == "web") {
            return try { webCover(u) } catch (e: Exception) { notFound() }
        }
        val id = seg.getOrNull(1)?.toLongOrNull() ?: return notFound()
        val uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id)
        return try {
            if (seg[0] == "art") {
                val bmp = contentResolver.loadThumbnail(uri, Size(512, 512), null)
                val bos = ByteArrayOutputStream()
                bmp.compress(Bitmap.CompressFormat.JPEG, 88, bos)
                jpeg(bos.toByteArray())
            } else {
                audio(uri, req)
            }
        } catch (e: Exception) {
            notFound()
        }
    }

    private fun httpBytes(url: String): ByteArray {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 8000
        c.readTimeout = 8000
        c.setRequestProperty("User-Agent", "Mozilla/5.0")
        try {
            return c.inputStream.readBytes()
        } finally {
            c.disconnect()
        }
    }

    private fun httpGet(url: String): String = String(httpBytes(url), Charsets.UTF_8)

    private fun cleanTitle(s: String): String {
        var x = s.replace(
            Regex("[\\[(][^\\])]*(\\.(com|ru|net|org|me|fm|su|ua|by|kz|biz|info|xyz)|www\\.|mp3|скач|download|official|lyrics|клип|video)[^\\])]*[\\])]", RegexOption.IGNORE_CASE),
            " "
        )
        x = x.replace(
            Regex("(https?://)?(www\\.)?[a-z0-9-]+\\.(com|ru|net|org|me|fm|su|ua|by|kz|biz|info|xyz)\\b", RegexOption.IGNORE_CASE),
            " "
        )
        x = x.replace(Regex("^\\s*\\d{1,3}\\s*[-._)]\\s*"), "")
        return x.replace(Regex("\\s+"), " ").trim()
    }

    private fun norm(s: String): String =
        s.lowercase().replace(Regex("[(\\[][^)\\]]*[)\\]]"), "").replace(Regex("[^\\p{L}\\p{N}]"), "")

    private fun same(a: String, b: String): Boolean =
        a.isNotEmpty() && b.isNotEmpty() && (a.contains(b) || b.contains(a))

    private fun candidates(q: String): List<Cand> {
        val out = ArrayList<Cand>()
        try {
            val arr = JSONObject(httpGet("https://api.deezer.com/search?limit=5&q=" + q)).getJSONArray("data")
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val img = o.getJSONObject("album").optString("cover_xl")
                if (img.isNotEmpty()) {
                    out.add(Cand(o.optString("title"), o.getJSONObject("artist").optString("name"), img))
                }
            }
        } catch (e: Exception) {
        }
        try {
            val arr = JSONObject(
                httpGet("https://itunes.apple.com/search?media=music&entity=song&limit=5&term=" + q)
            ).getJSONArray("results")
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val img = o.optString("artworkUrl100").replace("100x100", "600x600")
                if (img.isNotEmpty()) {
                    out.add(Cand(o.optString("trackName"), o.optString("artistName"), img))
                }
            }
        } catch (e: Exception) {
        }
        return out
    }

    // Strict mode: the cover is returned only if the found track matches the title (and artist).
    // Loose mode (l=1): falls back to the first search result.
    private fun webCover(u: Uri): WebResourceResponse {
        val loose = u.getQueryParameter("l") == "1"
        val title0 = cleanTitle(u.getQueryParameter("t") ?: "")
        var artist = cleanTitle(u.getQueryParameter("a") ?: "")
        var title = title0
        if (artist.isEmpty() && title0.contains(" - ")) {
            artist = title0.substringBefore(" - ").trim()
            title = title0.substringAfter(" - ").trim()
        }
        val nt = norm(title)
        val na = norm(artist)
        if (nt.isEmpty()) return notFound()
        val key = nt + "|" + na
        val f = File(cacheDir, "cov3_" + (key + loose).hashCode() + ".jpg")
        if (f.exists()) return jpeg(f.readBytes())
        val q = URLEncoder.encode((artist + " " + title).trim(), "UTF-8")
        val list = candCache.getOrPut(key) { candidates(q) }
        val pick = list.firstOrNull { c ->
            val ct = norm(c.title)
            val titleOk = if (na.isEmpty()) ct == nt else same(ct, nt)
            titleOk && (na.isEmpty() || same(norm(c.artist), na))
        } ?: (if (loose) list.firstOrNull() else null)
        if (pick == null) return notFound()
        val bytes = httpBytes(pick.img)
        f.writeBytes(bytes)
        return jpeg(bytes)
    }

    private fun jsonResp(s: String) = WebResourceResponse(
        "application/json", "utf-8", 200, "OK",
        hashMapOf("Access-Control-Allow-Origin" to "*"),
        ByteArrayInputStream(s.toByteArray(Charsets.UTF_8))
    )

    private fun str(o: JSONObject, k: String): String = if (o.isNull(k)) "" else o.optString(k, "")

    // Synced lyrics from LRCLIB (https://lrclib.net), cached on disk.
    private fun lyrics(u: Uri): WebResourceResponse {
        val t0 = cleanTitle(u.getQueryParameter("t") ?: "")
        var artist = cleanTitle(u.getQueryParameter("a") ?: "")
        var title = t0
        if (artist.isEmpty() && t0.contains(" - ")) {
            artist = t0.substringBefore(" - ").trim()
            title = t0.substringAfter(" - ").trim()
        }
        val dur = (u.getQueryParameter("d") ?: "0").toIntOrNull() ?: 0
        val key = norm(title) + "|" + norm(artist)
        val f = File(cacheDir, "ly_" + key.hashCode() + ".json")
        if (f.exists()) return jsonResp(f.readText())
        val q = URLEncoder.encode((artist + " " + title).trim(), "UTF-8")
        var found: JSONObject? = null
        if (artist.isNotEmpty() && dur > 0) {
            try {
                val o = JSONObject(
                    httpGet(
                        "https://lrclib.net/api/get?artist_name=" + URLEncoder.encode(artist, "UTF-8") +
                            "&track_name=" + URLEncoder.encode(title, "UTF-8") + "&duration=" + dur
                    )
                )
                if (str(o, "syncedLyrics").isNotEmpty()) found = o
            } catch (e: Exception) {
            }
        }
        if (found == null) {
            try {
                val arr = JSONArray(httpGet("https://lrclib.net/api/search?q=" + q))
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    if (str(o, "syncedLyrics").isEmpty()) continue
                    val d = o.optDouble("duration", 0.0)
                    if (dur == 0 || Math.abs(d - dur) <= 6) {
                        found = o
                        break
                    }
                }
            } catch (e: Exception) {
            }
        }
        val fo = found
        val synced = if (fo != null) str(fo, "syncedLyrics") else ""
        val plain = if (fo != null) str(fo, "plainLyrics") else ""
        val out = JSONObject().put("synced", synced).put("plain", plain).toString()
        if (synced.isNotEmpty()) f.writeText(out)
        return jsonResp(out)
    }

    private fun audio(uri: Uri, req: WebResourceRequest): WebResourceResponse {
        val afd = contentResolver.openAssetFileDescriptor(uri, "r") ?: return notFound()
        val total = afd.length
        val range = req.requestHeaders["Range"] ?: req.requestHeaders["range"]
        var start = 0L
        var end = total - 1
        if (range != null && range.startsWith("bytes=")) {
            val p = range.removePrefix("bytes=").split("-")
            start = p[0].toLongOrNull() ?: 0L
            if (p.size > 1 && p[1].isNotEmpty()) {
                end = minOf(p[1].toLong(), total - 1)
            }
        }
        // Serve media in limited chunks: long-lived streams exhausted the WebView
        // thread pool after several seeks and playback froze.
        if (range != null) end = minOf(end, start + 2L * 1024 * 1024 - 1)
        val fis = afd.createInputStream()
        fis.channel.position(afd.startOffset + start)
        val len = end - start + 1
        val body = object : FilterInputStream(fis) {
            var left = len
            override fun read(): Int {
                if (left <= 0) return -1
                val r = super.read()
                if (r >= 0) left--
                return r
            }
            override fun read(b: ByteArray, off: Int, n: Int): Int {
                if (left <= 0) return -1
                val r = super.read(b, off, minOf(n.toLong(), left).toInt())
                if (r > 0) left -= r
                return r
            }
            override fun close() {
                super.close()
                afd.close()
            }
        }
        val h = HashMap<String, String>()
        h["Accept-Ranges"] = "bytes"
        h["Content-Length"] = len.toString()
        h["Access-Control-Allow-Origin"] = "*"
        val mime = contentResolver.getType(uri) ?: "audio/mpeg"
        return if (range != null) {
            h["Content-Range"] = "bytes $start-$end/$total"
            WebResourceResponse(mime, null, 206, "Partial Content", h, body)
        } else {
            WebResourceResponse(mime, null, 200, "OK", h, body)
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun pLoad(id: Double, autoplay: Boolean) {
            runOnUiThread { NativePlayer.load(id.toLong(), autoplay) }
        }

        @JavascriptInterface
        fun pPlay() {
            runOnUiThread { NativePlayer.play() }
        }

        @JavascriptInterface
        fun pPause() {
            runOnUiThread { NativePlayer.pause() }
        }

        @JavascriptInterface
        fun pSeek(ms: Double) {
            runOnUiThread { NativePlayer.seek(ms.toInt()) }
        }

        @JavascriptInterface
        fun pState(): String = NativePlayer.state()

        @JavascriptInterface
        fun setBars(dark: Boolean) {
            runOnUiThread {
                darkBars = dark
                applyBars()
            }
        }

        @JavascriptInterface
        fun hasPermission(): Boolean = granted()

        @JavascriptInterface
        fun requestPermission() {
            runOnUiThread {
                val perms = if (Build.VERSION.SDK_INT >= 33)
                    arrayOf(Manifest.permission.READ_MEDIA_AUDIO, Manifest.permission.POST_NOTIFICATIONS)
                else arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE)
                requestPermissions(perms, 1)
            }
        }

        @JavascriptInterface
        fun getTracks(): String {
            val arr = JSONArray()
            val proj = arrayOf(
                MediaStore.Audio.Media._ID,
                MediaStore.Audio.Media.TITLE,
                MediaStore.Audio.Media.ARTIST
            )
            val sel = MediaStore.Audio.Media.IS_MUSIC + " != 0 AND " +
                MediaStore.Audio.Media.DURATION + " >= 30000"
            contentResolver.query(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, proj, sel, null,
                MediaStore.Audio.Media.TITLE + " COLLATE NOCASE ASC"
            )?.use { c ->
                while (c.moveToNext()) {
                    val artist = c.getString(2) ?: ""
                    arr.put(
                        JSONObject()
                            .put("id", c.getLong(0))
                            .put("title", c.getString(1) ?: "")
                            .put("artist", if (artist == "<unknown>") "" else artist)
                    )
                }
            }
            return arr.toString()
        }

        @JavascriptInterface
        fun updateMedia(
            title: String, artist: String, playing: Boolean,
            pos: Double, dur: Double, art: String
        ) {
            runOnUiThread {
                try {
                    if (!playing && !MusicService.running) return@runOnUiThread
                    val i = Intent(this@MainActivity, MusicService::class.java)
                        .setAction(MusicService.ACT_UPDATE)
                        .putExtra("title", title)
                        .putExtra("artist", artist)
                        .putExtra("playing", playing)
                        .putExtra("pos", pos.toLong())
                        .putExtra("dur", dur.toLong())
                    val c = art.indexOf(',')
                    if (c > 0) {
                        i.putExtra("art", android.util.Base64.decode(art.substring(c + 1), android.util.Base64.DEFAULT))
                    }
                    if (MusicService.running) startService(i) else startForegroundService(i)
                } catch (e: Exception) {
                }
            }
        }
    }
}

// Native playback: MediaPlayer is far more reliable for seeking than streaming through WebView.
object NativePlayer {
    private var ctx: Context? = null
    private var mp: MediaPlayer? = null
    private var focus: AudioFocusRequest? = null
    @Volatile private var prepared = false
    @Volatile private var wantPlay = false
    @Volatile private var gen = 0

    private val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
        .build()

    fun init(c: Context) {
        ctx = c.applicationContext
    }

    private fun notifyJs(e: String) {
        MainActivity.js("window.__np && window.__np('" + e + "')")
    }

    fun load(id: Long, autoplay: Boolean) {
        val c = ctx ?: return
        release()
        wantPlay = autoplay
        val my = ++gen
        val m = MediaPlayer()
        mp = m
        try {
            m.setAudioAttributes(attrs)
            m.setWakeMode(c, PowerManager.PARTIAL_WAKE_LOCK)
            m.setDataSource(c, ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id))
        } catch (e: Exception) {
            wantPlay = false
            notifyJs("error")
            return
        }
        m.setOnPreparedListener {
            if (my == gen) {
                prepared = true
                if (wantPlay) startNow()
                notifyJs("prepared")
            }
        }
        m.setOnCompletionListener {
            if (my == gen) {
                wantPlay = false
                notifyJs("ended")
            }
        }
        m.setOnSeekCompleteListener {
            if (my == gen) notifyJs("seeked")
        }
        m.setOnErrorListener { _, _, _ ->
            if (my == gen) {
                wantPlay = false
                notifyJs("error")
            }
            true
        }
        m.prepareAsync()
    }

    private fun requestFocus() {
        val c = ctx ?: return
        val am = c.getSystemService(AudioManager::class.java)
        // One request object is reused: a new request with a new listener made the
        // old one receive AUDIOFOCUS_LOSS and immediately pause the player again.
        val req: AudioFocusRequest = focus ?: AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(attrs)
            .setOnAudioFocusChangeListener { ch ->
                if (ch == AudioManager.AUDIOFOCUS_LOSS || ch == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
                    pause()
                }
            }
            .build()
            .also { focus = it }
        am.requestAudioFocus(req)
    }

    private fun startNow() {
        try {
            requestFocus()
            mp?.start()
        } catch (e: Exception) {
        }
    }

    fun play() {
        wantPlay = true
        if (prepared) startNow()
    }

    fun pause() {
        wantPlay = false
        try {
            if (prepared) mp?.pause()
        } catch (e: Exception) {
        }
    }

    fun seek(ms: Int) {
        try {
            if (prepared) mp?.seekTo(ms.toLong(), MediaPlayer.SEEK_CLOSEST)
        } catch (e: Exception) {
        }
    }

    fun state(): String {
        var pos = 0
        var dur = 0
        val m = mp
        if (prepared && m != null) {
            try {
                pos = m.currentPosition
                dur = m.duration
            } catch (e: Exception) {
            }
        }
        return (if (wantPlay) "1" else "0") + "|" + pos + "|" + dur
    }

    fun release() {
        gen++
        prepared = false
        wantPlay = false
        try {
            val c = ctx
            val f = focus
            if (c != null && f != null) c.getSystemService(AudioManager::class.java).abandonAudioFocusRequest(f)
        } catch (e: Exception) {
        }
        focus = null
        try {
            mp?.release()
        } catch (e: Exception) {
        }
        mp = null
    }
}
