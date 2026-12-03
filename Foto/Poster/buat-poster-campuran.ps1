[CmdletBinding()]
param([switch]$Tambahan)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$foto = Split-Path -Parent $PSScriptRoot
$output = Join-Path $PSScriptRoot 'Campuran'
$manifest = Import-Csv (Join-Path $foto 'manifest.csv')
$cases = @(
    @{ id='logo'; title='Pameran Kreatif'; subtitle='Temukan karya dan cerita baru'; asset='Poster/Campuran/aset/logo-openai.png'; box=@(542, 95, 170, 170) },
    @{ id='ilustrasi'; title='Festival Kota'; subtitle='Musik, seni, dan ruang bersama'; asset='AI/Gemini-Nano-Banana/ic11ef02caa65.png'; box=@(56, 287, 656, 540) },
    @{ id='latar'; title='Ruang Terbuka'; subtitle='Program budaya akhir pekan'; asset='AI/FLUX/i7f55486fdeed.jpg'; box=@(0, 230, 768, 650) }
)
$manual = @($manifest | Where-Object label -eq real | Select-Object -First 3)
if ($Tambahan) {
    $output = Join-Path $output 'Tambahan'
    $cases = @(
        @{ id='stiker'; title='Hari Buku'; subtitle='Baca, tukar, dan temukan cerita'; asset='AI/Ideogram/i709ff8718f41.png'; box=@(65, 703, 144, 144) },
        @{ id='foto-panel'; title='Kelas Foto'; subtitle='Belajar menangkap cahaya'; asset='AI/ChatGPT-GPT-Image/iae4510e9c847.png'; box=@(274, 350, 432, 324) },
        @{ id='latar-lebar'; title='Panggung Senja'; subtitle='Pertunjukan musik luar ruang'; asset='AI/Gemini-Nano-Banana/ic73b89bde51b.png'; box=@(0, 507, 768, 428) }
    )
    $manual = @($manifest | Where-Object label -eq real | Select-Object -Skip 3 -First 3)
}
$annotations = @()
$paper = [Drawing.Color]::FromArgb(244, 241, 231)
$ink = [Drawing.Brushes]::MidnightBlue
if ($Tambahan) {
    $paper = [Drawing.Color]::FromArgb(19, 48, 43)
    $ink = [Drawing.Brushes]::Ivory
}

New-Item -ItemType Directory -Path $output -Force | Out-Null
for ($i = 0; $i -lt $cases.Count; $i++) {
    $case = $cases[$i]
    $ai = if ($case.id -eq 'logo') {
        [pscustomobject]@{
            path = $case.asset
            generator = 'OpenAI ImageGen'
            author = 'A.I-Check'
            license = 'Aset sintetis proyek'
            source_url = ''
        }
    } else {
        $manifest | Where-Object path -eq $case.asset | Select-Object -First 1
    }
    $x, $y, $width, $height = $case.box
    $rectangle = [Drawing.Rectangle]::new($x, $y, $width, $height)
    foreach ($kind in @('campuran', 'kontrol')) {
        $source = if ($kind -eq 'campuran') { $ai } else { $manual[$i] }
        $asset = [Drawing.Image]::FromFile((Join-Path $foto $source.path))
        $canvas = [Drawing.Bitmap]::new(768, 1024)
        $graphics = [Drawing.Graphics]::FromImage($canvas)
        $headline = [Drawing.Font]::new('Segoe UI', 36, [Drawing.FontStyle]::Bold)
        $body = [Drawing.Font]::new('Segoe UI', 18)
        $outline = [Drawing.Pen]::new([Drawing.Color]::Red, 5)
        try {
            $graphics.Clear($paper)
            $graphics.FillRectangle($ink, 0, 0, 768, 64)
            $graphics.DrawString($case.title, $headline, $ink, 36, 105)
            $graphics.DrawString($case.subtitle, $body, $ink, 38, 178)
            $dateY = if ($Tambahan) { 962 } else { 912 }
            $graphics.DrawString('Sabtu  |  16.00 WITA', $body, $ink, 38, $dateY)
            $graphics.DrawImage($asset, $rectangle)
            $name = "$kind-$($case.id).png"
            $canvas.Save((Join-Path $output $name), [Drawing.Imaging.ImageFormat]::Png)
            if ($kind -eq 'campuran') {
                $graphics.DrawRectangle($outline, $rectangle)
                $canvas.Save((Join-Path $output "acuan-$($case.id).png"), [Drawing.Imaging.ImageFormat]::Png)
            }
            $annotations += [pscustomobject]@{
                file = $name
                label = $kind
                element = $case.id
                generator = $source.generator
                x = if ($kind -eq 'campuran') { $x }
                y = if ($kind -eq 'campuran') { $y }
                width = if ($kind -eq 'campuran') { $width }
                height = if ($kind -eq 'campuran') { $height }
                asset = $source.path
                source_url = $source.source_url
                license = $source.license
                author = $source.author
            }
        } finally {
            $outline.Dispose()
            $body.Dispose()
            $headline.Dispose()
            $graphics.Dispose()
            $canvas.Dispose()
            $asset.Dispose()
        }
    }
}
$annotations | Export-Csv -LiteralPath (Join-Path $output 'anotasi.csv') -NoTypeInformation -Encoding UTF8
