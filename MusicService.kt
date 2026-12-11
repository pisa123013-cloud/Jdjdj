package com.example.minplayer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.drawable.Icon
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.IBinder

class MusicService : Service() {

    companion object {
        const val ACT_PREV = "com.example.minplayer.PREV"
        const val ACT_TOGGLE = "com.example.minplayer.TOGGLE"
        const val ACT_NEXT = "com.example.minplayer.NEXT"
        const val ACT_UPDATE = "com.example.minplayer.UPDATE"

        @Volatile
        var running = false
    }

    private var session: MediaSession? = null
    private var isFg = false
    private var playing = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        running = true
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel("play", "Воспроизведение", NotificationManager.IMPORTANCE_LOW)
        )
        val s = MediaSession(this, "MinPlayer")
        s.setCallback(object : MediaSession.Callback() {
            override fun onPlay() { MainActivity.cmd("play") }
            override fun onPause() { MainActivity.cmd("pause") }
            override fun onSkipToNext() { MainActivity.cmd("next") }
            override fun onSkipToPrevious() { MainActivity.cmd("prev") }
            override fun onSeekTo(pos: Long) { MainActivity.cmd("seek:" + pos) }
        })
        s.isActive = true
        session = s
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACT_PREV -> MainActivity.cmd("prev")
            ACT_NEXT -> MainActivity.cmd("next")
            ACT_TOGGLE -> MainActivity.cmd(if (playing) "pause" else "play")
            ACT_UPDATE -> show(intent)
        }
        return START_NOT_STICKY
    }

    private fun action(icon: Int, label: String, act: String, code: Int): Notification.Action {
        val pi = PendingIntent.getService(
            this, code, Intent(this, MusicService::class.java).setAction(act),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        return Notification.Action.Builder(Icon.createWithResource(this, icon), label, pi).build()
    }

    private fun show(intent: Intent) {
        val title = intent.getStringExtra("title") ?: ""
        val artist = intent.getStringExtra("artist") ?: ""
        playing = intent.getBooleanExtra("playing", false)
        val pos = intent.getLongExtra("pos", 0L)
        val dur = intent.getLongExtra("dur", 0L)
        val artBytes = intent.getByteArrayExtra("art")
        val art: Bitmap? = artBytes?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }
        val s = session ?: return

        val md = MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, dur)
        if (art != null) md.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art)
        s.setMetadata(md.build())

        val acts = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or
            PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_SKIP_TO_NEXT or
            PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_SEEK_TO
        s.setPlaybackState(
            PlaybackState.Builder()
                .setActions(acts)
                .setState(
                    if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED,
                    pos,
                    if (playing) 1f else 0f
                )
                .build()
        )

        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE
        )
        val b = Notification.Builder(this, "play")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title)
            .setContentText(artist)
            .setContentIntent(open)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .addAction(action(android.R.drawable.ic_media_previous, "Назад", ACT_PREV, 1))
            .addAction(
                action(
                    if (playing) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play,
                    if (playing) "Пауза" else "Играть", ACT_TOGGLE, 2
                )
            )
            .addAction(action(android.R.drawable.ic_media_next, "Вперёд", ACT_NEXT, 3))
            .setStyle(
                Notification.MediaStyle()
                    .setMediaSession(s.sessionToken)
                    .setShowActionsInCompactView(0, 1, 2)
            )
        if (art != null) b.setLargeIcon(art)
        val n = b.build()

        if (playing) {
            startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
            isFg = true
        } else {
            if (isFg) {
                stopForeground(Service.STOP_FOREGROUND_DETACH)
                isFg = false
            }
            getSystemService(NotificationManager::class.java).notify(1, n)
        }
    }

    override fun onDestroy() {
        running = false
        session?.release()
        session = null
        super.onDestroy()
    }
}
