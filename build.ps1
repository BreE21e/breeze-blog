#requires -Version 7.2
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$utf8 = [Text.UTF8Encoding]::new($false)

function Html([string]$value) {
    [Net.WebUtility]::HtmlEncode($value)
}

function Write-Page([string]$path, [string]$value) {
    [IO.File]::WriteAllText($path, $value, $utf8)
}

function Render([string]$name, [hashtable]$values) {
    $template = [IO.File]::ReadAllText((Join-Path $root "templates/$name.html"))
    [regex]::Replace($template, '\$\{(?<key>[a-z_]+)\}|\$(?<key>[a-z_]+)', {
        param($match)
        $key = $match.Groups['key'].Value
        if (-not $values.ContainsKey($key)) { throw "Missing template field '$key' in $name" }
        [string]$values[$key]
    })
}

function Note-Image([IO.FileInfo]$file, [string]$art, [string]$field) {
    if ([IO.Path]::IsPathRooted($art) -or $art -match '(^|[/\\])\.\.([/\\]|$)') { throw "$($file.Name): $field must be inside assets/" }
    if (-not (Test-Path -LiteralPath (Join-Path (Join-Path $root 'assets') $art) -PathType Leaf)) { throw "$($file.Name): assets/$art does not exist" }
    return (($art -split '[/\\]' | ForEach-Object { [uri]::EscapeDataString($_) }) -join '/')
}

function Get-Note([IO.FileInfo]$file) {
    $raw = [IO.File]::ReadAllText($file.FullName).Replace([string][char]13, '')
    $front = [regex]::Match($raw, '(?s)\A---[ \t]*\n(.*?)\n---[ \t]*(?:\n|\z)')
    $meta = @{}
    $body = $raw
    if ($front.Success) {
        foreach ($line in ($front.Groups[1].Value -split '\n')) {
            if (-not $line.Trim() -or $line.Trim().StartsWith('#')) { continue }
            $pair = [regex]::Match($line, '^([a-z_]+)\s*:\s*(.*)$')
            if (-not $pair.Success) { throw "$($file.Name): invalid metadata line '$line'" }
            $val = $pair.Groups[2].Value.Trim()
            if ($val.Length -ge 2 -and $val[0] -eq $val[-1] -and ($val[0] -in @([char]34,[char]39))) {
                $val = $val.Substring(1, $val.Length - 2)
            }
            $meta[$pair.Groups[1].Value] = $val
        }
        $body = $raw.Substring($front.Length).TrimStart()
    }
    if ($meta.draft -eq 'true') { return }
    $firstTitle = [regex]::Match($body, '\A\s*#\s+([^\n]+)\n?')
    $title = $meta.title
    if (-not $title) { $title = if ($firstTitle.Success) { $firstTitle.Groups[1].Value.Trim() } else { $file.BaseName } }
    if ($firstTitle.Success -and $firstTitle.Groups[1].Value.Trim() -eq $title) { $body = $body.Substring($firstTitle.Length).TrimStart() }
    if (-not $body.Trim()) { throw "$($file.Name): the article has no body" }
    $date = $file.LastWriteTime.ToString('yyyy-MM-dd')
    if ($meta.date) {
        try { $date = [datetime]::ParseExact($meta.date, 'yyyy-MM-dd', [Globalization.CultureInfo]::InvariantCulture).ToString('yyyy-MM-dd') }
        catch { throw "$($file.Name): use yyyy-MM-dd for the date" }
    }
    $art = if ($meta.cover) { $meta.cover } else { 'halftone.webp' }

    $encodedArt = Note-Image $file $art 'cover'
    $previewArt = if ($meta.preview) { Note-Image $file $meta.preview 'preview' } else { $encodedArt }
    $htmlBody = (ConvertFrom-Markdown -InputObject $body).Html
    $plain = [Net.WebUtility]::HtmlDecode(([regex]::Replace($htmlBody, '<[^>]+>', ' ')))
    $plain = [regex]::Replace($plain, '\s+', ' ').Trim()
    $summary = $meta.summary
    if (-not $summary) { $summary = if ($plain.Length -gt 90) { $plain.Substring(0,90) + '…' } else { $plain } }
    $minutes = [Math]::Max(1,[int][Math]::Ceiling(($plain -replace '\s','').Length / 320))
    [pscustomobject]@{
        slug=$file.BaseName; url=('posts/' + [uri]::EscapeDataString($file.BaseName) + '.html')
        title=$title; date=$date; summary=$summary; art=$encodedArt; preview=$previewArt; alt=$meta.cover_alt; minutes=$minutes
        category=if ($meta.category) { $meta.category } else { '随笔' }
        body=$htmlBody
    }
}

