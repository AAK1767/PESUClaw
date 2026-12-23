param([string]$InstallFolder, [switch]$FromBrowser, [switch]$EnableBrowserUpdate)

$ErrorActionPreference = 'Stop'
$repo = 'AAK1767/PESUClaw'
$releaseRoot = "https://github.com/$repo/releases"
$latestSources = @(
    "https://api.github.com/repos/$repo/releases/latest",
    "https://raw.githubusercontent.com/$repo/updates/update.json",
    "https://cdn.jsdelivr.net/gh/$repo@updates/update.json"
)
$headers = @{ 'User-Agent' = 'PESUClaw-Windows-Updater' }

function Get-PesuClawManifest($Folder) {
    $manifest = Get-Content -LiteralPath (Join-Path $Folder 'manifest.json') -Raw | ConvertFrom-Json
    if ($manifest.name -cne 'PESUClaw' -or $manifest.manifest_version -ne 3 -or
        $manifest.browser_specific_settings -or
        $manifest.content_scripts.matches -notcontains 'https://www.pesuacademy.com/Academy/*' -or
        $manifest.version -notmatch '^\d+\.\d+\.\d+$') {
        throw 'Select the unpacked Chrome or Brave PESUClaw folder containing manifest.json.'
    }
    return $manifest
}

function Get-PesuClawRelease {
    foreach ($url in $latestSources) {
        try {
            $release = Invoke-RestMethod -Uri $url -TimeoutSec 8 -Headers $headers -UseBasicParsing
            if ($release.draft -or $release.prerelease -or $release.tag_name -notmatch '^v\d+\.\d+\.\d+$') { continue }

            $tag = $release.tag_name
            $name = "PESUClaw-Chrome-$tag.zip"
            $downloadUrl = "$releaseRoot/download/$tag/$name"
            $asset = $release.assets | Where-Object {
                $_.name -ceq $name -and $_.state -eq 'uploaded' -and $_.size -gt 0 -and
                $_.browser_download_url -ceq $downloadUrl -and $_.digest -match '^sha256:[0-9a-f]{64}$'
            } | Select-Object -First 1
            if ($asset) {
                return [pscustomobject]@{ Version = $tag.Substring(1); Url = $downloadUrl; Digest = $asset.digest.Substring(7) }
            }
        } catch {
            Write-Verbose "Update source unavailable: $url"
        }
    }
    throw 'Could not verify the latest PESUClaw release. Try again later.'
}

function Assert-RegularPath($Path) {
    for ($current = $Path; $current; $current = Split-Path -Parent $current) {
        if ((Test-Path -LiteralPath $current) -and
            ((Get-Item -LiteralPath $current -Force).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Choose a local folder without shortcuts or junctions: $current"
        }
    }
}

function Expand-CheckedZip($Zip, $Stage) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [IO.Compression.ZipFile]::OpenRead($Zip)
    try {
        foreach ($entry in $archive.Entries) {
            if ($entry.FullName.EndsWith('/')) { continue }
            $parts = $entry.FullName.Split('/')
            foreach ($part in $parts) {
                if ($part -notmatch '^[a-zA-Z0-9_. -]+$' -or $part.EndsWith('.') -or $part.EndsWith(' ') -or
                    $part -match '^(CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(\.|$)') {
                    throw 'The update ZIP contains an invalid filename.'
                }
            }
            $path = Join-Path $Stage ($parts -join [IO.Path]::DirectorySeparatorChar)
            [IO.Directory]::CreateDirectory((Split-Path -Parent $path)) | Out-Null
            [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $path, $false)
        }
    } finally {
        $archive.Dispose()
    }
}

