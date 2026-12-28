$OutputEncoding = [Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
$bmp = New-Object System.Drawing.Bitmap((Join-Path (Get-Location) 'research\photos\esri-sat.png'))
$cols=90; $rows=50; $cellPx=20
$grid = [Array]::CreateInstance([int], $cols, $rows)
$rw = [Array]::CreateInstance([double], $cols, $rows)
for($cy=0;$cy -lt $rows;$cy++){
  for($cx=0;$cx -lt $cols;$cx++){
    $n=0; $sum=0.0
    for($py=0;$py -lt $cellPx;$py+=2){
      for($px=0;$px -lt $cellPx;$px+=2){
        $col = $bmp.GetPixel($cx*$cellPx+$px, $cy*$cellPx+$py)
        $r=[double]$col.R; $g=[double]$col.G; $b=[double]$col.B; $br=($r+$g+$b)/3.0
        $n++
        if($br -lt 100 -and $g -gt $r*1.02 -and $g -gt $b*1.06 -and $br -gt 16){ $sum += 1.0 }
      }
    }
    $rw[$cx,$cy] = $sum/$n
    if(($sum/$n) -ge 0.55){ $grid[$cx,$cy]=1 }
  }
}
$bmp.Dispose()
$cells=@()
for($cy=0;$cy -lt $rows;$cy++){
  for($cx=0;$cx -lt $cols;$cx++){
    if($grid[$cx,$cy] -eq 1){
      $tmp = $rw[$cx,$cy]
      $val = [Math]::Round($tmp, 2)
      $row = @($cx,$cy,$val)
      $cells += ,$row
    }
  }
}
$out = [ordered]@{ cols=$cols; rows=$rows; cellPx=$cellPx; imageW=1800; imageH=1000; world=@{x0=-1899.3;x1=1899.3;z0=-1447.2;z1=1447.2}; cells=$cells; source='Derived from Esri World Imagery reference screenshot (colour classification of dense tree cover; reference only, not embedded)' }
$out | ConvertTo-Json -Depth 6 | Set-Content 'research\forest-mask.json' -Encoding UTF8
"forest cells: $($cells.Count) of $($cols*$rows)"
for($cy=0;$cy -lt $rows;$cy+=2){ $line=''; for($cx=0;$cx -lt $cols;$cx++){ if($grid[$cx,$cy] -eq 1){ $line += '#' } else { $line += '.' } }; $line }