function Frame([string]$kind, [string]$prefix, [string]$title, [string]$description, [string]$main) {
    $icon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>'
    $markup = Render 'base' @{
        path=$prefix; page=$kind; title=(Html $title); description=(Html $description); main=$main
        home=($prefix + 'index.html'); archive=if ($kind -eq 'home') { '#archive' } else { $prefix + 'index.html#archive' }
        home_scripts=if ($kind -eq 'home') { '<script src="assets/cover-motion.js" defer></script>' } elseif ($kind -eq 'post') { '<script src="../assets/post-motion.js" defer></script>' } else { '' }
        home_current=if ($kind -eq 'home') { 'aria-current="page"' } else { '' }
        about_current=if ($kind -eq 'about') { 'aria-current="page"' } else { '' }
        search_icon=$icon
        preload=if ($kind -eq 'home') { '<link rel="preload" as="image" href="assets/summit-screen.webp" type="image/webp"><link rel="stylesheet" href="assets/cover-motion.css">' } elseif ($kind -eq 'about') { '<link rel="preload" as="image" fetchpriority="high" href="assets/dive.jpg" media="(prefers-reduced-motion: no-preference)"><link rel="stylesheet" href="assets/about.css"><script src="assets/about.js" defer></script>' } elseif ($kind -eq 'post') { '<link rel="stylesheet" href="../assets/post-motion.css">' } else { '' }
    }
    if ($env:GITHUB_SHA) {
        # Keep the page and its scripts, styles and video sources on the same release.
        $revision = $env:GITHUB_SHA.Substring(0, 12)
        return $markup -replace '((?:src|href|data-mobile)="(?:\.\./)?assets/[\w-]+\.(?:css|js|mp4))"', ('$1?v=' + $revision + '"')
    }
    return $markup
}