function Install-PesuClawRelease($Folder, $Release, $Zip) {
    $Folder = (Resolve-Path -LiteralPath $Folder).ProviderPath
    if ($Folder -match '\\Extensions\\[a-p]{32}(\\|$)') {
        throw 'Choose the folder you originally loaded with Load unpacked. Store copies update through the browser.'
    }
    Assert-RegularPath $Folder
    $installed = Get-PesuClawManifest $Folder
    if ([version]$Release.Version -le [version]$installed.version) {
        throw "This folder already has PESUClaw v$($installed.version)."
    }
    if ((Get-FileHash -LiteralPath $Zip -Algorithm SHA256).Hash -ne $Release.Digest) {
        throw 'The downloaded ZIP failed verification. Your extension files were left as they were.'
    }

    $lockPath = Join-Path $Folder '.pesuclaw-update.lock'
    Assert-RegularPath $lockPath
    $lock = [IO.FileStream]::new($lockPath, [IO.FileMode]::OpenOrCreate,
        [IO.FileAccess]::Write, [IO.FileShare]::None, 4096, [IO.FileOptions]::DeleteOnClose)
    $work = Join-Path ([IO.Path]::GetTempPath()) ('PESUClaw-update-' + [guid]::NewGuid())
    $stage = Join-Path $work 'new'
    $backup = Join-Path $work 'backup'
    $written = [Collections.Generic.List[object]]::new()
    $keepBackup = $false
    try {
        if ([version]$Release.Version -le [version](Get-PesuClawManifest $Folder).version) {
            throw "This folder already has PESUClaw v$($Release.Version) or later."
        }
        [IO.Directory]::CreateDirectory($stage) | Out-Null
        Expand-CheckedZip $Zip $stage
        $next = Get-PesuClawManifest $stage
        if ($next.version -cne $Release.Version -or $next.background.service_worker -cne 'updates.js') {
            throw 'The ZIP does not contain the expected Chrome and Brave build.'
        }

        $files = Get-ChildItem -LiteralPath $stage -File -Recurse | Sort-Object { $_.Name -ieq 'manifest.json' }
        foreach ($file in $files) {
            $relative = $file.FullName.Substring($stage.Length + 1)
            $target = Join-Path $Folder $relative
            Assert-RegularPath $target
            if (Test-Path -LiteralPath $target -PathType Container) {
                throw "A folder occupies the path required for $relative."
            }

            $saved = $null
            if (Test-Path -LiteralPath $target -PathType Leaf) {
                $saved = Join-Path $backup $relative
                [IO.Directory]::CreateDirectory((Split-Path -Parent $saved)) | Out-Null
                Copy-Item -LiteralPath $target -Destination $saved
            }
            [IO.Directory]::CreateDirectory((Split-Path -Parent $target)) | Out-Null
            $written.Add(@{ Target = $target; Saved = $saved })
            Copy-Item -LiteralPath $file.FullName -Destination $target -Force
        }
    } catch {
        $failure = $_
        for ($index = $written.Count - 1; $index -ge 0; $index--) {
            $record = $written[$index]
            try {
                if ($record.Saved) {
                    Copy-Item -LiteralPath $record.Saved -Destination $record.Target -Force
                } elseif (Test-Path -LiteralPath $record.Target -PathType Leaf) {
                    Remove-Item -LiteralPath $record.Target
                }
            } catch {
                $keepBackup = $true
            }
        }
        if ($keepBackup) { throw "Update interrupted and some files could not be restored. Backup folder: $backup" }
        throw $failure
    } finally {
        $lock.Dispose()
        if (!$keepBackup -and (Test-Path -LiteralPath $work -PathType Container)) {
            $resolved = (Resolve-Path -LiteralPath $work).ProviderPath
            if ($resolved -eq $work -and (Split-Path -Leaf $resolved) -match '^PESUClaw-update-[0-9a-f-]{36}$') {
                Remove-Item -LiteralPath $resolved -Recurse -Force -ErrorAction SilentlyContinue
            }
        }
    }
}

function Select-PesuClawFolder {
    $picker = New-Object Windows.Forms.FolderBrowserDialog
    $picker.Description = 'Choose the existing PESUClaw folder you selected with Load unpacked.'
    $picker.ShowNewFolderButton = $false
    try {
        if ($picker.ShowDialog() -eq 'OK') { return $picker.SelectedPath }
    } finally {
        $picker.Dispose()
    }
}

function Get-UnpackedExtensionId($Folder) {
    # Chromium hashes the Windows path as UTF-16LE with an uppercase drive letter.
    $path = [IO.Path]::GetFullPath($Folder).TrimEnd('\')
    if ($path -notmatch '^[a-zA-Z]:\\') { throw 'Select an installation folder on a local Windows drive.' }
    $path = $path.Substring(0, 1).ToUpperInvariant() + $path.Substring(1)
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $hash = $sha.ComputeHash([Text.Encoding]::Unicode.GetBytes($path))
    } finally {
        $sha.Dispose()
    }
    $alphabet = 'abcdefghijklmnop'
    $id = foreach ($byte in $hash[0..15]) {
        $alphabet[$byte -shr 4]
        $alphabet[$byte -band 15]
    }
    return -join $id
}

