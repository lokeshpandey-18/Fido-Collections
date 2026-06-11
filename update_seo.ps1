$files = Get-ChildItem -Path 'C:\Users\lokes\Documents\Fido' -Filter '*.html'
$keywords = 'Fido Collections, Short Kurtis, Kurtis, Pents, Cotton Kurtis, Premium Fashion, Ethnic Wear, Buy Short Kurti Online, Latest Kurti Designs, Short Kurtis for Women, Fashion Boutique, Online Shopping India, Matching Pents, Summer Special Kurtis'

foreach ($file in $files) {
    $content = Get-Content $file.FullName -Raw

    # Add or update keywords meta tag
    if ($content -match '<meta name="keywords" content="[^"]*">') {
        $content = $content -replace '<meta name="keywords" content="[^"]*">', "<meta name=`"keywords`" content=`"$keywords`">"
    } else {
        # If no keywords meta tag exists, insert it after description
        $content = $content -replace '(<meta name="description" content="[^"]*">)', "`$1`n    <meta name=`"keywords`" content=`"$keywords`">"
    }

    Set-Content $file.FullName -Value $content -NoNewline
}
Write-Host "Done adding SEO keywords."