# All generated paths are children of the project root. Build before replacing the previous output.
function Output-Child([string]$name) {
    $path = [IO.Path]::GetFullPath((Join-Path $root $name))
    if ([IO.Path]::GetDirectoryName($path) -ne [IO.Path]::GetFullPath($root)) { throw 'Invalid output directory' }
    if (Test-Path -LiteralPath $path) {
        if ((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Refusing a linked output directory: $path" }
    }
    return $path
}

$run = [guid]::NewGuid().ToString('N')
$stage = Output-Child ('.build-' + $run)
$backup = Output-Child ('.previous-' + $run)
$destination = Output-Child 'dist'
$lock = [IO.File]::Open((Join-Path $root '.build.lock'), [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
try {
    [void][IO.Directory]::CreateDirectory((Join-Path $stage 'posts'))
    Copy-Item -LiteralPath (Join-Path $root 'assets') -Destination (Join-Path $stage 'assets') -Recurse
    $realNotes = @(Get-ChildItem -LiteralPath (Join-Path $root 'content') -File -Filter '*.md' | Where-Object { -not $_.Name.StartsWith('_') } | ForEach-Object { Get-Note $_ })
    $isDemo = $realNotes.Count -eq 0
    $notes = if ($isDemo) { Get-ChildItem -LiteralPath (Join-Path $root 'examples') -File -Filter '*.md' | ForEach-Object { Get-Note $_ } } else { $realNotes }
    $notes = @($notes | Sort-Object @{Expression='date';Descending=$true}, @{Expression='slug';Descending=$false})
    if (-not $notes.Count) { throw 'Add a Markdown post to content/ or examples/' }
    $prefixLabel = if ($isDemo) { '示例 · ' } else { '' }
    $rows = foreach ($n in $notes) {
        $image = '<img class="entry-thumb" src="assets/{0}" alt="" loading="lazy" width="220" height="130">' -f (Html $n.art)
        $copy = '<div><span class="entry-category">{0}{1}</span><h3>{2}</h3><p class="entry-summary">{3}</p></div>' -f $prefixLabel,(Html $n.category),(Html $n.title),(Html $n.summary)
        '<a class="entry" data-category="{0}" href="{1}">{2}{3}<time class="entry-date" datetime="{4}">{5}</time></a>' -f (Html $n.category),(Html $n.url),$image,$copy,$n.date,$n.date.Replace('-','.')
    }
    $filters = @('<button class="filter" type="button" data-filter="" aria-pressed="true">全部</button>')
    $filters += @($notes.category | Select-Object -Unique | ForEach-Object { '<button class="filter" type="button" data-filter="{0}" aria-pressed="false">{0}</button>' -f (Html $_) })
    $archiveMarkup = Render 'archive' @{
        count=('{0:D2}' -f $notes.Count); rows=($rows -join [Environment]::NewLine); filters=($filters -join '')
    }
    $homeMarkup = Render 'home' @{ archive_markup=$archiveMarkup }
    # Existing bookmarks should land on the same scrollable home page as the navigation link.
    Write-Page (Join-Path $stage 'archive.html') '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>文章归档 · BreE2e手记</title><meta http-equiv="refresh" content="0;url=index.html#archive"><a href="index.html#archive">文章归档</a></html>'
    Write-Page (Join-Path $stage 'index.html') (Frame 'home' '' 'BreE2e手记' 'Beneath the Surface. 潜入表象之下。记录学习过程、心得与反思。' $homeMarkup)
    Write-Page (Join-Path $stage 'about.html') (Frame 'about' '' '关于 · BreE2e手记' '关于 BreE2e 的中文个人博客。' (Render 'about' @{}))
    for ($i=0; $i -lt $notes.Count; $i++) {
        $n=$notes[$i]
        $sections = @([regex]::Matches($n.body, '(?is)<h2\b[^>]*\bid="([^"]+)"[^>]*>(.*?)</h2>') | ForEach-Object {
            $label=[Net.WebUtility]::HtmlDecode(($_.Groups[2].Value -replace '<[^>]+>',''))
            '<a href="#{0}">{1}</a>' -f (Html $_.Groups[1].Value),(Html $label)
        })
        $toc = if ($sections.Count) { '<h2>本文目录</h2>' + ($sections -join '') } else { '' }
        $links = @()
        foreach ($offset in @(-1,1)) {
            $j = $i + $offset
            if ($j -ge 0 -and $j -lt $notes.Count) {
                $other=$notes[$j]; $label=if ($offset -lt 0) { '上一篇' } else { '下一篇' }
                $links += '<a href="{0}.html"><small>{1}</small><strong>{2}</strong></a>' -f ([uri]::EscapeDataString($other.slug)),$label,(Html $other.title)
            }
        }
        $main = Render 'post' @{
            post_title=(Html $n.title); category=($prefixLabel + (Html $n.category)); date=$n.date; pretty_date=$n.date.Replace('-','.')
            summary=(Html $n.summary); minutes=$n.minutes; art=(Html $n.art); art_alt=(Html $n.alt); toc=$toc; pagination=($links -join ''); body=$n.body
        }
        Write-Page (Join-Path $stage "posts/$($n.slug).html") (Frame 'post' '../' ($n.title + ' · BreE2e手记') $n.summary $main)
    }
    $catalog = @($notes | Select-Object title,summary,category,url,art,preview,date)
    $json = ConvertTo-Json -InputObject $catalog -Compress -Depth 3 -EscapeHandling EscapeHtml
    # The gallery features the three newest posts. The archive and search use the full catalog.
    $gallery = if ($isDemo) { '[]' } else { 'window.BREEZE_CATALOG.slice(0, 3)' }
    Write-Page (Join-Path $stage 'assets/catalog.js') ('window.BREEZE_CATALOG = ' + $json + ';' + [Environment]::NewLine + 'window.BREEZE_GALLERY = ' + $gallery + ';')
    Write-Page (Join-Path $stage '.nojekyll') ''
    if (Test-Path -LiteralPath $destination) { Move-Item -LiteralPath $destination -Destination $backup }
    try { Move-Item -LiteralPath $stage -Destination $destination }
    catch {
        if ((Test-Path -LiteralPath $backup) -and -not (Test-Path -LiteralPath $destination)) { Move-Item -LiteralPath $backup -Destination $destination }
        throw
    }
    if (Test-Path -LiteralPath $backup) { Remove-Item -LiteralPath $backup -Recurse -Force }
    Write-Output ("Built {0} articles ({1}) in dist/" -f $notes.Count, $(if($isDemo){'examples'}else{'content'}))
}
finally {
    if (Test-Path -LiteralPath $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
    $lock.Dispose()
}