function Enable-PesuClawBrowserUpdate {
    Add-Type -AssemblyName System.Windows.Forms
    $folder = (Resolve-Path -LiteralPath $PSScriptRoot).ProviderPath
    Assert-RegularPath $folder
    $manifest = Get-PesuClawManifest $folder
    if ($manifest.optional_permissions -notcontains 'nativeMessaging' -or
        $folder -match '\\Extensions\\[a-p]{32}(\\|$)') {
        throw 'Run this setup from the folder you loaded with Load unpacked in Chrome or Brave.'
    }

    $choice = [Windows.Forms.MessageBox]::Show(
        "Enable the Update button for the unpacked PESUClaw copy in this folder?`r`n`r`n$folder",
        'PESUClaw Update Setup', 'OKCancel', 'Question')
    if ($choice -ne 'OK') { return }

    $id = Get-UnpackedExtensionId $folder
    $name = "com.pesuclaw.updater.$id"
    $origin = "chrome-extension://$id/"
    $local = [Environment]::GetFolderPath('LocalApplicationData')
    if (!$local) { throw 'Windows could not locate Local AppData.' }
    $hostFolder = Join-Path $local "PESUClaw\Updater\$id\$([guid]::NewGuid())"
    Assert-RegularPath $hostFolder
    [void][IO.Directory]::CreateDirectory($hostFolder)
    $exe = Join-Path $hostFolder 'UpdateHost.exe'
    $hostManifest = Join-Path $hostFolder 'host.json'
    Add-Type -Path (Join-Path $folder 'UpdateHost.cs') -ReferencedAssemblies 'System.Web.Extensions.dll' `
        -OutputAssembly $exe -OutputType ConsoleApplication
    $encoding = [Text.UTF8Encoding]::new($false)
    [IO.File]::WriteAllText((Join-Path $hostFolder 'config.json'),
        (@{ folder = $folder; origin = $origin } | ConvertTo-Json), $encoding)
    [IO.File]::WriteAllText($hostManifest, (@{
        name = $name
        description = 'Launches the PESUClaw updater for this unpacked extension'
        path = $exe
        type = 'stdio'
        allowed_origins = @($origin)
    } | ConvertTo-Json), $encoding)

    foreach ($browser in 'Google\Chrome','BraveSoftware\Brave-Browser') {
        $key = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey("Software\$browser\NativeMessagingHosts\$name")
        try {
            $key.SetValue('', $hostManifest)
        } finally {
            $key.Dispose()
        }
    }
    [void][Windows.Forms.MessageBox]::Show(
        'Update button enabled. Open the PESUClaw toolbar popup when an update is available and choose Install update.',
        'PESUClaw Update Setup')
}

function Start-PesuClawUpdate {
    Add-Type -AssemblyName System.Windows.Forms
    Write-Host 'Checking the latest PESUClaw release...'
    $release = Get-PesuClawRelease
    $folder = $InstallFolder
    if (!$folder) {
        if (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'manifest.json') -PathType Leaf) {
            $local = Get-PesuClawManifest $PSScriptRoot
            if ([version]$local.version -lt [version]$release.Version) {
                $folder = $PSScriptRoot
            }
        }
        if (!$folder) {
            $choice = [Windows.Forms.MessageBox]::Show(
                "The latest release is v$($release.Version). Do you want to update a different, older PESUClaw folder?",
                'PESUClaw Update', 'YesNo', 'Question')
            if ($choice -ne 'Yes') { return }
            $folder = Select-PesuClawFolder
            if (!$folder) { return }
        }
    }

    $installed = Get-PesuClawManifest $folder
    if ([version]$installed.version -ge [version]$release.Version) {
        [void][Windows.Forms.MessageBox]::Show("PESUClaw v$($installed.version) is already up to date.", 'PESUClaw Update')
        return
    }
    $choice = [Windows.Forms.MessageBox]::Show(
        "Update v$($installed.version) to v$($release.Version) in this folder?`r`n`r`n$folder",
        'PESUClaw Update', 'OKCancel', 'Question')
    if ($choice -ne 'OK') { return }

    $zip = [IO.Path]::GetTempFileName()
    try {
        Write-Host "Downloading and verifying PESUClaw v$($release.Version)..."
        Invoke-WebRequest -Uri $release.Url -OutFile $zip -TimeoutSec 60 -UseBasicParsing -Headers $headers
        Install-PesuClawRelease $folder $release $zip
    } finally {
        Remove-Item -LiteralPath $zip -ErrorAction SilentlyContinue
    }
    $message = "PESUClaw v$($release.Version) installed." + [Environment]::NewLine + [Environment]::NewLine +
        'Open chrome://extensions or brave://extensions and click Reload on the PESUClaw card. Then refresh PESU Academy.'
    [void][Windows.Forms.MessageBox]::Show($message, 'PESUClaw Update')
}

if ($MyInvocation.InvocationName -ne '.') {
    try {
        if ($EnableBrowserUpdate) { Enable-PesuClawBrowserUpdate }
        else { Start-PesuClawUpdate }
    } catch {
        Write-Host $_.Exception.Message -ForegroundColor Red
        if ($FromBrowser) {
            Add-Type -AssemblyName System.Windows.Forms
            [void][Windows.Forms.MessageBox]::Show($_.Exception.Message, 'PESUClaw Update')
        }
        exit 1
    }
}
