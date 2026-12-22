param($P)
try { [void](Start-Process -FilePath $P.file -ArgumentList $P.arguments -Verb RunAs -WindowStyle Hidden -PassThru) }
catch { throw 'REFUS' }
@{ ok = $true }
