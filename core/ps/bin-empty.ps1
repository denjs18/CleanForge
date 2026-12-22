param($P)
try { Clear-RecycleBin -Force -ErrorAction Stop } catch { }  # une corbeille déjà vide est signalée comme une erreur
@{ ok = $true }
