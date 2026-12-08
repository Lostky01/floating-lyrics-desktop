# Floating Lyrics - Windows media session helper (the same session the volume flyout reads).
# Prints one JSON object per line on stdout. No login, no API key, nothing leaves the machine.
#   {"t":"state","now":<epoch ms>,"sessions":[{app,status,title,artist,album,pos,dur,rate,cover?}]}
# `pos` is already extrapolated to `now` (Spotify only reports position on play/pause/seek).
# Playing: one line per poll (~4/s). Otherwise: only when something changes, plus a 5 s heartbeat.
param([int]$FastMs = 250, [int]$SlowMs = 1000)
$ErrorActionPreference = 'Stop'
function Log($m) { try { [Console]::Error.WriteLine("[smtc] $m"); [Console]::Error.Flush() } catch {} }
# Do NOT set [Console]::OutputEncoding: with no console attached (how Electron starts us) it throws "The handle is invalid"
# and the helper dies before it prints anything. Write UTF-8 straight to the stdout pipe instead.
$script:out = New-Object System.IO.StreamWriter([Console]::OpenStandardOutput(), (New-Object System.Text.UTF8Encoding($false)))
$script:out.AutoFlush = $true
$script:out.NewLine = "`n"

try {
  Log "starting, PowerShell $($PSVersionTable.PSVersion)"
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]

  $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
  function Await($op, [Type]$type) {
    $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
    if (-not $task.Wait(5000)) { throw 'WinRT call timed out' }
    $task.Result
  }

  $mgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
  $propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]
  $streamType = [Windows.Storage.Streams.IRandomAccessStreamWithContentType]
  $mgr = Await ($mgrType::RequestAsync()) $mgrType
  Log 'ready'

  function Read-Thumb($thumb) {
    # PowerShell 5.1's WinRT projection does not reliably expose GetInputStreamAt
    # on the COM-backed IRandomAccessStream object. Use the .NET WinRT stream
    # adapter instead, with the required buffer-size overload.
    $stream = Await ($thumb.OpenReadAsync()) $streamType
    $memory = New-Object System.IO.MemoryStream
    $input = $null
    try {
      $adapterType = [System.IO.WindowsRuntimeStreamExtensions]
      $adapter = $adapterType.GetMethods([System.Reflection.BindingFlags]'Public,Static') |
        Where-Object { $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 2 } |
        Select-Object -First 1
      if (-not $adapter) { throw 'WindowsRuntimeStreamExtensions.AsStreamForRead(stream, bufferSize) is unavailable' }
      $input = $adapter.Invoke($null, @($stream, [int]65536))
      $input.CopyTo($memory)
      if ($memory.Length -le 0) { throw "thumbnail stream returned no data (reported size: $([uint64]$stream.Size) bytes)" }
      if ($memory.Length -gt 20971520) { throw 'thumbnail exceeds 20 MB limit' }
      return [Convert]::ToBase64String($memory.ToArray())
    } finally {
      if ($input) { try { $input.Dispose() } catch {} }
      if ($memory) { try { $memory.Dispose() } catch {} }
      if ($stream) { try { $stream.Dispose() } catch {} }
    }
  }

  $propsCache = @{}      # app -> @{ title; artist; album; at }
  $coverSent = @{}       # "app|title|artist|album" -> $true
  $coverRetryAt = @{}    # throttle transient thumbnail failures
  $lastSig = ''; $lastEmit = 0; $tick = 0

  while ($true) {
    $tick++
    $list = @(); $anyPlaying = $false
    $nowMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    foreach ($s in $mgr.GetSessions()) {
      try {
        $app = $s.SourceAppUserModelId
        $pb = $s.GetPlaybackInfo(); $tl = $s.GetTimelineProperties()
        $status = [string]$pb.PlaybackStatus
        # Media properties are cached; refreshed every other poll (and always when we have none yet).
        $pc = $propsCache[$app]
        $props = $null
        if (-not $pc -or ($tick % 2) -eq 0) {
          $props = Await ($s.TryGetMediaPropertiesAsync()) $propsType
          if ($props) { $pc = @{ title = [string]$props.Title; artist = [string]$props.Artist; album = [string]$props.AlbumTitle }; $propsCache[$app] = $pc }
        }
        if (-not $pc) { continue }

        $pos = $tl.Position.TotalSeconds
        $dur = ($tl.EndTime - $tl.StartTime).TotalSeconds
        $rate = 1.0; if ($pb.PlaybackRate) { $rate = [double]$pb.PlaybackRate }
        if ($status -eq 'Playing') {
          $anyPlaying = $true
          $age = ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalSeconds
          if ($age -gt 0 -and $age -lt 7200) { $pos += $age * $rate }
        }
        if ($dur -gt 0 -and $pos -gt $dur) { $pos = $dur }
        if ($pos -lt 0) { $pos = 0 }

        $item = [ordered]@{ app = $app; status = $status; title = $pc.title; artist = $pc.artist; album = $pc.album
                            pos = [math]::Round($pos, 3); dur = [math]::Round($dur, 2); rate = $rate }

        # Cover art: once per track, and only once a thumbnail actually exists (Spotify fills it in a moment late).
        $ck = "$app|$($pc.title)|$($pc.artist)|$($pc.album)"
        if (-not $coverSent[$ck] -and $pc.title -and ((-not $coverRetryAt[$ck]) -or ($nowMs -ge $coverRetryAt[$ck]))) {
          if (-not $props) { $props = Await ($s.TryGetMediaPropertiesAsync()) $propsType }
          if ($props -and $props.Thumbnail) {
            try {
              $coverData = Read-Thumb $props.Thumbnail
              if (-not [string]::IsNullOrWhiteSpace($coverData)) {
                $item.cover = $coverData
                # Only mark this track complete after the bytes were actually read.
                # A transient WinRT thumbnail failure must be retried on the next poll.
                $coverSent[$ck] = $true
                if ($coverSent.Count -gt 50) { $coverSent = @{ $ck = $true } }
              }
            } catch { $coverRetryAt[$ck] = $nowMs + 2000; Log "thumb failed (will retry): $_" }
          }
        }
        $list += [pscustomobject]$item
      } catch { Log "session error: $_" }
    }

    # Change detection ignores position while playing (it moves constantly) but not while paused (a seek).
    $sig = ($list | ForEach-Object { "$($_.app)|$($_.status)|$($_.title)|$($_.artist)|$($_.dur)|" + $(if ($_.status -ne 'Playing') { $_.pos }) }) -join ';'
    $changed = $sig -ne $lastSig
    if ($anyPlaying -or $changed -or ($nowMs - $lastEmit) -ge 5000) {
      $payload = [ordered]@{ t = 'state'; now = $nowMs; sessions = @($list) }
      $script:out.WriteLine((ConvertTo-Json -InputObject $payload -Compress -Depth 4))
      $lastSig = $sig; $lastEmit = $nowMs
    }
    Start-Sleep -Milliseconds $(if ($anyPlaying) { $FastMs } else { $SlowMs })
  }
} catch {
  Log "fatal: $_"
  exit 1
}
